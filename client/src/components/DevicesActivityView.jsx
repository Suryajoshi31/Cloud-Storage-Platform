import React, { useEffect, useState } from 'react';
import { Laptop, Smartphone, Monitor, ShieldOff, Activity, RefreshCw, Trash2 } from 'lucide-react';
import { api, formatRelativeTime } from '../lib/api';
import { useToast } from '../context/ToastContext';

export function DevicesActivityView() {
  const { toast } = useToast();
  const [sessions, setSessions] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sRes, aRes] = await Promise.all([api.get('/auth/sessions'), api.get('/auth/activity')]);
      setSessions(sRes.data.sessions || []);
      setLogs(aRes.data.logs || []);
    } catch {
      toast('Failed to load device sessions', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRevoke = async (sessionId) => {
    try {
      await api.delete(`/auth/sessions/${sessionId}`);
      setSessions((prev) => prev.filter((s) => s.sessionId !== sessionId));
      toast('Device session revoked');
    } catch {
      toast('Could not revoke session', 'error');
    }
  };

  const handleClearHistory = async () => {
    if (logs.length === 0) return;
    if (!window.confirm('Clear all of your Vault Activity Pulse history? This cannot be undone.')) return;
    setClearing(true);
    try {
      await api.delete('/auth/activity');
      setLogs([]);
      toast('Activity history cleared');
    } catch {
      toast('Failed to clear activity history', 'error');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Connected Devices */}
      <div className="p-6 rounded-3xl surface-card space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-serif-display text-2xl">Connected Devices</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Access your cloud vault across desktop, tablet, and mobile. Revoke lost devices anytime.
            </p>
          </div>
          <button onClick={loadData} className="p-2 rounded-xl hover:bg-[var(--bg-subtle)]" title="Refresh">
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-[var(--text-muted)]">Scanning active sessions...</div>
        ) : (
          <div className="space-y-2.5">
            {sessions.map((s) => {
              const isMobile = /Mobile|Android|iOS/i.test(s.deviceName || '');
              const Icon = isMobile ? Smartphone : s.os === 'macOS' ? Laptop : Monitor;
              return (
                <div
                  key={s.sessionId}
                  className="p-3.5 rounded-2xl bg-[var(--bg-subtle)]/70 border border-[var(--border-subtle)] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[var(--bg-surface)] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5 text-[var(--accent)]" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold truncate">{s.deviceName}</p>
                        {s.isCurrent && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                            This Device
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono-tech text-[var(--text-muted)] mt-0.5">
                        IP: {s.ip || 'local'} • Active {formatRelativeTime(s.lastActiveAt)}
                      </p>
                    </div>
                  </div>
                  {!s.isCurrent && (
                    <button
                      onClick={() => handleRevoke(s.sessionId)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-500 hover:bg-red-500/10 inline-flex items-center gap-1 shrink-0"
                    >
                      <ShieldOff className="w-3.5 h-3.5" /> Revoke
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Activity Pulse */}
      <div className="p-6 rounded-3xl surface-card space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-serif-display text-2xl flex items-center gap-2">
              <Activity className="w-5 h-5 text-[var(--accent)]" />
              Vault Activity Pulse
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Recent uploads, shares, downloads, renames, and sign-ins across your devices.
            </p>
          </div>
          {logs.length > 0 && (
            <button
              onClick={handleClearHistory}
              disabled={clearing}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold text-red-500 bg-red-500/10 hover:bg-red-500/15 inline-flex items-center gap-1.5 shrink-0 transition disabled:opacity-50"
              title="Clear activity history"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {clearing ? 'Clearing...' : 'Clear History'}
            </button>
          )}
        </div>

        <div className="max-h-[460px] overflow-y-auto divide-y divide-[var(--border-subtle)] pr-1">
          {logs.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">No activity recorded yet.</p>
          ) : (
            logs.map((log) => (
              <div key={log._id} className="py-3 flex items-start justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded font-mono-tech uppercase text-[10px] font-semibold bg-[var(--bg-subtle)] text-[var(--accent)]">
                      {log.action.replace('_', ' ')}
                    </span>
                    <span className="font-semibold truncate">{log.targetName}</span>
                  </div>
                  <p className="text-[var(--text-muted)] mt-1">
                    {log.details} {log.device ? `• ${log.device}` : ''}
                  </p>
                </div>
                <span className="text-[11px] font-mono-tech text-[var(--text-muted)] shrink-0">
                  {formatRelativeTime(log.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
