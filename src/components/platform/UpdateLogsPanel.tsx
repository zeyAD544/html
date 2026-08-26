import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  X, Sparkles, Bug, Zap, AlertTriangle, Megaphone,
  Bell, CheckCircle2, Clock, GitBranch, Eye, EyeOff,
} from 'lucide-react';
import type { UpdateLogEntry, UpdateLogType } from '../../types/admin';
import { AuthClient } from '../../services/auth/authClient';

/* ── Markdown helpers ─────────────────────────────────────────────────── */

function renderBody(text: string): React.ReactNode[] {
  const lines = text.split('\n');
  return lines.map((line, li) => {
    const trimmed = line.trimStart();
    if (/^[*-]\s/.test(trimmed)) {
      return (
        <div key={li} className="flex items-start gap-2 py-0.5">
          <span className="text-ember mt-px text-[10px]">●</span>
          <span>{inlineMd(trimmed.slice(2))}</span>
        </div>
      );
    }
    return <p key={li} className={li > 0 ? 'mt-1.5' : undefined}>{inlineMd(line)}</p>;
  });
}

function inlineMd(text: string): React.ReactNode[] {
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  const parts = text.split(re);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**'))
      return <strong key={i} className="font-bold text-white">{part.slice(2, -2)}</strong>;
    if (part.startsWith('*') && part.endsWith('*') && !part.startsWith('**'))
      return <em key={i} className="italic text-moon">{part.slice(1, -1)}</em>;
    if (part.startsWith('`') && part.endsWith('`'))
      return <code key={i} className="font-mono text-[11px] bg-white/10 px-1.5 py-0.5 rounded text-ember">{part.slice(1, -1)}</code>;
    return part;
  });
}

/* ── Type config ──────────────────────────────────────────────────────── */

const TYPE_CONFIG: Record<UpdateLogType, {
  icon: React.ElementType;
  color: string;
  dotColor: string;
  bg: string;
  border: string;
  label: string;
}> = {
  feature:      { icon: Sparkles,      color: 'text-emerald-400',  dotColor: 'bg-emerald-400',   bg: 'bg-emerald-500/10', border: 'border-emerald-500/25',  label: 'Feature' },
  fix:          { icon: Bug,           color: 'text-sky-400',      dotColor: 'bg-sky-400',       bg: 'bg-sky-500/10',     border: 'border-sky-500/25',      label: 'Fix' },
  improvement:  { icon: Zap,           color: 'text-amber-400',    dotColor: 'bg-amber-400',     bg: 'bg-amber-500/10',   border: 'border-amber-500/25',    label: 'Improved' },
  breaking:     { icon: AlertTriangle, color: 'text-rose-400',     dotColor: 'bg-rose-400',      bg: 'bg-rose-500/10',    border: 'border-rose-500/25',     label: 'Breaking' },
  announcement: { icon: Megaphone,     color: 'text-ember',        dotColor: 'bg-ember',         bg: 'bg-ember/10',       border: 'border-ember/25',        label: 'Notice' },
};

const FILTER_TYPES: Array<{ key: UpdateLogType | 'all'; label: string }> = [
  { key: 'all',          label: 'All' },
  { key: 'feature',      label: 'Features' },
  { key: 'fix',          label: 'Fixes' },
  { key: 'improvement',  label: 'Improvements' },
  { key: 'breaking',     label: 'Breaking' },
  { key: 'announcement', label: 'Notices' },
];

/* ── Time helpers ─────────────────────────────────────────────────────── */

function relativeTime(iso: string): string {
  const now = Date.now();
  const then = new Date(iso).getTime();
  const diff = Math.max(0, now - then);
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/* ── Local storage ────────────────────────────────────────────────────── */

const STORAGE_KEY = 'zeyad_lastSeenUpdateLog';

function getLastSeen(): string | null {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
}
function setLastSeen(ts: string) {
  try { localStorage.setItem(STORAGE_KEY, ts); } catch { /* */ }
}

/* ── Main component ───────────────────────────────────────────────────── */

export const UpdateLogsPanel: React.FC = () => {
  const [entries, setEntries] = useState<UpdateLogEntry[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [hasNew, setHasNew] = useState(false);
  const [fetched, setFetched] = useState(false);
  const [filter, setFilter] = useState<UpdateLogType | 'all'>('all');

  /* Fetch logs */
  const fetchLogs = useCallback(async () => {
    try {
      const res = await AuthClient.request<{ success: boolean; entries: UpdateLogEntry[] }>('/api/update-logs');
      if (res.success && res.entries?.length) {
        setEntries(res.entries);
        const lastSeen = getLastSeen();
        if (!lastSeen) {
          setIsOpen(true);
          setHasNew(true);
        } else {
          const hasUnseen = res.entries.some(e => e.createdAt > lastSeen);
          setHasNew(hasUnseen);
          if (hasUnseen) setIsOpen(true);
        }
      }
    } catch { /* Backend may not be ready */ }
    finally { setFetched(true); }
  }, []);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  /* Keyboard: Escape to close */
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') handleDismiss(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleDismiss = useCallback(() => {
    setLastSeen(new Date().toISOString());
    setHasNew(false);
    setIsOpen(false);
    setFilter('all');
  }, []);

  const handleReopen = useCallback(() => setIsOpen(true), []);

  /* Filtered entries */
  const filtered = useMemo(() => {
    if (filter === 'all') return entries;
    return entries.filter(e => e.type === filter);
  }, [entries, filter]);

  /* Date-grouped entries */
  const groups = useMemo(() => {
    const map = new Map<string, UpdateLogEntry[]>();
    for (const entry of filtered) {
      const date = new Date(entry.createdAt).toLocaleDateString('en-US', {
        weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
      });
      const arr = map.get(date) || [];
      arr.push(entry);
      map.set(date, arr);
    }
    return Array.from(map.entries());
  }, [filtered]);

  /* Unique types present in data */
  const presentTypes = useMemo(() => {
    const s = new Set(entries.map(e => e.type));
    return FILTER_TYPES.filter(f => f.key === 'all' || s.has(f.key));
  }, [entries]);

  return (
    <>
      {/* ── Floating reopen badge ── */}
      {fetched && entries.length > 0 && !isOpen && (
        <button
          onClick={handleReopen}
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2 px-4 py-2.5 rounded-full bg-ember/90 hover:bg-ember text-white text-xs font-semibold shadow-lg shadow-ember/25 transition-all hover:scale-105 backdrop-blur-md group"
          title="View update logs"
        >
          <Bell className="w-3.5 h-3.5 group-hover:rotate-12 transition-transform" />
          <span>What's New</span>
          {hasNew && (
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
            </span>
          )}
        </button>
      )}

      {/* ── Overlay ── */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[6vh] sm:pt-[8vh] px-4 pb-4 bg-black/85 backdrop-blur-xl"
          onClick={(e) => { if (e.target === e.currentTarget) handleDismiss(); }}
          style={{ animation: 'fadeIn 0.25s ease-out' }}
        >
          <div
            className="relative w-full max-w-2xl max-h-[82vh] flex flex-col rounded-2xl border border-white/10 shadow-2xl overflow-hidden"
            style={{
              background: 'linear-gradient(180deg, rgba(20,20,20,0.97) 0%, rgba(12,12,12,0.99) 100%)',
              animation: 'scaleIn 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)',
            }}
          >
            {/* ── Header ── */}
            <div className="relative px-6 py-5 border-b border-white/8">
              {/* Decorative glow */}
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-24 bg-ember/8 rounded-full blur-3xl pointer-events-none" />

              <div className="relative flex items-center justify-between">
                <div className="flex items-center gap-3.5">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shadow-lg"
                    style={{ background: 'linear-gradient(135deg, #ef233c 0%, #d91c33 100%)', boxShadow: '0 8px 24px rgba(239,35,60,0.3)' }}
                  >
                    <Sparkles className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-white tracking-tight">What's New</h2>
                    <p className="text-[10px] text-faint font-mono uppercase tracking-[0.18em]">
                      {entries.length} update{entries.length !== 1 ? 's' : ''} shipped
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleDismiss}
                  className="p-2 rounded-xl text-moon hover:text-white hover:bg-white/10 transition-all"
                  title="Dismiss (Esc)"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* ── Filter chips ── */}
              {presentTypes.length > 1 && (
                <div className="relative flex flex-wrap gap-1.5 mt-4">
                  {presentTypes.map(f => {
                    const active = filter === f.key;
                    return (
                      <button
                        key={f.key}
                        onClick={() => setFilter(f.key)}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all border ${
                          active
                            ? 'bg-ember/20 border-ember/50 text-ember shadow-sm shadow-ember/10'
                            : 'bg-white/5 border-white/8 text-faint hover:text-moon hover:border-white/15'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* ── Entry list ── */}
            <div className="flex-1 min-h-0 overflow-y-auto panel-scroll px-6 py-5">
              {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <div className="w-14 h-14 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mb-4">
                    <CheckCircle2 className="w-7 h-7 text-moon/40" />
                  </div>
                  <p className="text-sm text-moon/60 font-medium">You're all caught up</p>
                  <p className="text-xs text-faint mt-1">No updates to show for this filter.</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {groups.map(([date, groupEntries]) => (
                    <div key={date}>
                      {/* Date label */}
                      <div className="flex items-center gap-3 mb-3">
                        <div className="flex items-center gap-1.5 text-[10px] font-mono text-faint uppercase tracking-wider">
                          <Clock className="w-3 h-3" />
                          {date}
                        </div>
                        <div className="flex-1 h-px bg-white/8" />
                      </div>

                      {/* Timeline */}
                      <div className="relative ml-1.5">
                        {/* Vertical line */}
                        <div className="absolute left-[5px] top-2 bottom-2 w-px bg-gradient-to-b from-white/15 via-white/8 to-transparent" />

                        {/* Entries */}
                        <div className="space-y-1">
                          {groupEntries.map((entry, idx) => {
                            const cfg = TYPE_CONFIG[entry.type] || TYPE_CONFIG.feature;
                            const Icon = cfg.icon;
                            return (
                              <div
                                key={entry.id}
                                className="relative pl-7 group"
                                style={{ animation: `fadeSlideIn 0.5s cubic-bezier(0.2,0.8,0.2,1) ${idx * 0.06}s both` }}
                              >
                                {/* Timeline dot */}
                                <div
                                  className={`absolute left-0 top-4 w-[11px] h-[11px] rounded-full border-2 border-[#141414] ${cfg.dotColor} ring-2 ring-white/5 group-hover:ring-white/15 transition-all`}
                                />

                                {/* Card */}
                                <div
                                  className={`rounded-xl border ${cfg.bg} ${cfg.border} p-4 transition-all hover:bg-white/[0.04] hover:border-white/15 hover:shadow-lg hover:shadow-black/20 hover:-translate-y-px`}
                                >
                                  {/* Title row */}
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-center gap-2.5 flex-wrap">
                                      <span className={`inline-flex items-center gap-1 ${cfg.color}`}>
                                        <Icon className="w-4 h-4" />
                                      </span>
                                      <span className="font-semibold text-sm text-white leading-tight">
                                        {entry.title}
                                      </span>
                                    </div>
                                    <span className="text-[10px] font-mono text-faint shrink-0 flex items-center gap-1">
                                      {relativeTime(entry.createdAt)}
                                    </span>
                                  </div>

                                  {/* Version badge */}
                                  {entry.version && (
                                    <div className="flex items-center gap-1.5 mt-2">
                                      <GitBranch className="w-3 h-3 text-faint" />
                                      <span className="text-[10px] font-mono text-faint/80 bg-white/5 px-2 py-0.5 rounded-md">
                                        v{entry.version}
                                      </span>
                                    </div>
                                  )}

                                  {/* Body */}
                                  {entry.body && (
                                    <div className="text-xs text-moon/80 mt-2.5 leading-relaxed">
                                      {renderBody(entry.body)}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ── Footer ── */}
            <div className="px-6 py-3.5 border-t border-white/8 flex items-center justify-between bg-black/20">
              <div className="flex items-center gap-2">
                <Eye className="w-3.5 h-3.5 text-faint" />
                <span className="text-[10px] font-mono text-faint">
                  {filtered.length === entries.length
                    ? `${entries.length} total`
                    : `${filtered.length} of ${entries.length}`
                  }
                </span>
              </div>
              <button
                onClick={handleDismiss}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-white text-xs font-semibold transition-all hover:scale-[1.02]"
                style={{ background: 'linear-gradient(135deg, #ef233c 0%, #d91c33 100%)', boxShadow: '0 4px 16px rgba(239,35,60,0.3)' }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Keyframe animations ── */}
      <style>{`
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes scaleIn { from { opacity: 0; transform: scale(0.95) translateY(8px); } to { opacity: 1; transform: scale(1) translateY(0); } }
        @keyframes fadeSlideIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
    </>
  );
};
