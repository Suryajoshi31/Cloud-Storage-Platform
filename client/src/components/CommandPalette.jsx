import React, { useEffect, useState } from 'react';
import {
  Search,
  Upload,
  FolderPlus,
  HardDrive,
  Smartphone,
  Shield,
  Moon,
  Sun,
  FileText,
  Folder,
  X,
} from 'lucide-react';
import { api, formatBytes } from '../lib/api';

export function CommandPalette({
  open,
  onClose,
  isAdmin,
  theme,
  onToggleTheme,
  onTriggerUpload,
  onNewFolder,
  onNavigateView,
  onOpenFolder,
  onPreviewFile,
  onOpenAdmin,
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState({ files: [], folders: [] });
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setResults({ files: [], folders: [] });
      return;
    }
    const timer = setTimeout(async () => {
      if (!query.trim()) {
        setResults({ files: [], folders: [] });
        return;
      }
      setSearching(true);
      try {
        const { data } = await api.get('/files', { params: { search: query.trim() } });
        setResults({
          folders: (data.folders || []).slice(0, 5),
          files: (data.files || []).slice(0, 8),
        });
      } catch {
        setResults({ files: [], folders: [] });
      } finally {
        setSearching(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query, open]);

  if (!open) return null;

  const quickActions = [
    { label: 'Upload Files from Device', icon: Upload, action: onTriggerUpload },
    { label: 'Create New Folder', icon: FolderPlus, action: onNewFolder },
    { label: 'Open Storage Lens Analytics', icon: HardDrive, action: () => onNavigateView('analytics') },
    { label: 'View Multi-Device Sessions & Activity', icon: Smartphone, action: () => onNavigateView('devices') },
    {
      label: theme === 'dark' ? 'Switch to Alabaster Light Theme' : 'Switch to Obsidian Dark Theme',
      icon: theme === 'dark' ? Sun : Moon,
      action: onToggleTheme,
    },
    ...(isAdmin ? [{ label: 'Open Administrator Control Center', icon: Shield, action: onOpenAdmin }] : []),
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-black/55 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl surface-card overflow-hidden animate-modal-in"
        style={{ boxShadow: 'var(--shadow-modal)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center gap-3">
          <Search className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search files, folders, tags, or run a quick command..."
            className="flex-1 bg-transparent text-sm focus:outline-none"
          />
          <button onClick={onClose} className="p-1 rounded-md hover:bg-[var(--bg-subtle)]">
            <X className="w-4 h-4 text-[var(--text-muted)]" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2.5 space-y-3">
          {query.trim() ? (
            searching ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">Searching vault...</p>
            ) : results.folders.length === 0 && results.files.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                No matching files or folders for "{query}"
              </p>
            ) : (
              <>
                {results.folders.length > 0 && (
                  <div>
                    <div className="px-2.5 py-1 text-[10px] font-mono-tech uppercase tracking-wider text-[var(--text-muted)]">
                      Folders
                    </div>
                    {results.folders.map((folder) => (
                      <button
                        key={folder._id}
                        onClick={() => {
                          onOpenFolder(folder._id);
                          onClose();
                        }}
                        className="w-full px-3 py-2 rounded-xl flex items-center gap-3 text-sm hover:bg-[var(--bg-subtle)] transition text-left"
                      >
                        <Folder className="w-4 h-4 text-[var(--accent)] shrink-0" />
                        <span className="truncate font-medium">{folder.name}</span>
                      </button>
                    ))}
                  </div>
                )}
                {results.files.length > 0 && (
                  <div>
                    <div className="px-2.5 py-1 text-[10px] font-mono-tech uppercase tracking-wider text-[var(--text-muted)]">
                      Files
                    </div>
                    {results.files.map((file) => (
                      <button
                        key={file._id}
                        onClick={() => {
                          onPreviewFile(file);
                          onClose();
                        }}
                        className="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-sm hover:bg-[var(--bg-subtle)] transition text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <FileText className="w-4 h-4 text-[var(--indigo)] shrink-0" />
                          <span className="truncate font-medium">{file.name}</span>
                        </div>
                        <span className="text-xs font-mono-tech text-[var(--text-muted)] shrink-0">
                          {formatBytes(file.size)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )
          ) : (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-mono-tech uppercase tracking-wider text-[var(--text-muted)]">
                Quick Commands
              </div>
              {quickActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.label}
                    onClick={() => {
                      onClose();
                      act.action();
                    }}
                    className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-sm hover:bg-[var(--bg-subtle)] transition text-left"
                  >
                    <Icon className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <span className="font-medium">{act.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-4 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 flex items-center justify-between text-[11px] font-mono-tech text-[var(--text-muted)]">
          <span>Press ESC to close</span>
          <span>StrataVault Spotlight</span>
        </div>
      </div>
    </div>
  );
}
