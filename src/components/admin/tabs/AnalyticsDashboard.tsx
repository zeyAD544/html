import React, { useEffect, useState } from 'react';
import { Users, Activity, Zap, Server, AlertTriangle, TrendingUp, Cpu } from 'lucide-react';
import { AnalyticsSummary } from '../../../types/admin';
import { AuthClient } from '../../../services/auth/authClient';

export const AnalyticsDashboard: React.FC = () => {
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    AuthClient.request<{ success: boolean; analytics: AnalyticsSummary }>('/api/admin/analytics')
      .then(res => setAnalytics(res.analytics))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !analytics) {
    return (
      <div className="flex items-center justify-center p-12 text-moon">
        Loading platform telemetry...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="obs-card p-4 flex items-center justify-between border border-white/10">
          <div>
            <p className="font-mono text-[10px] text-faint uppercase tracking-wider">Total Registered</p>
            <h3 className="text-2xl font-bold text-white mt-1">{analytics.totalUsers}</h3>
            <p className="text-[11px] text-emerald-400 mt-1 flex items-center gap-1">
              <TrendingUp className="w-3 h-3" /> +{analytics.newUsersThisWeek} this week
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="obs-card p-4 flex items-center justify-between border border-white/10">
          <div>
            <p className="font-mono text-[10px] text-faint uppercase tracking-wider">Active Today</p>
            <h3 className="text-2xl font-bold text-white mt-1">{analytics.activeUsers24h}</h3>
            <p className="text-[11px] text-moon mt-1">Logged in & active</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Activity className="w-5 h-5" />
          </div>
        </div>

        <div className="obs-card p-4 flex items-center justify-between border border-white/10">
          <div>
            <p className="font-mono text-[10px] text-faint uppercase tracking-wider">Requests (24h)</p>
            <h3 className="text-2xl font-bold text-white mt-1">{analytics.totalRequestsToday.toLocaleString()}</h3>
            <p className="text-[11px] text-faint mt-1">{analytics.totalRequestsMonth.toLocaleString()} / month</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Zap className="w-5 h-5" />
          </div>
        </div>

        <div className="obs-card p-4 flex items-center justify-between border border-white/10">
          <div>
            <p className="font-mono text-[10px] text-faint uppercase tracking-wider">Token Usage (24h)</p>
            <h3 className="text-2xl font-bold text-white mt-1">{analytics.totalTokensToday.toLocaleString()}</h3>
            <p className="text-[11px] text-faint mt-1">{analytics.totalTokensMonth.toLocaleString()} / month</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-400">
            <Cpu className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Grid: Trends and Model Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Trend chart / daily table */}
        <div className="lg:col-span-2 obs-card p-5 border border-white/10 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h4 className="font-semibold text-white text-sm">7-Day Request Volume</h4>
              <p className="text-xs text-moon">Daily request telemetry across all models</p>
            </div>
            <span className="badge badge-spectrum">Real-time</span>
          </div>

          <div className="h-44 flex items-end gap-3 pt-6 px-2">
            {analytics.dailyTrend.map((d, i) => {
              const maxReq = Math.max(...analytics.dailyTrend.map(x => x.requests), 1);
              const heightPercent = Math.max(Math.round((d.requests / maxReq) * 100), 12);
              return (
                <div key={d.date} className="flex-1 flex flex-col items-center gap-2 group">
                  <div className="text-[10px] font-mono text-moon opacity-0 group-hover:opacity-100 transition-opacity">
                    {d.requests}
                  </div>
                  <div
                    style={{ height: `${heightPercent}%` }}
                    className="w-full bg-gradient-to-t from-indigo-600 to-cyan-400 rounded-t-lg transition-all group-hover:brightness-125"
                  />
                  <span className="font-mono text-[9px] text-faint">
                    {d.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Model Distribution */}
        <div className="obs-card p-5 border border-white/10">
          <h4 className="font-semibold text-white text-sm mb-1">Model Distribution</h4>
          <p className="text-xs text-moon mb-4">Requests percentage by AI engine</p>

          <div className="space-y-3">
            {Object.entries(analytics.requestsByModel).map(([model, count]) => {
              const total = Object.values(analytics.requestsByModel).reduce((a, b) => a + b, 0) || 1;
              const percent = Math.round((count / total) * 100);
              return (
                <div key={model} className="space-y-1">
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-ink truncate max-w-[140px]">{model}</span>
                    <span className="text-moon">{count} ({percent}%)</span>
                  </div>
                  <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${percent}%` }}
                      className="h-full bg-gradient-to-r from-indigo-500 to-rose-400 rounded-full"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
