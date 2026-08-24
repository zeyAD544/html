import React, { useState, useRef, useEffect } from 'react';
import { 
  Sparkles, 
  ChevronDown, 
  Search, 
  Check, 
  Cpu, 
  Zap, 
  Key, 
  Flame, 
  Globe, 
  Bot,
  Lock
} from 'lucide-react';
import { AIProviderConfig, AIProviderId, AIModelOption } from '../../types/ai';
import { AVAILABLE_MODELS } from '../../services/ai/aiService';
import { usePlatform } from '../../context/PlatformContext';

interface ModelSwitcherProps {
  providers: Record<AIProviderId, AIProviderConfig>;
  selectedProvider: AIProviderId;
  onSelectProvider: (providerId: AIProviderId) => void;
  onSelectModel: (providerId: AIProviderId, model: string) => void;
  onOpenSettings: () => void;
}

const PROVIDER_NAMES: Record<AIProviderId, string> = {
  gemini: 'Google Gemini',
  openai: 'OpenAI',
  anthropic: 'Anthropic Claude',
  deepseek: 'DeepSeek',
  groq: 'Groq',
  ollama: 'Ollama (Local)',
  openrouter: 'OpenRouter',
  felo: 'Felo API',
  custom: 'Custom Server',
};

const PROVIDER_ICONS: Record<AIProviderId, React.ElementType> = {
  gemini: Sparkles,
  openai: Bot,
  anthropic: Flame,
  deepseek: Cpu,
  groq: Zap,
  ollama: Cpu,
  openrouter: Globe,
  felo: Sparkles,
  custom: Key,
};

export const ModelSwitcher: React.FC<ModelSwitcherProps> = ({
  providers,
  selectedProvider,
  onSelectProvider,
  onSelectModel,
  onOpenSettings,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { enabledModelIds } = usePlatform();

  const activeConfig = providers[selectedProvider];
  const activeModelId = activeConfig?.selectedModel || 'gemini-2.0-flash';
  
  const currentModelOption = AVAILABLE_MODELS.find(
    m => m.provider === selectedProvider && m.id === activeModelId
  ) || {
    id: activeModelId,
    name: activeModelId,
    provider: selectedProvider,
    description: 'Active model',
  };

  const ProviderIcon = PROVIDER_ICONS[selectedProvider] || Bot;

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filter models: by search AND only admin-enabled (if list is non-empty)
  const filteredModels = AVAILABLE_MODELS.filter(m => {
    const matchesSearch = (
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      m.id.toLowerCase().includes(search.toLowerCase()) ||
      PROVIDER_NAMES[m.provider]?.toLowerCase().includes(search.toLowerCase())
    );
    return matchesSearch;
  });

  // Mark models as disabled if admin has restricted them
  const isModelEnabled = (modelId: string) =>
    enabledModelIds.length === 0 || enabledModelIds.includes(modelId);

  // Group models by provider
  const modelsByProvider = filteredModels.reduce((acc, m) => {
    if (!acc[m.provider]) acc[m.provider] = [];
    acc[m.provider].push(m);
    return acc;
  }, {} as Record<AIProviderId, AIModelOption[]>);

  const handleSelect = (providerId: AIProviderId, modelId: string) => {
    onSelectProvider(providerId);
    onSelectModel(providerId, modelId);
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        onClick={() => setIsOpen(v => !v)}
        className="titanium-pill flex items-center gap-2.5 px-3.5 py-1.5 cursor-pointer text-ink hover:text-white"
        aria-label="Switch AI Model"
      >
        <div className="w-5 h-5 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center border border-indigo-500/30">
          <ProviderIcon className="w-3 h-3" />
        </div>
        <div className="flex flex-col items-start text-left">
          <span className="font-mono text-[9px] uppercase tracking-wider text-moon leading-none">
            {PROVIDER_NAMES[selectedProvider]}
          </span>
          <span className="font-semibold text-xs text-white leading-tight truncate max-w-[140px] sm:max-w-[180px]">
            {currentModelOption.name}
          </span>
        </div>
        <ChevronDown className={`w-3.5 h-3.5 text-moon transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Popover Menu */}
      {isOpen && (
        <div className="absolute top-full left-0 sm:left-auto sm:right-0 mt-2 w-80 sm:w-96 titanium-popover z-50 p-3 animate-popover">
          {/* Search bar */}
          <div className="relative mb-3">
            <Search className="w-3.5 h-3.5 text-faint absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search models or providers..."
              className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-ink placeholder-faint outline-none focus:border-indigo-500/50"
              autoFocus
            />
          </div>

          {/* Model List Grouped */}
          <div className="max-h-80 overflow-y-auto space-y-4 pr-1">
            {(Object.keys(modelsByProvider) as AIProviderId[]).map(providerId => {
              const pModels = modelsByProvider[providerId];
              if (!pModels || pModels.length === 0) return null;

              const PIcon = PROVIDER_ICONS[providerId] || Bot;
              const hasApiKey = !!providers[providerId]?.apiKey || providerId === 'ollama';

              return (
                <div key={providerId} className="space-y-1">
                  <div className="flex items-center justify-between px-2 py-1">
                    <div className="flex items-center gap-1.5">
                      <PIcon className="w-3 h-3 text-indigo-400" />
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-moon">
                        {PROVIDER_NAMES[providerId]}
                      </span>
                    </div>
                    {!hasApiKey && (
                      <button
                        onClick={onOpenSettings}
                        className="font-mono text-[9px] text-rose-400 hover:underline"
                      >
                        Set API Key
                      </button>
                    )}
                  </div>

                  <div className="space-y-0.5">
                    {pModels.map(model => {
                      const isSelected = selectedProvider === providerId && activeModelId === model.id;
                      const enabled = isModelEnabled(model.id);

                      return (
                        <button
                          key={model.id}
                          onClick={() => enabled && handleSelect(providerId, model.id)}
                          disabled={!enabled}
                          title={!enabled ? 'Disabled by administrator' : undefined}
                          className={`w-full flex items-center justify-between p-2 rounded-xl text-left transition-all ${
                            !enabled
                              ? 'opacity-40 cursor-not-allowed border border-transparent text-faint'
                              : isSelected 
                              ? 'bg-indigo-600/20 border border-indigo-500/30 text-white' 
                              : 'hover:bg-white/5 text-moon hover:text-ink border border-transparent'
                          }`}
                        >
                          <div className="flex flex-col min-w-0 pr-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium text-xs truncate">
                                {model.name}
                              </span>
                              {model.recommended && enabled && (
                                <span className="px-1.5 py-0.5 rounded-full text-[8px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                                  BEST
                                </span>
                              )}
                              {!enabled && (
                                <span className="px-1.5 py-0.5 rounded-full text-[8px] font-mono bg-rose-500/15 text-rose-400 border border-rose-500/25">
                                  DISABLED
                                </span>
                              )}
                            </div>
                            {model.description && (
                              <span className="text-[10px] text-faint truncate">
                                {model.description}
                              </span>
                            )}
                          </div>
                          {isSelected && enabled && <Check className="w-4 h-4 text-indigo-400 shrink-0" />}
                          {!enabled && <Lock className="w-3 h-3 text-rose-400/60 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer Settings Link */}
          <div className="mt-3 pt-2 border-t border-white/10 flex items-center justify-between">
            <span className="text-[10px] text-faint">Need custom models?</span>
            <button
              onClick={() => { setIsOpen(false); onOpenSettings(); }}
              className="text-[11px] font-medium text-indigo-400 hover:text-indigo-300 transition-colors"
            >
              Configure API Keys →
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
