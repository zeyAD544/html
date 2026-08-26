import React from 'react';
import { Workflow, Network, Settings, BookOpen } from 'lucide-react';

type ActiveTab = 'agent' | 'mcp' | 'skills';

interface ActivityBarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onOpenSettings: () => void;
}

const TABS: {
  id: ActiveTab;
  icon: React.FC<React.SVGProps<SVGSVGElement>>;
  label: string;
  activeColor: string;
  activeBg: string;
  notchCls: string;
}[] = [
  {
    id: 'agent',
    icon: Workflow,
    label: 'Agent',
    activeColor: 'text-flare',
    activeBg: 'bg-flare/10',
    notchCls: 'bg-flare shadow-[0_0_12px_rgba(244,114,182,0.5)]',
  },
  {
    id: 'mcp',
    icon: Network,
    label: 'MCP',
    activeColor: 'text-ion',
    activeBg: 'bg-ion/10',
    notchCls: 'bg-ion shadow-[0_0_12px_rgba(45,212,191,0.5)]',
  },
  {
    id: 'skills',
    icon: BookOpen,
    label: 'Skills',
    activeColor: 'text-spectrum',
    activeBg: 'bg-spectrum/10',
    notchCls: 'bg-spectrum shadow-[0_0_12px_rgba(168,85,247,0.5)]',
  },
];

export const ActivityBar: React.FC<ActivityBarProps> = ({
  activeTab,
  setActiveTab,
  onOpenSettings,
}) => (
  <nav
    aria-label="Primary navigation"
    className="boot modern-surface relative z-10 w-[3.5rem] flex flex-col justify-between items-center py-2 shrink-0 select-none"
  >
    {/* Top: brand + tabs */}
    <div className="flex flex-col items-center w-full gap-1.5">

      {/* Brand mark */}
      <div
        className="flex flex-col items-center justify-center w-full py-2.5 mb-0.5"
        aria-label="ZeyAD IDE"
      >
        <span
          className="text-[16px] font-bold leading-none text-flare tracking-tight"
          style={{ fontFamily: '"IBM Plex Sans", sans-serif' }}
          aria-hidden
        >
          Z
        </span>
        <span className="mt-1 text-[7px] font-mono uppercase tracking-[0.22em] text-faint leading-none">
          ide
        </span>
      </div>

      {/* Hairline separator */}
      <div className="w-6 h-px bg-line mx-auto" aria-hidden />

      {/* Tab buttons */}
      <div
        role="tablist"
        aria-orientation="vertical"
        className="flex flex-col items-center w-full mt-0.5 gap-0.5"
      >
        {TABS.map(({ id, icon: Icon, label, activeColor, activeBg, notchCls }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              role="tab"
              id={`tab-${id}`}
              aria-selected={active}
              aria-controls={`panel-${id}`}
              onClick={() => setActiveTab(id)}
              aria-label={label}
              className={[
                'interactive relative w-full flex flex-col items-center justify-center gap-1 py-2.5',
                active
                  ? `${activeColor} ${activeBg}`
                  : 'text-faint hover:text-moon hover:bg-raised/35',
              ].join(' ')}
            >
              {/* Active notch */}
              {active && (
                <span
                  aria-hidden
                  className={`notch-live absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[2.5px] rounded-r-full ${notchCls}`}
                />
              )}

              <Icon
                width={16}
                height={16}
                strokeWidth={active ? 2.3 : 1.7}
                aria-hidden
              />
              <span
                className={[
                  'font-mono text-[7.5px] uppercase tracking-widest leading-none',
                  active ? 'opacity-100' : 'opacity-45',
                ].join(' ')}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </div>

    {/* Bottom: settings */}
    <button
      onClick={onOpenSettings}
      aria-label="Open settings"
      className="interactive w-full flex flex-col items-center justify-center gap-1 py-2.5 text-faint hover:text-moon hover:bg-raised/35 mb-0.5"
    >
      <Settings width={15} height={15} strokeWidth={1.7} aria-hidden />
      <span className="font-mono text-[7.5px] uppercase tracking-widest leading-none opacity-45">
        Setup
      </span>
    </button>
  </nav>
);
