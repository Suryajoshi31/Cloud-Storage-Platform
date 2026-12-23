import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Download,
  Lock,
  Eye,
  Clock,
  ShieldCheck,
  AlertTriangle,
  FileText,
  QrCode,
  ArrowLeft,
} from 'lucide-react';
import { api, formatBytes, getPublicContentUrl, getPublicDownloadUrl } from '../lib/api';
import { Logo } from '../components/Logo';

export function PublicSharePage() {
  const { token } = useParams();
  const [share, setShare] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const [password, setPassword] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [textContent, setTextContent] = useState(null);
  const [showQr, setShowQr] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/shares/public/${token}`)
      .then(({ data }) => {
        setShare(data.share);
        if (!data.share.hasPassword) {
          setUnlocked(true);
        }
      })
      .catch((err) => {
        setError(err.response?.data?.message || 'This share link is invalid or has expired.');
      })
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    if (unlocked && share?.file?.isTextPreviewable) {
      api
        .get(`/shares/public/${token}/text`, {
          params: accessToken ? { accessToken } : {},
        })
        .then(({ data }) => setTextContent(data.content))
        .catch(() => setTextContent(null));
    }
  }, [unlocked, share, token, accessToken]);

  const handleUnlock = async (e) => {
    e.preventDefault();
    setVerifying(true);
    setPasswordError('');
    try {
      const { data } = await api.post(`/shares/public/${token}/verify`, { password });
      setAccessToken(data.accessToken || '');
      setUnlocked(true);
    } catch (err) {
      setPasswordError(err.response?.data?.message || 'Incorrect password');
    } finally {
      setVerifying(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)]">
        <div className="text-sm font-mono-tech text-[var(--text-muted)]">Loading shared vault asset...</div>
      </div>
    );
  }

  if (error || !share) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg-canvas)] p-6 text-center">
        <div className="max-w-md w-full p-8 rounded-3xl surface-card space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-red-500/10 text-red-500 flex items-center justify-center">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h1 className="font-serif-display text-3xl">Share Unavailable</h1>
          <p className="text-sm text-[var(--text-muted)]">{error}</p>
          <Link
            to="/login"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Go to StrataVault
          </Link>
        </div>
      </div>
    );
  }

  const file = share.file;
  const contentUrl = getPublicContentUrl(token, accessToken);
  const downloadUrl = getPublicDownloadUrl(token, accessToken);
  const isImage = file.category === 'image' || file.mimeType?.startsWith('image/');
  const isVideo = file.category === 'video' || file.mimeType?.startsWith('video/');
  const isAudio = file.category === 'audio' || file.mimeType?.startsWith('audio/');
  const isPdf = file.mimeType === 'application/pdf' || file.extension === 'pdf';

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] flex flex-col">
      {/* Header */}
      <header className="px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-4">
        <Link to="/">
          <Logo size={30} subtitle="Shared Transfer" />
        </Link>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowQr((s) => !s)}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1.5"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Phone QR</span>
          </button>
          {unlocked && share.allowDownload && (
            <a
              href={downloadUrl}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Download className="w-3.5 h-3.5" />
              Download ({formatBytes(file.size)})
            </a>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-8 space-y-6">
        {/* File Header Banner */}
        <div className="p-5 sm:p-6 rounded-3xl surface-card flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <span>Shared by</span>
              <span className="font-semibold text-[var(--text-ink)]">{share.sharedBy?.name}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 font-mono-tech">
                <Eye className="w-3 h-3" /> {share.viewCount} views
              </span>
              {share.expiresAt && (
                <>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Expires {new Date(share.expiresAt).toLocaleDateString()}
                  </span>
                </>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-1 break-all">{file.name}</h1>
            <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs font-mono-tech text-[var(--text-muted)]">
              <span>{formatBytes(file.size)}</span>
              <span>{file.mimeType}</span>
              {file.checksum && (
                <span className="inline-flex items-center gap-1 text-[var(--sage)]">
                  <ShieldCheck className="w-3.5 h-3.5" /> SHA-256: {file.checksum.slice(0, 14)}…
                </span>
              )}
            </div>
          </div>

          {showQr && (
            <div className="p-2.5 bg-white rounded-xl border border-black/10 shrink-0">
              <QRCodeSVG value={window.location.href} size={84} />
            </div>
          )}
        </div>

        {/* Password Gate OR Inline Preview */}
        {!unlocked ? (
          <div className="max-w-md mx-auto p-8 rounded-3xl surface-card text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-serif-display text-3xl">Protected File</h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Enter the share password provided by {share.sharedBy?.name} to unlock preview and download.
              </p>
            </div>
            <form onSubmit={handleUnlock} className="space-y-3">
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter link password"
                className="w-full px-4 py-3 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
              />
              {passwordError && <p className="text-xs text-red-500 font-medium">{passwordError}</p>}
              <button
                type="submit"
                disabled={verifying}
                className="w-full py-3 rounded-xl text-sm font-bold text-white"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {verifying ? 'Unlocking...' : 'Unlock File'}
              </button>
            </form>
          </div>
        ) : (
          <div className="rounded-3xl surface-card overflow-hidden min-h-[420px] flex items-center justify-center bg-[var(--bg-subtle)]/40">
            {isImage && (
              <div className="p-6 w-full flex justify-center bg-checkerboard">
                <img src={contentUrl} alt={file.name} className="max-h-[65vh] rounded-xl shadow-lg object-contain" />
              </div>
            )}
            {isVideo && (
              <div className="p-4 w-full bg-black flex justify-center">
                <video src={contentUrl} controls className="max-h-[65vh] rounded-xl" />
              </div>
            )}
            {isAudio && (
              <div className="p-10 max-w-md w-full text-center space-y-4">
                <p className="font-semibold text-sm">{file.name}</p>
                <audio src={contentUrl} controls className="w-full" />
              </div>
            )}
            {isPdf && <iframe src={contentUrl} title={file.name} className="w-full h-[70vh] border-0 bg-white" />}
            {!isImage && !isVideo && !isAudio && !isPdf && file.isTextPreviewable && textContent !== null && (
              <pre className="w-full max-h-[65vh] overflow-auto p-6 text-xs font-mono-tech leading-relaxed whitespace-pre-wrap">
                {textContent}
              </pre>
            )}
            {!isImage && !isVideo && !isAudio && !isPdf && !file.isTextPreviewable && (
              <div className="p-12 text-center space-y-4">
                <FileText className="w-12 h-12 mx-auto text-[var(--text-muted)]" />
                <p className="text-sm text-[var(--text-muted)]">
                  Preview is not available for this binary format.
                </p>
                {share.allowDownload && (
                  <a
                    href={downloadUrl}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    <Download className="w-4 h-4" />
                    Download File
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
