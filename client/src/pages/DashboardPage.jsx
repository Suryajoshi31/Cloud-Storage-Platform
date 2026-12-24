import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  HardDrive,
  Users,
  Star,
  Clock,
  Trash2,
  PieChart,
  Smartphone,
  Shield,
  Upload,
  FolderPlus,
  Search,
  LayoutGrid,
  List,
  Layers,
  Moon,
  Sun,
  LogOut,
  ChevronRight,
  Menu,
  X,
  Cloud,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { api, FOLDER_COLORS, formatBytes } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Logo } from '../components/Logo';
import { FileWorkspace } from '../components/FileWorkspace';
import { StorageLensView } from '../components/StorageLensView';
import { DevicesActivityView } from '../components/DevicesActivityView';
import { PreviewModal } from '../components/PreviewModal';
import { ShareModal } from '../components/ShareModal';
import { MoveModal } from '../components/MoveModal';
import { CommandPalette } from '../components/CommandPalette';

const NAV_ITEMS = [
  { id: 'vault', label: 'My Vault', icon: HardDrive },
  { id: 'shared', label: 'Shared With Me', icon: Users },
  { id: 'starred', label: 'Starred', icon: Star },
  { id: 'recent', label: 'Recent', icon: Clock },
  { id: 'analytics', label: 'Storage Lens', icon: PieChart },
  { id: 'devices', label: 'Devices & Pulse', icon: Smartphone },
  { id: 'trash', label: 'Recycle Bin', icon: Trash2 },
];

const CATEGORY_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'image', label: 'Images' },
  { id: 'document', label: 'Docs' },
  { id: 'video', label: 'Videos' },
  { id: 'audio', label: 'Audio' },
  { id: 'code', label: 'Code' },
  { id: 'archive', label: 'Archives' },
];

export function DashboardPage() {
  const { user, theme, toggleTheme, logout, updateStorageUsage } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [view, setView] = useState('vault');
  const [folderId, setFolderId] = useState(null);
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list' | 'cluster'
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('updatedAt');

  const [folders, setFolders] = useState([]);
  const [files, setFiles] = useState([]);
  const [breadcrumbs, setBreadcrumbs] = useState([]);
  const [storageInfo, setStorageInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [isDraggingOSFile, setIsDraggingOSFile] = useState(false);

  // Modals
  const [previewFile, setPreviewFile] = useState(null);
  const [shareFile, setShareFile] = useState(null);
  const [moveState, setMoveState] = useState(null); // { item, itemType }
  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState('terracotta');
  const [renameState, setRenameState] = useState(null); // { item, itemType, value }

  // Upload Queue
  const [uploads, setUploads] = useState([]);
  const fileInputRef = useRef(null);
  const dragDepthRef = useRef(0);

  const fetchWorkspace = useCallback(async () => {
    if (view === 'analytics' || view === 'devices') return;
    setLoading(true);
    try {
      const { data } = await api.get('/files', {
        params: {
          view,
          folderId: view === 'vault' && folderId ? folderId : '',
          search: search.trim(),
          category: category !== 'all' ? category : '',
          sort,
        },
      });
      setFolders(data.folders || []);
      setFiles(data.files || []);
      setBreadcrumbs(data.breadcrumbs || []);
      if (data.storage) {
        setStorageInfo(data.storage);
        updateStorageUsage(data.storage.usedBytes, data.storage.quotaBytes);
      }
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load vault contents', 'error');
    } finally {
      setLoading(false);
    }
  }, [view, folderId, search, category, sort, toast, updateStorageUsage]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchWorkspace();
    }, search ? 200 : 0);
    return () => clearTimeout(timer);
  }, [fetchWorkspace, search]);

  // Global Ctrl+K / Cmd+K Command Palette listener
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Upload Handler with real-time progress queue
  const handleUploadFiles = async (fileList) => {
    const list = Array.from(fileList || []);
    if (list.length === 0) return;

    const batchId = Date.now();
    const queueEntries = list.map((f, idx) => ({
      id: `${batchId}-${idx}`,
      name: f.name,
      size: f.size,
      progress: 0,
      status: 'uploading',
    }));
    setUploads((prev) => [...queueEntries, ...prev].slice(0, 10));

    const formData = new FormData();
    if (view === 'vault' && folderId) {
      formData.append('folderId', folderId);
    }
    list.forEach((f) => formData.append('files', f));

    try {
      const { data } = await api.post('/files/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          const pct = evt.total ? Math.round((evt.loaded * 100) / evt.total) : 50;
          setUploads((prev) =>
            prev.map((u) =>
              queueEntries.some((q) => q.id === u.id) ? { ...u, progress: pct } : u
            )
          );
        },
      });

      setUploads((prev) =>
        prev.map((u) =>
          queueEntries.some((q) => q.id === u.id) ? { ...u, progress: 100, status: 'done' } : u
        )
      );
      if (data.storageUsedBytes !== undefined) {
        updateStorageUsage(data.storageUsedBytes, data.storageQuotaBytes);
      }
      toast(`Uploaded ${list.length} file${list.length > 1 ? 's' : ''} successfully`);
      if (view !== 'vault') {
        setView('vault');
        setFolderId(null);
      } else {
        fetchWorkspace();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Upload failed';
      setUploads((prev) =>
        prev.map((u) =>
          queueEntries.some((q) => q.id === u.id) ? { ...u, status: 'error', error: msg } : u
        )
      );
      toast(msg, 'error');
    }
  };

  // Window drag-and-drop for OS files
  const handleWindowDragEnter = (e) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      dragDepthRef.current += 1;
      setIsDraggingOSFile(true);
    }
  };
  const handleWindowDragLeave = (e) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setIsDraggingOSFile(false);
    }
  };
  const handleWindowDragOver = (e) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
    }
  };
  const handleWindowDrop = (e) => {
    if (e.dataTransfer?.files?.length > 0) {
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDraggingOSFile(false);
      handleUploadFiles(e.dataTransfer.files);
    }
  };

  // Create Folder
  const handleCreateFolder = async (e) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    try {
      await api.post('/folders', {
        name: newFolderName.trim(),
        parent: view === 'vault' ? folderId : null,
        color: newFolderColor,
      });
      setCreateFolderOpen(false);
      setNewFolderName('');
      toast('Folder created');
      if (view !== 'vault') {
        setView('vault');
        setFolderId(null);
      } else {
        fetchWorkspace();
      }
    } catch (err) {
      toast(err.response?.data?.message || 'Could not create folder', 'error');
    }
  };

  // Rename Item
  const handleConfirmRename = async (e) => {
    e.preventDefault();
    if (!renameState || !renameState.value.trim()) return;
    try {
      const endpoint =
        renameState.itemType === 'folder'
          ? `/folders/${renameState.item._id}`
          : `/files/${renameState.item._id}`;
      await api.patch(endpoint, { name: renameState.value.trim() });
      toast('Renamed successfully');
      setRenameState(null);
      fetchWorkspace();
    } catch (err) {
      toast(err.response?.data?.message || 'Rename failed', 'error');
    }
  };

  // Drag & Drop File onto Folder or Breadcrumb
  const handleDropMoveFile = async (fileId, targetFolderId, fileName, folderName) => {
    try {
      await api.patch(`/files/${fileId}`, { folder: targetFolderId });
      toast(`Moved "${fileName}" to ${folderName}`);
      fetchWorkspace();
    } catch (err) {
      toast(err.response?.data?.message || 'Move failed', 'error');
    }
  };

  const handleToggleStar = async (item, itemType = 'file') => {
    try {
      const endpoint = itemType === 'folder' ? `/folders/${item._id}` : `/files/${item._id}`;
      await api.patch(endpoint, { isStarred: !item.isStarred });
      if (itemType === 'folder') {
        setFolders((prev) => prev.map((f) => (f._id === item._id ? { ...f, isStarred: !f.isStarred } : f)));
      } else {
        setFiles((prev) => prev.map((f) => (f._id === item._id ? { ...f, isStarred: !f.isStarred } : f)));
        if (previewFile?._id === item._id) {
          setPreviewFile((p) => (p ? { ...p, isStarred: !p.isStarred } : p));
        }
      }
    } catch {
      toast('Failed to update star', 'error');
    }
  };

  const handleDeleteItem = async (item, itemType) => {
    try {
      const endpoint = itemType === 'folder' ? `/folders/${item._id}` : `/files/${item._id}`;
      await api.delete(endpoint);
      toast(`Moved "${item.name}" to Recycle Bin`);
      fetchWorkspace();
    } catch {
      toast('Delete failed', 'error');
    }
  };

  const handleRestoreItem = async (item, itemType) => {
    try {
      const endpoint = itemType === 'folder' ? `/folders/${item._id}/restore` : `/files/${item._id}/restore`;
      await api.post(endpoint);
      toast(`Restored "${item.name}"`);
      fetchWorkspace();
    } catch {
      toast('Restore failed', 'error');
    }
  };

  const handlePurgeItem = async (item, itemType) => {
    if (!window.confirm(`Permanently delete "${item.name}"? This cannot be undone.`)) return;
    try {
      const endpoint = itemType === 'folder' ? `/folders/${item._id}/permanent` : `/files/${item._id}/permanent`;
      const { data } = await api.delete(endpoint);
      if (data.storageUsedBytes !== undefined) updateStorageUsage(data.storageUsedBytes);
      toast(`Permanently deleted "${item.name}"`);
      fetchWorkspace();
    } catch {
      toast('Permanent delete failed', 'error');
    }
  };

  const handleEmptyTrash = async () => {
    if (!window.confirm('Permanently empty Recycle Bin and reclaim all trashed storage?')) return;
    try {
      const { data } = await api.delete('/files/trash/empty');
      if (data.storageUsedBytes !== undefined) updateStorageUsage(data.storageUsedBytes);
      toast(`Trash emptied (${formatBytes(data.reclaimedBytes || 0)} reclaimed)`);
      fetchWorkspace();
    } catch {
      toast('Failed to empty trash', 'error');
    }
  };

  const usedBytes = user?.storageUsedBytes || 0;
  const quotaBytes = user?.storageQuotaBytes || 1073741824;
  const usagePct = Math.min(100, (usedBytes / quotaBytes) * 100);

  return (
    <div
      className="min-h-screen w-full max-w-full overflow-x-hidden flex bg-[var(--bg-canvas)] text-[var(--text-ink)] relative"
      onDragEnter={handleWindowDragEnter}
      onDragLeave={handleWindowDragLeave}
      onDragOver={handleWindowDragOver}
      onDrop={handleWindowDrop}
    >
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          handleUploadFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Full-screen OS Drag-and-Drop Overlay */}
      {isDraggingOSFile && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-center justify-center p-6 pointer-events-none">
          <div className="max-w-lg w-full p-10 rounded-3xl border-2 border-dashed border-[var(--accent)] bg-[var(--bg-surface)] text-center space-y-3 animate-modal-in">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
              <Upload className="w-8 h-8" />
            </div>
            <h3 className="font-serif-display text-3xl">Drop files to upload</h3>
            <p className="text-sm text-[var(--text-muted)]">
              Files will be securely SHA-256 verified and stored in{' '}
              {breadcrumbs.length > 0 ? `"${breadcrumbs[breadcrumbs.length - 1].name}"` : 'My Vault'}.
            </p>
          </div>
        </div>
      )}

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-68 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col justify-between transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 space-y-5 overflow-y-auto">
          <div className="flex items-center justify-between">
            <button
              onClick={() => {
                setView('vault');
                setFolderId(null);
                setSidebarOpen(false);
              }}
              className="text-left"
            >
              <Logo size={32} subtitle={user?.role === 'admin' ? 'Admin Edition' : 'Personal Vault'} />
            </button>
            <button
              onClick={() => setSidebarOpen(false)}
              className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] lg:hidden"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Primary Actions */}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="py-2.5 px-3 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-1.5 transition shadow-sm cursor-pointer"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Upload className="w-3.5 h-3.5" />
              Upload
            </button>
            <button
              onClick={() => setCreateFolderOpen(true)}
              className="py-2.5 px-3 rounded-xl text-xs font-bold surface-subtle hover:bg-[var(--bg-hover)] flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Folder
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setView(item.id);
                    if (item.id !== 'vault') setFolderId(null);
                    setCategory('all');
                    setSidebarOpen(false);
                  }}
                  className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-bold'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-ink)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            {user?.role === 'admin' && (
              <Link
                to="/admin"
                className="w-full mt-3 px-3 py-2.5 rounded-xl flex items-center justify-between text-xs font-bold bg-[var(--text-ink)] text-[var(--bg-canvas)] hover:opacity-90 transition"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Shield className="w-4 h-4 text-[var(--accent)]" />
                  Admin Console
                </span>
                <ChevronRight className="w-3.5 h-3.5 opacity-70" />
              </Link>
            )}
          </nav>
        </div>

        {/* Bottom Storage Gauge + User Card */}
        <div className="p-4 border-t border-[var(--border-subtle)] space-y-3.5 bg-[var(--bg-subtle)]/35">
          <button
            onClick={() => {
              setView('analytics');
              setSidebarOpen(false);
            }}
            className="w-full text-left p-3 rounded-xl surface-card hover:border-[var(--accent)] transition space-y-2 cursor-pointer"
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-[var(--sage)]" />
                {storageInfo?.activeDriver === 's3' ? 'AWS S3 Cloud' : 'Cloud Storage'}
              </span>
              <span className="font-mono-tech font-bold">{usagePct.toFixed(0)}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${usagePct}%`,
                  backgroundColor: usagePct > 85 ? '#ef4444' : 'var(--accent)',
                }}
              />
            </div>
            <p className="text-[11px] font-mono-tech text-[var(--text-muted)]">
              {formatBytes(usedBytes)} of {formatBytes(quotaBytes)}
            </p>
          </button>

          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                style={{ backgroundColor: user?.avatarColor || '#D95D39' }}
              >
                {user?.name?.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{user?.name}</p>
                <p className="text-[10px] font-mono-tech uppercase text-[var(--text-muted)]">
                  {user?.role}
                </p>
              </div>
            </div>
            <button
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="p-2 rounded-lg text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 transition"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Bar */}
        <header className="sticky top-0 z-20 px-4 sm:px-7 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="p-2 rounded-xl surface-card lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search files, folders, #tags..."
                className="w-full pl-10 pr-16 py-2.5 rounded-xl text-xs sm:text-sm surface-card focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-mono-tech bg-[var(--bg-subtle)] text-[var(--text-muted)] absolute right-2.5 top-1/2 -translate-y-1/2 hover:text-[var(--text-ink)]"
                title="Open Spotlight Command Palette"
              >
                Ctrl K
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {view !== 'analytics' && view !== 'devices' && (
              <div className="hidden sm:flex items-center p-1 rounded-xl surface-card">
                {[
                  { id: 'grid', icon: LayoutGrid, label: 'Grid' },
                  { id: 'list', icon: List, label: 'Ledger' },
                  { id: 'cluster', icon: Layers, label: 'Smart Cluster' },
                ].map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setViewMode(m.id)}
                      title={m.label}
                      className={`p-1.5 rounded-lg transition cursor-pointer ${
                        viewMode === m.id
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  );
                })}
              </div>
            )}

            <button
              onClick={toggleTheme}
              className="p-2.5 rounded-xl surface-card hover:bg-[var(--bg-subtle)] transition cursor-pointer"
              title="Toggle light/dark theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 p-4 sm:p-7 max-w-[1480px] w-full mx-auto space-y-5">
          {view === 'analytics' ? (
            <StorageLensView
              onPreviewFile={setPreviewFile}
              onEmptyTrash={handleEmptyTrash}
              onRefreshVault={fetchWorkspace}
            />
          ) : view === 'devices' ? (
            <DevicesActivityView />
          ) : (
            <>
              {/* Breadcrumbs + Filter Bar */}
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3 w-full min-w-0">
                <div className="flex items-center flex-wrap gap-1.5 text-sm min-w-0">
                  {view === 'vault' ? (
                    <>
                      <button
                        onClick={() => setFolderId(null)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          try {
                            const p = JSON.parse(e.dataTransfer.getData('text/plain'));
                            if (p.type === 'file') handleDropMoveFile(p.id, null, p.name, 'My Vault');
                          } catch {}
                        }}
                        className={`font-serif-display text-2xl sm:text-3xl tracking-tight hover:text-[var(--accent)] transition ${
                          !folderId ? 'text-[var(--text-ink)]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        My Vault
                      </button>
                      {breadcrumbs.map((crumb) => (
                        <React.Fragment key={crumb._id}>
                          <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
                          <button
                            onClick={() => setFolderId(crumb._id)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              e.preventDefault();
                              try {
                                const p = JSON.parse(e.dataTransfer.getData('text/plain'));
                                if (p.type === 'file') handleDropMoveFile(p.id, crumb._id, p.name, crumb.name);
                              } catch {}
                            }}
                            className="font-serif-display text-2xl sm:text-3xl tracking-tight hover:text-[var(--accent)] transition"
                          >
                            {crumb.name}
                          </button>
                        </React.Fragment>
                      ))}
                    </>
                  ) : (
                    <h1 className="font-serif-display text-3xl tracking-tight capitalize">
                      {NAV_ITEMS.find((n) => n.id === view)?.label || view}
                    </h1>
                  )}
                </div>

                {view !== 'trash' && (
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                      {CATEGORY_FILTERS.map((cat) => (
                        <button
                          key={cat.id}
                          onClick={() => setCategory(cat.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                            category === cat.id
                              ? 'bg-[var(--text-ink)] text-[var(--bg-canvas)]'
                              : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>

                    <select
                      value={sort}
                      onChange={(e) => setSort(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-medium surface-card focus:outline-none"
                    >
                      <option value="updatedAt">Sort: Recent</option>
                      <option value="name">Sort: Name</option>
                      <option value="size">Sort: Size</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Core File Workspace */}
              <FileWorkspace
                view={view}
                viewMode={viewMode}
                folders={folders}
                files={files}
                loading={loading}
                onOpenFolder={(id) => {
                  setView('vault');
                  setFolderId(id);
                }}
                onPreviewFile={setPreviewFile}
                onShareFile={setShareFile}
                onRenameItem={(item, itemType) => setRenameState({ item, itemType, value: item.name })}
                onMoveItem={(item, itemType) => setMoveState({ item, itemType })}
                onDropMoveFile={handleDropMoveFile}
                onToggleStar={handleToggleStar}
                onDeleteItem={handleDeleteItem}
                onRestoreItem={handleRestoreItem}
                onPurgeItem={handlePurgeItem}
                onEmptyTrash={handleEmptyTrash}
                onTriggerUpload={() => fileInputRef.current?.click()}
                onNewFolder={() => setCreateFolderOpen(true)}
              />
            </>
          )}
        </main>
      </div>

      {/* Floating Upload Queue Drawer */}
      {uploads.length > 0 && (
        <div
          className="fixed bottom-4 left-4 right-4 sm:right-auto sm:bottom-5 sm:left-5 sm:w-80 z-40 rounded-2xl surface-card overflow-hidden animate-modal-in"
          style={{ boxShadow: 'var(--shadow-modal)' }}
        >
          <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex items-center justify-between text-xs font-bold">
            <span>Upload Transfers ({uploads.length})</span>
            <button onClick={() => setUploads([])} className="p-1 hover:bg-[var(--bg-hover)] rounded">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-[var(--border-subtle)]">
            {uploads.map((u) => (
              <div key={u.id} className="px-4 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium">{u.name}</span>
                  {u.status === 'uploading' && <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)] shrink-0" />}
                  {u.status === 'done' && <CheckCircle2 className="w-3.5 h-3.5 text-[var(--sage)] shrink-0" />}
                  {u.status === 'error' && <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />}
                </div>
                <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    className="h-full transition-all"
                    style={{
                      width: `${u.progress}%`,
                      backgroundColor: u.status === 'error' ? '#ef4444' : 'var(--accent)',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Folder Modal */}
      {createFolderOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setCreateFolderOpen(false)}
        >
          <form
            onSubmit={handleCreateFolder}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl surface-card p-6 space-y-4 animate-modal-in"
            style={{ boxShadow: 'var(--shadow-modal)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Create New Folder</h3>
              <button
                type="button"
                onClick={() => setCreateFolderOpen(false)}
                className="p-1 rounded-lg hover:bg-[var(--bg-subtle)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Folder Name</label>
              <input
                autoFocus
                required
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="e.g. Architecture Blueprints"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-2">Folder Color Tag</label>
              <div className="flex items-center gap-2.5">
                {Object.entries(FOLDER_COLORS).map(([key, c]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setNewFolderColor(key)}
                    className={`w-7 h-7 rounded-full transition cursor-pointer ${
                      newFolderColor === key ? 'ring-2 ring-offset-2 ring-[var(--text-ink)] scale-110' : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c.hex }}
                    title={c.label}
                  />
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateFolderOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold hover:bg-[var(--bg-subtle)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                Create Folder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Modal */}
      {renameState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setRenameState(null)}
        >
          <form
            onSubmit={handleConfirmRename}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl surface-card p-6 space-y-4 animate-modal-in"
            style={{ boxShadow: 'var(--shadow-modal)' }}
          >
            <h3 className="font-bold text-base">
              Rename {renameState.itemType === 'folder' ? 'Folder' : 'File'}
            </h3>
            <input
              autoFocus
              required
              value={renameState.value}
              onChange={(e) => setRenameState((prev) => ({ ...prev, value: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameState(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold hover:bg-[var(--bg-subtle)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Preview Modal */}
      {previewFile && (
        <PreviewModal
          file={previewFile}
          onClose={() => setPreviewFile(null)}
          onShare={(f) => {
            setPreviewFile(null);
            setShareFile(f);
          }}
          onToggleStar={(f) => handleToggleStar(f, 'file')}
          onTagsUpdated={(id, nextTags) => {
            setFiles((prev) => prev.map((f) => (f._id === id ? { ...f, tags: nextTags } : f)));
            setPreviewFile((p) => (p && p._id === id ? { ...p, tags: nextTags } : p));
          }}
        />
      )}

      {/* Share Studio Modal */}
      {shareFile && (
        <ShareModal
          file={shareFile}
          onClose={() => setShareFile(null)}
          onUpdated={fetchWorkspace}
        />
      )}

      {/* Move Modal */}
      {moveState && (
        <MoveModal
          item={moveState.item}
          itemType={moveState.itemType}
          onClose={() => setMoveState(null)}
          onMoved={fetchWorkspace}
        />
      )}

      {/* Spotlight Command Palette */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        isAdmin={user?.role === 'admin'}
        theme={theme}
        onToggleTheme={toggleTheme}
        onTriggerUpload={() => fileInputRef.current?.click()}
        onNewFolder={() => setCreateFolderOpen(true)}
        onNavigateView={(v) => setView(v)}
        onOpenFolder={(id) => {
          setView('vault');
          setFolderId(id);
        }}
        onPreviewFile={setPreviewFile}
        onOpenAdmin={() => navigate('/admin')}
      />
    </div>
  );
}
