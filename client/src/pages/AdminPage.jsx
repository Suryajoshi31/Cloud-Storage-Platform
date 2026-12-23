import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Users,
  HardDrive,
  FileText,
  Link2,
  Shield,
  Cloud,
  RefreshCw,
  Trash2,
  Ban,
  CheckCircle2,
  Activity,
  Search,
} from 'lucide-react';
import { api, formatBytes, formatRelativeTime } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Logo } from '../components/Logo';

const QUOTA_PRESETS_MB = [250, 500, 1024, 2048, 5120, 10240];

export function AdminPage() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();

  const [tab, setTab] = useState('users'); // 'users' | 'files' | 'activity'
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [files, setFiles] = useState([]);
  const [logs, setLogs] = useState([]);
  const [s3Health, setS3Health] = useState(null);
  const [checkingS3, setCheckingS3] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ovRes, uRes, fRes, aRes] = await Promise.all([
        api.get('/admin/overview'),
        api.get('/admin/users'),
        api.get('/admin/files'),
        api.get('/admin/activity'),
      ]);
      setOverview(ovRes.data);
      setUsers(uRes.data.users || []);
      setFiles(fRes.data.files || []);
      setLogs(aRes.data.logs || []);
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load admin console', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const testS3 = async () => {
    setCheckingS3(true);
    try {
      const { data } = await api.get('/admin/s3-health');
      setS3Health(data);
      toast(data.ok ? 'AWS S3 connection verified!' : 'Running on local fallback storage', data.ok ? 'success' : 'info');
    } catch {
      toast('Health check request failed', 'error');
    } finally {
      setCheckingS3(false);
    }
  };

  const handleUpdateUser = async (userId, patch) => {
    try {
      const { data } = await api.patch(`/admin/users/${userId}`, patch);
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, ...data.user } : u)));
      toast('User account updated');
      const ovRes = await api.get('/admin/overview');
      setOverview(ovRes.data);
    } catch (err) {
      toast(err.response?.data?.message || 'Update failed', 'error');
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Permanently delete user "${u.email}" and purge all their cloud files?`)) return;
    try {
      await api.delete(`/admin/users/${u.id}`);
      setUsers((prev) => prev.filter((item) => item.id !== u.id));
      toast(`Deleted ${u.email}`);
      loadAll();
    } catch (err) {
      toast(err.response?.data?.message || 'Delete failed', 'error');
    }
  };

  const handleAdminPurgeFile = async (f) => {
    if (!window.confirm(`Force-purge "${f.name}" from storage?`)) return;
    try {
      await api.delete(`/admin/files/${f._id}`);
      setFiles((prev) => prev.filter((item) => item._id !== f._id));
      toast('File permanently purged');
      loadAll();
    } catch {
      toast('Failed to purge file', 'error');
    }
  };

  const filteredUsers = users.filter(
    (u) =>
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)]">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 px-4 sm:px-8 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            to="/"
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1.5 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Vault
          </Link>
          <Logo size={28} subtitle="Administrator Console" />
        </div>

        <button
          onClick={loadAll}
          className="px-3.5 py-2 rounded-xl text-xs font-semibold surface-card hover:bg-[var(--bg-subtle)] inline-flex items-center gap-1.5 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Telemetry
        </button>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-8 space-y-6">
        {/* KPI Grid */}
        {overview && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              icon={Users}
              label="Total Accounts"
              value={overview.kpis.totalUsers}
              sub={`${overview.kpis.adminCount} admin(s) • ${overview.kpis.suspendedUsers} suspended`}
              color="#D95D39"
            />
            <KpiCard
              icon={HardDrive}
              label="Platform Storage Used"
              value={formatBytes(overview.kpis.totalUsedBytes)}
              sub={`of ${formatBytes(overview.kpis.totalQuotaBytes)} allocated`}
              color="#2F6F5E"
            />
            <KpiCard
              icon={FileText}
              label="Stored Objects"
              value={overview.kpis.totalFiles}
              sub={`across ${overview.kpis.totalFolders} folder(s)`}
              color="#4355B9"
            />
            <KpiCard
              icon={Link2}
              label="Active Share Links"
              value={overview.kpis.activeLinks}
              sub={`Region: ${overview.storageStatus?.region || 'ap-south-1'}`}
              color="#C4841D"
            />
          </div>
        )}

        {/* AWS S3 Storage Diagnostics Banner */}
        <div className="p-5 rounded-2xl surface-card flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm">AWS S3 Object Storage Engine</h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono-tech uppercase font-bold ${
                    overview?.storageStatus?.activeDriver === 's3'
                      ? 'bg-emerald-500/15 text-emerald-600'
                      : 'bg-amber-500/15 text-amber-600'
                  }`}
                >
                  {overview?.storageStatus?.activeDriver === 's3' ? 'AWS S3 Live' : 'Local Fallback Active'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {s3Health
                  ? s3Health.message
                  : `Configured region: ${overview?.storageStatus?.region || 'ap-south-1'}. Add AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, and AWS_S3_BUCKET to server/.env to stream directly to your S3 bucket.`}
              </p>
            </div>
          </div>
          <button
            onClick={testS3}
            disabled={checkingS3}
            className="px-4 py-2.5 rounded-xl text-xs font-bold text-white shrink-0 transition disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            {checkingS3 ? 'Checking S3...' : 'Test AWS S3 Health'}
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2">
            {[
              { id: 'users', label: `User Management (${users.length})`, icon: Shield },
              { id: 'files', label: `Storage Governance (${files.length})`, icon: HardDrive },
              { id: 'activity', label: `Global Audit Log (${logs.length})`, icon: Activity },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition ${
                    tab === t.id
                      ? 'bg-[var(--text-ink)] text-[var(--bg-canvas)]'
                      : 'surface-card hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {tab === 'users' && (
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter users..."
                className="w-full pl-9 pr-3 py-2 rounded-xl text-xs surface-card focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          )}
        </div>

        {/* Users Tab */}
        {tab === 'users' && (
          <div className="surface-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] font-mono-tech uppercase text-[var(--text-muted)] bg-[var(--bg-subtle)]/50">
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-3">Role</th>
                    <th className="py-3 px-3">Storage Usage & Quota</th>
                    <th className="py-3 px-3">Files</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Governance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredUsers.map((u) => {
                    const isSelf = u.id === currentUser?.id;
                    const quotaMb = Math.round(u.storageQuotaBytes / (1024 * 1024));
                    const pct = u.storageQuotaBytes > 0 ? Math.min(100, (u.storageUsedBytes / u.storageQuotaBytes) * 100) : 0;
                    return (
                      <tr key={u.id} className="hover:bg-[var(--bg-subtle)]/40 transition">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div
                              className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                              style={{ backgroundColor: u.avatarColor || '#D95D39' }}
                            >
                              {u.name?.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <p className="font-semibold text-sm flex items-center gap-1.5">
                                {u.name}
                                {isSelf && (
                                  <span className="text-[10px] font-mono-tech px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)]">
                                    YOU
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-[var(--text-muted)]">{u.email}</p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <select
                            disabled={isSelf}
                            value={u.role}
                            onChange={(e) => handleUpdateUser(u.id, { role: e.target.value })}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--bg-subtle)] border border-[var(--border-subtle)] disabled:opacity-50"
                          >
                            <option value="user">Normal User</option>
                            <option value="admin">Administrator</option>
                          </select>
                        </td>

                        <td className="py-3.5 px-3 min-w-[220px]">
                          <div className="flex items-center justify-between text-[11px] font-mono-tech mb-1">
                            <span>{formatBytes(u.storageUsedBytes)}</span>
                            <select
                              value={QUOTA_PRESETS_MB.includes(quotaMb) ? quotaMb : 'custom'}
                              onChange={(e) => {
                                const mb = Number(e.target.value);
                                if (!Number.isNaN(mb)) {
                                  handleUpdateUser(u.id, { storageQuotaBytes: mb * 1024 * 1024 });
                                }
                              }}
                              className="bg-transparent font-semibold text-[var(--accent)] focus:outline-none cursor-pointer"
                            >
                              {!QUOTA_PRESETS_MB.includes(quotaMb) && (
                                <option value="custom">{formatBytes(u.storageQuotaBytes)}</option>
                              )}
                              {QUOTA_PRESETS_MB.map((mb) => (
                                <option key={mb} value={mb}>
                                  {mb >= 1024 ? `${mb / 1024} GB` : `${mb} MB`}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: pct > 85 ? '#ef4444' : 'var(--sage)',
                              }}
                            />
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-xs font-mono-tech">{u.fileCount}</td>

                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                              u.status === 'active'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : 'bg-red-500/15 text-red-500'
                            }`}
                          >
                            {u.status === 'active' ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <Ban className="w-3 h-3" />
                            )}
                            {u.status}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          {!isSelf && (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() =>
                                  handleUpdateUser(u.id, {
                                    status: u.status === 'active' ? 'suspended' : 'active',
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)]"
                              >
                                {u.status === 'active' ? 'Suspend' : 'Activate'}
                              </button>
                              <button
                                onClick={() => handleDeleteUser(u)}
                                className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                                title="Delete user and files"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Global Files Governance Tab */}
        {tab === 'files' && (
          <div className="surface-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] font-mono-tech uppercase text-[var(--text-muted)] bg-[var(--bg-subtle)]/50">
                    <th className="py-3 px-4">File</th>
                    <th className="py-3 px-3">Owner</th>
                    <th className="py-3 px-3">Node</th>
                    <th className="py-3 px-3">Size</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {files.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-xs text-[var(--text-muted)]">
                        No files stored across the platform yet.
                      </td>
                    </tr>
                  ) : (
                    files.map((f) => (
                      <tr key={f._id} className="hover:bg-[var(--bg-subtle)]/40">
                        <td className="py-3 px-4 font-semibold truncate max-w-xs">
                          {f.name}
                          {f.isTrashed && (
                            <span className="ml-2 text-[10px] font-mono-tech uppercase px-1.5 py-0.5 rounded bg-red-500/15 text-red-500">
                              Trashed
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs text-[var(--text-muted)]">
                          {f.owner?.email || 'Unknown'}
                        </td>
                        <td className="py-3 px-3 text-xs font-mono-tech uppercase">{f.storageDriver}</td>
                        <td className="py-3 px-3 text-xs font-mono-tech">{formatBytes(f.size)}</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => handleAdminPurgeFile(f)}
                            className="px-2.5 py-1 rounded-lg text-xs font-semibold text-red-500 hover:bg-red-500/10 inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Purge
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Global Audit Log Tab */}
        {tab === 'activity' && (
          <div className="surface-card rounded-2xl divide-y divide-[var(--border-subtle)]">
            {logs.length === 0 ? (
              <div className="p-10 text-center text-xs text-[var(--text-muted)]">No audit events recorded.</div>
            ) : (
              logs.map((log) => (
                <div key={log._id} className="p-4 flex items-start justify-between gap-4 text-xs">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded font-mono-tech uppercase text-[10px] font-bold bg-[var(--bg-subtle)] text-[var(--accent)]">
                        {log.action.replace('_', ' ')}
                      </span>
                      <span className="font-bold">{log.user?.email || 'System'}</span>
                      <span className="text-[var(--text-muted)]">→</span>
                      <span className="font-semibold truncate">{log.targetName}</span>
                    </div>
                    <p className="text-[var(--text-muted)] mt-1">
                      {log.details} {log.device ? `• ${log.device}` : ''}
                    </p>
                  </div>
                  <span className="font-mono-tech text-[11px] text-[var(--text-muted)] shrink-0">
                    {formatRelativeTime(log.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function KpiCard({ icon: Icon, label, value, sub, color }) {
  return (
    <div className="p-5 rounded-2xl surface-card flex items-start justify-between gap-3">
      <div>
        <p className="text-xs font-medium text-[var(--text-muted)]">{label}</p>
        <p className="text-2xl font-extrabold font-mono-tech mt-1">{value}</p>
        <p className="text-[11px] text-[var(--text-muted)] mt-1">{sub}</p>
      </div>
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
        style={{ backgroundColor: color }}
      >
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
}
