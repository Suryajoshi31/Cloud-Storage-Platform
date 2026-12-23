import React, { useState } from 'react';
import {
  Folder,
  FileText,
  Image as ImageIcon,
  Film,
  Music,
  Code2,
  Archive,
  File,
  Star,
  Share2,
  Download,
  Trash2,
  RotateCcw,
  Pencil,
  FolderInput,
  Eye,
  Link2,
  Users,
  Upload,
  FolderPlus,
  Sparkles,
} from 'lucide-react';
import {
  CATEGORY_META,
  FOLDER_COLORS,
  formatBytes,
  formatRelativeTime,
  getFileContentUrl,
  getFileDownloadUrl,
} from '../lib/api';

function getCategoryIcon(category) {
  switch (category) {
    case 'image':
      return ImageIcon;
    case 'video':
      return Film;
    case 'audio':
      return Music;
    case 'document':
      return FileText;
    case 'code':
      return Code2;
    case 'archive':
      return Archive;
    default:
      return File;
  }
}

export function FileWorkspace({
  view,
  viewMode,
  folders,
  files,
  loading,
  onOpenFolder,
  onPreviewFile,
  onShareFile,
  onRenameItem,
  onMoveItem,
  onDropMoveFile,
  onToggleStar,
  onDeleteItem,
  onRestoreItem,
  onPurgeItem,
  onEmptyTrash,
  onTriggerUpload,
  onNewFolder,
}) {
  const [dragOverFolderId, setDragOverFolderId] = useState(null);

  const isTrash = view === 'trash';
  const isShared = view === 'shared';

  const handleDragStartFile = (e, file) => {
    e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'file', id: file._id, name: file.name }));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOverFolder = (e, folderId) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverFolderId !== folderId) setDragOverFolderId(folderId);
  };

  const handleDropOnFolder = (e, folder) => {
    e.preventDefault();
    setDragOverFolderId(null);
    const raw = e.dataTransfer.getData('text/plain');
    if (!raw) return;
    try {
      const payload = JSON.parse(raw);
      if (payload.type === 'file' && payload.id) {
        onDropMoveFile(payload.id, folder._id, payload.name, folder.name);
      }
    } catch {
      // ignore external file drops handled by window overlay
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-44 rounded-2xl surface-card animate-pulse opacity-60" />
        ))}
      </div>
    );
  }

  const isEmpty = folders.length === 0 && files.length === 0;

  if (isEmpty) {
    return (
      <div className="rounded-3xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/50 bg-arch-grid p-10 sm:p-16 text-center max-w-2xl mx-auto mt-6">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mb-4">
          {isTrash ? <Trash2 className="w-7 h-7" /> : <Sparkles className="w-7 h-7" />}
        </div>
        <h3 className="font-serif-display text-3xl tracking-tight">
          {isTrash
            ? 'Recycle Bin is spotless'
            : isShared
            ? 'Nothing shared with you yet'
            : view === 'starred'
            ? 'No starred items yet'
            : 'This space is ready for your files'}
        </h3>
        <p className="text-sm text-[var(--text-muted)] mt-2 max-w-md mx-auto">
          {isTrash
            ? 'Deleted files and folders wait here safely until you restore them or permanently reclaim storage.'
            : isShared
            ? 'When teammates share documents or media with your email, they will appear right here.'
            : 'Drag and drop files anywhere on this window, or upload directly from your device.'}
        </p>
        {!isTrash && !isShared && view !== 'starred' && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={onTriggerUpload}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white inline-flex items-center gap-2 transition shadow-sm"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Upload className="w-4 h-4" />
              Upload Files
            </button>
            <button
              onClick={onNewFolder}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold surface-card hover:bg-[var(--bg-subtle)] inline-flex items-center gap-2 transition"
            >
              <FolderPlus className="w-4 h-4" />
              New Folder
            </button>
          </div>
        )}
      </div>
    );
  }

  // Smart Cluster View (creative category grouping)
  if (viewMode === 'cluster' && !isTrash) {
    const groups = files.reduce((acc, file) => {
      const cat = file.category || 'other';
      if (!acc[cat]) acc[cat] = [];
      acc[cat].push(file);
      return acc;
    }, {});

    return (
      <div className="space-y-7">
        {folders.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-mono-tech uppercase tracking-wider text-[var(--text-muted)]">
                Folders ({folders.length})
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {folders.map((folder) => {
                const fc = FOLDER_COLORS[folder.color] || FOLDER_COLORS.terracotta;
                const isDragOver = dragOverFolderId === folder._id;
                return (
                  <div
                    key={folder._id}
                    onDoubleClick={() => onOpenFolder(folder._id)}
                    onClick={() => onOpenFolder(folder._id)}
                    onDragOver={(e) => handleDragOverFolder(e, folder._id)}
                    onDragLeave={() => setDragOverFolderId(null)}
                    onDrop={(e) => handleDropOnFolder(e, folder)}
                    className={`group p-4 rounded-2xl surface-card cursor-pointer transition hover:-translate-y-0.5 flex items-center justify-between gap-3 ${
                      isDragOver ? 'ring-2 ring-[var(--accent)] bg-[var(--accent-soft)]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: fc.soft, color: fc.hex }}
                      >
                        <Folder className="w-5 h-5" style={{ fill: `${fc.hex}30` }} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{folder.name}</p>
                        <p className="text-[11px] font-mono-tech text-[var(--text-muted)]">
                          {folder.itemCount || 0} items
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {Object.entries(groups).map(([cat, items]) => {
          const meta = CATEGORY_META[cat] || CATEGORY_META.other;
          const totalBytes = items.reduce((s, f) => s + (f.size || 0), 0);
          const CatIcon = getCategoryIcon(cat);
          return (
            <section key={cat} className="space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-white"
                    style={{ backgroundColor: meta.color }}
                  >
                    <CatIcon className="w-3.5 h-3.5" />
                  </span>
                  <h3 className="text-sm font-bold">{meta.label}</h3>
                  <span className="text-xs font-mono-tech text-[var(--text-muted)]">
                    {items.length} file{items.length === 1 ? '' : 's'}
                  </span>
                </div>
                <span className="text-xs font-mono-tech font-semibold" style={{ color: meta.color }}>
                  {formatBytes(totalBytes)}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {items.map((file) => (
                  <FileGridCard
                    key={file._id}
                    file={file}
                    isTrash={isTrash}
                    isShared={isShared}
                    onDragStart={handleDragStartFile}
                    onPreview={onPreviewFile}
                    onShare={onShareFile}
                    onRename={() => onRenameItem(file, 'file')}
                    onMove={() => onMoveItem(file, 'file')}
                    onToggleStar={() => onToggleStar(file, 'file')}
                    onDelete={() => onDeleteItem(file, 'file')}
                    onRestore={() => onRestoreItem(file, 'file')}
                    onPurge={() => onPurgeItem(file, 'file')}
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    );
  }

  // List / Ledger View
  if (viewMode === 'list') {
    return (
      <div className="space-y-4">
        {isTrash && (
          <TrashBanner onEmptyTrash={onEmptyTrash} count={folders.length + files.length} />
        )}
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] font-mono-tech uppercase tracking-wider text-[var(--text-muted)] bg-[var(--bg-subtle)]/50">
                  <th className="py-3 px-4 font-semibold">Name</th>
                  <th className="py-3 px-3 font-semibold hidden md:table-cell">Type</th>
                  <th className="py-3 px-3 font-semibold">Size</th>
                  <th className="py-3 px-3 font-semibold hidden sm:table-cell">Updated</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                {folders.map((folder) => {
                  const fc = FOLDER_COLORS[folder.color] || FOLDER_COLORS.terracotta;
                  const isDragOver = dragOverFolderId === folder._id;
                  return (
                    <tr
                      key={folder._id}
                      onDragOver={(e) => !isTrash && handleDragOverFolder(e, folder._id)}
                      onDragLeave={() => setDragOverFolderId(null)}
                      onDrop={(e) => !isTrash && handleDropOnFolder(e, folder)}
                      className={`group hover:bg-[var(--bg-subtle)]/60 transition ${
                        isDragOver ? 'bg-[var(--accent-soft)]' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <button
                          onClick={() => !isTrash && onOpenFolder(folder._id)}
                          className="flex items-center gap-3 text-left min-w-0"
                        >
                          <div
                            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                            style={{ backgroundColor: fc.soft, color: fc.hex }}
                          >
                            <Folder className="w-4 h-4" style={{ fill: `${fc.hex}30` }} />
                          </div>
                          <span className="font-semibold truncate max-w-[240px] sm:max-w-xs">
                            {folder.name}
                          </span>
                        </button>
                      </td>
                      <td className="py-3 px-3 hidden md:table-cell text-xs font-mono-tech text-[var(--text-muted)]">
                        Folder ({folder.itemCount || 0})
                      </td>
                      <td className="py-3 px-3 text-xs font-mono-tech text-[var(--text-muted)]">
                        {folder.totalSize ? formatBytes(folder.totalSize) : '—'}
                      </td>
                      <td className="py-3 px-3 hidden sm:table-cell text-xs text-[var(--text-muted)]">
                        {formatRelativeTime(folder.updatedAt)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          {isTrash ? (
                            <>
                              <button
                                onClick={() => onRestoreItem(folder, 'folder')}
                                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1"
                              >
                                <RotateCcw className="w-3.5 h-3.5" /> Restore
                              </button>
                              <button
                                onClick={() => onPurgeItem(folder, 'folder')}
                                className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                                title="Delete permanently"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={() => onToggleStar(folder, 'folder')}
                                className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)]"
                                title="Star"
                              >
                                <Star
                                  className={`w-3.5 h-3.5 ${
                                    folder.isStarred ? 'fill-amber-400 text-amber-400' : 'text-[var(--text-muted)]'
                                  }`}
                                />
                              </button>
                              <button
                                onClick={() => onRenameItem(folder, 'folder')}
                                className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)]"
                                title="Rename"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => onMoveItem(folder, 'folder')}
                                className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)]"
                                title="Move"
                              >
                                <FolderInput className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => onDeleteItem(folder, 'folder')}
                                className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                                title="Move to Trash"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {files.map((file) => {
                  const Icon = getCategoryIcon(file.category);
                  const meta = CATEGORY_META[file.category] || CATEGORY_META.other;
                  return (
                    <tr
                      key={file._id}
                      draggable={!isTrash && !isShared}
                      onDragStart={(e) => handleDragStartFile(e, file)}
                      className="group hover:bg-[var(--bg-subtle)]/60 transition"
                    >
                      <td className="py-3 px-4">
                        <button
                          onClick={() => !isTrash && onPreviewFile(file)}
                          className="flex items-center gap-3 text-left min-w-0"
                        >
                          <div
                            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-white"
                            style={{ backgroundColor: meta.color }}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold truncate max-w-[220px] sm:max-w-xs">{file.name}</p>
                            {isShared && file.owner && (
                              <p className="text-[11px] text-[var(--text-muted)]">
                                Shared by {file.owner.name}
                              </p>
                            )}
                          </div>
                        </button>
                      </td>
                      <td className="py-3 px-3 hidden md:table-cell">
                        <span className="px-2 py-0.5 rounded text-[11px] font-mono-tech uppercase bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                          {file.extension || meta.short}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs font-mono-tech text-[var(--text-muted)]">
                        {formatBytes(file.size)}
                      </td>
                      <td className="py-3 px-3 hidden sm:table-cell text-xs text-[var(--text-muted)]">
                        {formatRelativeTime(file.updatedAt)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          {isTrash ? (
                            <>
                              <button
                                onClick={() => onRestoreItem(file, 'file')}
                                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1"
                              >
                                <RotateCcw className="w-3.5 h-3.5" /> Restore
                              </button>
                              <button
                                onClick={() => onPurgeItem(file, 'file')}
                                className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                                title="Delete permanently"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={() => onPreviewFile(file)}
                                className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)]"
                                title="Preview"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <a
                                href={getFileDownloadUrl(file._id)}
                                className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)]"
                                title="Download"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </a>
                              {!isShared && (
                                <>
                                  <button
                                    onClick={() => onShareFile(file)}
                                    className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)]"
                                    title="Share"
                                  >
                                    <Share2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => onRenameItem(file, 'file')}
                                    className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)]"
                                    title="Rename"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => onMoveItem(file, 'file')}
                                    className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)]"
                                    title="Move"
                                  >
                                    <FolderInput className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => onDeleteItem(file, 'file')}
                                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                                    title="Move to Trash"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Default Grid View
  return (
    <div className="space-y-7">
      {isTrash && (
        <TrashBanner onEmptyTrash={onEmptyTrash} count={folders.length + files.length} />
      )}

      {folders.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs font-mono-tech uppercase tracking-wider text-[var(--text-muted)]">
            Folders ({folders.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {folders.map((folder) => {
              const fc = FOLDER_COLORS[folder.color] || FOLDER_COLORS.terracotta;
              const isDragOver = dragOverFolderId === folder._id;
              return (
                <div
                  key={folder._id}
                  onDragOver={(e) => !isTrash && handleDragOverFolder(e, folder._id)}
                  onDragLeave={() => setDragOverFolderId(null)}
                  onDrop={(e) => !isTrash && handleDropOnFolder(e, folder)}
                  className={`group p-4 rounded-2xl surface-card transition hover:-translate-y-0.5 flex flex-col justify-between gap-3 ${
                    isDragOver ? 'ring-2 ring-[var(--accent)] bg-[var(--accent-soft)]' : ''
                  }`}
                >
                  <div
                    onClick={() => !isTrash && onOpenFolder(folder._id)}
                    className={`flex items-start justify-between gap-2 ${isTrash ? '' : 'cursor-pointer'}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: fc.soft, color: fc.hex }}
                      >
                        <Folder className="w-5 h-5" style={{ fill: `${fc.hex}35` }} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate" title={folder.name}>
                          {folder.name}
                        </p>
                        <p className="text-[11px] font-mono-tech text-[var(--text-muted)] mt-0.5">
                          {folder.itemCount || 0} item{folder.itemCount === 1 ? '' : 's'}
                          {folder.totalSize ? ` • ${formatBytes(folder.totalSize)}` : ''}
                        </p>
                      </div>
                    </div>

                    {!isTrash && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleStar(folder, 'folder');
                        }}
                        className="p-1 rounded-md opacity-70 hover:opacity-100"
                        title="Star folder"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            folder.isStarred ? 'fill-amber-400 text-amber-400' : 'text-[var(--text-muted)]'
                          }`}
                        />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-xs">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {formatRelativeTime(folder.updatedAt)}
                    </span>
                    <div className="flex items-center gap-0.5">
                      {isTrash ? (
                        <>
                          <button
                            onClick={() => onRestoreItem(folder, 'folder')}
                            className="px-2 py-1 rounded-md text-[11px] font-semibold bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" /> Restore
                          </button>
                          <button
                            onClick={() => onPurgeItem(folder, 'folder')}
                            className="p-1.5 rounded-md text-red-500 hover:bg-red-500/10"
                            title="Delete permanently"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => onRenameItem(folder, 'folder')}
                            className="p-1.5 rounded-md hover:bg-[var(--bg-subtle)]"
                            title="Rename folder"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onMoveItem(folder, 'folder')}
                            className="p-1.5 rounded-md hover:bg-[var(--bg-subtle)]"
                            title="Move folder"
                          >
                            <FolderInput className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onDeleteItem(folder, 'folder')}
                            className="p-1.5 rounded-md text-red-500 hover:bg-red-500/10"
                            title="Move to Trash"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {files.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-mono-tech uppercase tracking-wider text-[var(--text-muted)]">
              Files ({files.length})
            </h3>
            {!isTrash && !isShared && folders.length > 0 && (
              <span className="text-[11px] text-[var(--text-muted)] hidden sm:inline">
                Tip: Drag any file card onto a folder to move it
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {files.map((file) => (
              <FileGridCard
                key={file._id}
                file={file}
                isTrash={isTrash}
                isShared={isShared}
                onDragStart={handleDragStartFile}
                onPreview={onPreviewFile}
                onShare={onShareFile}
                onRename={() => onRenameItem(file, 'file')}
                onMove={() => onMoveItem(file, 'file')}
                onToggleStar={() => onToggleStar(file, 'file')}
                onDelete={() => onDeleteItem(file, 'file')}
                onRestore={() => onRestoreItem(file, 'file')}
                onPurge={() => onPurgeItem(file, 'file')}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function TrashBanner({ onEmptyTrash, count }) {
  return (
    <div className="p-4 rounded-2xl surface-subtle flex flex-wrap items-center justify-between gap-3">
      <div className="text-xs sm:text-sm">
        <span className="font-semibold">Recycle Bin</span>
        <span className="text-[var(--text-muted)] ml-2">
          Items here still count toward your storage quota until permanently deleted.
        </span>
      </div>
      {count > 0 && (
        <button
          onClick={onEmptyTrash}
          className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 text-white inline-flex items-center gap-1.5 transition"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Empty Trash
        </button>
      )}
    </div>
  );
}

function FileGridCard({
  file,
  isTrash,
  isShared,
  onDragStart,
  onPreview,
  onShare,
  onRename,
  onMove,
  onToggleStar,
  onDelete,
  onRestore,
  onPurge,
}) {
  const Icon = getCategoryIcon(file.category);
  const meta = CATEGORY_META[file.category] || CATEGORY_META.other;
  const isImage = file.category === 'image' || file.mimeType?.startsWith('image/');

  return (
    <div
      draggable={!isTrash && !isShared}
      onDragStart={(e) => onDragStart(e, file)}
      className="group rounded-2xl surface-card overflow-hidden flex flex-col transition hover:-translate-y-0.5"
    >
      {/* Visual thumbnail / preview header */}
      <div
        onClick={() => !isTrash && onPreview(file)}
        className={`h-36 relative overflow-hidden flex items-center justify-center bg-[var(--bg-subtle)] ${
          isTrash ? '' : 'cursor-pointer'
        }`}
      >
        {isImage && !isTrash ? (
          <img
            src={getFileContentUrl(file._id)}
            alt={file.name}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-sm"
              style={{ backgroundColor: meta.color }}
            >
              <Icon className="w-6 h-6" />
            </div>
            <span className="text-[11px] font-mono-tech uppercase tracking-wider text-[var(--text-muted)]">
              .{file.extension || meta.short}
            </span>
          </div>
        )}

        {/* Top badges */}
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
          {file.activeLinkCount > 0 && (
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/65 text-white backdrop-blur-sm inline-flex items-center gap-1"
              title="Has active public share link"
            >
              <Link2 className="w-2.5 h-2.5" /> Public
            </span>
          )}
          {file.sharedWith?.length > 0 && (
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--indigo)] text-white inline-flex items-center gap-1"
              title={`Shared with ${file.sharedWith.length} user(s)`}
            >
              <Users className="w-2.5 h-2.5" /> {file.sharedWith.length}
            </span>
          )}
        </div>

        {!isTrash && !isShared && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleStar();
            }}
            className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-[var(--bg-surface)]/85 backdrop-blur-sm hover:bg-[var(--bg-surface)] transition shadow-sm"
            title="Star file"
          >
            <Star
              className={`w-3.5 h-3.5 ${
                file.isStarred ? 'fill-amber-400 text-amber-400' : 'text-[var(--text-secondary)]'
              }`}
            />
          </button>
        )}
      </div>

      {/* File details & action bar */}
      <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
        <div className="min-w-0">
          <p
            onClick={() => !isTrash && onPreview(file)}
            className={`text-sm font-semibold truncate ${isTrash ? '' : 'cursor-pointer hover:text-[var(--accent)]'}`}
            title={file.name}
          >
            {file.name}
          </p>
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] mt-1">
            <span className="font-mono-tech">{formatBytes(file.size)}</span>
            <span>{formatRelativeTime(file.updatedAt)}</span>
          </div>
          {isShared && file.owner && (
            <p className="text-[11px] text-[var(--indigo)] font-medium mt-1 truncate">
              From {file.owner.name}
            </p>
          )}
          {file.tags?.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {file.tags.slice(0, 3).map((t) => (
                <span
                  key={t}
                  className="px-1.5 py-0.5 rounded text-[10px] font-mono-tech bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                >
                  #{t}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
          {isTrash ? (
            <div className="flex items-center justify-between w-full gap-2">
              <button
                onClick={onRestore}
                className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] inline-flex items-center justify-center gap-1 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Restore
              </button>
              <button
                onClick={onPurge}
                className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 transition"
                title="Delete permanently"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-0.5">
                <button
                  onClick={() => onPreview(file)}
                  className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] transition"
                  title="Preview"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
                <a
                  href={getFileDownloadUrl(file._id)}
                  className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] transition"
                  title="Download"
                >
                  <Download className="w-3.5 h-3.5" />
                </a>
                {!isShared && (
                  <button
                    onClick={() => onShare(file)}
                    className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] transition"
                    title="Share & QR Link"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {!isShared && (
                <div className="flex items-center gap-0.5">
                  <button
                    onClick={onRename}
                    className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] transition"
                    title="Rename"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={onMove}
                    className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] transition"
                    title="Move"
                  >
                    <FolderInput className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={onDelete}
                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 transition"
                    title="Move to Trash"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
