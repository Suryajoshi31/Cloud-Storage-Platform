import React, { useEffect, useState } from 'react';
import {
  X,
  Download,
  Share2,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Copy,
  Check,
  Info,
  Star,
  FileText,
  Tag,
  Plus,
  HardDrive,
  ShieldCheck,
} from 'lucide-react';
import { api, formatBytes, formatRelativeTime, getFileContentUrl, getFileDownloadUrl } from '../lib/api';
import { useToast } from '../context/ToastContext';

export function PreviewModal({ file, onClose, onShare, onToggleStar, onTagsUpdated }) {
  const { toast } = useToast();
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [textData, setTextData] = useState(null);
  const [loadingText, setLoadingText] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [newTag, setNewTag] = useState('');
  const [tags, setTags] = useState(file?.tags || []);

  useEffect(() => {
    setZoom(1);
    setRotation(0);
    setTags(file?.tags || []);
    setTextData(null);

    if (file?.isTextPreviewable) {
      setLoadingText(true);
      api
        .get(`/files/${file._id}/text`)
        .then(({ data }) => setTextData(data))
        .catch(() => setTextData({ content: 'Unable to load text preview.', truncated: false }))
        .finally(() => setLoadingText(false));
    }
  }, [file]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!file) return null;

  const contentUrl = getFileContentUrl(file._id);
  const downloadUrl = getFileDownloadUrl(file._id);
  const isImage = file.category === 'image' || file.mimeType?.startsWith('image/');
  const isVideo = file.category === 'video' || file.mimeType?.startsWith('video/');
  const isAudio = file.category === 'audio' || file.mimeType?.startsWith('audio/');
  const isPdf = file.mimeType === 'application/pdf' || file.extension === 'pdf';

  const handleCopyCode = async () => {
    if (!textData?.content) return;
    await navigator.clipboard.writeText(textData.content);
    setCopied(true);
    toast('File contents copied to clipboard');
    setTimeout(() => setCopied(false), 1800);
  };

  const handleAddTag = async (e) => {
    e.preventDefault();
    const cleaned = newTag.trim().toLowerCase();
    if (!cleaned || tags.includes(cleaned)) return;
    const next = [...tags, cleaned].slice(0, 8);
    try {
      await api.patch(`/files/${file._id}`, { tags: next });
      setTags(next);
      setNewTag('');
      onTagsUpdated?.(file._id, next);
      toast(`Tag #${cleaned} added`);
    } catch {
      toast('Could not add tag', 'error');
    }
  };

  const handleRemoveTag = async (tagToRemove) => {
    const next = tags.filter((t) => t !== tagToRemove);
    try {
      await api.patch(`/files/${file._id}`, { tags: next });
      setTags(next);
      onTagsUpdated?.(file._id, next);
    } catch {
      toast('Could not remove tag', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl h-[88vh] rounded-2xl overflow-hidden flex flex-col surface-card animate-modal-in"
        style={{ boxShadow: 'var(--shadow-modal)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 bg-[var(--bg-surface)]">
          <div className="min-w-0 flex items-center gap-3">
            <span className="px-2 py-0.5 rounded-md text-[11px] font-mono-tech uppercase font-semibold bg-[var(--accent-soft)] text-[var(--accent)]">
              {file.extension || file.category}
            </span>
            <h3 className="font-semibold text-sm sm:text-base truncate">{file.name}</h3>
            <span className="hidden md:inline text-xs font-mono-tech text-[var(--text-muted)]">
              {formatBytes(file.size)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isImage && (
              <div className="hidden sm:flex items-center gap-1 mr-1 px-1.5 py-1 rounded-lg bg-[var(--bg-subtle)]">
                <button
                  onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.25).toFixed(2)))}
                  className="p-1.5 rounded hover:bg-[var(--bg-hover)] transition"
                  title="Zoom out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono-tech w-11 text-center">{Math.round(zoom * 100)}%</span>
                <button
                  onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
                  className="p-1.5 rounded hover:bg-[var(--bg-hover)] transition"
                  title="Zoom in"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="p-1.5 rounded hover:bg-[var(--bg-hover)] transition"
                  title="Rotate 90°"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
              </div>
            )}

            {file.isTextPreviewable && textData && (
              <button
                onClick={handleCopyCode}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] flex items-center gap-1.5 transition"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[var(--sage)]" /> : <Copy className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
              </button>
            )}

            {onToggleStar && (
              <button
                onClick={() => onToggleStar(file)}
                className="p-2 rounded-lg hover:bg-[var(--bg-subtle)] transition"
                title="Star file"
              >
                <Star
                  className={`w-4 h-4 ${file.isStarred ? 'fill-amber-400 text-amber-400' : 'text-[var(--text-secondary)]'}`}
                />
              </button>
            )}

            {onShare && (
              <button
                onClick={() => onShare(file)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] flex items-center gap-1.5 transition"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Share</span>
              </button>
            )}

            <a
              href={downloadUrl}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white flex items-center gap-1.5 transition"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
            </a>

            <button
              onClick={() => setShowInspector((s) => !s)}
              className={`p-2 rounded-lg transition ${
                showInspector ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'hover:bg-[var(--bg-subtle)]'
              }`}
              title="Toggle file inspector"
            >
              <Info className="w-4 h-4" />
            </button>

            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-[var(--bg-subtle)] transition"
              title="Close (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content body + optional inspector */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <div className="flex-1 min-w-0 overflow-auto flex items-center justify-center bg-[var(--bg-canvas)] relative">
            {isImage && (
              <div className="w-full h-full overflow-auto flex items-center justify-center p-6 bg-checkerboard">
                <img
                  src={contentUrl}
                  alt={file.name}
                  className="max-w-full max-h-full object-contain rounded-lg shadow-lg transition-transform duration-150"
                  style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }}
                />
              </div>
            )}

            {isVideo && (
              <div className="w-full h-full flex items-center justify-center p-6 bg-black/90">
                <video
                  src={contentUrl}
                  controls
                  autoPlay
                  className="max-w-full max-h-full rounded-xl shadow-2xl"
                />
              </div>
            )}

            {isAudio && (
              <div className="max-w-md w-full p-8 rounded-2xl surface-card text-center space-y-5 m-4">
                <div className="w-20 h-20 mx-auto rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
                  <div className="flex items-end gap-1 h-8">
                    <span className="w-1.5 h-4 bg-current rounded-full animate-pulse" />
                    <span className="w-1.5 h-8 bg-current rounded-full animate-pulse" />
                    <span className="w-1.5 h-5 bg-current rounded-full animate-pulse" />
                    <span className="w-1.5 h-7 bg-current rounded-full animate-pulse" />
                  </div>
                </div>
                <div>
                  <h4 className="font-semibold text-base break-all">{file.name}</h4>
                  <p className="text-xs font-mono-tech text-[var(--text-muted)] mt-1">
                    {file.mimeType} • {formatBytes(file.size)}
                  </p>
                </div>
                <audio src={contentUrl} controls className="w-full" />
              </div>
            )}

            {isPdf && (
              <iframe
                src={contentUrl}
                title={file.name}
                className="w-full h-full border-0 bg-white"
              />
            )}

            {!isImage && !isVideo && !isAudio && !isPdf && file.isTextPreviewable && (
              <div className="w-full h-full overflow-auto p-4 sm:p-6">
                {loadingText ? (
                  <div className="text-sm text-[var(--text-muted)] font-mono-tech">Loading text stream...</div>
                ) : (
                  <div className="surface-card rounded-xl overflow-hidden">
                    <div className="px-4 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between text-xs font-mono-tech text-[var(--text-muted)] bg-[var(--bg-subtle)]">
                      <span>{(textData?.content || '').split('\n').length} lines</span>
                      {textData?.truncated && <span className="text-amber-600">Preview truncated at 512 KB</span>}
                    </div>
                    <pre className="p-4 text-xs sm:text-[13px] leading-relaxed font-mono-tech overflow-x-auto whitespace-pre-wrap break-words">
                      {textData?.content}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {!isImage && !isVideo && !isAudio && !isPdf && !file.isTextPreviewable && (
              <div className="max-w-md w-full p-8 rounded-2xl surface-card text-center space-y-4 m-4">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--text-secondary)]">
                  <FileText className="w-8 h-8" />
                </div>
                <div>
                  <h4 className="font-semibold text-base break-all">{file.name}</h4>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    Inline preview is not available for <span className="font-mono-tech">{file.mimeType}</span>.
                  </p>
                </div>
                <a
                  href={downloadUrl}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white transition"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <Download className="w-4 h-4" />
                  Download ({formatBytes(file.size)})
                </a>
              </div>
            )}
          </div>

          {/* Side Metadata & Tags Inspector */}
          {showInspector && (
            <aside className="w-72 sm:w-80 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 overflow-y-auto shrink-0 space-y-5">
              <div>
                <h4 className="text-xs font-mono-tech uppercase tracking-wider text-[var(--text-muted)] mb-3">
                  File Telemetry
                </h4>
                <dl className="space-y-2.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">Size</dt>
                    <dd className="font-mono-tech font-medium">{formatBytes(file.size)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">MIME</dt>
                    <dd className="font-mono-tech truncate max-w-[160px]" title={file.mimeType}>
                      {file.mimeType}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">Storage Node</dt>
                    <dd className="inline-flex items-center gap-1 font-mono-tech uppercase text-[var(--sage)] font-semibold">
                      <HardDrive className="w-3 h-3" />
                      {file.storageDriver === 's3' ? 'AWS S3' : 'Local Vault'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">Downloads</dt>
                    <dd className="font-mono-tech">{file.downloadCount || 0}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">Updated</dt>
                    <dd>{formatRelativeTime(file.updatedAt)}</dd>
                  </div>
                </dl>
              </div>

              {file.checksum && (
                <div className="p-3 rounded-xl bg-[var(--bg-subtle)] space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--sage)]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    SHA-256 Integrity Hash
                  </div>
                  <p className="text-[11px] font-mono-tech break-all text-[var(--text-secondary)]">
                    {file.checksum}
                  </p>
                </div>
              )}

              <div>
                <h4 className="text-xs font-mono-tech uppercase tracking-wider text-[var(--text-muted)] mb-2.5 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" />
                  Smart Tags
                </h4>
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {tags.length === 0 && (
                    <span className="text-xs text-[var(--text-muted)]">No tags yet.</span>
                  )}
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-[var(--bg-subtle)] border border-[var(--border-subtle)]"
                    >
                      #{tag}
                      <button
                        onClick={() => handleRemoveTag(tag)}
                        className="opacity-60 hover:opacity-100"
                        title="Remove tag"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <form onSubmit={handleAddTag} className="flex gap-1.5">
                  <input
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value)}
                    placeholder="Add tag (e.g. invoice)"
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs bg-[var(--bg-subtle)] border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    className="p-1.5 rounded-lg text-white shrink-0"
                    style={{ backgroundColor: 'var(--accent)' }}
                    title="Add tag"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
