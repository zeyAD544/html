import type { UserRole } from './auth.ts';
import type { AIProviderId } from './ai.ts';

export interface ManagedModel {
  id: string;
  name: string;
  provider: AIProviderId;
  /** Reference to a custom provider's document ID (providers collection). 
   *  When set, the model inherits baseUrl + apiTokens from that provider
   *  instead of storing its own copies. */
  providerRef?: string;
  description: string;
  enabled: boolean;
  isPublic: boolean;
  allowedRoles: UserRole[];
  contextWindow: number;
  rateLimitPerMin: number;
  dailyTokenLimit: number;
  maskedApiKey?: string;
  createdAt: string;
}

export interface PlatformLimits {
  globalDailyTokens: number;
  globalMonthlyTokens: number;
  globalDailyRequests: number;
  defaultUserDailyTokens: number;
  defaultUserMonthlyTokens: number;
  defaultUserDailyRequests: number;
  rateLimitPerMinPerUser: number;
}

export interface PlatformSettings {
  registrationEnabled: boolean;
  loginRequired: boolean;
  maintenanceMode: boolean;
  defaultModelId: string;
  /** Model every signed-in user can use without their own API key. */
  freeModelId?: string;
  announcementTitle: string;
  announcementMessage: string;
  announcementType: 'info' | 'warning' | 'alert';
  announcementActive: boolean;
  maxUploadSizeMB: number;
  limits: PlatformLimits;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorUsername: string;
  actorRole: UserRole;
  action: string;
  targetType: 'user' | 'model' | 'settings' | 'auth' | 'system';
  targetId?: string;
  details: string;
  metadata?: Record<string, any>;
  ip?: string;
}

export interface ModerationRecord {
  id: string;
  userId: string;
  username: string;
  action: 'suspend' | 'ban' | 'unban' | 'warning' | 'note';
  reason: string;
  adminId: string;
  adminUsername: string;
  createdAt: string;
  expiresAt?: string;
}

export type ProviderProtocol = 'openai' | 'anthropic' | 'gemini' | 'ollama';

export interface ManagedProvider {
  id: string;
  name: string;
  baseUrl: string;
  /** Single key — kept for backward compat. Use apiTokens for multi-key. */
  apiKey: string;
  /** Ordered list of API tokens for fallback. First = primary. */
  apiTokens: string[];
  protocol: ProviderProtocol;
  enabled: boolean;
  discoveredModels: string[];
  maskedApiKey?: string;
  /** Parallel list of masked keys (same order as apiTokens). */
  maskedApiKeys?: string[];
  createdAt: string;
  lastFetchedAt?: string;
  /** 0-based index of the currently active token (rotates on failure). */
  activeTokenIndex?: number;
}

export type UpdateLogType = 'feature' | 'fix' | 'improvement' | 'breaking' | 'announcement';

export interface UpdateLogEntry {
  id: string;
  title: string;
  version: string;
  body: string;
  type: UpdateLogType;
  createdAt: string;
  /** Short label shown on the pill, e.g. "v1.2.0" or "August 25" */
  dateLabel?: string;
}

export interface AnalyticsSummary {
  totalUsers: number;
  activeUsers24h: number;
  newUsersThisWeek: number;
  totalRequestsToday: number;
  totalTokensToday: number;
  totalRequestsMonth: number;
  totalTokensMonth: number;
  errorRate: number;
  bannedUsers: number;
  suspendedUsers: number;
  requestsByModel: Record<string, number>;
  tokensByModel: Record<string, number>;
  dailyTrend: { date: string; requests: number; tokens: number; activeUsers: number }[];
}
