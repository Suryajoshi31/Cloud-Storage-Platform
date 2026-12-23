import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import File from '../models/File.js';
import User from '../models/User.js';
import ShareLink from '../models/ShareLink.js';
import { protect } from '../middleware/auth.js';
import { getObjectBuffer, getObjectStream } from '../config/storage.js';
import { isTextPreviewable, logActivity } from '../utils/helpers.js';

const router = express.Router();

function validatePublicLink(link) {
  if (!link || !link.isActive) {
    return { valid: false, status: 404, message: 'This share link is no longer active or does not exist.' };
  }
  if (!link.file || link.file.isTrashed) {
    return { valid: false, status: 404, message: 'The shared file is no longer available.' };
  }
  if (link.expiresAt && new Date(link.expiresAt).getTime() < Date.now()) {
    return { valid: false, status: 410, message: 'This share link has expired.' };
  }
  if (link.maxDownloads && link.downloadCount >= link.maxDownloads) {
    return { valid: false, status: 410, message: 'This share link has reached its maximum download limit.' };
  }
  return { valid: true };
}

function verifyShareAccessToken(link, accessToken) {
  if (!link.hasPassword) return true;
  if (!accessToken) return false;
  try {
    const decoded = jwt.verify(accessToken, process.env.JWT_SECRET || 'stratavault_fallback_secret');
    return decoded.shareToken === link.token;
  } catch {
    return false;
  }
}

// ==========================================
// PUBLIC SHARE LINK ENDPOINTS (No Login Req)
// ==========================================

// GET /api/shares/public/:token — Fetch share link metadata
router.get('/public/:token', async (req, res) => {
  try {
    const link = await ShareLink.findOne({ token: req.params.token })
      .populate('file')
      .populate('createdBy', 'name avatarColor');

    const check = validatePublicLink(link);
    if (!check.valid) {
      return res.status(check.status).json({ message: check.message });
    }

    link.viewCount = (link.viewCount || 0) + 1;
    await link.save();

    return res.json({
      share: {
        token: link.token,
        label: link.label,
        hasPassword: link.hasPassword,
        allowDownload: link.allowDownload,
        expiresAt: link.expiresAt,
        maxDownloads: link.maxDownloads,
        downloadCount: link.downloadCount,
        viewCount: link.viewCount,
        createdAt: link.createdAt,
        sharedBy: {
          name: link.createdBy?.name || 'StrataVault User',
          avatarColor: link.createdBy?.avatarColor || '#D95D39',
        },
        file: {
          id: link.file._id,
          name: link.file.name,
          size: link.file.size,
          mimeType: link.file.mimeType,
          category: link.file.category,
          extension: link.file.extension,
          checksum: link.file.checksum,
          isTextPreviewable: isTextPreviewable(link.file.mimeType, link.file.name),
        },
      },
    });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to load shared file' });
  }
});

// POST /api/shares/public/:token/verify — Verify share link password
router.post('/public/:token/verify', async (req, res) => {
  try {
    const { password } = req.body;
    const link = await ShareLink.findOne({ token: req.params.token })
      .select('+passwordHash')
      .populate('file');

    const check = validatePublicLink(link);
    if (!check.valid) {
      return res.status(check.status).json({ message: check.message });
    }

    if (!link.hasPassword) {
      return res.json({ verified: true, accessToken: null });
    }

    const ok = await bcrypt.compare(String(password || ''), link.passwordHash || '');
    if (!ok) {
      return res.status(401).json({ message: 'Incorrect link password' });
    }

    const accessToken = jwt.sign(
      { shareToken: link.token },
      process.env.JWT_SECRET || 'stratavault_fallback_secret',
      { expiresIn: '2h' }
    );
    return res.json({ verified: true, accessToken });
  } catch (error) {
    return res.status(500).json({ message: 'Verification failed' });
  }
});

// GET /api/shares/public/:token/content — Public inline preview
router.get('/public/:token/content', async (req, res) => {
  try {
    const link = await ShareLink.findOne({ token: req.params.token }).populate('file');
    const check = validatePublicLink(link);
    if (!check.valid) return res.status(check.status).json({ message: check.message });

    if (!verifyShareAccessToken(link, req.query.accessToken)) {
      return res.status(401).json({ message: 'Password verification required' });
    }

    const file = link.file;
    const { stream, contentLength } = await getObjectStream(file.s3Key, file.storageDriver);
    res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(file.name)}"`);
    stream.pipe(res);
  } catch (error) {
    return res.status(500).json({ message: 'Failed to stream shared preview' });
  }
});

// GET /api/shares/public/:token/text — Public text/code preview
router.get('/public/:token/text', async (req, res) => {
  try {
    const link = await ShareLink.findOne({ token: req.params.token }).populate('file');
    const check = validatePublicLink(link);
    if (!check.valid) return res.status(check.status).json({ message: check.message });

    if (!verifyShareAccessToken(link, req.query.accessToken)) {
      return res.status(401).json({ message: 'Password verification required' });
    }

    const file = link.file;
    const maxBytes = 512 * 1024;
    const buffer = await getObjectBuffer(file.s3Key, file.storageDriver, maxBytes);
    return res.json({
      content: buffer.toString('utf8'),
      truncated: file.size > maxBytes,
      extension: file.extension,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to read shared text' });
  }
});

// GET /api/shares/public/:token/download — Public download
router.get('/public/:token/download', async (req, res) => {
  try {
    const link = await ShareLink.findOne({ token: req.params.token }).populate('file');
    const check = validatePublicLink(link);
    if (!check.valid) return res.status(check.status).json({ message: check.message });

    if (!link.allowDownload) {
      return res.status(403).json({ message: 'Downloads are disabled for this share link (preview only).' });
    }
    if (!verifyShareAccessToken(link, req.query.accessToken)) {
      return res.status(401).json({ message: 'Password verification required' });
    }

    link.downloadCount = (link.downloadCount || 0) + 1;
    await link.save();

    const file = link.file;
    file.downloadCount = (file.downloadCount || 0) + 1;
    await file.save();

    const { stream, contentLength } = await getObjectStream(file.s3Key, file.storageDriver);
    res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.name)}"`);
    stream.pipe(res);
  } catch (error) {
    return res.status(500).json({ message: 'Failed to download shared file' });
  }
});

// ==========================================
// AUTHENTICATED SHARE MANAGEMENT ENDPOINTS
// ==========================================
router.use(protect);

// GET /api/shares/my-links — All links created by current user
router.get('/my-links', async (req, res) => {
  try {
    const links = await ShareLink.find({ createdBy: req.user._id })
      .populate('file', 'name size category mimeType isTrashed')
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ links });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to load share links' });
  }
});

// GET /api/shares/file/:fileId — Users & links for a specific file
router.get('/file/:fileId', async (req, res) => {
  try {
    const file = await File.findById(req.params.fileId).populate(
      'sharedWith.user',
      'name email avatarColor role'
    );
    if (!file) return res.status(404).json({ message: 'File not found' });
    if (file.owner.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only the file owner can manage sharing' });
    }

    const links = await ShareLink.find({ file: file._id }).sort({ createdAt: -1 }).lean();
    return res.json({
      sharedWith: file.sharedWith,
      links,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to fetch sharing details' });
  }
});

// POST /api/shares/file/:fileId/user — Share file with another user by email
router.post('/file/:fileId/user', async (req, res) => {
  try {
    const { email, permission = 'view' } = req.body;
    if (!email) return res.status(400).json({ message: 'Recipient email is required' });

    const file = await File.findOne({ _id: req.params.fileId, owner: req.user._id, isTrashed: false });
    if (!file) return res.status(404).json({ message: 'File not found' });

    const targetUser = await User.findOne({ email: String(email).trim().toLowerCase() });
    if (!targetUser) {
      return res.status(404).json({ message: 'No registered user found with that email address' });
    }
    if (targetUser._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: 'You already own this file' });
    }

    const perm = permission === 'edit' ? 'edit' : 'view';
    const existing = file.sharedWith.find((s) => s.user.toString() === targetUser._id.toString());
    if (existing) {
      existing.permission = perm;
      existing.sharedAt = new Date();
    } else {
      file.sharedWith.push({ user: targetUser._id, permission: perm });
    }
    await file.save();
    await file.populate('sharedWith.user', 'name email avatarColor role');

    await logActivity(req, {
      action: 'share_user',
      targetType: 'share',
      targetName: file.name,
      details: `Shared with ${targetUser.email} (${perm})`,
    });

    return res.json({ sharedWith: file.sharedWith });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to share file with user' });
  }
});

// DELETE /api/shares/file/:fileId/user/:userId — Revoke user share
router.delete('/file/:fileId/user/:userId', async (req, res) => {
  try {
    const file = await File.findOne({ _id: req.params.fileId, owner: req.user._id });
    if (!file) return res.status(404).json({ message: 'File not found' });

    file.sharedWith = file.sharedWith.filter((s) => s.user.toString() !== req.params.userId);
    await file.save();
    await file.populate('sharedWith.user', 'name email avatarColor role');

    await logActivity(req, {
      action: 'unshare_user',
      targetType: 'share',
      targetName: file.name,
      details: 'Removed user access',
    });

    return res.json({ sharedWith: file.sharedWith });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to remove shared user' });
  }
});

// POST /api/shares/file/:fileId/link — Generate a shareable link
router.post('/file/:fileId/link', async (req, res) => {
  try {
    const file = await File.findOne({ _id: req.params.fileId, owner: req.user._id, isTrashed: false });
    if (!file) return res.status(404).json({ message: 'File not found' });

    const { password = '', expiresInHours = null, maxDownloads = null, allowDownload = true, label = '' } = req.body;

    const token = crypto.randomBytes(10).toString('base64url');
    let passwordHash = null;
    let hasPassword = false;
    if (password && String(password).trim()) {
      passwordHash = await bcrypt.hash(String(password).trim(), 10);
      hasPassword = true;
    }

    let expiresAt = null;
    if (expiresInHours && Number(expiresInHours) > 0) {
      expiresAt = new Date(Date.now() + Number(expiresInHours) * 3600 * 1000);
    }

    const link = await ShareLink.create({
      token,
      file: file._id,
      createdBy: req.user._id,
      label: String(label || '').trim().slice(0, 100) || `Share link for ${file.name}`,
      hasPassword,
      passwordHash,
      expiresAt,
      maxDownloads: maxDownloads && Number(maxDownloads) > 0 ? Number(maxDownloads) : null,
      allowDownload: Boolean(allowDownload),
    });

    await logActivity(req, {
      action: 'create_link',
      targetType: 'share',
      targetName: file.name,
      details: `Created public link${hasPassword ? ' (password-protected)' : ''}${expiresAt ? ' (expiring)' : ''}`,
    });

    return res.status(201).json({ link });
  } catch (error) {
    console.error('[Create ShareLink]', error);
    return res.status(500).json({ message: 'Failed to create share link' });
  }
});

// PATCH /api/shares/link/:linkId — Toggle active or download permission
router.patch('/link/:linkId', async (req, res) => {
  try {
    const query =
      req.user.role === 'admin' ? { _id: req.params.linkId } : { _id: req.params.linkId, createdBy: req.user._id };
    const link = await ShareLink.findOne(query);
    if (!link) return res.status(404).json({ message: 'Share link not found' });

    if (typeof req.body.isActive === 'boolean') link.isActive = req.body.isActive;
    if (typeof req.body.allowDownload === 'boolean') link.allowDownload = req.body.allowDownload;
    await link.save();

    return res.json({ link });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update share link' });
  }
});

// DELETE /api/shares/link/:linkId — Revoke & delete share link
router.delete('/link/:linkId', async (req, res) => {
  try {
    const query =
      req.user.role === 'admin' ? { _id: req.params.linkId } : { _id: req.params.linkId, createdBy: req.user._id };
    const link = await ShareLink.findOne(query).populate('file', 'name');
    if (!link) return res.status(404).json({ message: 'Share link not found' });

    await link.deleteOne();

    await logActivity(req, {
      action: 'revoke_link',
      targetType: 'share',
      targetName: link.file?.name || 'Share Link',
      details: 'Revoked shareable link',
    });

    return res.json({ message: 'Share link revoked' });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to revoke share link' });
  }
});

export default router;
