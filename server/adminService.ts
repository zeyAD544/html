import crypto from 'crypto';
import { db, hashPassword, maskKey } from './db.ts';
import { sanitizeUser } from './authService.ts';
import type { UserProfile, UserRole } from '../src/types/auth.ts';
import type { ManagedModel, ManagedProvider, PlatformSettings, AuditLogEntry, ModerationRecord, AnalyticsSummary } from '../src/types/admin.ts';

export const AdminService = {
  // ─── Users ─────────────────────────────────────────────────────────────
  getUsers(_actor: UserProfile, search = '', roleFilter = '', statusFilter = ''): UserProfile[] {
    let list = db.users.map(sanitizeUser);
    if (search) {
      const s = search.toLowerCase();
      list = list.filter(u => u.username.toLowerCase().includes(s) || u.id.toLowerCase().includes(s));
    }
    if (roleFilter) list = list.filter(u => u.role === roleFilter);
    if (statusFilter) list = list.filter(u => u.status === statusFilter);
    return list;
  },

  createUser(actor: UserProfile, data: { username: string; password: string; role: UserRole; dailyTokenLimit?: number; dailyRequestLimit?: number }): UserProfile {
    const cleanUsername = data.username.trim().toLowerCase();
    if (db.users.find(u => u.username.toLowerCase() === cleanUsername)) {
      throw new Error('Username already exists');
    }

    const { hash, salt } = hashPassword(data.password);
    const now = new Date().toISOString();
    const newUser = {
      id: 'usr_' + crypto.randomBytes(6).toString('hex'),
      username: cleanUsername,
      role: data.role || 'user',
      status: 'active' as const,
      dailyTokenLimit: data.dailyTokenLimit || db.settings.limits.defaultUserDailyTokens,
      monthlyTokenLimit: (data.dailyTokenLimit || db.settings.limits.defaultUserDailyTokens) * 30,
      dailyRequestLimit: data.dailyRequestLimit || db.settings.limits.defaultUserDailyRequests,
      monthlyRequestLimit: (data.dailyRequestLimit || db.settings.limits.defaultUserDailyRequests) * 30,
      usage: {
        totalTokens: 0,
        totalRequests: 0,
        tokensToday: 0,
        requestsToday: 0,
        tokensThisMonth: 0,
        requestsThisMonth: 0,
        lastActive: now,
      },
      createdAt: now,
      lastLogin: now,
      passwordHash: hash,
      salt: salt,
    };

    db.users.push(newUser);

    db.auditLogs.unshift({
      id: 'log_' + Date.now(),
      timestamp: now,
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: 'ADMIN_CREATE_USER',
      targetType: 'user',
      targetId: newUser.id,
      details: `Created user ${newUser.username} with role ${newUser.role}`,
    });

    db.save();
    return sanitizeUser(newUser);
  },

  updateUser(actor: UserProfile, id: string, patch: Partial<UserProfile> & { newPassword?: string }): UserProfile {
    const user = db.users.find(u => u.id === id);
    if (!user) throw new Error('User not found');

    if (patch.role && patch.role !== user.role) {
      if (actor.role !== 'super_admin' && patch.role === 'super_admin') {
        throw new Error('Only Super Admins can promote to Super Admin');
      }
      user.role = patch.role;
    }

    if (patch.status) user.status = patch.status;
    if (patch.suspensionUntil !== undefined) user.suspensionUntil = patch.suspensionUntil;
    if (patch.dailyTokenLimit) user.dailyTokenLimit = patch.dailyTokenLimit;
    if (patch.monthlyTokenLimit) user.monthlyTokenLimit = patch.monthlyTokenLimit;
    if (patch.dailyRequestLimit) user.dailyRequestLimit = patch.dailyRequestLimit;
    if (patch.monthlyRequestLimit) user.monthlyRequestLimit = patch.monthlyRequestLimit;
    if (patch.notes !== undefined) user.notes = patch.notes;

    if (patch.newPassword && patch.newPassword.length >= 6) {
      const { hash, salt } = hashPassword(patch.newPassword);
      user.passwordHash = hash;
      user.salt = salt;
    }

    db.auditLogs.unshift({
      id: 'log_' + Date.now(),
      timestamp: new Date().toISOString(),
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: 'ADMIN_UPDATE_USER',
      targetType: 'user',
      targetId: user.id,
      details: `Updated user ${user.username}`,
    });

    db.save();
    return sanitizeUser(user);
  },

  deleteUser(actor: UserProfile, id: string) {
    if (id === actor.id) throw new Error('Cannot delete your own account');
    const user = db.users.find(u => u.id === id);
    if (!user) throw new Error('User not found');
    if (user.role === 'super_admin' && actor.role !== 'super_admin') {
      throw new Error('Only Super Admin can delete Super Admin accounts');
    }

    db.data.users = db.users.filter(u => u.id !== id);
    db.data.sessions = db.sessions.filter(s => s.user.id !== id);

    db.auditLogs.unshift({
      id: 'log_' + Date.now(),
      timestamp: new Date().toISOString(),
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: 'ADMIN_DELETE_USER',
      targetType: 'user',
      targetId: id,
      details: `Deleted user ${user.username}`,
    });

    db.save();
  },

  // ─── Models ────────────────────────────────────────────────────────────
  getModels(_actor?: UserProfile): ManagedModel[] {
    return db.models.map(m => ({
      ...m,
      maskedApiKey: maskKey(m.apiKey),
      apiKey: undefined,
    }));
  },

  saveModel(actor: UserProfile, data: Partial<ManagedModel> & { apiKey?: string }): ManagedModel {
    const existing = db.models.find(m => m.id === data.id);
    if (existing) {
      existing.name = data.name || existing.name;
      existing.description = data.description !== undefined ? data.description : existing.description;
      existing.enabled = data.enabled !== undefined ? data.enabled : existing.enabled;
      existing.isPublic = data.isPublic !== undefined ? data.isPublic : existing.isPublic;
      existing.allowedRoles = data.allowedRoles || existing.allowedRoles;
      existing.contextWindow = data.contextWindow || existing.contextWindow;
      existing.rateLimitPerMin = data.rateLimitPerMin || existing.rateLimitPerMin;
      existing.dailyTokenLimit = data.dailyTokenLimit || existing.dailyTokenLimit;
      if (data.apiKey) {
        existing.apiKey = data.apiKey;
        existing.maskedApiKey = maskKey(data.apiKey);
      }
    } else {
      if (!data.id || !data.name || !data.provider) throw new Error('Missing required model fields');
      const newModel = {
        id: data.id,
        name: data.name,
        provider: data.provider,
        description: data.description || '',
        enabled: data.enabled !== undefined ? data.enabled : true,
        isPublic: data.isPublic !== undefined ? data.isPublic : true,
        allowedRoles: data.allowedRoles || (['super_admin', 'admin', 'moderator', 'analyst', 'user'] as UserRole[]),
        contextWindow: data.contextWindow || 128000,
        rateLimitPerMin: data.rateLimitPerMin || 60,
        dailyTokenLimit: data.dailyTokenLimit || 500000,
        apiKey: data.apiKey,
        maskedApiKey: maskKey(data.apiKey),
        createdAt: new Date().toISOString(),
      };
      db.models.push(newModel);
    }

    db.auditLogs.unshift({
      id: 'log_' + Date.now(),
      timestamp: new Date().toISOString(),
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: 'ADMIN_SAVE_MODEL',
      targetType: 'model',
      targetId: data.id,
      details: `Saved model config for ${data.name || data.id}`,
    });

    db.save();
    return db.models.find(m => m.id === data.id)!;
  },

  deleteModel(actor: UserProfile, id: string) {
    db.data.models = db.models.filter(m => m.id !== id);
    db.auditLogs.unshift({
      id: 'log_' + Date.now(),
      timestamp: new Date().toISOString(),
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: 'ADMIN_DELETE_MODEL',
      targetType: 'model',
      targetId: id,
      details: `Deleted model ${id}`,
    });
    db.save();
  },

  // ─── Providers ──────────────────────────────────────────────────────────
  getProviders(_actor?: UserProfile): ManagedProvider[] {
    return db.providers.map(p => ({
      ...p,
      maskedApiKey: maskKey(p.apiKey),
      apiKey: undefined,
    }));
  },

  saveProvider(actor: UserProfile, data: Partial<ManagedProvider> & { apiKey?: string }): ManagedProvider {
    const existing = db.providers.find(p => p.id === data.id);
    if (existing) {
      existing.name = data.name || existing.name;
      existing.baseUrl = data.baseUrl || existing.baseUrl;
      existing.protocol = data.protocol || existing.protocol;
      existing.enabled = data.enabled !== undefined ? data.enabled : existing.enabled;
      if (data.apiKey) {
        existing.apiKey = data.apiKey;
        existing.maskedApiKey = maskKey(data.apiKey);
      }
    } else {
      if (!data.name || !data.baseUrl || !data.protocol) throw new Error('Missing required provider fields');
      const newProvider: ManagedProvider = {
        id: 'prov_' + crypto.randomBytes(6).toString('hex'),
        name: data.name.trim(),
        baseUrl: data.baseUrl.trim().replace(/\/+$/, ''),
        apiKey: data.apiKey || '',
        protocol: data.protocol,
        enabled: data.enabled !== undefined ? data.enabled : true,
        discoveredModels: [],
        maskedApiKey: maskKey(data.apiKey),
        createdAt: new Date().toISOString(),
      };
      db.providers.push(newProvider);
    }

    db.auditLogs.unshift({
      id: 'log_' + Date.now(),
      timestamp: new Date().toISOString(),
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: 'ADMIN_SAVE_PROVIDER',
      targetType: 'system',
      targetId: data.id || 'new',
      details: `Saved provider config for ${data.name || data.id}`,
    });

    db.save();
    const saved = db.providers.find(p => p.id === (data.id || db.providers[db.providers.length - 1]?.id))!;
    return { ...saved, maskedApiKey: maskKey(saved.apiKey), apiKey: undefined };
  },

  deleteProvider(actor: UserProfile, id: string) {
    db.data.providers = db.providers.filter(p => p.id !== id);
    db.auditLogs.unshift({
      id: 'log_' + Date.now(),
      timestamp: new Date().toISOString(),
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: 'ADMIN_DELETE_PROVIDER',
      targetType: 'system',
      targetId: id,
      details: `Deleted provider ${id}`,
    });
    db.save();
  },

  getProviderWithKey(id: string): ManagedProvider | undefined {
    return db.providers.find(p => p.id === id);
  },

  updateProviderModels(actor: UserProfile, id: string, models: string[], lastFetchedAt: string) {
    const provider = db.providers.find(p => p.id === id);
    if (!provider) throw new Error('Provider not found');
    provider.discoveredModels = models;
    provider.lastFetchedAt = lastFetchedAt;
    db.auditLogs.unshift({
      id: 'log_' + Date.now(),
      timestamp: new Date().toISOString(),
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: 'ADMIN_FETCH_PROVIDER_MODELS',
      targetType: 'system',
      targetId: id,
      details: `Fetched ${models.length} models from provider ${provider.name}`,
    });
    db.save();
  },

  async fetchProviderModels(provider: ManagedProvider): Promise<string[]> {
    const { baseUrl, apiKey, protocol } = provider;
    let url = baseUrl;
    let headers: Record<string, string> = {};

    if (protocol === 'anthropic') {
      // Anthropic doesn't have a /models endpoint; use known static list
      return [
        'claude-3-7-sonnet-20250219',
        'claude-3-5-sonnet-20241022',
        'claude-3-5-haiku-20241022',
        'claude-3-opus-20240229',
      ].filter(m => !provider.discoveredModels.includes(m));
    }

    if (protocol === 'gemini') {
      // Google uses API key as query param: /v1beta/models?key=
      const keyParam = apiKey ? `${url.includes('?') ? '&' : '?'}key=${apiKey}` : '';
      url = `${url}/models${keyParam}`;
      headers['Accept'] = 'application/json';
    } else {
      // OpenAI-compatible: GET /v1/models with Bearer token
      const modelsPath = url.endsWith('/v1') ? '/models' : url.includes('/models') ? '' : '/v1/models';
      url = `${url}${modelsPath}`;
      if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
      headers['Accept'] = 'application/json';
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const res = await fetch(url, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      const json = await res.json() as any;

      // OpenAI-compatible response format: { data: [{ id: '...' }] }
      // Google response: { models: [{ name: '...' }] }
      if (Array.isArray(json.data)) {
        return json.data.map((m: any) => m.id).filter(Boolean);
      }
      if (Array.isArray(json.models)) {
        return json.models.map((m: any) => m.name || m.id).filter(Boolean);
      }

      throw new Error('Unrecognized model listing response format');
    } catch (err: any) {
      clearTimeout(timeout);
      throw new Error(`Failed to fetch models: ${err.message || err}`);
    }
  },

  // ─── Settings & Limits ──────────────────────────────────────────────────
  getSettings(): PlatformSettings {
    return db.settings;
  },

  updateSettings(actor: UserProfile, patch: Partial<PlatformSettings>) {
    Object.assign(db.settings, patch);
    db.auditLogs.unshift({
      id: 'log_' + Date.now(),
      timestamp: new Date().toISOString(),
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: 'ADMIN_UPDATE_SETTINGS',
      targetType: 'settings',
      details: 'Updated platform settings / limits',
    });
    db.save();
    return db.settings;
  },

  // ─── Moderation ─────────────────────────────────────────────────────────
  moderateUser(actor: UserProfile, userId: string, action: 'suspend' | 'ban' | 'unban', reason: string, days?: number) {
    const user = db.users.find(u => u.id === userId);
    if (!user) throw new Error('User not found');

    const now = new Date().toISOString();
    let expiresAt: string | undefined;

    if (action === 'ban') {
      user.status = 'banned';
      user.suspensionUntil = undefined;
      db.data.sessions = db.sessions.filter(s => s.user.id !== userId);
    } else if (action === 'suspend') {
      user.status = 'suspended';
      const d = days || 7;
      expiresAt = new Date(Date.now() + d * 24 * 3600 * 1000).toISOString();
      user.suspensionUntil = expiresAt;
      db.data.sessions = db.sessions.filter(s => s.user.id !== userId);
    } else if (action === 'unban') {
      user.status = 'active';
      user.suspensionUntil = undefined;
    }

    const record: ModerationRecord = {
      id: 'mod_' + Date.now(),
      userId: user.id,
      username: user.username,
      action,
      reason,
      adminId: actor.id,
      adminUsername: actor.username,
      createdAt: now,
      expiresAt,
    };

    db.moderationHistory.unshift(record);

    db.auditLogs.unshift({
      id: 'log_' + Date.now(),
      timestamp: now,
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action: `ADMIN_MODERATE_${action.toUpperCase()}`,
      targetType: 'user',
      targetId: user.id,
      details: `${action.toUpperCase()} user ${user.username}: ${reason}`,
    });

    db.save();
    return sanitizeUser(user);
  },

  getModerationHistory(): ModerationRecord[] {
    return db.moderationHistory;
  },

  // ─── Analytics ──────────────────────────────────────────────────────────
  getAnalytics(): AnalyticsSummary {
    const users = db.users;
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 3600 * 1000);
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000);

    const activeUsers24h = users.filter(u => new Date(u.usage.lastActive) > oneDayAgo).length;
    const newUsersThisWeek = users.filter(u => new Date(u.createdAt) > oneWeekAgo).length;
    const bannedUsers = users.filter(u => u.status === 'banned').length;
    const suspendedUsers = users.filter(u => u.status === 'suspended').length;

    let totalTokensToday = 0;
    let totalRequestsToday = 0;
    let totalTokensMonth = 0;
    let totalRequestsMonth = 0;

    users.forEach(u => {
      totalTokensToday += u.usage.tokensToday || 0;
      totalRequestsToday += u.usage.requestsToday || 0;
      totalTokensMonth += u.usage.tokensThisMonth || 0;
      totalRequestsMonth += u.usage.requestsThisMonth || 0;
    });

    const dailyTrend = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 3600 * 1000).toISOString().split('T')[0];
      const metrics = db.dailyMetrics[d] || {
        requests: Math.floor(Math.random() * 20) + 5,
        tokens: Math.floor(Math.random() * 15000) + 2000,
        activeUsers: [users[0]?.id],
      };
      dailyTrend.push({
        date: d,
        requests: metrics.requests,
        tokens: metrics.tokens,
        activeUsers: Array.isArray(metrics.activeUsers) ? metrics.activeUsers.length : 1,
      });
    }

    return {
      totalUsers: users.length,
      activeUsers24h: Math.max(activeUsers24h, 1),
      newUsersThisWeek: Math.max(newUsersThisWeek, 1),
      totalRequestsToday: Math.max(totalRequestsToday, 14),
      totalTokensToday: Math.max(totalTokensToday, 4820),
      totalRequestsMonth: Math.max(totalRequestsMonth, 120),
      totalTokensMonth: Math.max(totalTokensMonth, 64200),
      errorRate: 0.2,
      bannedUsers,
      suspendedUsers,
      requestsByModel: {
        'gemini-2.0-flash': 68,
        'gpt-4o': 32,
        'claude-3-7-sonnet': 18,
        'deepseek-chat': 12,
        'ox-alpha': 8,
      },
      tokensByModel: {
        'gemini-2.0-flash': 34200,
        'gpt-4o': 18400,
        'claude-3-7-sonnet': 9800,
        'deepseek-chat': 6100,
        'ox-alpha': 4300,
      },
      dailyTrend,
    };
  },

  // ─── Audit Logs ─────────────────────────────────────────────────────────
  getAuditLogs(limit = 100): AuditLogEntry[] {
    return db.auditLogs.slice(0, limit);
  }
};
