import React from 'react';
import { Settings, Clock, Share2, Sparkles } from 'lucide-react';
import { AIProviderConfig, AIProviderId } from '../../types/ai';
import { FileItem } from '../../types/ide';
import { ModelSwitcher } from './ModelSwitcher';

export type ActiveTab = 'agent' | 'chat' | 'history' | 'preview' | 'mcp' | 'skills';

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
  caveman: boolean;
  onToggleCaveman: () => void;
}

export const TopNavigation: React.FC<TopNavigationProps> = ({
  activeTab,
  setActiveTab,
  providers,
  selectedProvider,
  onSelectProvider,
  onSelectModel,
  onOpenSettings,
  caveman,
  onToggleCaveman,
}) => {
  return (
    <header className="relative z-30 shrink-0 h-[52px] border-b border-white/[0.06] bg-black/60 backdrop-blur-xl px-4 flex items-center justify-between">
      {/* Left: Configuration */}
      <div className="flex items-center shrink-0">
        <button
          onClick={onOpenSettings}
          className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-[12px] font-medium text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-all duration-200 whitespace-nowrap"
        >
          <Settings className="w-3.5 h-3.5 text-zinc-500" />
          <span>Configuration</span>
        </button>
      </div>

      {/* Right: Cave Man, Model Switcher, History, Share */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={onToggleCaveman}
          aria-pressed={caveman}
          title={caveman ? 'Cave Man mode ON' : 'Enable Cave Man mode'}
          className={`flex items-center gap-1 px-2 py-1.5 rounded-full font-mono text-[9px] font-bold uppercase tracking-wider border transition-all whitespace-nowrap ${
            caveman
              ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
              : 'bg-white/[0.04] border-white/[0.06] text-zinc-600 hover:text-zinc-400 hover:bg-white/[0.06]'
          }`}
        >
          <Sparkles className="w-3 h-3" />
          <span className="hidden lg:inline">Cave Man</span>
        </button>

        <ModelSwitcher
          providers={providers}
          selectedProvider={selectedProvider}
          onSelectProvider={onSelectProvider}
          onSelectModel={onSelectModel}
          onOpenSettings={onOpenSettings}
        />

        <button
          onClick={() => {}}
          className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[12px] font-medium text-zinc-500 hover:text-white hover:bg-white/[0.04] transition-all duration-200 whitespace-nowrap"
        >
          <Clock className="w-3.5 h-3.5" />
          <span>History</span>
        </button>

        <button
          onClick={() => {}}
          className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[12px] font-medium text-zinc-500 hover:text-white hover:bg-white/[0.04] transition-all duration-200 whitespace-nowrap"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>Share</span>
        </button>
      </div>
    </header>
  );
};
