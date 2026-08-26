import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { PlatformSettings, ManagedProvider } from '../types/admin.ts';
import { AuthClient } from '../services/auth/authClient';

export interface ManagedModelSummary {
  id: string;
  name: string;
  provider: string;
  providerRef?: string;
  description?: string;
  enabled: boolean;
  isPublic: boolean;
  allowedRoles?: string[];
}

interface PlatformContextType {
  settings: PlatformSettings | null;
  enabledModelIds: string[];
  /** Admin-curated model catalog — the only models shown unless the user adds their own key. */
  managedModels: ManagedModelSummary[];
  isLoading: boolean;
  refetch: () => Promise<void>;
}

const PlatformContext = createContext<PlatformContextType | undefined>(undefined);

const DEFAULT_SETTINGS: PlatformSettings = {
  registrationEnabled: true,
  loginRequired: true,
  maintenanceMode: false,
  defaultModelId: 'gemini-2.0-flash',
  announcementTitle: '',
  announcementMessage: '',
  announcementType: 'info',
  announcementActive: false,
  maxUploadSizeMB: 10,
  limits: {
    globalDailyTokens: 10000000,
    globalMonthlyTokens: 250000000,
    globalDailyRequests: 50000,
    defaultUserDailyTokens: 250000,
    defaultUserMonthlyTokens: 5000000,
    defaultUserDailyRequests: 1000,
    rateLimitPerMinPerUser: 60,
  },
};

export const PlatformProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [enabledModelIds, setEnabledModelIds] = useState<string[]>([]);
  const [managedModels, setManagedModels] = useState<ManagedModelSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const refetch = useCallback(async () => {
    try {
      const [settingsRes, modelsRes, providersRes] = await Promise.all([
        AuthClient.request<{ success: boolean; settings: PlatformSettings }>('/api/admin/settings'),
        AuthClient.request<{ success: boolean; models: ManagedModelSummary[] }>('/api/admin/models'),
        AuthClient.request<{ success: boolean; providers: ManagedProvider[] }>('/api/admin/providers').catch(() => ({ success: false, providers: [] })),
      ]);
      setSettings(settingsRes.settings);

      // Merge admin-curated models with provider-discovered models
      const adminModels = modelsRes.models;
      const providerModels: ManagedModelSummary[] = [];

      if (providersRes.providers) {
        for (const prov of providersRes.providers) {
          if (!prov.enabled || !prov.discoveredModels?.length) continue;
          for (const modelId of prov.discoveredModels) {
            providerModels.push({
              id: `${prov.id}/${modelId}`,
              name: modelId,
              provider: prov.protocol === 'openai' ? 'custom' : prov.protocol,
              description: `Via ${prov.name}`,
              enabled: true,
              isPublic: true,
            });
          }
        }
      }

      const merged = [...adminModels, ...providerModels];
      setManagedModels(merged);
      setEnabledModelIds(
        merged
          .filter(m => m.enabled && m.isPublic)
          .map(m => m.id)
      );
    } catch {
      // Backend not ready yet (unauthenticated or offline), use defaults
      setSettings(DEFAULT_SETTINGS);
      setManagedModels([]);
      setEnabledModelIds([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
    // Re-poll every 30s so admin changes reflect in real-time
    const interval = setInterval(refetch, 30000);
    return () => clearInterval(interval);
  }, [refetch]);

  return (
    <PlatformContext.Provider value={{ settings, enabledModelIds, managedModels, isLoading, refetch }}>
      {children}
    </PlatformContext.Provider>
  );
};

export const usePlatform = () => {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within a PlatformProvider');
  return ctx;
};
