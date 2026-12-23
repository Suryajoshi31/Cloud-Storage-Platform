import express from 'express';
import Folder from '../models/Folder.js';
import File from '../models/File.js';
import ShareLink from '../models/ShareLink.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { deleteObject } from '../config/storage.js';
import { logActivity } from '../utils/helpers.js';

const router = express.Router();
router.use(protect);

// Helper: collect all descendant folder IDs recursively
async function getDescendantFolderIds(rootFolderId, ownerId) {
  const allFolders = await Folder.find({ owner: ownerId }).select('_id parent').lean();
  const childrenMap = new Map();
  for (const f of allFolders) {
    const p = f.parent ? f.parent.toString() : 'root';
    if (!childrenMap.has(p)) childrenMap.set(p, []);
    childrenMap.get(p).push(f._id.toString());
  }

  const visited = new Set([rootFolderId.toString()]);
  const queue = [rootFolderId.toString()];
  while (queue.length > 0) {
    const curr = queue.shift();
    const kids = childrenMap.get(curr) || [];
    for (const kid of kids) {
      if (!visited.has(kid)) {
        visited.add(kid);
        queue.push(kid);
      }
    }
  }
  return Array.from(visited);
}

// POST /api/folders — Create a folder
router.post('/', async (req, res) => {
  try {
    const { name, parent = null, color = 'terracotta' } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Folder name is required' });
    }

    let parentId = null;
    if (parent) {
      const parentFolder = await Folder.findOne({ _id: parent, owner: req.user._id, isTrashed: false });
      if (!parentFolder) {
        return res.status(404).json({ message: 'Parent folder not found' });
      }
      parentId = parentFolder._id;
    }

    const folder = await Folder.create({
      name: String(name).trim().slice(0, 140),
      owner: req.user._id,
      parent: parentId,
      color,
    });

    await logActivity(req, {
      action: 'create_folder',
      targetType: 'folder',
      targetName: folder.name,
      details: parentId ? 'Created nested folder' : 'Created folder in root',
    });

    return res.status(201).json({ folder });
  } catch (error) {
    console.error('[Folders Create]', error);
    return res.status(500).json({ message: 'Failed to create folder' });
  }
});

// GET /api/folders/tree — Flat list of all active folders for Move picker
router.get('/tree', async (req, res) => {
  try {
    const folders = await Folder.find({ owner: req.user._id, isTrashed: false })
      .sort({ name: 1 })
      .lean();
    return res.json({ folders });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to fetch folder tree' });
  }
});

// GET /api/folders/:id/breadcrumbs — Ancestor trail
router.get('/:id/breadcrumbs', async (req, res) => {
  try {
    const trail = [];
    let currentId = req.params.id;
    const seen = new Set();

    while (currentId && !seen.has(String(currentId))) {
      seen.add(String(currentId));
      const folder = await Folder.findOne({ _id: currentId, owner: req.user._id }).lean();
      if (!folder) break;
      trail.unshift({ _id: folder._id, name: folder.name, color: folder.color });
      currentId = folder.parent;
    }

    return res.json({ breadcrumbs: trail });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to build breadcrumbs' });
  }
});

// PATCH /api/folders/:id — Rename, recolor, star, or move folder
router.patch('/:id', async (req, res) => {
  try {
    const folder = await Folder.findOne({ _id: req.params.id, owner: req.user._id });
    if (!folder) {
      return res.status(404).json({ message: 'Folder not found' });
    }

    const { name, color, isStarred, parent } = req.body;
    const oldName = folder.name;

    if (name !== undefined && String(name).trim()) {
      folder.name = String(name).trim().slice(0, 140);
    }
    if (color !== undefined) {
      folder.color = color;
    }
    if (typeof isStarred === 'boolean') {
      folder.isStarred = isStarred;
    }
    if (parent !== undefined) {
      const targetParent = parent || null;
      if (targetParent) {
        const descendants = await getDescendantFolderIds(folder._id, req.user._id);
        if (descendants.includes(String(targetParent))) {
          return res.status(400).json({ message: 'Cannot move a folder into itself or one of its subfolders' });
        }
        const parentExists = await Folder.findOne({
          _id: targetParent,
          owner: req.user._id,
          isTrashed: false,
        });
        if (!parentExists) {
          return res.status(404).json({ message: 'Destination folder not found' });
        }
      }
      folder.parent = targetParent;
      await logActivity(req, {
        action: 'move',
        targetType: 'folder',
        targetName: folder.name,
        details: targetParent ? 'Moved folder to subfolder' : 'Moved folder to root',
      });
    }

    await folder.save();

    if (name && oldName !== folder.name) {
      await logActivity(req, {
        action: 'rename',
        targetType: 'folder',
        targetName: folder.name,
        details: `Renamed from "${oldName}"`,
      });
    }

    return res.json({ folder });
  } catch (error) {
    console.error('[Folders Update]', error);
    return res.status(500).json({ message: 'Failed to update folder' });
  }
});

// DELETE /api/folders/:id — Soft delete (trash) folder & contents
router.delete('/:id', async (req, res) => {
  try {
    const folder = await Folder.findOne({ _id: req.params.id, owner: req.user._id });
    if (!folder) {
      return res.status(404).json({ message: 'Folder not found' });
    }

    const folderIds = await getDescendantFolderIds(folder._id, req.user._id);
    const now = new Date();

    await Folder.updateMany(
      { _id: { $in: folderIds }, owner: req.user._id },
      { $set: { isTrashed: true, trashedAt: now } }
    );
    await File.updateMany(
      { folder: { $in: folderIds }, owner: req.user._id },
      { $set: { isTrashed: true, trashedAt: now } }
    );

    await logActivity(req, {
      action: 'trash',
      targetType: 'folder',
      targetName: folder.name,
      details: `Moved folder (${folderIds.length} folder(s)) to Trash`,
    });

    return res.json({ message: 'Folder moved to Trash' });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to delete folder' });
  }
});

// POST /api/folders/:id/restore — Restore folder & contents
router.post('/:id/restore', async (req, res) => {
  try {
    const folder = await Folder.findOne({ _id: req.params.id, owner: req.user._id });
    if (!folder) {
      return res.status(404).json({ message: 'Folder not found' });
    }

    // If parent is trashed or missing, restore to root
    if (folder.parent) {
      const parentFolder = await Folder.findOne({ _id: folder.parent, isTrashed: false });
      if (!parentFolder) {
        folder.parent = null;
        await folder.save();
      }
    }

    const folderIds = await getDescendantFolderIds(folder._id, req.user._id);
    await Folder.updateMany(
      { _id: { $in: folderIds }, owner: req.user._id },
      { $set: { isTrashed: false, trashedAt: null } }
    );
    await File.updateMany(
      { folder: { $in: folderIds }, owner: req.user._id },
      { $set: { isTrashed: false, trashedAt: null } }
    );

    await logActivity(req, {
      action: 'restore',
      targetType: 'folder',
      targetName: folder.name,
      details: 'Restored folder from Trash',
    });

    return res.json({ message: 'Folder restored' });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to restore folder' });
  }
});

// DELETE /api/folders/:id/permanent — Permanently purge folder, files, S3 objects & reclaim quota
router.delete('/:id/permanent', async (req, res) => {
  try {
    const folder = await Folder.findOne({ _id: req.params.id, owner: req.user._id });
    if (!folder) {
      return res.status(404).json({ message: 'Folder not found' });
    }

    const folderIds = await getDescendantFolderIds(folder._id, req.user._id);
    const files = await File.find({ folder: { $in: folderIds }, owner: req.user._id });

    let reclaimedBytes = 0;
    const fileIds = [];
    for (const file of files) {
      reclaimedBytes += file.size || 0;
      fileIds.push(file._id);
      try {
        await deleteObject(file.s3Key, file.storageDriver);
      } catch (err) {
        console.error('[Purge Folder S3 Error]', err.message);
      }
    }

    if (fileIds.length > 0) {
      await ShareLink.deleteMany({ file: { $in: fileIds } });
      await File.deleteMany({ _id: { $in: fileIds } });
    }
    await Folder.deleteMany({ _id: { $in: folderIds }, owner: req.user._id });

    if (reclaimedBytes > 0) {
      const updatedUsed = Math.max(0, (req.user.storageUsedBytes || 0) - reclaimedBytes);
      await User.findByIdAndUpdate(req.user._id, { storageUsedBytes: updatedUsed });
    }

    await logActivity(req, {
      action: 'purge',
      targetType: 'folder',
      targetName: folder.name,
      details: `Permanently purged folder and ${fileIds.length} file(s)`,
    });

    return res.json({ message: 'Folder permanently deleted', reclaimedBytes });
  } catch (error) {
    console.error('[Folders Purge]', error);
    return res.status(500).json({ message: 'Failed to permanently delete folder' });
  }
});

export default router;
