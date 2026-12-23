import React, { useEffect, useMemo, useState } from 'react';
import { Folder, HardDrive, X, ChevronRight, MoveRight } from 'lucide-react';
import { api, FOLDER_COLORS } from '../lib/api';
import { useToast } from '../context/ToastContext';

export function MoveModal({ item, itemType, onClose, onMoved }) {
  const { toast } = useToast();
  const [folders, setFolders] = useState([]);
  const [selectedFolderId, setSelectedFolderId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!item) return;
    setSelectedFolderId(itemType === 'file' ? item.folder || null : item.parent || null);
    api
      .get('/folders/tree')
      .then(({ data }) => setFolders(data.folders || []))
      .catch(() => toast('Failed to load folder hierarchy', 'error'))
      .finally(() => setLoading(false));
  }, [item, itemType]);

  // Exclude self and descendants when moving a folder
  const excludedIds = useMemo(() => {
    if (itemType !== 'folder' || !item) return new Set();
    const excluded = new Set([item._id]);
    let added = true;
    while (added) {
      added = false;
      for (const f of folders) {
        if (f.parent && excluded.has(f.parent) && !excluded.has(f._id)) {
          excluded.add(f._id);
          added = true;
        }
      }
    }
    return excluded;
  }, [folders, item, itemType]);

  const treeRows = useMemo(() => {
    const byParent = new Map();
    for (const f of folders) {
      const key = f.parent || 'root';
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key).push(f);
    }

    const result = [];
    const walk = (parentKey, depth) => {
      const kids = byParent.get(parentKey) || [];
      for (const k of kids) {
        result.push({ folder: k, depth });
        walk(k._id, depth + 1);
      }
    };
    walk('root', 0);
    return result;
  }, [folders]);

  if (!item) return null;

  const handleConfirm = async () => {
    setSaving(true);
    try {
      if (itemType === 'file') {
        await api.patch(`/files/${item._id}`, { folder: selectedFolderId });
      } else {
        await api.patch(`/folders/${item._id}`, { parent: selectedFolderId });
      }
      toast(`Moved "${item.name}" successfully`);
      onMoved?.();
      onClose();
    } catch (err) {
      toast(err.response?.data?.message || 'Move failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl surface-card overflow-hidden animate-modal-in"
        style={{ boxShadow: 'var(--shadow-modal)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="min-w-0">
            <h3 className="font-bold text-sm">Move {itemType === 'folder' ? 'Folder' : 'File'}</h3>
            <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">{item.name}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 max-h-80 overflow-y-auto space-y-1">
          {loading ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">Loading folders...</div>
          ) : (
            <>
              <button
                onClick={() => setSelectedFolderId(null)}
                className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-sm font-medium transition ${
                  selectedFolderId === null
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                    : 'hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <HardDrive className="w-4 h-4" />
                My Vault (Root)
              </button>

              {treeRows.map(({ folder, depth }) => {
                const disabled = excludedIds.has(folder._id);
                const selected = selectedFolderId === folder._id;
                const colorHex = FOLDER_COLORS[folder.color]?.hex || '#D95D39';
                return (
                  <button
                    key={folder._id}
                    disabled={disabled}
                    onClick={() => setSelectedFolderId(folder._id)}
                    style={{ paddingLeft: `${12 + (depth + 1) * 18}px` }}
                    className={`w-full pr-3 py-2 rounded-xl flex items-center gap-2 text-sm transition text-left ${
                      disabled
                        ? 'opacity-35 cursor-not-allowed'
                        : selected
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                        : 'hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <ChevronRight className="w-3 h-3 opacity-40 shrink-0" />
                    <Folder className="w-4 h-4 shrink-0" style={{ color: colorHex, fill: `${colorHex}26` }} />
                    <span className="truncate">{folder.name}</span>
                  </button>
                );
              })}
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] flex justify-end gap-2 bg-[var(--bg-subtle)]/50">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold hover:bg-[var(--bg-hover)] transition"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={saving}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 transition disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <MoveRight className="w-3.5 h-3.5" />
            {saving ? 'Moving...' : 'Move Here'}
          </button>
        </div>
      </div>
    </div>
  );
}
