export type UserRole = 'super_admin' | 'admin' | 'moderator' | 'analyst' | 'pro' | 'user';

export type UserStatus = 'active' | 'suspended' | 'banned';

export interface UserUsageStats {
  totalTokens: number;
  totalRequests: number;
  tokensToday: number;
  requestsToday: number;
  tokensThisMonth: number;
  requestsThisMonth: number;
  lastActive: string;
}

export interface UserProfile {
  id: string;
  username: string;
  role: UserRole;
  status: UserStatus;
  suspensionUntil?: string;
  dailyTokenLimit: number;
  monthlyTokenLimit: number;
  dailyRequestLimit: number;
  monthlyRequestLimit: number;
  usage: UserUsageStats;
  createdAt: string;
  lastLogin?: string;
  notes?: string;
  /** True when an admin pinned personal quotas — otherwise the user follows the platform default limits. */
  customLimits?: boolean;
}

export interface AuthSession {
  token: string;
  user: UserProfile;
  expiresAt: string;
}

export interface AuthResponse {
  success: boolean;
  message?: string;
  session?: AuthSession;
  user?: UserProfile;
  error?: string;
}
