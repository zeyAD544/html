import React, { useState, useEffect } from 'react';
import { ShieldAlert, ShieldCheck, UserX, Clock, FileText, CheckCircle2, AlertTriangle } from 'lucide-react';
import { ModerationRecord } from '../../../types/admin';
import { UserProfile } from '../../../types/auth';
import { AuthClient } from '../../../services/auth/authClient';

export const AccountModeration: React.FC = () => {
  const [history, setHistory] = useState<ModerationRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [action, setAction] = useState<'suspend' | 'ban' | 'unban'>('suspend');
  const [reason, setReason] = useState('');
  const [days, setDays] = useState(7);
  const [loading, setLoading] = useState(false);

  const fetchHistory = async () => {
    try {
      const res = await AuthClient.request<{ success: boolean; history: ModerationRecord[] }>('/api/admin/moderation');
      setHistory(res.history);
      const uRes = await AuthClient.request<{ success: boolean; users: UserProfile[] }>('/api/admin/users');
      setUsers(uRes.users);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const handleModerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId || !reason.trim()) return;
    setLoading(true);
    try {
      await AuthClient.request('/api/admin/moderation', {
        method: 'POST',
        body: JSON.stringify({
          userId: selectedUserId,
          action,
          reason,
          days: action === 'suspend' ? Number(days) : undefined,
        }),
      });
      setReason('');
      fetchHistory();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Moderation Form */}
      <div className="obs-card p-5 border border-white/10 max-w-2xl">
        <h3 className="font-bold text-white text-sm mb-1">Execute Account Moderation Action</h3>
        <p className="text-xs text-moon mb-4">Enforce temporary suspensions or permanent bans with automatic audit trail recording.</p>

        <form onSubmit={handleModerate} className="space-y-3 text-xs">
          <div>
            <label className="block text-moon mb-1">Select Target User</label>
            <select
              required
              value={selectedUserId}
              onChange={e => setSelectedUserId(e.target.value)}
              className="obs-input w-full p-2"
            >
              <option value="">Select a user account...</option>
              {users.map(u => (
                <option key={u.id} value={u.id}>
                  {u.username} ({u.role}) — Status: {u.status}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-moon mb-1">Action Type</label>
              <select
                value={action}
                onChange={e => setAction(e.target.value as any)}
                className="obs-input w-full p-2"
              >
                <option value="suspend">Temporary Suspension</option>
                <option value="ban">Permanent Ban</option>
                <option value="unban">Restore / Unban Account</option>
              </select>
            </div>

            {action === 'suspend' && (
              <div>
                <label className="block text-moon mb-1">Duration (Days)</label>
                <input
                  type="number"
                  min="1"
                  max="365"
                  value={days}
                  onChange={e => setDays(Number(e.target.value))}
                  className="obs-input w-full p-2"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-moon mb-1">Internal Admin Reason / Note</label>
            <textarea
              required
              rows={2}
              placeholder="e.g. Terms violation, automated scraping behavior..."
              value={reason}
              onChange={e => setReason(e.target.value)}
              className="obs-input w-full p-2"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={loading || !selectedUserId}
              className={`btn px-4 py-2 text-xs font-semibold ${
                action === 'ban' ? 'btn-danger' : 'btn-primary'
              }`}
            >
              Apply Moderation Action
            </button>
          </div>
        </form>
      </div>

      {/* Moderation History */}
      <div>
        <h4 className="font-bold text-white text-sm mb-3">Moderation History & Action Logs</h4>
        <div className="obs-card overflow-hidden border border-white/10">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/5 border-b border-white/10 text-moon font-mono uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Target User</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Moderator</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 font-sans">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-faint">
                    No moderation records found.
                  </td>
                </tr>
              ) : (
                history.map(h => (
                  <tr key={h.id} className="hover:bg-white/5">
                    <td className="px-4 py-3 font-mono text-[11px] text-faint">
                      {new Date(h.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-semibold text-white">{h.username}</td>
                    <td className="px-4 py-3">
                      <span className={`badge ${
                        h.action === 'ban' ? 'badge-ember' :
                        h.action === 'suspend' ? 'badge-flare' : 'badge-aurora'
                      }`}>
                        {h.action.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-moon max-w-xs truncate">{h.reason}</td>
                    <td className="px-4 py-3 font-mono text-indigo-300">@{h.adminUsername}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
