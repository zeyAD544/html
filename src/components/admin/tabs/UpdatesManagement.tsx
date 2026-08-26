import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus, Trash2, Pencil, Save, X, Calendar,
  Sparkles, Bug, Zap, AlertTriangle, Megaphone
} from 'lucide-react';
import type { UpdateLogEntry, UpdateLogType } from '../../../types/admin';
import { AuthClient } from '../../../services/auth/authClient';

const TYPE_OPTIONS: { value: UpdateLogType; label: string; icon: React.ElementType }[] = [
  { value: 'feature',      label: 'New Feature',       icon: Sparkles },
  { value: 'fix',          label: 'Bug Fix',           icon: Bug },
  { value: 'improvement',  label: 'Improvement',       icon: Zap },
  { value: 'breaking',     label: 'Breaking Change',   icon: AlertTriangle },
  { value: 'announcement', label: 'Announcement',      icon: Megaphone },
];

const TYPE_COLORS: Record<UpdateLogType, string> = {
  feature:      'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  fix:          'bg-sky-500/15 text-sky-400 border-sky-500/30',
  improvement:  'bg-amber-500/15 text-amber-400 border-amber-500/30',
  breaking:     'bg-rose-500/15 text-rose-400 border-rose-500/30',
  announcement: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
};

interface FormState {
  title: string;
  version: string;
  body: string;
  type: UpdateLogType;
}

const EMPTY_FORM: FormState = { title: '', version: '', body: '', type: 'feature' };

export const UpdatesManagement: React.FC = () => {
  const [entries, setEntries] = useState<UpdateLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchEntries = useCallback(async () => {
    try {
      const res = await AuthClient.request<{ success: boolean; entries: UpdateLogEntry[] }>('/api/admin/update-logs');
      setEntries(res.entries || []);
    } catch (err) {
      console.error('Failed to fetch update logs', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchEntries(); }, [fetchEntries]);

  const handleSave = async () => {
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      if (editingId) {
        await AuthClient.request('/api/admin/update-logs', {
          method: 'POST',
          body: JSON.stringify({ ...form, id: editingId }),
        });
      } else {
        await AuthClient.request('/api/admin/update-logs', {
          method: 'POST',
          body: JSON.stringify(form),
        });
      }
      setForm(EMPTY_FORM);
      setIsOpen(false);
      setEditingId(null);
      await fetchEntries();
    } catch (err) {
      console.error('Failed to save update log', err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this update log entry?')) return;
    try {
      await AuthClient.request('/api/admin/update-logs', {
        method: 'DELETE',
        body: JSON.stringify({ id }),
      });
      await fetchEntries();
    } catch (err) {
      console.error('Failed to delete update log', err);
    }
  };

  const handleEdit = (entry: UpdateLogEntry) => {
    setForm({ title: entry.title, version: entry.version, body: entry.body, type: entry.type });
    setEditingId(entry.id);
    setIsOpen(true);
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('en-US', {
        month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit',
      });
    } catch { return iso; }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h4 className="font-bold text-white text-sm">Platform Update Logs</h4>
          <p className="text-[11px] text-faint mt-0.5">
            These entries appear as a "What's New" panel when users enter the site.
          </p>
        </div>
        <button
          onClick={() => { setForm(EMPTY_FORM); setEditingId(null); setIsOpen(true); }}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Update
        </button>
      </div>

      {/* Entries list */}
      {loading ? (
        <div className="text-center py-8 text-faint text-xs">Loading...</div>
      ) : entries.length === 0 ? (
        <div className="text-center py-12 border border-dashed border-white/10 rounded-xl">
          <Sparkles className="w-8 h-8 text-faint mx-auto mb-2" />
          <p className="text-sm text-moon">No update logs yet</p>
          <p className="text-[11px] text-faint mt-1">Click "Add Update" to create the first entry.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {entries.map((entry) => {
            const colorClass = TYPE_COLORS[entry.type] || TYPE_COLORS.feature;
            return (
              <div
                key={entry.id}
                className="flex items-start gap-3 p-4 rounded-xl bg-white/[0.03] border border-white/[0.06] hover:border-white/[0.12] transition-colors group"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-white">{entry.title}</span>
                    <span className={`text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded-md border ${colorClass}`}>
                      {entry.type}
                    </span>
                    {entry.version && (
                      <span className="text-[10px] font-mono text-faint">{entry.version}</span>
                    )}
                  </div>
                  {entry.body && (
                    <p className="text-xs text-moon mt-1.5 line-clamp-2">{entry.body}</p>
                  )}
                  <div className="flex items-center gap-1.5 mt-2 text-[10px] font-mono text-faint">
                    <Calendar className="w-3 h-3" />
                    <span>{formatDate(entry.createdAt)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => handleEdit(entry)}
                    className="p-1.5 rounded-lg text-moon hover:text-white hover:bg-white/10"
                    title="Edit"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(entry.id)}
                    className="p-1.5 rounded-lg text-moon hover:text-rose-400 hover:bg-rose-500/10"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="w-full max-w-md titanium-card border border-white/15 p-5 space-y-4 animate-scale-in">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-white text-sm">
                {editingId ? 'Edit Update' : 'New Update Log'}
              </h3>
              <button
                onClick={() => { setIsOpen(false); setEditingId(null); setForm(EMPTY_FORM); }}
                className="p-1.5 rounded-lg text-moon hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Title */}
            <div>
              <label className="text-[10px] font-mono text-faint uppercase tracking-wider mb-1 block">
                Title
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm(f => ({ ...f, title: e.target.value }))}
                placeholder="e.g. New Agent Workspace"
                className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-xs focus:outline-none focus:border-indigo-500/50 transition-colors"
              />
            </div>

            {/* Version + Type row */}
            <div className="flex gap-3">
              <div className="flex-1">
                <label className="text-[10px] font-mono text-faint uppercase tracking-wider mb-1 block">
                  Version (optional)
                </label>
                <input
                  type="text"
                  value={form.version}
                  onChange={(e) => setForm(f => ({ ...f, version: e.target.value }))}
                  placeholder="e.g. v1.2.0"
                  className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-xs focus:outline-none focus:border-indigo-500/50 transition-colors"
                />
              </div>
              <div className="flex-1">
                <label className="text-[10px] font-mono text-faint uppercase tracking-wider mb-1 block">
                  Type
                </label>
                <select
                  value={form.type}
                  onChange={(e) => setForm(f => ({ ...f, type: e.target.value as UpdateLogType }))}
                  className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-xs focus:outline-none focus:border-indigo-500/50 transition-colors appearance-none"
                >
                  {TYPE_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value} className="bg-[#0A0B10] text-white">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Body */}
            <div>
              <label className="text-[10px] font-mono text-faint uppercase tracking-wider mb-1 block">
                Description
              </label>
              <textarea
                value={form.body}
                onChange={(e) => setForm(f => ({ ...f, body: e.target.value }))}
                placeholder="What changed? What's new?"
                rows={4}
                className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-xs focus:outline-none focus:border-indigo-500/50 transition-colors resize-none"
              />
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                onClick={() => { setIsOpen(false); setEditingId(null); setForm(EMPTY_FORM); }}
                className="px-3 py-2 rounded-lg text-xs font-medium text-moon hover:text-white hover:bg-white/10 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={!form.title.trim() || saving}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : editingId ? 'Update' : 'Publish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
