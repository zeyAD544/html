import React from 'react';
import { AIProviderConfig, AIProviderId } from '../../types/ai';
import { FileItem } from '../../types/ide';
import { FsService } from '../../services/fileSystem/fsService';
import { SkillService } from '../../services/skills/skillService';

interface StatusBarProps {
  activeTab: 'agent' | 'mcp' | 'skills';
  providers: Record<AIProviderId, AIProviderConfig>;
  selectedProvider: AIProviderId;
  files: FileItem[];
}

const CHANNEL: Record<StatusBarProps['activeTab'], string> = {
  agent:  'agent',
  mcp:    'mcp relay',
  skills: 'skill lib',
};

export const StatusBar: React.FC<StatusBarProps> = ({
  activeTab,
  providers,
  selectedProvider,
  files,
}) => {
  const fileCount   = FsService.getAllFilesFlat(files).length;
  const provider    = providers[selectedProvider];
  const skillCount  = SkillService.getEnabledSkills(files).length;
  const modelLabel  = provider?.selectedModel ?? provider?.name ?? '—';

  return (
    <footer className="boot boot-d4 relative z-10 shrink-0 border-t border-line bg-rail/60 backdrop-blur-xl flex items-center justify-between px-4 select-none"
      style={{ height: 'var(--status-height)' }}
    >
      {/* Left */}
      <div className="flex items-center gap-3 font-mono text-[10px] text-faint">
        {/* Channel pill */}
        <span className="text-moon tracking-wide">
          {CHANNEL[activeTab]}
        </span>

        <span className="text-line" aria-hidden>·</span>

        <span>{fileCount} file{fileCount !== 1 ? 's' : ''}</span>

        {activeTab !== 'skills' && (
          <>
            <span className="text-line hidden sm:inline" aria-hidden>·</span>
            <span className="hidden sm:inline">
              {skillCount} skill{skillCount !== 1 ? 's' : ''}
            </span>
          </>
        )}
      </div>

      {/* Right */}
      <div className="flex items-center gap-3 font-mono text-[10px]">
        <span className="text-flare/80 truncate max-w-[140px]" title={modelLabel}>
          {modelLabel}
        </span>

        {/* Live signal */}
        <span className="flex items-center gap-1.5 text-aurora">
          <span
            className="status-live-dot w-1.5 h-1.5 rounded-full bg-aurora shrink-0"
            aria-hidden
          />
          <span className="text-aurora font-semibold">live</span>
        </span>
      </div>
    </footer>
  );
};
