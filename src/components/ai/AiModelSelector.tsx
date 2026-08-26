import React from 'react';
import { Sparkles, ChevronDown } from 'lucide-react';
import { AIProviderConfig, AIProviderId } from '../../types/ai';

interface AiModelSelectorProps {
  selectedProvider: AIProviderId;
  providers: Record<AIProviderId, AIProviderConfig>;
  onSelectProvider: (providerId: AIProviderId) => void;
  onSelectModel: (providerId: AIProviderId, model: string) => void;
  onOpenSettings: () => void;
}

export const AiModelSelector: React.FC<AiModelSelectorProps> = ({
  selectedProvider,
  providers,
  onSelectProvider,
  onSelectModel,
  onOpenSettings
}) => {
  const activeConfig = providers[selectedProvider];
  const allProviders = Object.keys(providers) as AIProviderId[];

  return (
    <div className="flex items-center gap-2 p-2 bg-void border-b border-line">
      {/* Provider Selector */}
      <div className="flex-1 relative">
        <select
          value={selectedProvider}
          onChange={(e) => onSelectProvider(e.target.value as AIProviderId)}
          className="w-full bg-raised border border-edge rounded px-2 py-1 text-xs text-spectrum font-medium appearance-none cursor-pointer outline-none hover:border-spectrum transition-colors pr-6"
        >
          {allProviders.map((pid) => (
            <option key={pid} value={pid} className="bg-panel text-white">
              {providers[pid].name}
            </option>
          ))}
        </select>
        <ChevronDown className="w-3 h-3 text-moon absolute right-2 top-2 pointer-events-none" />
      </div>

      {/* Model Selector */}
      <div className="flex-1 relative">
        <select
          value={activeConfig?.selectedModel || ''}
          onChange={(e) => onSelectModel(selectedProvider, e.target.value)}
          className="w-full bg-raised border border-edge rounded px-2 py-1 text-xs text-ink appearance-none cursor-pointer outline-none hover:border-spectrum transition-colors pr-6 truncate"
        >
          {activeConfig?.customModels.map((model) => (
            <option key={model} value={model} className="bg-panel text-white">
              {model}
            </option>
          ))}
        </select>
        <ChevronDown className="w-3 h-3 text-moon absolute right-2 top-2 pointer-events-none" />
      </div>

      {/* Key configure shortcut */}
      <button
        onClick={onOpenSettings}
        title="Configure API Keys in Settings"
        className="p-1 text-moon hover:text-spectrum hover:bg-raised rounded transition-colors"
      >
        <Sparkles className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
