import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { UserProfile, AuthSession } from '../src/types/auth.ts';
import type { ManagedModel, ManagedProvider, PlatformSettings, AuditLogEntry, ModerationRecord } from '../src/types/admin.ts';

export interface UserRecord extends UserProfile {
  passwordHash: string;
  salt: string;
}

export interface StoredModelRecord extends ManagedModel {
  apiKey?: string; // Stored securely on server only
}

export interface DbSchema {
  users: UserRecord[];
  sessions: AuthSession[];
  models: StoredModelRecord[];
  providers: ManagedProvider[];
  settings: PlatformSettings;
  auditLogs: AuditLogEntry[];
  moderationHistory: ModerationRecord[];
  dailyMetrics: Record<string, { requests: number; tokens: number; activeUsers: Set<string> | string[] }>;
}

const DB_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'admin_db.json');

// Password hashing
export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const finalSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, finalSalt, 10000, 64, 'sha512').toString('hex');
  return { hash, salt: finalSalt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  const computed = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
  return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(hash));
}

export function maskKey(key?: string): string {
  if (!key || key.length < 8) return '••••••••';
  return `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

const DEFAULT_SETTINGS: PlatformSettings = {
  registrationEnabled: true,
  loginRequired: true,
  maintenanceMode: false,
  defaultModelId: 'gemini-2.0-flash',
  announcementTitle: 'Welcome to Antigravity IDE',
  announcementMessage: 'Full system operational with real-time AI Agent & MCP Integration.',
  announcementType: 'info',
  announcementActive: true,
  maxUploadSizeMB: 10,
  limits: {
    globalDailyTokens: 10000000,
    globalMonthlyTokens: 250000000,
    globalDailyRequests: 50000,
    defaultUserDailyTokens: 250000,
    defaultUserMonthlyTokens: 5000000,
    defaultUserDailyRequests: 1000,
    rateLimitPerMinPerUser: 60,
  }
};

const DEFAULT_MODELS: StoredModelRecord[] = [
  {
    id: 'gemini-2.0-flash',
    name: 'Gemini 2.0 Flash',
    provider: 'gemini',
    description: 'Ultra fast frontier intelligence & multimodal code execution',
    enabled: true,
    isPublic: true,
    allowedRoles: ['super_admin', 'admin', 'moderator', 'analyst', 'user'],
    contextWindow: 1048576,
    rateLimitPerMin: 60,
    dailyTokenLimit: 500000,
    maskedApiKey: '••••••••',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'gpt-4o',
    name: 'GPT-4o (Omni)',
    provider: 'openai',
    description: 'High-speed flagship multimodal reasoning and code generation',
    enabled: true,
    isPublic: true,
    allowedRoles: ['super_admin', 'admin', 'moderator', 'analyst', 'user'],
    contextWindow: 128000,
    rateLimitPerMin: 40,
    dailyTokenLimit: 200000,
    maskedApiKey: '••••••••',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'claude-3-7-sonnet-20250219',
    name: 'Claude 3.7 Sonnet',
    provider: 'anthropic',
    description: 'Hybrid reasoning and state-of-the-art programming architecture',
    enabled: true,
    isPublic: true,
    allowedRoles: ['super_admin', 'admin', 'moderator', 'analyst', 'user'],
    contextWindow: 200000,
    rateLimitPerMin: 30,
    dailyTokenLimit: 200000,
    maskedApiKey: '••••••••',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'deepseek-chat',
    name: 'DeepSeek V3',
    provider: 'deepseek',
    description: 'Economical high-efficiency code generation engine',
    enabled: true,
    isPublic: true,
    allowedRoles: ['super_admin', 'admin', 'moderator', 'analyst', 'user'],
    contextWindow: 64000,
    rateLimitPerMin: 60,
    dailyTokenLimit: 500000,
    maskedApiKey: '••••••••',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'ox-alpha',
    name: 'OX Alpha (Felo)',
    provider: 'felo',
    description: 'Stealth reasoning frontier model with 1M context',
    enabled: true,
    isPublic: true,
    allowedRoles: ['super_admin', 'admin', 'moderator', 'analyst', 'user'],
    contextWindow: 1000000,
    rateLimitPerMin: 60,
    dailyTokenLimit: 500000,
    maskedApiKey: '••••••••',
    createdAt: new Date().toISOString(),
  }
];

class Database {
  public data: DbSchema;

  constructor() {
    this.data = this.load();
  }

  private load(): DbSchema {
    try {
      if (!fs.existsSync(DB_DIR)) {
        fs.mkdirSync(DB_DIR, { recursive: true });
      }
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        return JSON.parse(raw);
      }
    } catch (err) {
      console.error('[DB] Failed to load DB file, initializing fresh:', err);
    }

    // Initialize Default Seed
    const { hash, salt } = hashPassword('admin123');
    const superAdmin: UserRecord = {
      id: 'usr_superadmin',
      username: 'admin',
      role: 'super_admin',
      status: 'active',
      dailyTokenLimit: 5000000,
      monthlyTokenLimit: 100000000,
      dailyRequestLimit: 10000,
      monthlyRequestLimit: 200000,
      usage: {
        totalTokens: 12450,
        totalRequests: 38,
        tokensToday: 1250,
        requestsToday: 4,
        tokensThisMonth: 12450,
        requestsThisMonth: 38,
        lastActive: new Date().toISOString(),
      },
      createdAt: new Date().toISOString(),
      lastLogin: new Date().toISOString(),
      notes: 'Initial Platform Super Administrator',
      passwordHash: hash,
      salt: salt,
    };

    const initialData: DbSchema = {
      users: [superAdmin],
      sessions: [],
      models: DEFAULT_MODELS,
      providers: [],
      settings: DEFAULT_SETTINGS,
      auditLogs: [
        {
          id: 'log_' + Date.now(),
          timestamp: new Date().toISOString(),
          actorId: 'system',
          actorUsername: 'system',
          actorRole: 'super_admin',
          action: 'SYSTEM_INITIALIZE',
          targetType: 'system',
          details: 'Initialized Platform Admin Database with Super Admin account',
        }
      ],
      moderationHistory: [],
      dailyMetrics: {
        [new Date().toISOString().split('T')[0]]: {
          requests: 4,
          tokens: 1250,
          activeUsers: ['usr_superadmin'],
        }
      }
    };

    this.saveDirect(initialData);
    return initialData;
  }

  private saveDirect(data: DbSchema) {
    try {
      if (!fs.existsSync(DB_DIR)) {
        fs.mkdirSync(DB_DIR, { recursive: true });
      }
      fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err) {
      console.error('[DB] Save error:', err);
    }
  }

  public save() {
    this.saveDirect(this.data);
  }

  public get users() { return this.data.users; }
  public get sessions() { return this.data.sessions; }
  public get models() { return this.data.models; }
  public get providers() { return this.data.providers; }
  public get settings() { return this.data.settings; }
  public get auditLogs() { return this.data.auditLogs; }
  public get moderationHistory() { return this.data.moderationHistory; }
  public get dailyMetrics() { return this.data.dailyMetrics; }
}

export const db = new Database();
