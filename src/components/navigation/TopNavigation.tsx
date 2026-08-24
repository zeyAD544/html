import React, { useState, useRef, useEffect } from 'react';
import { Workflow, Network, BookOpen, Settings, Shield, User, LogOut, ChevronDown } from 'lucide-react';
import { AIProviderConfig, AIProviderId } from '../../types/ai';
import { FileItem } from '../../types/ide';
import { ModelSwitcher } from './ModelSwitcher';
import { useAuth } from '../../context/AuthContext';

export type ActiveTab = 'agent' | 'mcp' | 'skills';

interface TopNavigationProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  providers: Record<AIProviderId, AIProviderConfig>;
  selectedProvider: AIProviderId;
  onSelectProvider: (providerId: AIProviderId) => void;
  onSelectModel: (providerId: AIProviderId, model: string) => void;
  onOpenSettings: () => void;
  onOpenAdmin: () => void;
  files: FileItem[];
}

export const TopNavigation: React.FC<TopNavigationProps> = ({
  activeTab,
  setActiveTab,
  providers,
  selectedProvider,
  onSelectProvider,
  onSelectModel,
  onOpenSettings,
  onOpenAdmin,
}) => {
  const { user, logout, isAdmin } = useAuth();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const tokensUsed = user?.usage.tokensToday || 0;
  const tokensLimit = user?.dailyTokenLimit || 250000;
  const percentUsed = Math.min(Math.round((tokensUsed / tokensLimit) * 100), 100);

  const requestsUsed = user?.usage.requestsToday || 0;
  const requestsLimit = user?.dailyRequestLimit || 1000;
  const requestsPercentUsed = Math.min(Math.round((requestsUsed / requestsLimit) * 100), 100);

  return (
    <header className="relative z-30 shrink-0 h-16 border-b border-white/10 bg-black/40 backdrop-blur-xl px-4 sm:px-6 flex items-center justify-between">
      {/* Left / Center Navigation Pills */}
      <nav className="flex items-center gap-1.5 p-1 bg-white/5 border border-white/10 rounded-full backdrop-blur-md">
        <button
          onClick={() => setActiveTab('agent')}
          className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
            activeTab === 'agent'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
              : 'text-moon hover:text-white hover:bg-white/5'
          }`}
        >
          <Workflow className="w-3.5 h-3.5" />
          <span>Agent Workspace</span>
        </button>

        <button
          onClick={() => setActiveTab('mcp')}
          className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
            activeTab === 'mcp'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
              : 'text-moon hover:text-white hover:bg-white/5'
          }`}
        >
          <Network className="w-3.5 h-3.5" />
          <span>MCP Servers</span>
        </button>

        <button
          onClick={() => setActiveTab('skills')}
          className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
            activeTab === 'skills'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
              : 'text-moon hover:text-white hover:bg-white/5'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Skill Library</span>
        </button>
      </nav>

      {/* Right Controls: Model Switcher, Admin Button, Profile, Settings */}
      <div className="flex items-center gap-3">
        {/* Model Switcher */}
        <ModelSwitcher
          providers={providers}
          selectedProvider={selectedProvider}
          onSelectProvider={onSelectProvider}
          onSelectModel={onSelectModel}
          onOpenSettings={onOpenSettings}
        />

        {/* Admin Dashboard Launcher (If Authorized) */}
        {isAdmin && (
          <button
            onClick={onOpenAdmin}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-rose-500/20 to-indigo-500/20 border border-rose-500/30 text-rose-300 hover:text-white hover:border-rose-500/60 transition-all font-semibold text-xs shadow-lg shadow-rose-500/10"
            title="Open Admin Control Center"
          >
            <Shield className="w-3.5 h-3.5 text-rose-400" />
            <span className="hidden sm:inline">Admin Panel</span>
          </button>
        )}

        {/* Settings button */}
        <button
          onClick={onOpenSettings}
          aria-label="Settings"
          className="p-2 rounded-full titanium-pill text-moon hover:text-white"
        >
          <Settings className="w-4 h-4" />
        </button>

        {/* User Account Pill Dropdown */}
        <div className="relative" ref={userMenuRef}>
          <button
            onClick={() => setIsUserMenuOpen(v => !v)}
            className="titanium-pill flex items-center gap-2 px-2.5 py-1.5 text-xs text-white"
          >
            <div className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-[11px] shadow-sm">
              {user?.username[0]?.toUpperCase() || 'U'}
            </div>
            <span className="font-medium hidden sm:inline max-w-[100px] truncate">
              {user?.username}
            </span>
            <ChevronDown className="w-3 h-3 text-moon" />
          </button>

          {isUserMenuOpen && (
            <div className="absolute right-0 mt-2 w-64 titanium-popover p-3 z-50 text-xs animate-popover">
              <div className="pb-2.5 border-b border-white/10 mb-2.5">
                <div className="font-semibold text-white truncate">{user?.username}</div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="badge badge-spectrum text-[9px] uppercase font-mono">
                    {user?.role}
                  </span>
                  <span className="badge badge-aurora text-[9px] uppercase font-mono">
                    {user?.status}
                  </span>
                </div>
              </div>

              {/* Quota consumption meters */}
              <div className="space-y-2.5 pb-2.5 border-b border-white/10 mb-2.5 font-mono">
                {/* Tokens meter */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-moon">
                    <span>Daily Tokens</span>
                    <span>{tokensUsed.toLocaleString()} / {tokensLimit.toLocaleString()}</span>
                  </div>
                  <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${percentUsed}%` }}
                      className={`h-full rounded-full transition-all ${percentUsed > 85 ? 'bg-rose-500' : 'bg-gradient-to-r from-emerald-500 to-indigo-500'}`}
                    />
                  </div>
                </div>

                {/* Requests meter */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-moon">
                    <span>Daily Requests</span>
                    <span>{requestsUsed.toLocaleString()} / {requestsLimit.toLocaleString()}</span>
                  </div>
                  <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${requestsPercentUsed}%` }}
                      className={`h-full rounded-full transition-all ${requestsPercentUsed > 85 ? 'bg-rose-500' : 'bg-gradient-to-r from-cyan-500 to-purple-500'}`}
                    />
                  </div>
                </div>
              </div>

              {isAdmin && (
                <button
                  onClick={() => { setIsUserMenuOpen(false); onOpenAdmin(); }}
                  className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-white/5 text-rose-300 hover:text-white text-left font-medium"
                >
                  <Shield className="w-3.5 h-3.5 text-rose-400" />
                  <span>Admin Dashboard</span>
                </button>
              )}

              <button
                onClick={() => { setIsUserMenuOpen(false); logout(); }}
                className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-rose-500/10 text-rose-400 text-left font-medium"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
