/**
 * Free-model access: lets every signed-in user use the admin-designated
 * model with the platform's API key, subject to a per-user daily token cap.
 *
 * - Admin configures the free model + platform key in the admin panel.
 * - When a user has no personal key for that provider, the platform key is
 *   injected automatically and usage is recorded against their daily cap.
 * - Users with their own key are unaffected and never consume the cap.
 */
import { AuthClient } from '../auth/authClient';
import type { AIProviderConfig, AIProviderId } from '../../types/ai';

export interface FreeModelInfo {
  modelId: string;
  name?: string;
  provider?: string;
  /** User's general daily token limit (drives the free-model gate). */
  dailyTokenLimit: number;
  monthlyTokenLimit?: number;
  tokensToday: number;
  tokensThisMonth?: number;
  requestsToday?: number;
  dailyRequestLimit?: number;
  limitReached: boolean;
  apiKey?: string;
  hasKey: boolean;
}

interface CacheEntry {
  info: FreeModelInfo | null;
  fetchedAt: number;
}

const CACHE_TTL_MS = 120_000; // 2 min — free model info rarely changes
let cache: CacheEntry | null = null;
const accessCache = new Map<string, { access: any; at: number }>();

export interface UsageGateInfo {
  tokensToday: number;
  requestsToday: number;
  tokensThisMonth: number;
  requestsThisMonth: number;
  dailyTokenLimit: number;
  dailyRequestLimit: number;
  monthlyTokenLimit: number;
  monthlyRequestLimit: number;
  limitReached: boolean;
  message?: string;
}

const GATE_TTL_MS = 30_000; // 30s — usage gate checked on every request
let gateCache: { info: UsageGateInfo; at: number } | null = null;

/** Rough token estimate (~4 chars/token) — good enough for daily capping. */
export function estimateTokens(...texts: string[]): number {
  const chars = texts.reduce((n, t) => n + (t?.length || 0), 0);
  return Math.max(1, Math.round(chars / 4));
}

export const FreeModelService = {
  clearCache() {
    cache = null;
    gateCache = null;
    accessCache.clear();
  },

  /**
   * Hard usage gate: blocks ALL AI requests (own key included) once any
   * daily/monthly token or request limit is hit. Cached briefly.
   */
  async checkGate(force = false): Promise<UsageGateInfo> {
    if (!force && gateCache && Date.now() - gateCache.at < GATE_TTL_MS) {
      return gateCache.info;
    }
    try {
      const res = await AuthClient.request<{ success: boolean; usage: UsageGateInfo }>('/api/usage/status');
      const info = res.usage;
      gateCache = { info, at: Date.now() };
      return info;
    } catch {
      // If the status endpoint is unreachable, don't block the user.
      const fallback: UsageGateInfo = {
        tokensToday: 0, requestsToday: 0, tokensThisMonth: 0, requestsThisMonth: 0,
        dailyTokenLimit: 0, dailyRequestLimit: 0, monthlyTokenLimit: 0, monthlyRequestLimit: 0,
        limitReached: false,
      };
      gateCache = { info: fallback, at: Date.now() };
      return fallback;
    }
  },

  /** Current free-model config for the signed-in user (cached briefly). */
  async getInfo(force = false): Promise<FreeModelInfo | null> {
    if (!force && cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) {
      return cache.info;
    }
    try {
      const res = await AuthClient.request<{ success: boolean; freeModel: FreeModelInfo | null }>('/api/free-model');
      cache = { info: res.freeModel, fetchedAt: Date.now() };
      return res.freeModel;
    } catch {
      cache = { info: null, fetchedAt: Date.now() };
      return null;
    }
  },

  /**
   * Returns a provider config override when the free model applies — i.e. the
   * user picked the admin-designated model and has no personal key for that
   * provider. Returns null when the user's own key should be used.
   *
   * Falls back to ANY platform (vault) model with a stored backend key —
   * including models registered from custom providers (baseUrl override).
   */
  async resolveOverride(
    providerId: AIProviderId,
    config: AIProviderConfig
  ): Promise<{ config: AIProviderConfig; usesFreeKey: boolean } | null> {
    if (providerId === 'ollama') return null;               // local, no key needed
    if (config.apiKey && config.apiKey.trim()) return null; // own key wins

    // Fire BOTH requests in parallel — saves ~200ms vs sequential.
    const [info, access] = await Promise.all([
      this.getInfo(),
      config.selectedModel ? this.getModelAccess(config.selectedModel) : Promise.resolve(null),
    ]);

    // 1) Free model (admin-designated) — preferred path.
    if (info && info.apiKey
      && (!info.provider || info.provider === providerId)
      && (!info.modelId || !config.selectedModel || info.modelId === config.selectedModel)) {
      return { config: { ...config, apiKey: info.apiKey }, usesFreeKey: true };
    }

    // 2) Any other platform vault model with a backend key (rank permitting).
    if (access && access.allowed !== false && access.apiKey && (!access.provider || access.provider === providerId)) {
      const allTokens = access.apiTokens?.length ? access.apiTokens : [access.apiKey];
      return {
        config: {
          ...config,
          apiKey: allTokens[0],
          ...(access.baseUrl ? { baseUrl: access.baseUrl } : {}),
          apiTokens: allTokens,
        },
        usesFreeKey: true,
      };
    }

    return null;
  },

  /** Platform key + endpoint for a specific vault model (cached briefly). */
  async getModelAccess(modelId: string): Promise<{
    modelId: string; provider?: string; baseUrl?: string; apiKey?: string;
    apiTokens?: string[]; maskedApiKeys?: string[];
    hasKey: boolean; limitReached: boolean; allowed?: boolean;
  } | null> {
    if (!modelId) return null;
    const cached = accessCache.get(modelId);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.access;
    try {
      const res = await AuthClient.request<{ success: boolean; access: any }>(
        '/api/model-access',
        { method: 'POST', body: JSON.stringify({ modelId }) }
      );
      accessCache.set(modelId, { access: res.access, at: Date.now() });
      return res.access;
    } catch {
      return null;
    }
  },

  /** Pre-warm the access cache for a model (call on model selection). */
  preloadModelAccess(modelId: string): void {
    if (!modelId) return;
    const cached = accessCache.get(modelId);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return; // already fresh
    // Fire and forget — cache will be populated before the user sends
    this.getModelAccess(modelId).catch(() => {});
  },

  /** Report consumed tokens; throws a friendly error once any cap is hit. */
  async recordUsage(tokens: number): Promise<void> {
    try {
      const res = await AuthClient.request<{
        success: boolean; limitReached?: boolean; tokensToday: number; dailyTokenLimit: number; message?: string;
      }>(
        '/api/usage/record',
        { method: 'POST', body: JSON.stringify({ tokens }) }
      );
      // Only invalidate the gate cache (has usage limits), NOT the free-model
      // or access caches — those are stable and clearing them forces extra
      // network calls on the next request, slowing things down.
      gateCache = null;
      if (res.limitReached) {
        throw new Error(res.message
          || `You've reached your daily free-model limit (${res.dailyTokenLimit.toLocaleString()} tokens). `
          + 'It resets tomorrow — or add your own API key in Settings to keep going.');
      }
    } catch (err) {
      if (err instanceof Error && (err.message.includes('daily free-model limit') || err.message.includes('free-model access is paused'))) throw err;
      // Usage recording is best-effort; never block the user on it.
    }
  },
};
