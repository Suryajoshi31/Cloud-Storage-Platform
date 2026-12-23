import express from 'express';
import User from '../models/User.js';
import File from '../models/File.js';
import Folder from '../models/Folder.js';
import ShareLink from '../models/ShareLink.js';
import ActivityLog from '../models/ActivityLog.js';
import { protect, requireAdmin } from '../middleware/auth.js';
import { checkS3Health, deleteObject, getStorageStatus } from '../config/storage.js';
import { logActivity } from '../utils/helpers.js';

const router = express.Router();
router.use(protect, requireAdmin);

// GET /api/admin/overview — System-wide dashboard KPIs
router.get('/overview', async (req, res) => {
  try {
    const [
      totalUsers,
      adminCount,
      suspendedUsers,
      totalFiles,
      totalFolders,
      activeLinks,
      storageAgg,
      categoryAgg,
      topUsers,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'admin' }),
      User.countDocuments({ status: 'suspended' }),
      File.countDocuments({ isTrashed: false }),
      Folder.countDocuments({ isTrashed: false }),
      ShareLink.countDocuments({ isActive: true }),
      User.aggregate([
        {
          $group: {
            _id: null,
            totalUsedBytes: { $sum: '$storageUsedBytes' },
            totalQuotaBytes: { $sum: '$storageQuotaBytes' },
          },
        },
      ]),
      File.aggregate([
        { $match: { isTrashed: false } },
        { $group: { _id: '$category', bytes: { $sum: '$size' }, count: { $sum: 1 } } },
        { $sort: { bytes: -1 } },
      ]),
      User.find()
        .sort({ storageUsedBytes: -1 })
        .limit(6)
        .select('name email role storageUsedBytes storageQuotaBytes avatarColor status')
        .lean(),
    ]);

    return res.json({
      kpis: {
        totalUsers,
        adminCount,
        suspendedUsers,
        totalFiles,
        totalFolders,
        activeLinks,
        totalUsedBytes: storageAgg[0]?.totalUsedBytes || 0,
        totalQuotaBytes: storageAgg[0]?.totalQuotaBytes || 0,
      },
      categoryBreakdown: categoryAgg.map((c) => ({ category: c._id, bytes: c.bytes, count: c.count })),
      topUsers,
      storageStatus: getStorageStatus(),
    });
  } catch (error) {
    console.error('[Admin Overview]', error);
    return res.status(500).json({ message: 'Failed to fetch admin overview' });
  }
});

// GET /api/admin/s3-health — Live AWS S3 bucket connectivity test
router.get('/s3-health', async (req, res) => {
  const result = await checkS3Health();
  return res.json(result);
});

// GET /api/admin/users — List all users with file counts
router.get('/users', async (req, res) => {
  try {
    const [users, fileStats] = await Promise.all([
      User.find().sort({ createdAt: -1 }).lean(),
      File.aggregate([
        { $group: { _id: '$owner', fileCount: { $sum: 1 }, totalBytes: { $sum: '$size' } } },
      ]),
    ]);

    const statMap = new Map(fileStats.map((s) => [s._id.toString(), s]));
    const enriched = users.map((u) => {
      const st = statMap.get(u._id.toString());
      return {
        id: u._id,
        name: u.name,
        email: u.email,
        role: u.role,
        status: u.status,
        storageQuotaBytes: u.storageQuotaBytes,
        storageUsedBytes: u.storageUsedBytes,
        avatarColor: u.avatarColor,
        fileCount: st?.fileCount || 0,
        activeSessions: (u.sessions || []).length,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
      };
    });

    return res.json({ users: enriched });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to list users' });
  }
});

// PATCH /api/admin/users/:id — Modify user role, status, or storage quota
router.patch('/users/:id', async (req, res) => {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ message: 'User not found' });

    const isSelf = target._id.toString() === req.user._id.toString();
    const { role, status, storageQuotaBytes } = req.body;
    const changes = [];

    if (role && ['user', 'admin'].includes(role) && role !== target.role) {
      if (isSelf && role !== 'admin') {
        return res.status(400).json({ message: 'You cannot demote your own administrator account' });
      }
      target.role = role;
      changes.push(`role -> ${role}`);
    }

    if (status && ['active', 'suspended'].includes(status) && status !== target.status) {
      if (isSelf && status === 'suspended') {
        return res.status(400).json({ message: 'You cannot suspend your own account' });
      }
      target.status = status;
      changes.push(`status -> ${status}`);
    }

    if (storageQuotaBytes !== undefined && Number(storageQuotaBytes) >= 10 * 1024 * 1024) {
      target.storageQuotaBytes = Number(storageQuotaBytes);
      changes.push(`quota -> ${(Number(storageQuotaBytes) / (1024 * 1024)).toFixed(0)} MB`);
    }

    await target.save();

    if (changes.length > 0) {
      await logActivity(req, {
        action: 'admin_action',
        targetType: 'user',
        targetName: target.email,
        details: `Admin updated ${target.email}: ${changes.join(', ')}`,
      });
    }

    return res.json({ user: target.toSafeJSON() });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update user' });
  }
});

// DELETE /api/admin/users/:id — Delete user & purge their cloud storage
router.delete('/users/:id', async (req, res) => {
  try {
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot delete your own administrator account' });
    }
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ message: 'User not found' });

    const files = await File.find({ owner: target._id });
    for (const f of files) {
      try {
        await deleteObject(f.s3Key, f.storageDriver);
      } catch (err) {
        console.error('[Admin User Delete S3 Error]', err.message);
      }
    }

    const fileIds = files.map((f) => f._id);
    if (fileIds.length > 0) {
      await ShareLink.deleteMany({ file: { $in: fileIds } });
    }
    await ShareLink.deleteMany({ createdBy: target._id });
    await File.deleteMany({ owner: target._id });
    await Folder.deleteMany({ owner: target._id });
    await target.deleteOne();

    await logActivity(req, {
      action: 'admin_action',
      targetType: 'user',
      targetName: target.email,
      details: `Deleted user account and purged ${files.length} file(s)`,
    });

    return res.json({ message: 'User and associated files deleted' });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to delete user' });
  }
});

// GET /api/admin/files — Global file governance list
router.get('/files', async (req, res) => {
  try {
    const files = await File.find()
      .populate('owner', 'name email avatarColor')
      .sort({ size: -1 })
      .limit(50)
      .lean();
    return res.json({ files });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to list platform files' });
  }
});

// DELETE /api/admin/files/:id — Admin force purge file
router.delete('/files/:id', async (req, res) => {
  try {
    const file = await File.findById(req.params.id).populate('owner', 'email storageUsedBytes');
    if (!file) return res.status(404).json({ message: 'File not found' });

    try {
      await deleteObject(file.s3Key, file.storageDriver);
    } catch (err) {
      console.error('[Admin Purge S3 Error]', err.message);
    }

    await ShareLink.deleteMany({ file: file._id });
    const bytes = file.size || 0;
    const ownerId = file.owner?._id;
    await file.deleteOne();

    if (ownerId) {
      const ownerDoc = await User.findById(ownerId);
      if (ownerDoc) {
        ownerDoc.storageUsedBytes = Math.max(0, (ownerDoc.storageUsedBytes || 0) - bytes);
        await ownerDoc.save();
      }
    }

    await logActivity(req, {
      action: 'admin_action',
      targetType: 'file',
      targetName: file.name,
      details: `Admin purged file owned by ${file.owner?.email || 'unknown'}`,
    });

    return res.json({ message: 'File purged by administrator' });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to purge file' });
  }
});

// GET /api/admin/activity — System-wide audit trail
router.get('/activity', async (req, res) => {
  try {
    const logs = await ActivityLog.find()
      .populate('user', 'name email role avatarColor')
      .sort({ createdAt: -1 })
      .limit(80)
      .lean();
    return res.json({ logs });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to fetch audit log' });
  }
});

export default router;
