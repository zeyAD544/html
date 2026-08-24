import React, { useState, useEffect } from 'react';
import { ShieldCheck, Search, Filter, Clock, User, Terminal } from 'lucide-react';
import { AuditLogEntry } from '../../../types/admin';
import { AuthClient } from '../../../services/auth/authClient';

export const AuditLogs: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    AuthClient.request<{ success: boolean; logs: AuditLogEntry[] }>('/api/admin/audit-logs')
      .then(res => setLogs(res.logs))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const filtered = logs.filter(l => 
    l.action.toLowerCase().includes(search.toLowerCase()) ||
    l.actorUsername.toLowerCase().includes(search.toLowerCase()) ||
    l.details.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-white text-sm">Administrative Audit Trail</h3>
          <p className="text-xs text-moon">Immutable chronological ledger of all platform administrative and security operations.</p>
        </div>

        <div className="relative w-72">
          <Search className="w-3.5 h-3.5 text-faint absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search action or actor..."
            className="obs-input w-full pl-9 pr-3 py-1.5 text-xs"
          />
        </div>
      </div>

      <div className="obs-card overflow-hidden border border-white/10">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/5 border-b border-white/10 text-moon font-mono uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 font-sans">
              {filtered.map(log => (
                <tr key={log.id} className="hover:bg-white/5 font-mono text-[11px]">
                  <td className="px-4 py-2.5 text-faint">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5 text-indigo-300 font-semibold">
                    @{log.actorUsername}
                    <span className="ml-1 text-[9px] text-faint font-normal">({log.actorRole})</span>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="badge badge-spectrum text-[9px]">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-moon uppercase text-[9px]">
                    {log.targetType}
                  </td>
                  <td className="px-4 py-2.5 font-sans text-xs text-ink max-w-md">
                    {log.details}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
