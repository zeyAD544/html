import type { UserRole } from './auth.ts';
import type { AIProviderId } from './ai.ts';

export interface ManagedModel {
  id: string;
  name: string;
  provider: AIProviderId;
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
