import React, { useEffect, useState } from 'react';
import { HardDrive, Trash2, CopyCheck, Cloud, Eye, RefreshCw } from 'lucide-react';
import { api, CATEGORY_META, formatBytes } from '../lib/api';
import { useToast } from '../context/ToastContext';

export function StorageLensView({ onPreviewFile, onEmptyTrash, onRefreshVault }) {
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const res = await api.get('/files/analytics');
      setData(res.data);
    } catch {
      toast('Failed to load storage analytics', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <div className="h-44 rounded-2xl surface-card animate-pulse opacity-60" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-56 rounded-2xl surface-card animate-pulse opacity-60" />
          <div className="h-56 rounded-2xl surface-card animate-pulse opacity-60" />
        </div>
      </div>
    );
  }

  const pct = data.quotaBytes > 0 ? Math.min(100, (data.usedBytes / data.quotaBytes) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Main Capacity Card */}
      <div className="p-6 rounded-3xl surface-card space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-mono-tech uppercase bg-[var(--bg-subtle)] text-[var(--sage)] font-semibold mb-2">
              <Cloud className="w-3.5 h-3.5" />
              {data.storageStatus?.activeDriver === 's3'
                ? `AWS S3 • ${data.storageStatus.bucket} (${data.storageStatus.region})`
                : `Local Vault Engine • AWS S3 Ready (${data.storageStatus?.region || 'ap-south-1'})`}
            </div>
            <h2 className="font-serif-display text-3xl">Storage Lens & Capacity</h2>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              Real-time footprint telemetry, category breakdown, and SHA-256 duplicate analysis.
            </p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-extrabold font-mono-tech">
              {formatBytes(data.usedBytes)}{' '}
              <span className="text-sm font-normal text-[var(--text-muted)]">
                / {formatBytes(data.quotaBytes)}
              </span>
            </div>
            <div className="text-xs font-mono-tech text-[var(--text-muted)] mt-0.5">
              {pct.toFixed(1)}% allocated • {formatBytes(Math.max(0, data.quotaBytes - data.usedBytes))} free
            </div>
          </div>
        </div>

        {/* Segmented Storage Bar */}
        <div className="h-4 rounded-full bg-[var(--bg-subtle)] overflow-hidden flex">
          {data.byCategory.map((seg) => {
            const width = data.quotaBytes > 0 ? (seg.bytes / data.quotaBytes) * 100 : 0;
            if (width <= 0) return null;
            const meta = CATEGORY_META[seg.category] || CATEGORY_META.other;
            return (
              <div
                key={seg.category}
                style={{ width: `${Math.max(width, 0.8)}%`, backgroundColor: meta.color }}
                title={`${meta.label}: ${formatBytes(seg.bytes)}`}
                className="h-full transition-all"
              />
            );
          })}
          {data.trashedBytes > 0 && (
            <div
              style={{
                width: `${Math.max((data.trashedBytes / data.quotaBytes) * 100, 0.8)}%`,
                backgroundColor: '#9ca3af',
              }}
              title={`In Recycle Bin: ${formatBytes(data.trashedBytes)}`}
              className="h-full"
            />
          )}
        </div>

        {/* Legend Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-1">
          {Object.entries(CATEGORY_META).map(([key, meta]) => {
            const found = data.byCategory.find((c) => c.category === key);
            return (
              <div key={key} className="p-3 rounded-xl bg-[var(--bg-subtle)]/70 border border-[var(--border-subtle)]">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: meta.color }} />
                  <span className="text-xs font-semibold truncate">{meta.short}</span>
                </div>
                <p className="text-sm font-mono-tech font-bold mt-1.5">{formatBytes(found?.bytes || 0)}</p>
                <p className="text-[11px] text-[var(--text-muted)]">{found?.count || 0} files</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Grid: Largest Files + Duplicates / Trash */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-2xl surface-card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[var(--accent)]" />
              Largest Files in Your Vault
            </h3>
            <button onClick={loadAnalytics} className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)]" title="Refresh">
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
          {data.largestFiles.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">No active files uploaded yet.</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {data.largestFiles.map((f) => (
                <div key={f._id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{f.name}</p>
                    <p className="text-[11px] font-mono-tech text-[var(--text-muted)]">
                      {f.category} • {formatBytes(f.size)}
                    </p>
                  </div>
                  <button
                    onClick={() => onPreviewFile(f)}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5" /> Inspect
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          {/* Trash Reclaim Card */}
          <div className="p-5 rounded-2xl surface-card flex items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-500" />
                Recycle Bin Footprint
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {data.trashedCount} trashed file(s) occupying{' '}
                <span className="font-mono-tech font-semibold text-[var(--text-ink)]">
                  {formatBytes(data.trashedBytes)}
                </span>
              </p>
            </div>
            {data.trashedCount > 0 && (
              <button
                onClick={async () => {
                  await onEmptyTrash();
                  loadAnalytics();
                  onRefreshVault?.();
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 text-white shrink-0"
              >
                Reclaim Space
              </button>
            )}
          </div>

          {/* SHA-256 Duplicate Advisor */}
          <div className="p-5 rounded-2xl surface-card space-y-3">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <CopyCheck className="w-4 h-4 text-[var(--sage)]" />
              SHA-256 Duplicate File Advisor
            </h3>
            {data.duplicateGroups.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Zero duplicate payloads detected across your vault. Storage efficiency is 100%.
              </p>
            ) : (
              <div className="space-y-2.5">
                {data.duplicateGroups.map((grp) => (
                  <div key={grp.checksum} className="p-3 rounded-xl bg-[var(--bg-subtle)] text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tech font-semibold text-[var(--accent)]">
                        {grp.count} identical copies
                      </span>
                      <span className="font-mono-tech text-[var(--sage)] font-semibold">
                        Save {formatBytes(grp.reclaimableBytes)}
                      </span>
                    </div>
                    <p className="text-[var(--text-muted)] truncate">{grp.names.join(' • ')}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
