import React, { useState, useEffect } from 'react';
import { Save, Gauge, Zap, Users } from 'lucide-react';
import type { PlatformSettings, PlatformLimits } from '../../../types/admin.ts';
import { AuthClient } from '../../../services/auth/authClient';

export const UsageLimits: React.FC = () => {
  const [limits, setLimits] = useState<PlatformLimits | null>(null);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    AuthClient.request<{ success: boolean; settings: PlatformSettings }>('/api/admin/settings')
      .then(res => setLimits(res.settings.limits))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!limits) return;
    try {
      await AuthClient.request('/api/admin/settings', {
        method: 'POST',
        body: JSON.stringify({ limits }),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err: any) {
      alert(err.message);
    }
  };

  if (loading || !limits) {
    return <div className="p-8 text-moon text-xs">Loading platform limits...</div>;
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-3xl text-xs">
      <div>
        <h3 className="font-bold text-white text-sm">Platform Quotas, Rate Limiting & Request Limits</h3>
        <p className="text-moon mt-0.5">Configure global token budgets, daily request caps, and per-user rate limits. Enforced automatically on all incoming API calls.</p>
      </div>

      {/* Global Platform Caps */}
      <div className="obs-card p-5 border border-white/10 space-y-5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <Gauge className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-semibold text-white font-mono uppercase text-[10px] tracking-wider">Global Platform Caps</h4>
            <p className="text-faint text-[10px]">Hard ceiling applied across all users combined.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-moon mb-1.5 font-mono text-[10px] uppercase tracking-wide">Daily Token Budget</label>
            <input
              type="number"
              value={limits.globalDailyTokens}
              onChange={e => setLimits({ ...limits, globalDailyTokens: Number(e.target.value) })}
              className="obs-input w-full p-2 font-mono"
            />
          </div>
          <div>
            <label className="block text-moon mb-1.5 font-mono text-[10px] uppercase tracking-wide">Monthly Token Budget</label>
            <input
              type="number"
              value={limits.globalMonthlyTokens}
              onChange={e => setLimits({ ...limits, globalMonthlyTokens: Number(e.target.value) })}
              className="obs-input w-full p-2 font-mono"
            />
          </div>
          <div>
            <label className="block text-moon mb-1.5 font-mono text-[10px] uppercase tracking-wide">Daily Request Cap</label>
            <input
              type="number"
              value={limits.globalDailyRequests}
              onChange={e => setLimits({ ...limits, globalDailyRequests: Number(e.target.value) })}
              className="obs-input w-full p-2 font-mono"
            />
          </div>
        </div>
      </div>

      {/* Default Per-User Allocations */}
      <div className="obs-card p-5 border border-white/10 space-y-5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-semibold text-white font-mono uppercase text-[10px] tracking-wider">Default Per-User Allocations</h4>
            <p className="text-faint text-[10px]">Applied automatically to every new user. Existing limits can be overridden per-user in User Management.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-moon mb-1.5 font-mono text-[10px] uppercase tracking-wide">Daily Token Limit / User</label>
            <div className="relative">
              <input
                type="number"
                value={limits.defaultUserDailyTokens}
                onChange={e => setLimits({ ...limits, defaultUserDailyTokens: Number(e.target.value) })}
                className="obs-input w-full p-2 pr-16 font-mono"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-faint text-[10px] font-mono">tokens</span>
            </div>
          </div>

          <div>
            <label className="block text-moon mb-1.5 font-mono text-[10px] uppercase tracking-wide">Monthly Token Limit / User</label>
            <div className="relative">
              <input
                type="number"
                value={limits.defaultUserMonthlyTokens}
                onChange={e => setLimits({ ...limits, defaultUserMonthlyTokens: Number(e.target.value) })}
                className="obs-input w-full p-2 pr-16 font-mono"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-faint text-[10px] font-mono">tokens</span>
            </div>
          </div>

          <div>
            <label className="block text-moon mb-1.5 font-mono text-[10px] uppercase tracking-wide">Daily Request Limit / User</label>
            <div className="relative">
              <input
                type="number"
                value={limits.defaultUserDailyRequests}
                onChange={e => setLimits({ ...limits, defaultUserDailyRequests: Number(e.target.value) })}
                className="obs-input w-full p-2 pr-16 font-mono"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-faint text-[10px] font-mono">req/day</span>
            </div>
          </div>

          <div>
            <label className="block text-moon mb-1.5 font-mono text-[10px] uppercase tracking-wide">Rate Limit / User / Minute</label>
            <div className="relative">
              <input
                type="number"
                value={limits.rateLimitPerMinPerUser}
                onChange={e => setLimits({ ...limits, rateLimitPerMinPerUser: Number(e.target.value) })}
                className="obs-input w-full p-2 pr-16 font-mono"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-faint text-[10px] font-mono">req/min</span>
            </div>
          </div>
        </div>
      </div>

      {/* Live Quota Summary */}
      <div className="obs-card p-5 border border-white/10 space-y-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Zap className="w-4 h-4" />
          </div>
          <h4 className="font-semibold text-white font-mono uppercase text-[10px] tracking-wider">Live Quota Summary</h4>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Daily Tokens', val: limits.globalDailyTokens.toLocaleString(), sub: 'global cap' },
            { label: 'Monthly Tokens', val: limits.globalMonthlyTokens.toLocaleString(), sub: 'global cap' },
            { label: 'Daily Requests', val: limits.globalDailyRequests.toLocaleString(), sub: 'global cap' },
            { label: 'Rate Limit', val: `${limits.rateLimitPerMinPerUser}/min`, sub: 'per user' },
          ].map(({ label, val, sub }) => (
            <div key={label} className="p-3 bg-white/5 rounded-xl text-center">
              <div className="font-mono font-bold text-white text-sm">{val}</div>
              <div className="text-[10px] text-moon mt-0.5">{label}</div>
              <div className="text-[9px] text-faint font-mono uppercase">{sub}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button type="submit" className="btn btn-primary px-4 py-2 text-xs flex items-center gap-2">
          <Save className="w-3.5 h-3.5" />
          <span>Save Quota Rules</span>
        </button>
        {saved && <span className="text-xs text-emerald-400 font-medium">✓ Quotas updated successfully!</span>}
      </div>
    </form>
  );
};
