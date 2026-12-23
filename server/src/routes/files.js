import express from 'express';
import multer from 'multer';
import File from '../models/File.js';
import Folder from '../models/Folder.js';
import ShareLink from '../models/ShareLink.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import {
  deleteObject,
  getActiveStorageDriver,
  getObjectBuffer,
  getObjectStream,
  getPresignedUrl,
  getStorageStatus,
  uploadObject,
} from '../config/storage.js';
import {
  categorizeFile,
  computeSha256,
  generateS3Key,
  getExtension,
  isTextPreviewable,
  logActivity,
} from '../utils/helpers.js';

const router = express.Router();
router.use(protect);

const maxFileSize = Number(process.env.MAX_FILE_SIZE_BYTES) || 104857600; // 100 MB default
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxFileSize, files: 15 },
});

function canAccessFile(file, user) {
  if (!file || !user) return { allowed: false, permission: null };
  if (file.owner.toString() === user._id.toString()) {
    return { allowed: true, permission: 'owner' };
  }
  if (user.role === 'admin') {
    return { allowed: true, permission: 'admin' };
  }
  const share = (file.sharedWith || []).find((s) => s.user.toString() === user._id.toString());
  if (share) {
    return { allowed: true, permission: share.permission };
  }
  return { allowed: false, permission: null };
}

async function buildBreadcrumbs(folderId, ownerId) {
  const trail = [];
  let currentId = folderId;
  const seen = new Set();
  while (currentId && !seen.has(String(currentId))) {
    seen.add(String(currentId));
    const folder = await Folder.findOne({ _id: currentId, owner: ownerId }).lean();
    if (!folder) break;
    trail.unshift({ _id: folder._id, name: folder.name, color: folder.color });
    currentId = folder.parent;
  }
  return trail;
}

// GET /api/files — Browse vault, starred, trash, shared, recent, or search
router.get('/', async (req, res) => {
  try {
    const {
      folderId = '',
      view = 'vault',
      search = '',
      category = '',
      sort = 'updatedAt',
      order = 'desc',
    } = req.query;

    const sortDir = order === 'asc' ? 1 : -1;
    const sortField = ['name', 'size', 'updatedAt', 'createdAt'].includes(sort) ? sort : 'updatedAt';
    const fileSort = { [sortField]: sortDir };
    const folderSort = sortField === 'name' ? { name: sortDir } : { updatedAt: sortDir };

    let folders = [];
    let files = [];
    let breadcrumbs = [];

    const searchRegex = search.trim() ? new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : null;

    if (view === 'shared') {
      const query = {
        'sharedWith.user': req.user._id,
        isTrashed: false,
      };
      if (searchRegex) query.name = searchRegex;
      if (category && category !== 'all') query.category = category;

      files = await File.find(query)
        .populate('owner', 'name email avatarColor')
        .populate('sharedWith.user', 'name email avatarColor')
        .sort(fileSort)
        .lean();
    } else if (view === 'starred') {
      const fQuery = { owner: req.user._id, isTrashed: false, isStarred: true };
      const dQuery = { owner: req.user._id, isTrashed: false, isStarred: true };
      if (searchRegex) {
        fQuery.name = searchRegex;
        dQuery.name = searchRegex;
      }
      if (category && category !== 'all') fQuery.category = category;

      [folders, files] = await Promise.all([
        Folder.find(dQuery).sort(folderSort).lean(),
        File.find(fQuery).populate('sharedWith.user', 'name email avatarColor').sort(fileSort).lean(),
      ]);
    } else if (view === 'trash') {
      const fQuery = { owner: req.user._id, isTrashed: true };
      const dQuery = { owner: req.user._id, isTrashed: true };
      if (searchRegex) {
        fQuery.name = searchRegex;
        dQuery.name = searchRegex;
      }

      const [allTrashedFolders, allTrashedFiles] = await Promise.all([
        Folder.find(dQuery).sort({ trashedAt: -1 }).lean(),
        File.find(fQuery).sort({ trashedAt: -1 }).lean(),
      ]);

      const trashedFolderIdSet = new Set(allTrashedFolders.map((f) => f._id.toString()));
      // Show top-level trashed folders and files whose parent isn't already trashed
      folders = allTrashedFolders.filter((f) => !f.parent || !trashedFolderIdSet.has(f.parent.toString()));
      files = allTrashedFiles.filter((f) => !f.folder || !trashedFolderIdSet.has(f.folder.toString()));
    } else if (view === 'recent') {
      const fQuery = { owner: req.user._id, isTrashed: false };
      if (searchRegex) fQuery.name = searchRegex;
      if (category && category !== 'all') fQuery.category = category;
      files = await File.find(fQuery)
        .populate('sharedWith.user', 'name email avatarColor')
        .sort({ updatedAt: -1 })
        .limit(40)
        .lean();
    } else {
      // Standard 'vault' view
      const isGlobalSearch = Boolean(searchRegex || (category && category !== 'all'));
      const parentFilter = isGlobalSearch ? undefined : folderId || null;

      const folderQuery = { owner: req.user._id, isTrashed: false };
      const fileQuery = { owner: req.user._id, isTrashed: false };

      if (!isGlobalSearch) {
        folderQuery.parent = parentFilter;
        fileQuery.folder = parentFilter;
      } else {
        if (searchRegex) {
          folderQuery.name = searchRegex;
          fileQuery.$or = [{ name: searchRegex }, { tags: searchRegex }];
        }
        if (category && category !== 'all') {
          fileQuery.category = category;
        }
      }

      [folders, files, breadcrumbs] = await Promise.all([
        category && category !== 'all' ? Promise.resolve([]) : Folder.find(folderQuery).sort(folderSort).lean(),
        File.find(fileQuery).populate('sharedWith.user', 'name email avatarColor').sort(fileSort).lean(),
        folderId ? buildBreadcrumbs(folderId, req.user._id) : Promise.resolve([]),
      ]);
    }

    // Attach child item counts for displayed folders
    if (folders.length > 0) {
      const folderIds = folders.map((f) => f._id);
      const [fileCounts, subFolderCounts] = await Promise.all([
        File.aggregate([
          { $match: { owner: req.user._id, folder: { $in: folderIds }, isTrashed: view === 'trash' } },
          { $group: { _id: '$folder', count: { $sum: 1 }, totalSize: { $sum: '$size' } } },
        ]),
        Folder.aggregate([
          { $match: { owner: req.user._id, parent: { $in: folderIds }, isTrashed: view === 'trash' } },
          { $group: { _id: '$parent', count: { $sum: 1 } } },
        ]),
      ]);
      const fileCountMap = new Map(fileCounts.map((c) => [c._id.toString(), c]));
      const subCountMap = new Map(subFolderCounts.map((c) => [c._id.toString(), c.count]));
      folders = folders.map((f) => {
        const fc = fileCountMap.get(f._id.toString());
        return {
          ...f,
          itemCount: (fc?.count || 0) + (subCountMap.get(f._id.toString()) || 0),
          totalSize: fc?.totalSize || 0,
        };
      });
    }

    // Attach share link count & text-preview flag to files
    const fileIds = files.map((f) => f._id);
    const activeLinks = fileIds.length
      ? await ShareLink.aggregate([
          { $match: { file: { $in: fileIds }, isActive: true } },
          { $group: { _id: '$file', count: { $sum: 1 } } },
        ])
      : [];
    const linkCountMap = new Map(activeLinks.map((l) => [l._id.toString(), l.count]));

    files = files.map((f) => ({
      ...f,
      activeLinkCount: linkCountMap.get(f._id.toString()) || 0,
      isTextPreviewable: isTextPreviewable(f.mimeType, f.name),
    }));

    return res.json({
      folders,
      files,
      breadcrumbs,
      storage: {
        usedBytes: req.user.storageUsedBytes,
        quotaBytes: req.user.storageQuotaBytes,
        ...getStorageStatus(),
      },
    });
  } catch (error) {
    console.error('[Files List]', error);
    return res.status(500).json({ message: 'Failed to load files' });
  }
});

// GET /api/files/analytics — Storage Lens analytics
router.get('/analytics', async (req, res) => {
  try {
    const [byCategory, largestFiles, trashedStats, duplicates] = await Promise.all([
      File.aggregate([
        { $match: { owner: req.user._id, isTrashed: false } },
        {
          $group: {
            _id: '$category',
            bytes: { $sum: '$size' },
            count: { $sum: 1 },
          },
        },
        { $sort: { bytes: -1 } },
      ]),
      File.find({ owner: req.user._id, isTrashed: false })
        .sort({ size: -1 })
        .limit(8)
        .select('name size category mimeType updatedAt folder')
        .lean(),
      File.aggregate([
        { $match: { owner: req.user._id, isTrashed: true } },
        { $group: { _id: null, bytes: { $sum: '$size' }, count: { $sum: 1 } } },
      ]),
      File.aggregate([
        { $match: { owner: req.user._id, isTrashed: false, checksum: { $ne: '' } } },
        {
          $group: {
            _id: '$checksum',
            count: { $sum: 1 },
            size: { $first: '$size' },
            names: { $push: '$name' },
          },
        },
        { $match: { count: { $gt: 1 } } },
        { $sort: { size: -1 } },
        { $limit: 10 },
      ]),
    ]);

    return res.json({
      usedBytes: req.user.storageUsedBytes,
      quotaBytes: req.user.storageQuotaBytes,
      trashedBytes: trashedStats[0]?.bytes || 0,
      trashedCount: trashedStats[0]?.count || 0,
      byCategory: byCategory.map((c) => ({ category: c._id, bytes: c.bytes, count: c.count })),
      largestFiles,
      duplicateGroups: duplicates.map((d) => ({
        checksum: d._id.slice(0, 12),
        count: d.count,
        reclaimableBytes: d.size * (d.count - 1),
        names: d.names,
      })),
      storageStatus: getStorageStatus(),
    });
  } catch (error) {
    console.error('[Files Analytics]', error);
    return res.status(500).json({ message: 'Failed to load storage analytics' });
  }
});

// POST /api/files/upload — Multi-file upload to AWS S3 / local storage
router.post('/upload', upload.array('files', 15), async (req, res) => {
  try {
    const incomingFiles = req.files || [];
    if (incomingFiles.length === 0) {
      return res.status(400).json({ message: 'Please attach at least one file to upload' });
    }

    const folderId = req.body.folderId || null;
    let targetFolder = null;
    if (folderId) {
      targetFolder = await Folder.findOne({ _id: folderId, owner: req.user._id, isTrashed: false });
      if (!targetFolder) {
        return res.status(404).json({ message: 'Target folder not found' });
      }
    }

    const totalIncomingBytes = incomingFiles.reduce((acc, f) => acc + f.size, 0);
    if (req.user.storageUsedBytes + totalIncomingBytes > req.user.storageQuotaBytes) {
      const remaining = Math.max(0, req.user.storageQuotaBytes - req.user.storageUsedBytes);
      return res.status(413).json({
        message: `Storage quota exceeded. You have ${(remaining / (1024 * 1024)).toFixed(2)} MB remaining.`,
      });
    }

    const createdFiles = [];
    let addedBytes = 0;

    for (const raw of incomingFiles) {
      const originalName = Buffer.from(raw.originalname, 'latin1').toString('utf8');
      const s3Key = generateS3Key(req.user._id.toString(), originalName);
      const checksum = computeSha256(raw.buffer);
      const extension = getExtension(originalName);
      const category = categorizeFile(raw.mimetype, originalName);

      const uploadResult = await uploadObject({
        key: s3Key,
        buffer: raw.buffer,
        contentType: raw.mimetype || 'application/octet-stream',
        metadata: {
          owner: req.user._id.toString(),
          checksum,
        },
      });

      const doc = await File.create({
        name: originalName,
        originalName,
        owner: req.user._id,
        folder: targetFolder ? targetFolder._id : null,
        mimeType: raw.mimetype || 'application/octet-stream',
        extension,
        category,
        size: raw.size,
        s3Key,
        storageDriver: uploadResult.driver,
        checksum,
      });

      addedBytes += raw.size;
      createdFiles.push({
        ...doc.toObject(),
        isTextPreviewable: isTextPreviewable(doc.mimeType, doc.name),
      });

      await logActivity(req, {
        action: 'upload',
        targetType: 'file',
        targetName: doc.name,
        details: `Uploaded ${(doc.size / 1024).toFixed(1)} KB via ${uploadResult.driver.toUpperCase()}`,
      });
    }

    req.user.storageUsedBytes = (req.user.storageUsedBytes || 0) + addedBytes;
    await req.user.save();

    return res.status(201).json({
      files: createdFiles,
      storageUsedBytes: req.user.storageUsedBytes,
      storageQuotaBytes: req.user.storageQuotaBytes,
      driver: getActiveStorageDriver(),
    });
  } catch (error) {
    console.error('[Files Upload]', error);
    return res.status(500).json({ message: error.message || 'Upload failed' });
  }
});

// GET /api/files/:id/content — Inline preview stream (image/video/audio/pdf)
router.get('/:id/content', async (req, res) => {
  try {
    const file = await File.findById(req.params.id);
    if (!file) return res.status(404).json({ message: 'File not found' });

    const { allowed } = canAccessFile(file, req.user);
    if (!allowed) return res.status(403).json({ message: 'Access denied' });

    if (req.query.presigned === 'true' && file.storageDriver === 's3') {
      const url = await getPresignedUrl({ key: file.s3Key, filename: file.name, inline: true });
      if (url) return res.json({ url });
    }

    const { stream, contentLength } = await getObjectStream(file.s3Key, file.storageDriver);
    res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(file.name)}"`);
    res.setHeader('Cache-Control', 'private, max-age=120');

    stream.on('error', (err) => {
      console.error('[Stream Error]', err.message);
      if (!res.headersSent) res.status(500).end();
    });
    stream.pipe(res);
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message || 'Failed to preview file' });
  }
});

// GET /api/files/:id/text — Text/Code preview payload
router.get('/:id/text', async (req, res) => {
  try {
    const file = await File.findById(req.params.id);
    if (!file) return res.status(404).json({ message: 'File not found' });

    const { allowed } = canAccessFile(file, req.user);
    if (!allowed) return res.status(403).json({ message: 'Access denied' });

    const maxBytes = 512 * 1024;
    const buffer = await getObjectBuffer(file.s3Key, file.storageDriver, maxBytes);
    return res.json({
      content: buffer.toString('utf8'),
      truncated: file.size > maxBytes,
      size: file.size,
      extension: file.extension,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: 'Failed to read file text preview' });
  }
});

// GET /api/files/:id/download — Download file
router.get('/:id/download', async (req, res) => {
  try {
    const file = await File.findById(req.params.id);
    if (!file) return res.status(404).json({ message: 'File not found' });

    const { allowed } = canAccessFile(file, req.user);
    if (!allowed) return res.status(403).json({ message: 'Access denied' });

    file.downloadCount = (file.downloadCount || 0) + 1;
    file.lastAccessedAt = new Date();
    await file.save();

    await logActivity(req, {
      action: 'download',
      targetType: 'file',
      targetName: file.name,
      details: `Downloaded (${file.storageDriver.toUpperCase()})`,
    });

    if (req.query.mode === 'url' && file.storageDriver === 's3') {
      const url = await getPresignedUrl({ key: file.s3Key, filename: file.name, inline: false });
      if (url) return res.json({ url });
    }

    const { stream, contentLength } = await getObjectStream(file.s3Key, file.storageDriver);
    res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.name)}"`);

    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
    });
    stream.pipe(res);
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message || 'Download failed' });
  }
});

// PATCH /api/files/:id — Rename, move, star, or update tags
router.patch('/:id', async (req, res) => {
  try {
    const file = await File.findById(req.params.id);
    if (!file) return res.status(404).json({ message: 'File not found' });

    const { allowed, permission } = canAccessFile(file, req.user);
    if (!allowed || permission === 'view') {
      return res.status(403).json({ message: 'You do not have edit permissions for this file' });
    }

    const { name, folder, isStarred, tags } = req.body;
    const oldName = file.name;

    if (name !== undefined && String(name).trim()) {
      file.name = String(name).trim().slice(0, 255);
      file.extension = getExtension(file.name);
      file.category = categorizeFile(file.mimeType, file.name);
    }

    if (folder !== undefined && (permission === 'owner' || permission === 'admin')) {
      const targetFolderId = folder || null;
      if (targetFolderId) {
        const exists = await Folder.findOne({ _id: targetFolderId, owner: file.owner, isTrashed: false });
        if (!exists) return res.status(404).json({ message: 'Destination folder not found' });
      }
      file.folder = targetFolderId;
      await logActivity(req, {
        action: 'move',
        targetType: 'file',
        targetName: file.name,
        details: targetFolderId ? 'Moved file into folder' : 'Moved file to root vault',
      });
    }

    if (typeof isStarred === 'boolean' && (permission === 'owner' || permission === 'admin')) {
      file.isStarred = isStarred;
    }

    if (Array.isArray(tags)) {
      file.tags = tags
        .map((t) => String(t).trim().slice(0, 24))
        .filter(Boolean)
        .slice(0, 8);
    }

    await file.save();

    if (name && oldName !== file.name) {
      await logActivity(req, {
        action: 'rename',
        targetType: 'file',
        targetName: file.name,
        details: `Renamed from "${oldName}"`,
      });
    }

    return res.json({
      file: {
        ...file.toObject(),
        isTextPreviewable: isTextPreviewable(file.mimeType, file.name),
      },
    });
  } catch (error) {
    console.error('[Files Update]', error);
    return res.status(500).json({ message: 'Failed to update file' });
  }
});

// DELETE /api/files/trash/empty — Permanently empty entire trash
router.delete('/trash/empty', async (req, res) => {
  try {
    const trashedFiles = await File.find({ owner: req.user._id, isTrashed: true });
    let reclaimedBytes = 0;
    const fileIds = [];

    for (const file of trashedFiles) {
      reclaimedBytes += file.size || 0;
      fileIds.push(file._id);
      try {
        await deleteObject(file.s3Key, file.storageDriver);
      } catch (err) {
        console.error('[Empty Trash S3 Error]', err.message);
      }
    }

    if (fileIds.length > 0) {
      await ShareLink.deleteMany({ file: { $in: fileIds } });
      await File.deleteMany({ _id: { $in: fileIds } });
    }
    await Folder.deleteMany({ owner: req.user._id, isTrashed: true });

    if (reclaimedBytes > 0) {
      req.user.storageUsedBytes = Math.max(0, (req.user.storageUsedBytes || 0) - reclaimedBytes);
      await req.user.save();
    }

    await logActivity(req, {
      action: 'purge',
      targetType: 'system',
      targetName: 'Recycle Bin',
      details: `Emptied Trash (${fileIds.length} files, reclaimed ${(reclaimedBytes / (1024 * 1024)).toFixed(2)} MB)`,
    });

    return res.json({
      message: 'Trash emptied permanently',
      deletedCount: fileIds.length,
      reclaimedBytes,
      storageUsedBytes: req.user.storageUsedBytes,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to empty trash' });
  }
});

// DELETE /api/files/:id — Move file to Trash (soft delete)
router.delete('/:id', async (req, res) => {
  try {
    const file = await File.findOne({ _id: req.params.id, owner: req.user._id });
    if (!file) return res.status(404).json({ message: 'File not found' });

    file.isTrashed = true;
    file.trashedAt = new Date();
    await file.save();

    await logActivity(req, {
      action: 'trash',
      targetType: 'file',
      targetName: file.name,
      details: 'Moved file to Trash',
    });

    return res.json({ message: 'File moved to Trash' });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to delete file' });
  }
});

// POST /api/files/:id/restore — Restore file from Trash
router.post('/:id/restore', async (req, res) => {
  try {
    const file = await File.findOne({ _id: req.params.id, owner: req.user._id });
    if (!file) return res.status(404).json({ message: 'File not found' });

    if (file.folder) {
      const parentOk = await Folder.findOne({ _id: file.folder, isTrashed: false });
      if (!parentOk) file.folder = null;
    }

    file.isTrashed = false;
    file.trashedAt = null;
    await file.save();

    await logActivity(req, {
      action: 'restore',
      targetType: 'file',
      targetName: file.name,
      details: 'Restored file from Trash',
    });

    return res.json({ message: 'File restored', file });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to restore file' });
  }
});

// DELETE /api/files/:id/permanent — Permanently purge file & reclaim quota
router.delete('/:id/permanent', async (req, res) => {
  try {
    const file = await File.findOne({ _id: req.params.id, owner: req.user._id });
    if (!file) return res.status(404).json({ message: 'File not found' });

    try {
      await deleteObject(file.s3Key, file.storageDriver);
    } catch (err) {
      console.error('[Purge S3 Error]', err.message);
    }

    const bytes = file.size || 0;
    await ShareLink.deleteMany({ file: file._id });
    await file.deleteOne();

    req.user.storageUsedBytes = Math.max(0, (req.user.storageUsedBytes || 0) - bytes);
    await req.user.save();

    await logActivity(req, {
      action: 'purge',
      targetType: 'file',
      targetName: file.name,
      details: `Permanently deleted (${(bytes / 1024).toFixed(1)} KB reclaimed)`,
    });

    return res.json({
      message: 'File permanently deleted',
      reclaimedBytes: bytes,
      storageUsedBytes: req.user.storageUsedBytes,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to permanently delete file' });
  }
});

export default router;
