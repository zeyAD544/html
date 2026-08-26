import React, { useState, useEffect } from 'react';
import { Search, Plus, UserCheck, UserX, Shield, Trash2, Key, Edit, RefreshCw, X, Check } from 'lucide-react';
import { UserProfile, UserRole, UserStatus } from '../../../types/auth';
import { AuthClient } from '../../../services/auth/authClient';

export const UserManagement: React.FC = () => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editUser, setEditUser] = useState<UserProfile | null>(null);

  // Form states
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('user');
  const [newDailyTokens, setNewDailyTokens] = useState(250000);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (roleFilter) params.append('role', roleFilter);
      if (statusFilter) params.append('status', statusFilter);
      const res = await AuthClient.request<{ success: boolean; users: UserProfile[] }>(`/api/admin/users?${params}`);
      setUsers(res.users);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [search, roleFilter, statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await AuthClient.request('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          username: newUsername,
          password: newPassword,
          role: newRole,
          dailyTokenLimit: Number(newDailyTokens),
        }),
      });
      setIsCreateOpen(false);
      setNewUsername('');
      setNewPassword('');
      fetchUsers();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    try {
      await AuthClient.request('/api/admin/users', {
        method: 'PUT',
        body: JSON.stringify(editUser),
      });
      setEditUser(null);
      fetchUsers();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDelete = async (user: UserProfile) => {
    if (!confirm(`Are you sure you want to permanently delete user "${user.username}"?`)) return;
    try {
      await AuthClient.request(`/api/admin/users?id=${user.id}`, { method: 'DELETE' });
      fetchUsers();
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header controls */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2 w-full sm:w-auto flex-1 max-w-lg">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-faint absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by username or ID..."
              className="obs-input w-full pl-9 pr-3 py-1.5 text-xs"
            />
          </div>

          <select
            value={roleFilter}
            onChange={e => setRoleFilter(e.target.value)}
            className="obs-input px-2.5 py-1.5 text-xs cursor-pointer"
          >
            <option value="">All Roles</option>
            <option value="super_admin">Super Admin</option>
            <option value="admin">Admin</option>
            <option value="moderator">Moderator</option>
            <option value="analyst">Analyst</option>
            <option value="pro">Pro</option>
            <option value="user">User</option>
          </select>

          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="obs-input px-2.5 py-1.5 text-xs cursor-pointer"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="banned">Banned</option>
          </select>
        </div>

        <button
          onClick={() => setIsCreateOpen(true)}
          className="btn btn-primary px-3 py-1.5 text-xs flex items-center gap-1.5 self-end sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New User</span>
        </button>
      </div>

      {/* Users Table */}
      <div className="obs-card overflow-hidden border border-white/10">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/5 border-b border-white/10 text-moon font-mono uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Daily Quota</th>
                <th className="px-4 py-3">Usage (Today)</th>
                <th className="px-4 py-3">Monthly Limit</th>
                <th className="px-4 py-3">Last Active</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 font-sans">
              {users.map(u => (
                <tr key={u.id} className="hover:bg-white/5 transition-colors">
                  <td className="px-4 py-3 font-semibold text-white flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-xs">
                      {u.username[0]?.toUpperCase()}
                    </div>
                    <div>
                      <div className="text-white">{u.username}</div>
                      <div className="font-mono text-[9px] text-faint">{u.id}</div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`badge ${
                      u.role === 'super_admin' ? 'badge-flare' :
                      u.role === 'admin' ? 'badge-spectrum' :
                      u.role === 'pro' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
                      u.role === 'moderator' ? 'badge-ion' : 'badge-moon'
                    }`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`badge ${
                      u.status === 'active' ? 'badge-aurora' :
                      u.status === 'suspended' ? 'badge-flare' : 'badge-ember'
                    }`}>
                      {u.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-moon">
                    {u.dailyTokenLimit.toLocaleString()} tokens
                  </td>
                  <td className="px-4 py-3 font-mono text-moon">
                    {u.usage.tokensToday.toLocaleString()} ({u.usage.requestsToday} req)
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-moon">
                    <div>{(u.usage.tokensThisMonth || 0).toLocaleString()} / {(u.monthlyTokenLimit || 0).toLocaleString()} tokens</div>
                    <div className="text-faint">{(u.usage.requestsThisMonth || 0).toLocaleString()} / {(u.monthlyRequestLimit || 0).toLocaleString()} req</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-faint">
                    {new Date(u.usage.lastActive).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => setEditUser(u)}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-moon hover:text-white"
                        title="Edit user details & limits"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(u)}
                        className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400"
                        title="Delete User"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create User Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="w-full max-w-md titanium-card p-6 border border-white/15">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-white text-base">Create New Platform User</h3>
              <button onClick={() => setIsCreateOpen(false)} className="text-faint hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div>
                <label className="block text-moon mb-1">Username</label>
                <input
                  type="text"
                  required
                  value={newUsername}
                  onChange={e => setNewUsername(e.target.value)}
                  className="obs-input w-full p-2"
                />
              </div>

              <div>
                <label className="block text-moon mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  className="obs-input w-full p-2"
                />
              </div>

              <div>
                <label className="block text-moon mb-1">Role</label>
                <select
                  value={newRole}
                  onChange={e => setNewRole(e.target.value as UserRole)}
                  className="obs-input w-full p-2"
                >
                  <option value="pro">Pro</option>
            <option value="user">User</option>
                  <option value="analyst">Analyst</option>
                  <option value="moderator">Moderator</option>
                  <option value="admin">Admin</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>

              <div>
                <label className="block text-moon mb-1">Daily Token Limit</label>
                <input
                  type="number"
                  value={newDailyTokens}
                  onChange={e => setNewDailyTokens(Number(e.target.value))}
                  className="obs-input w-full p-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsCreateOpen(false)} className="btn btn-ghost px-3 py-1.5">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary px-3 py-1.5">
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {editUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="w-full max-w-md titanium-card p-6 border border-white/15">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-white text-base">Edit User: {editUser.username}</h3>
              <button onClick={() => setEditUser(null)} className="text-faint hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="block text-moon mb-1">Role</label>
                <select
                  value={editUser.role}
                  onChange={e => setEditUser({ ...editUser, role: e.target.value as UserRole })}
                  className="obs-input w-full p-2"
                >
                  <option value="pro">Pro</option>
            <option value="user">User</option>
                  <option value="analyst">Analyst</option>
                  <option value="moderator">Moderator</option>
                  <option value="admin">Admin</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>

              <div>
                <label className="block text-moon mb-1">Status</label>
                <select
                  value={editUser.status}
                  onChange={e => setEditUser({ ...editUser, status: e.target.value as UserStatus })}
                  className="obs-input w-full p-2"
                >
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="banned">Banned</option>
                </select>
              </div>

              <div>
                <label className="block text-moon mb-1">Daily Token Limit</label>
                <input
                  type="number"
                  value={editUser.dailyTokenLimit}
                  onChange={e => setEditUser({ ...editUser, dailyTokenLimit: Number(e.target.value) })}
                  className="obs-input w-full p-2"
                />
              </div>

              <div>
                <label className="block text-moon mb-1">Reset Password (leave empty to keep current)</label>
                <input
                  type="password"
                  placeholder="New password"
                  onChange={e => setEditUser({ ...editUser, ...({ newPassword: e.target.value } as any) })}
                  className="obs-input w-full p-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditUser(null)} className="btn btn-ghost px-3 py-1.5">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary px-3 py-1.5">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
