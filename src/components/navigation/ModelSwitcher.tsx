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
import { FreeModelService } from '../../services/ai/freeModelService';
import { usePlatform } from '../../context/PlatformContext';
import { useAuth } from '../../context/AuthContext';
import { agentModelAllowed } from '../../services/ai/modelAccess';


interface ModelSwitcherProps {
  providers: Record<AIProviderId, AIProviderConfig>;
  selectedProvider: AIProviderId;
  onSelectProvider: (providerId: AIProviderId) => void;
  onSelectModel: (providerId: AIProviderId, model: string) => void;
  onOpenSettings: () => void;
  /** Which way the popover opens — use "up" near the bottom of the screen. */
  direction?: 'up' | 'down';
  /** 'agent' locks non-free models for users without the VIP (or staff) role. */
  mode?: 'chat' | 'agent';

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
  direction = 'down',
  mode = 'chat',

}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { managedModels } = usePlatform();
  const { user } = useAuth();
  const [freeModelId, setFreeModelId] = useState<string | null>(null);
  const [freeUsage, setFreeUsage] = useState<{ tokensToday: number; dailyTokenLimit: number; tokensThisMonth: number; monthlyTokenLimit: number } | null>(null);

  // Load (and refresh) the admin-designated free model whenever the picker opens
  useEffect(() => {
    if (!isOpen) return;
    FreeModelService.getInfo(true)
      .then(info => {
        setFreeModelId(info?.modelId ?? null);
        setFreeUsage(info ? { tokensToday: info.tokensToday, dailyTokenLimit: info.dailyTokenLimit, tokensThisMonth: info.tokensThisMonth || 0, monthlyTokenLimit: info.monthlyTokenLimit || 0 } : null);
      })
      .catch(() => {});
  }, [isOpen]);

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

  const matchesSearch = (name: string, id: string, provider: string) => (
    name.toLowerCase().includes(search.toLowerCase()) ||
    id.toLowerCase().includes(search.toLowerCase()) ||
    PROVIDER_NAMES[provider as AIProviderId]?.toLowerCase().includes(search.toLowerCase())
  );

  // ── What's visible ──────────────────────────────────────────────────────
  // 1. Platform models: the admin-curated catalog — always shown.
  // 2. Built-in catalogs: shown ONLY for providers where the user added
  //    their own API key (Ollama is local, so always shown).
  const rankOf = (roles?: string[]): string => {
    if (!roles || roles.length === 0) return 'user';
    if (roles.includes('user')) return 'user';
    if (roles.includes('pro')) return 'pro';
    return 'staff';
  };

  const rankBadge = (rank: string) =>
    rank === 'user'
      ? { label: 'MEMBER', cls: 'bg-sky-500/15 text-sky-300 border border-sky-500/25' }
      : rank === 'pro'
        ? { label: 'PRO', cls: 'bg-amber-500/15 text-amber-300 border border-amber-500/25' }
        : { label: 'STAFF', cls: 'bg-violet-500/15 text-violet-300 border border-violet-500/25' };

  const userRole = user?.role || 'user';
  const staffRoles = ['super_admin', 'admin', 'moderator', 'analyst'];
  const rankSatisfied = (rank: string) =>
    rank === 'user' ||
    (rank === 'pro' && (userRole === 'pro' || staffRoles.includes(userRole))) ||
    (rank === 'staff' && staffRoles.includes(userRole));

  const platformModels = managedModels
    .filter(m => m.enabled && m.isPublic)
    .filter(m => matchesSearch(m.name, m.id, m.provider))
    .map(m => ({
      id: m.id,
      name: m.name,
      provider: m.provider as AIProviderId,
      description: m.description || '',
      isPlatform: true,
      rank: rankOf(m.allowedRoles as string[] | undefined),
    }));

  // Group platform models by their assigned rank (Member → Pro → Staff).
  const RANK_ORDER = ['user', 'pro', 'staff'] as const;
  const RANK_SECTION: Record<string, string> = {
    user: 'Member Models',
    pro: 'Pro Models',
    staff: 'Staff Models',
  };

  const providerHasOwnKey = (pid: AIProviderId) =>
    !!providers[pid]?.apiKey?.trim();

  const modelsByProvider = AVAILABLE_MODELS
    .filter(m => providerHasOwnKey(m.provider))
    .filter(m => matchesSearch(m.name, m.id, m.provider))
    .reduce((acc, m) => {
      if (!acc[m.provider]) acc[m.provider] = [];
      acc[m.provider].push(m);
      return acc;
    }, {} as Record<AIProviderId, AIModelOption[]>);

  const handleSelect = (providerId: AIProviderId, modelId: string) => {
    onSelectProvider(providerId);
    onSelectModel(providerId, modelId);
    // Pre-warm the access cache so the first request is instant
    FreeModelService.preloadModelAccess(modelId);
    setIsOpen(false);
  };

  // Agent-mode restriction: ONLY the free model (or local Ollama) works
  // for users without the Pro/staff role — own API keys don't bypass this.
  const lockedInAgent = (providerId: AIProviderId, modelId: string) =>
    mode === 'agent' &&
    !agentModelAllowed({ role: user?.role, providerId, modelId, freeModelId });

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
            {/* Never expose provider names to users — show a neutral label. */}
            AI Model
          </span>
          <span className="font-semibold text-xs leading-tight truncate max-w-[140px] sm:max-w-[180px] text-white">
            {currentModelOption.name}
          </span>
        </div>
        <ChevronDown className={`w-3.5 h-3.5 text-moon transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Popover Menu */}
      {isOpen && (
        <div className={`absolute ${direction === 'up' ? 'bottom-full mb-2' : 'top-full mt-2'} left-0 sm:left-auto sm:right-0 w-80 sm:w-96 titanium-popover z-50 p-3 animate-popover`}>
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
            {platformModels.length > 0 && RANK_ORDER.map(rank => {
              const rankModels = platformModels.filter(m => m.rank === rank);
              if (rankModels.length === 0) return null;
              return (
                <div key={rank} className="space-y-1">
                  <div className="flex items-center justify-between px-2 py-1">
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="w-3 h-3 text-emerald-400" />
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-moon">
                        {RANK_SECTION[rank]}
                      </span>
                    </div>
                    <span className="font-mono text-[9px] text-faint">no key needed</span>
                  </div>
                  <div className="space-y-0.5">
                    {rankModels.map(model => {
                      const isSelected = selectedProvider === model.provider && activeModelId === model.id;
                      const rankLocked = !rankSatisfied(model.rank);
                      const agentLocked = lockedInAgent(model.provider, model.id);
                      const locked = rankLocked || agentLocked;
                      const badge = rankBadge(model.rank);
                      return (
                        <button
                          key={model.id}
                          onClick={() => !locked && handleSelect(model.provider, model.id)}
                          disabled={locked}
                          title={rankLocked
                            ? `This model requires the ${badge.label} rank — contact ZeyAD to upgrade.`
                            : agentLocked
                              ? 'Chat only — the Pro rank (or your own API key) unlocks this model in Agent mode. The FREE model works everywhere.'
                              : undefined}
                          className={`w-full flex items-center justify-between p-2 rounded-xl text-left transition-all ${
                            locked
                              ? 'opacity-45 cursor-not-allowed text-faint border border-transparent'
                              : isSelected
                                ? 'bg-indigo-600/20 border border-indigo-500/30 text-white'
                                : 'hover:bg-white/5 text-moon hover:text-ink border border-transparent'
                          }`}
                        >
                          <div className="flex flex-col min-w-0 pr-2">
                            <div className="flex items-center gap-1.5">
                              {/* Display name only — internal IDs stay hidden */}
                              <span className="font-medium text-xs truncate">{model.name}</span>
                              <span className={`px-1.5 py-0.5 rounded-full text-[8px] font-mono shrink-0 ${badge.cls}`}>
                                {badge.label}
                              </span>
                              {model.id === freeModelId && (
                                <span
                                  className="px-1.5 py-0.5 rounded-full text-[8px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                                  title={freeUsage ? `Free to use — ${freeUsage.tokensToday.toLocaleString()} / ${freeUsage.dailyTokenLimit.toLocaleString()} tokens today · ${freeUsage.tokensThisMonth.toLocaleString()} / ${freeUsage.monthlyTokenLimit.toLocaleString()} this month` : 'Free to use — no API key needed'}
                                >
                                  FREE
                                </span>
                              )}
                              {agentLocked && !rankLocked && (
                                <span className="px-1.5 py-0.5 rounded-full text-[8px] font-mono bg-white/5 text-faint border border-white/10 flex items-center gap-1">
                                  <Lock className="w-2 h-2" />
                                  CHAT
                                </span>
                              )}
                              {rankLocked && (
                                <span className="px-1.5 py-0.5 rounded-full text-[8px] font-mono bg-white/5 text-faint border border-white/10 flex items-center gap-1">
                                  <Lock className="w-2 h-2" />
                                  LOCKED
                                </span>
                              )}
                            </div>
                            {model.description && (
                              <span className="text-[10px] text-faint truncate">{model.description}</span>
                            )}
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-indigo-400 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {(Object.keys(modelsByProvider) as AIProviderId[]).map(providerId => {
              const pModels = modelsByProvider[providerId];
              if (!pModels || pModels.length === 0) return null;

              const PIcon = PROVIDER_ICONS[providerId] || Bot;

              return (
                <div key={providerId} className="space-y-1">
                  <div className="flex items-center justify-between px-2 py-1">
                    <div className="flex items-center gap-1.5">
                      <PIcon className="w-3 h-3 text-indigo-400" />
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-moon">
                        {PROVIDER_NAMES[providerId]}
                      </span>
                    </div>
                    <span className="font-mono text-[9px] text-emerald-400/80">your key</span>
                  </div>

                  <div className="space-y-0.5">
                    {pModels.map(model => {
                      const isSelected = selectedProvider === providerId && activeModelId === model.id;

                      return (
                        <button
                          key={model.id}
                          onClick={() => handleSelect(providerId, model.id)}
                          className={`w-full flex items-center justify-between p-2 rounded-xl text-left transition-all ${
                            isSelected
                              ? 'bg-indigo-600/20 border border-indigo-500/30 text-white'
                              : 'hover:bg-white/5 text-moon hover:text-ink border border-transparent'
                          }`}
                        >
                          <div className="flex flex-col min-w-0 pr-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium text-xs truncate">
                                {model.name}
                              </span>
                              {model.recommended && (
                                <span className="px-1.5 py-0.5 rounded-full text-[8px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                                  BEST
                                </span>
                              )}
                            </div>
                            {model.description && (
                              <span className="text-[10px] text-faint truncate">
                                {model.description}
                              </span>
                            )}
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-indigo-400 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {platformModels.length === 0 && Object.keys(modelsByProvider).length === 0 && (
              <div className="px-3 py-6 text-center">
                <Lock className="w-5 h-5 text-faint mx-auto mb-2" />
                <p className="text-xs text-moon">No models available yet.</p>
                <p className="text-[10px] text-faint mt-1">
                  Platform models appear here once the admin adds them — or add your own API key below to unlock a provider's catalog.
                </p>
              </div>
            )}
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
