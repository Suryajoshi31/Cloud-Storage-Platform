import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  Users,
  Link2,
  Copy,
  Check,
  Trash2,
  Lock,
  Clock,
  Download,
  QrCode,
  Eye,
  Plus,
  Pause,
  Play,
} from 'lucide-react';
import { api, formatBytes } from '../lib/api';
import { useToast } from '../context/ToastContext';

export function ShareModal({ file, onClose, onUpdated }) {
  const { toast } = useToast();
  const [tab, setTab] = useState('links'); // 'people' | 'links'
  const [sharedWith, setSharedWith] = useState([]);
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);

  // Share with user form
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState('view');
  const [sharingUser, setSharingUser] = useState(false);

  // Create public link form
  const [password, setPassword] = useState('');
  const [expiresInHours, setExpiresInHours] = useState('');
  const [maxDownloads, setMaxDownloads] = useState('');
  const [allowDownload, setAllowDownload] = useState(true);
  const [creatingLink, setCreatingLink] = useState(false);

  const [copiedId, setCopiedId] = useState(null);
  const [qrLinkId, setQrLinkId] = useState(null);

  const loadShareData = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const { data } = await api.get(`/shares/file/${file._id}`);
      setSharedWith(data.sharedWith || []);
      setLinks(data.links || []);
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to load sharing settings', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadShareData();
  }, [file?._id]);

  if (!file) return null;

  const getPublicUrl = (token) => `${window.location.origin}/s/${token}`;

  const handleShareWithUser = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSharingUser(true);
    try {
      const { data } = await api.post(`/shares/file/${file._id}/user`, {
        email: email.trim(),
        permission,
      });
      setSharedWith(data.sharedWith || []);
      setEmail('');
      toast('File shared with user');
      onUpdated?.();
    } catch (err) {
      toast(err.response?.data?.message || 'Could not share file', 'error');
    } finally {
      setSharingUser(false);
    }
  };

  const handleRemoveUser = async (userId) => {
    try {
      const { data } = await api.delete(`/shares/file/${file._id}/user/${userId}`);
      setSharedWith(data.sharedWith || []);
      toast('User access removed');
      onUpdated?.();
    } catch {
      toast('Failed to remove user', 'error');
    }
  };

  const handleCreateLink = async (e) => {
    e.preventDefault();
    setCreatingLink(true);
    try {
      const { data } = await api.post(`/shares/file/${file._id}/link`, {
        password: password || undefined,
        expiresInHours: expiresInHours ? Number(expiresInHours) : null,
        maxDownloads: maxDownloads ? Number(maxDownloads) : null,
        allowDownload,
      });
      setLinks((prev) => [data.link, ...prev]);
      setPassword('');
      setExpiresInHours('');
      setMaxDownloads('');
      setQrLinkId(data.link._id);
      toast('Shareable link generated!');
      onUpdated?.();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to generate link', 'error');
    } finally {
      setCreatingLink(false);
    }
  };

  const handleToggleLink = async (link) => {
    try {
      const { data } = await api.patch(`/shares/link/${link._id}`, { isActive: !link.isActive });
      setLinks((prev) => prev.map((l) => (l._id === link._id ? data.link : l)));
      toast(data.link.isActive ? 'Link resumed' : 'Link paused');
      onUpdated?.();
    } catch {
      toast('Failed to update link', 'error');
    }
  };

  const handleRevokeLink = async (linkId) => {
    try {
      await api.delete(`/shares/link/${linkId}`);
      setLinks((prev) => prev.filter((l) => l._id !== linkId));
      toast('Share link revoked');
      onUpdated?.();
    } catch {
      toast('Failed to revoke link', 'error');
    }
  };

  const copyLink = async (link) => {
    await navigator.clipboard.writeText(getPublicUrl(link.token));
    setCopiedId(link._id);
    toast('Shareable link copied to clipboard');
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl surface-card overflow-hidden animate-modal-in"
        style={{ boxShadow: 'var(--shadow-modal)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-bold text-base truncate">Share Studio</h3>
            <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
              {file.name} • <span className="font-mono-tech">{formatBytes(file.size)}</span>
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-[var(--bg-subtle)] transition">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-6 pt-3 flex gap-2 border-b border-[var(--border-subtle)]">
          <button
            onClick={() => setTab('links')}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 flex items-center gap-2 transition ${
              tab === 'links'
                ? 'border-[var(--accent)] text-[var(--accent)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-ink)]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            Shareable Links & QR ({links.length})
          </button>
          <button
            onClick={() => setTab('people')}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 flex items-center gap-2 transition ${
              tab === 'people'
                ? 'border-[var(--accent)] text-[var(--accent)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-ink)]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Share with Users ({sharedWith.length})
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {loading ? (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">Loading sharing settings...</div>
          ) : tab === 'people' ? (
            <>
              <form onSubmit={handleShareWithUser} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter collaborator email (e.g. demo@stratavault.io)"
                  className="flex-1 px-3.5 py-2.5 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
                />
                <select
                  value={permission}
                  onChange={(e) => setPermission(e.target.value)}
                  className="px-3 py-2.5 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-subtle)] focus:outline-none"
                >
                  <option value="view">Can View & Download</option>
                  <option value="edit">Can Edit & Rename</option>
                </select>
                <button
                  type="submit"
                  disabled={sharingUser}
                  className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-50 transition shrink-0"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  {sharingUser ? 'Sharing...' : 'Invite'}
                </button>
              </form>

              <div className="space-y-2">
                <h4 className="text-xs font-mono-tech uppercase tracking-wider text-[var(--text-muted)]">
                  People with Access
                </h4>
                {sharedWith.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-[var(--border-strong)] text-center text-xs text-[var(--text-muted)]">
                    Not shared with any specific user yet. Invite someone by their registered email above.
                  </div>
                ) : (
                  sharedWith.map((item) => {
                    const u = item.user;
                    if (!u) return null;
                    return (
                      <div
                        key={u._id}
                        className="p-3 rounded-xl bg-[var(--bg-subtle)] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                            style={{ backgroundColor: u.avatarColor || '#4355B9' }}
                          >
                            {u.name?.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{u.name}</p>
                            <p className="text-xs text-[var(--text-muted)] truncate">{u.email}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                            {item.permission}
                          </span>
                          <button
                            onClick={() => handleRemoveUser(u._id)}
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 transition"
                            title="Revoke access"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <>
              {/* Create new smart link */}
              <form
                onSubmit={handleCreateLink}
                className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Create Smart Public Link</span>
                  <span className="text-[11px] text-[var(--text-muted)]">Includes Cross-Device QR Handoff</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="text-[11px] text-[var(--text-muted)] block mb-1">Password (optional)</label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Leave empty for public"
                      className="w-full px-3 py-2 rounded-lg text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-[var(--text-muted)] block mb-1">Expiration</label>
                    <select
                      value={expiresInHours}
                      onChange={(e) => setExpiresInHours(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:outline-none"
                    >
                      <option value="">Never expires</option>
                      <option value="1">1 Hour</option>
                      <option value="24">24 Hours</option>
                      <option value="168">7 Days</option>
                      <option value="720">30 Days</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-[var(--text-muted)] block mb-1">Max Downloads</label>
                    <input
                      type="number"
                      min="1"
                      value={maxDownloads}
                      onChange={(e) => setMaxDownloads(e.target.value)}
                      placeholder="Unlimited"
                      className="w-full px-3 py-2 rounded-lg text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={allowDownload}
                      onChange={(e) => setAllowDownload(e.target.checked)}
                      className="accent-[var(--accent)] w-3.5 h-3.5"
                    />
                    Allow file download (uncheck for Preview-only)
                  </label>

                  <button
                    type="submit"
                    disabled={creatingLink}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 transition disabled:opacity-50"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {creatingLink ? 'Generating...' : 'Generate Link'}
                  </button>
                </div>
              </form>

              {/* Existing Links */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-mono-tech uppercase tracking-wider text-[var(--text-muted)]">
                  Active Shareable Links
                </h4>

                {links.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-[var(--border-strong)] text-center text-xs text-[var(--text-muted)]">
                    No public links generated yet. Create one above to share across devices or externally.
                  </div>
                ) : (
                  links.map((link) => {
                    const url = getPublicUrl(link.token);
                    const showQr = qrLinkId === link._id;
                    return (
                      <div
                        key={link._id}
                        className={`p-3.5 rounded-xl border transition ${
                          link.isActive
                            ? 'bg-[var(--bg-surface)] border-[var(--border-subtle)]'
                            : 'bg-[var(--bg-subtle)] border-dashed border-[var(--border-strong)] opacity-70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  link.isActive ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                              />
                              <code className="text-xs font-mono-tech truncate text-[var(--text-ink)]">
                                {url}
                              </code>
                            </div>
                            <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-[var(--text-muted)]">
                              <span className="inline-flex items-center gap-1">
                                <Eye className="w-3 h-3" /> {link.viewCount || 0} views
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Download className="w-3 h-3" /> {link.downloadCount || 0}
                                {link.maxDownloads ? `/${link.maxDownloads}` : ''} downloads
                              </span>
                              {link.hasPassword && (
                                <span className="inline-flex items-center gap-1 text-[var(--accent)] font-medium">
                                  <Lock className="w-3 h-3" /> Protected
                                </span>
                              )}
                              {link.expiresAt && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3" /> Expires{' '}
                                  {new Date(link.expiresAt).toLocaleDateString()}
                                </span>
                              )}
                              {!link.allowDownload && (
                                <span className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[10px] font-semibold">
                                  Preview Only
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => copyLink(link)}
                              className="p-2 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] transition"
                              title="Copy link"
                            >
                              {copiedId === link._id ? (
                                <Check className="w-3.5 h-3.5 text-[var(--sage)]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              onClick={() => setQrLinkId(showQr ? null : link._id)}
                              className={`p-2 rounded-lg transition ${
                                showQr
                                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                  : 'bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)]'
                              }`}
                              title="Cross-device QR Code"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleToggleLink(link)}
                              className="p-2 rounded-lg bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] transition"
                              title={link.isActive ? 'Pause link' : 'Resume link'}
                            >
                              {link.isActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              onClick={() => handleRevokeLink(link._id)}
                              className="p-2 rounded-lg text-red-500 hover:bg-red-500/10 transition"
                              title="Revoke link"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {showQr && (
                          <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] flex items-center gap-4">
                            <div className="p-2.5 bg-white rounded-xl border border-black/10 shrink-0">
                              <QRCodeSVG value={url} size={96} level="M" />
                            </div>
                            <div className="text-xs space-y-1">
                              <p className="font-semibold">Instant Cross-Device Handoff</p>
                              <p className="text-[var(--text-muted)] leading-relaxed">
                                Scan this QR code from a phone or tablet to immediately preview or download{' '}
                                <span className="font-medium text-[var(--text-ink)]">{file.name}</span>.
                              </p>
                              <a
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-block text-[var(--accent)] font-semibold hover:underline pt-1"
                              >
                                Open share page in new tab →
                              </a>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
