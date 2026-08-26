import React, { useRef, useEffect, useState } from 'react';
import {
  MessageSquare, Workflow, Network, BookOpen, Settings,
  HelpCircle, ChevronDown, LogOut, Shield, BarChart3, Layers,
} from 'lucide-react';
import { ActiveTab } from '../navigation/TopNavigation';
import { useAuth } from '../../context/AuthContext';

interface LeftSidebarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onOpenSettings: () => void;
  onOpenAdmin?: () => void;
  isAdmin?: boolean;
}

const NAV_ITEMS: {
  id: ActiveTab;
  icon: React.FC<React.SVGProps<SVGSVGElement>>;
  label: string;
}[] = [
  { id: 'chat',     icon: MessageSquare, label: 'Chat' },
  { id: 'agent',    icon: Workflow,      label: 'Agents' },
  { id: 'mcp',      icon: Network,       label: 'Integrations' },
  { id: 'skills',   icon: BookOpen,      label: 'Knowledge Base' },
  { id: 'history',  icon: BarChart3,     label: 'Analytics' },
  { id: 'preview',  icon: Layers,        label: 'Preview' },
];

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activeTab,
  setActiveTab,
  onOpenSettings,
  onOpenAdmin,
  isAdmin,
}) => {
  const { user, logout } = useAuth();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <aside className="w-[260px] shrink-0 h-full flex flex-col bg-black border-r border-white/[0.06] select-none">
      {/* ── Brand ── */}
      <div className="flex items-center gap-3 px-5 py-5 border-b border-white/[0.06]">
        <div className="w-9 h-9 rounded-lg bg-[#ef233c] flex items-center justify-center shadow-lg shadow-[#ef233c]/25 rotate-45">
          <span className="text-white font-bold text-sm -rotate-45" style={{ fontFamily: '"Manrope", sans-serif' }}>
            Z
          </span>
        </div>
        <div className="flex flex-col">
          <span className="text-white font-bold text-[15px] leading-tight tracking-tight" style={{ fontFamily: '"Manrope", sans-serif' }}>
            ZeyAD
          </span>
          <span className="text-[10px] text-zinc-500 font-mono uppercase tracking-widest leading-none mt-0.5">
            IDE
          </span>
        </div>
      </div>

      {/* ── Navigation ── */}
      <nav className="flex-1 py-3 px-3 space-y-0.5 overflow-y-auto panel-scroll">
        {NAV_ITEMS.map(({ id, icon: Icon, label }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={[
                'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all duration-150',
                active
                  ? 'bg-[#ef233c]/10 text-[#ef233c] border border-[#ef233c]/20'
                  : 'text-zinc-500 hover:text-white hover:bg-white/[0.04] border border-transparent',
              ].join(' ')}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={active ? 2 : 1.5} />
              <span className="text-[13px] font-medium">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* ── Bottom Section ── */}
      <div className="px-3 pb-4 space-y-1 border-t border-white/[0.06] pt-3">
        <button
          onClick={onOpenSettings}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-zinc-500 hover:text-white hover:bg-white/[0.04] transition-all duration-150"
        >
          <Settings className="w-[18px] h-[18px] shrink-0" strokeWidth={1.5} />
          <span className="text-[13px] font-medium">Settings</span>
        </button>

        <button
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-zinc-500 hover:text-white hover:bg-white/[0.04] transition-all duration-150"
        >
          <HelpCircle className="w-[18px] h-[18px] shrink-0" strokeWidth={1.5} />
          <span className="text-[13px] font-medium">Help & Support</span>
        </button>

        {isAdmin && onOpenAdmin && (
          <button
            onClick={onOpenAdmin}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-zinc-500 hover:text-white hover:bg-white/[0.04] transition-all duration-150"
          >
            <Shield className="w-[18px] h-[18px] shrink-0 text-[#ef233c]" strokeWidth={1.5} />
            <span className="text-[13px] font-medium">Admin Panel</span>
          </button>
        )}

        {/* ── User Profile ── */}
        <div className="relative pt-2 border-t border-white/[0.06] mt-2" ref={userMenuRef}>
          <button
            onClick={() => setUserMenuOpen(v => !v)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.04] transition-all duration-150"
          >
            <div className="w-8 h-8 rounded-full bg-[#ef233c] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-lg shadow-[#ef233c]/20">
              {user?.username?.[0]?.toUpperCase() || 'U'}
            </div>
            <div className="flex-1 min-w-0 text-left">
              <div className="text-[13px] font-medium text-white truncate">
                {user?.username}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#ef233c]/15 text-[#ff4d6a] border border-[#ef233c]/20">
                  {user?.role || 'user'}
                </span>
                <span className="text-[9px] font-mono text-zinc-600">plan</span>
              </div>
            </div>
            <ChevronDown className={`w-3.5 h-3.5 text-zinc-600 transition-transform ${userMenuOpen ? 'rotate-180' : ''}`} />
          </button>

          {userMenuOpen && (
            <div className="absolute bottom-full left-0 right-0 mb-2 mx-1 titanium-popover p-2 animate-popover">
              <button
                onClick={() => { setUserMenuOpen(false); logout(); }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[#ef233c] hover:bg-[#ef233c]/10 text-[12px] font-medium transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
