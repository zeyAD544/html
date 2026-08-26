/**
 * Firebase-backed implementation of the IDE's auth + admin API surface.
 *
 * Mirrors the response shapes of the local Vite dev-server middleware
 * (server/apiPlugin.ts) exactly, so UI components don't need to change:
 *
 *   POST /api/auth/register | login        -> { success, session, user }
 *   POST /api/auth/logout                  -> { success }
 *   GET  /api/auth/me                      -> { success, user }
 *   GET|POST|PUT|DELETE /api/admin/users   -> { success, users?|user? }
 *   GET|POST|DELETE     /api/admin/models  -> { success, models?|model? }
 *   GET|POST            /api/admin/settings-> { success, settings }
 *   GET|POST            /api/admin/moderation -> { success, history?|user? }
 *   GET  /api/admin/analytics               -> { success, analytics }
 *   GET  /api/admin/audit-logs              -> { success, logs }
 *
 * Firestore layout:
 *   users/{uid}                    UserProfile (id = Firebase Auth uid)
 *   models/{modelId}               ManagedModel (+ apiKey, admin-readable only)
 *   settings/platform              PlatformSettings singleton
 *   auditLogs/{autoId}             AuditLogEntry
 *   moderationHistory/{autoId}     ModerationRecord
 */
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  increment,
  query,
  orderBy,
  limit as fsLimit,
} from 'firebase/firestore';
import type { AuthSession, AuthResponse, UserProfile, UserRole } from '../../types/auth';
import type {
  AnalyticsSummary,
  AuditLogEntry,
  ManagedModel,
  ManagedProvider,
  ModerationRecord,
  PlatformSettings,
  ProviderProtocol,
  UpdateLogEntry,
  UpdateLogType,
} from '../../types/admin';
import { getFirebaseAuth, getFirestoreDb } from '../firebase/firebase';

const ADMIN_ROLES: UserRole[] = ['super_admin', 'admin', 'moderator', 'analyst'];
const EMAIL_DOMAIN = 'users.zeyad-ide.app';

// ─── Input validation & clamping (defense in depth) ─────────────────────

const USERNAME_RE = /^[a-z0-9_-]{3,24}$/;
const VALID_ROLES: UserRole[] = ['super_admin', 'admin', 'moderator', 'analyst', 'pro', 'user'];
/** Legacy rank values mapped to current ones when profiles are read. */
const ROLE_MIGRATIONS: Record<string, UserRole> = { vip: 'pro' };

function normalizeRole(raw: unknown): UserRole {
  const role = String(raw ?? 'user') as UserRole;
  return (ROLE_MIGRATIONS as Record<string, UserRole>)[role] || role;
}
const VALID_STATUSES: UserProfile['status'][] = ['active', 'suspended', 'banned'];

function validateUsername(raw: unknown): string {
  const u = String(raw ?? '').trim().toLowerCase();
  if (!USERNAME_RE.test(u)) {
    throw new Error('Username must be 3-24 characters: letters, numbers, "-" or "_"');
  }
  return u;
}

function validatePassword(raw: unknown): string {
  const p = String(raw ?? '');
  if (p.length < 6) throw new Error('Password must be at least 6 characters');
  if (p.length > 128) throw new Error('Password must be at most 128 characters');
  return p;
}

function validateRole(raw: unknown): UserRole {
  if (typeof raw === 'string' && VALID_ROLES.includes(raw as UserRole)) return raw as UserRole;
  throw new Error('Invalid role');
}

function validateStatus(raw: unknown): UserProfile['status'] {
  if (typeof raw === 'string' && VALID_STATUSES.includes(raw as UserProfile['status'])) {
    return raw as UserProfile['status'];
  }
  throw new Error('Invalid status');
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function validateModelId(raw: unknown): string {
  const id = String(raw ?? '');
  if (!id || id.length > 120) throw new Error('Model ID is required (max 120 characters)');
  if (id.includes('__')) throw new Error('Model ID cannot contain "__"');
  if (!/^[\w.:/\-]+$/.test(id)) throw new Error('Model ID contains invalid characters');
  return id;
}

function clampText(raw: unknown, max: number): string {
  return String(raw ?? '').slice(0, max);
}

// Hard ceilings so no code path — admin UI bug or tampered client — can
// write absurd quotas into a profile.
const MAX_DAILY_TOKENS = 10_000_000;
const MAX_MONTHLY_TOKENS = 100_000_000;
const MAX_DAILY_REQUESTS = 100_000;
const MAX_MONTHLY_REQUESTS = 1_000_000;

// ─── Defaults (mirrors server/db.ts seed) ─────────────────────────────────────

const DEFAULT_SETTINGS: PlatformSettings = {
  registrationEnabled: true,
  loginRequired: true,
  maintenanceMode: false,
  defaultModelId: 'gemini-2.0-flash',
  freeModelId: 'gemini-2.0-flash',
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
  },
};

const DEFAULT_MODELS: Omit<ManagedModel, 'maskedApiKey'>[] = [
  {
    id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash', provider: 'gemini' as ManagedModel['provider'],
    description: 'Ultra fast frontier intelligence & multimodal code execution',
    enabled: true, isPublic: true,
    allowedRoles: ['super_admin', 'admin', 'moderator', 'analyst', 'pro', 'user'],
    contextWindow: 1048576, rateLimitPerMin: 60, dailyTokenLimit: 500000,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'gpt-4o', name: 'GPT-4o (Omni)', provider: 'openai' as ManagedModel['provider'],
    description: 'High-speed flagship multimodal reasoning and code generation',
    enabled: true, isPublic: true,
    allowedRoles: ['super_admin', 'admin', 'moderator', 'analyst', 'pro', 'user'],
    contextWindow: 128000, rateLimitPerMin: 40, dailyTokenLimit: 200000,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'claude-3-7-sonnet-20250219', name: 'Claude 3.7 Sonnet', provider: 'anthropic' as ManagedModel['provider'],
    description: 'Hybrid reasoning and state-of-the-art programming architecture',
    enabled: true, isPublic: true,
    allowedRoles: ['super_admin', 'admin', 'moderator', 'analyst', 'pro', 'user'],
    contextWindow: 200000, rateLimitPerMin: 30, dailyTokenLimit: 200000,
    createdAt: new Date().toISOString(),
  },
];

// ─── Small helpers ────────────────────────────────────────────────────────────

function maskKey(key?: string): string {
  if (!key || key.length < 8) return '••••••••';
  return `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

/** Model ids may contain slashes (e.g. "z-ai/glm-5.2:free") — encode them for Firestore doc ids. */
const modelDocId = (id: string): string => String(id || '').replace(/\//g, '__');

const usernameToEmail = (username: string) => `${username}@${EMAIL_DOMAIN}`;

/** Firestore rejects undefined values — recursively drop those fields. */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripUndefined) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) out[key] = stripUndefined(val);
    }
    return out as T;
  }
  return value;
}

function currentUser(): Promise<User | null> {
  const auth = getFirebaseAuth();
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(auth, (u) => { unsub(); resolve(u); });
  });
}

async function fetchProfile(uid: string): Promise<UserProfile | null> {
  const db = getFirestoreDb();
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const profile: UserProfile = { ...(snap.data() as UserProfile), id: uid, role: normalizeRole((snap.data() as UserProfile).role) };

  // Roll over usage windows: daily counters reset at midnight UTC, monthly
  // counters on the 1st. Users are unblocked automatically on reset.
  const usage = { ...profile.usage } as UserProfile['usage'] & { day?: string; month?: string };
  const today = todayKey();
  const month = monthKey();
  const patch: Record<string, unknown> = {};
  if (usage.day !== today) {
    usage.tokensToday = 0;
    usage.requestsToday = 0;
    usage.day = today;
    patch['usage.tokensToday'] = 0;
    patch['usage.requestsToday'] = 0;
    patch['usage.day'] = today;
  }
  if (usage.month !== month) {
    usage.tokensThisMonth = 0;
    usage.requestsThisMonth = 0;
    usage.month = month;
    patch['usage.tokensThisMonth'] = 0;
    patch['usage.requestsThisMonth'] = 0;
    patch['usage.month'] = month;
  }
  if (Object.keys(patch).length > 0) {
    try { await updateDoc(doc(db, 'users', uid), patch); } catch { /* best-effort; retried on next fetch */ }
    profile.usage = usage as UserProfile['usage'];
  }
  return profile;
}

/** Resolves the signed-in user's profile or throws (mirrors HTTP 401 behavior). */
async function requireProfile(): Promise<UserProfile> {
  const user = await currentUser();
  if (!user) throw new Error('Unauthorized: Missing or invalid token');
  const profile = await fetchProfile(user.uid);
  if (!profile) throw new Error('Unauthorized: Profile not found');
  return profile;
}

async function requireAdmin(): Promise<UserProfile> {
  const profile = await requireProfile();
  if (!ADMIN_ROLES.includes(profile.role)) {
    throw new Error('Forbidden: Administrator permissions required');
  }
  return profile;
}

async function logAudit(
  actor: Pick<UserProfile, 'id' | 'username' | 'role'>,
  action: string,
  targetType: AuditLogEntry['targetType'],
  details: string,
  targetId?: string
): Promise<void> {
  const db = getFirestoreDb();
  const entry: AuditLogEntry = {
    id: 'log_' + Date.now(),
    timestamp: new Date().toISOString(),
    actorId: actor.id,
    actorUsername: actor.username,
    actorRole: actor.role,
    action,
    targetType,
    targetId,
    details,
  };
  await setDoc(doc(collection(db, 'auditLogs')), stripUndefined(entry));
}

function emptyUsage(nowIso: string): UserProfile['usage'] {
  return {
    totalTokens: 0, totalRequests: 0,
    tokensToday: 0, requestsToday: 0,
    tokensThisMonth: 0, requestsThisMonth: 0,
    lastActive: nowIso,
  };
}

async function buildSession(user: User, profile: UserProfile): Promise<AuthSession> {
  const token = await user.getIdToken();
  return { token, user: profile, expiresAt: new Date(Date.now() + 3600_000).toISOString() };
}

function mapAuthError(err: any): Error {
  const code: string = err?.code || '';
  switch (code) {
    case 'auth/email-already-in-use': return new Error('Username already exists');
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found': return new Error('Invalid username or password');
    case 'auth/weak-password': return new Error('Password must be at least 6 characters');
    case 'auth/too-many-requests':
      return new Error('Too many failed attempts. Please wait a minute and try again.');
    case 'auth/user-disabled': return new Error('This account has been banned by an administrator.');
    case 'auth/unauthorized-domain':
      return new Error(
        `Sign-in is not allowed from "${typeof window !== 'undefined' ? window.location.hostname : 'this domain'}". `
        + 'An administrator must add it in the Firebase console under '
        + 'Authentication → Settings → Authorized domains.'
      );
    case 'auth/operation-not-allowed':
      return new Error('Email/password sign-in is not enabled yet. Enable it in the Firebase console: '
        + 'Authentication → Sign-in method → Email/Password.');
    case 'auth/network-request-failed':
      return new Error('Network error — check your internet connection and try again.');
    case 'auth/requires-recent-login':
      return new Error('For security, please sign out and sign in again before doing this.');
    case 'auth/invalid-email':
      return new Error('That username contains characters we cannot use. Try letters, numbers, dots or dashes.');
    case 'auth/admin-restricted-operation':
      return new Error('This operation is restricted in the Firebase project configuration.');
    default: return err instanceof Error ? err : new Error('Authentication failed. Please try again.');
  }
}

/** Wraps raw Firebase/Firestore errors into messages the UI can show as-is. */
export function mapBackendError(err: any): Error {
  if (err instanceof Error && !('code' in (err as any))) return err; // already a clean message
  const code: string = err?.code || '';
  switch (code) {
    case 'permission-denied':
      return new Error('Forbidden: your account does not have permission for this action '
        + '(check that you are signed in with an admin role and that firestore.rules are deployed).');
    case 'unavailable':
      return new Error('Could not reach the database. Check your connection and try again.');
    case 'resource-exhausted':
      return new Error('Database quota exceeded. Please try again later.');
    case 'unauthenticated':
      return new Error('Your session has expired. Please sign in again.');
    default:
      return mapAuthError(err);
  }
}

/** Seeds settings/models docs once so admin panels work on a fresh project. */
let seeded = false;
async function ensureSeed(): Promise<void> {
  if (seeded) return;
  const db = getFirestoreDb();
  try {
    const settingsSnap = await getDoc(doc(db, 'settings', 'platform'));
    if (!settingsSnap.exists()) await setDoc(doc(db, 'settings', 'platform'), DEFAULT_SETTINGS);

    const modelsSnap = await getDocs(query(collection(db, 'models'), fsLimit(1)));
    if (modelsSnap.empty) {
      for (const model of DEFAULT_MODELS) {
        await setDoc(doc(db, 'models', model.id), { ...model, maskedApiKey: '••••••••' });
      }
    }
    seeded = true;
  } catch {
    // Non-admins cannot seed — that's fine, an admin's first visit will.
  }
}

// ─── Auth operations ──────────────────────────────────────────────────────────

export async function fbRegister(username: string, password: string): Promise<AuthResponse> {
  const cleanUsername = validateUsername(username);
  const validPassword = validatePassword(password);
  await ensureSeed();

  let user: User;
  try {
    const cred = await createUserWithEmailAndPassword(getFirebaseAuth(), usernameToEmail(cleanUsername), validPassword);
    user = cred.user;
  } catch (err) {
    throw mapAuthError(err);
  }

  const now = new Date().toISOString();

  // Bootstrap: the very first registered account becomes Super Admin.
  const existing = await getDocs(query(collection(getFirestoreDb(), 'users'), fsLimit(1)));
  const isFirstUser = existing.empty;
  const settings = await getLiveLimits(getFirestoreDb());

  const profile: UserProfile = {
    id: user.uid,
    username: cleanUsername,
    role: isFirstUser ? 'super_admin' : 'user',
    status: 'active',
    dailyTokenLimit: settings.defaultUserDailyTokens,
    monthlyTokenLimit: settings.defaultUserMonthlyTokens,
    dailyRequestLimit: settings.defaultUserDailyRequests,
    monthlyRequestLimit: settings.defaultUserDailyRequests * 30,
    usage: emptyUsage(now),
    createdAt: now,
    lastLogin: now,
  };
  await setDoc(doc(getFirestoreDb(), 'users', user.uid), profile);

  const session = await buildSession(user, profile);
  return { success: true, session, user: profile };
}

export async function fbLogin(username: string, password: string): Promise<AuthResponse> {
  const cleanUsername = validateUsername(username);
  await ensureSeed();

  let user: User;
  try {
    const cred = await signInWithEmailAndPassword(getFirebaseAuth(), usernameToEmail(cleanUsername), String(password ?? ''));
    user = cred.user;
  } catch (err) {
    throw mapAuthError(err);
  }

  const profile = await fetchProfile(user.uid);
  if (!profile) throw new Error('Invalid username or password');

  // Enforce status like the legacy backend did at login time.
  if (profile.status === 'banned') throw new Error('Account has been banned');
  if (profile.status === 'suspended' && profile.suspensionUntil && new Date(profile.suspensionUntil) > new Date()) {
    throw new Error(`Account suspended until ${new Date(profile.suspensionUntil).toLocaleDateString()}`);
  }

  const now = new Date().toISOString();
  await updateDoc(doc(getFirestoreDb(), 'users', user.uid), { lastLogin: now, 'usage.lastActive': now });

  const session = await buildSession(user, profile);
  return { success: true, session, user: profile };
}

export async function fbLogout(): Promise<void> {
  try { await signOut(getFirebaseAuth()); } catch { /* already signed out */ }
}

export async function fbGetMe(): Promise<UserProfile | null> {
  const user = await currentUser();
  if (!user) return null;
  try {
    return await fetchProfile(user.uid);
  } catch {
    return null;
  }
}

// ─── Admin API router (drop-in for AuthClient.request) ───────────────────────

type Body = Record<string, any>;

export async function fbApiRequest<T = any>(endpoint: string, options: RequestInit = {}): Promise<T> {
  try {
    return await routeApiRequest<T>(endpoint, options);
  } catch (err: any) {
    throw mapBackendError(err);
  }
}

async function routeApiRequest<T = any>(endpoint: string, options: RequestInit): Promise<T> {
  const url = new URL(endpoint, 'http://local');
  const path = url.pathname.replace(/\/$/, '') || '/';
  const method = (options.method || 'GET').toUpperCase();
  const body: Body = options.body ? JSON.parse(options.body as string) : {};

  if (path === '/api/auth/me') {
    const user = await requireProfile();
    return { success: true, user } as T;
  }

  if (path === '/api/admin/users') return handleUsers(url.searchParams, method, body) as T;
  if (path === '/api/admin/models') return handleModels(url.searchParams, method, body) as T;
  if (path === '/api/admin/providers') return handleProviders(method, body) as T;
  if (path === '/api/admin/providers/fetch-models') return handleFetchModels(body) as T;
  if (path === '/api/admin/settings') return handleSettings(method, body) as T;
  if (path === '/api/admin/moderation') return handleModeration(method, body) as T;
  if (path === '/api/admin/analytics') return handleAnalytics() as T;
  if (path === '/api/admin/audit-logs') return handleAuditLogs() as T;
  if (path === '/api/admin/update-logs') return handleUpdateLogs(method, body) as T;
  if (path === '/api/update-logs') return handleUpdateLogsPublic() as T;
  if (path === '/api/admin/free-model') return handleAdminFreeModel(method, body) as T;
  if (path === '/api/free-model') return handleFreeModel() as T;
  if (path === '/api/model-access') return handleModelAccess(body) as T;
  if (path === '/api/usage/record') return handleUsageRecord(body) as T;
  if (path === '/api/usage/status') return handleUsageStatus() as T;

  throw new Error(`Not found: ${endpoint}`);
}

// ─── Users ────────────────────────────────────────────────────────────────────

async function handleUsers(params: URLSearchParams, method: string, body: Body): Promise<any> {
  const actor = await requireAdmin();
  const db = getFirestoreDb();

  if (method === 'GET') {
    const snap = await getDocs(collection(db, 'users'));
    let list: UserProfile[] = snap.docs.map((d) => {
      const u = { ...(d.data() as UserProfile), id: d.id };
      u.role = normalizeRole(u.role);
      return u;
    });

    const search = params.get('search') || '';
    const roleFilter = params.get('role') || '';
    const statusFilter = params.get('status') || '';
    if (search) {
      const s = search.toLowerCase();
      list = list.filter((u) => u.username.toLowerCase().includes(s) || u.id.toLowerCase().includes(s));
    }
    if (roleFilter) list = list.filter((u) => u.role === roleFilter);
    if (statusFilter) list = list.filter((u) => u.status === statusFilter);
    return { success: true, users: list };
  }

  if (method === 'POST') {
    const cleanUsername = validateUsername(body.username);
    const validPassword = validatePassword(body.password);
    const newRole = body.role !== undefined ? validateRole(body.role) : 'user';

    // Creating a Firebase Auth account signs in as the new user — restore the
    // admin's session immediately afterwards.
    const db2 = getFirestoreDb();
    const existingUsers = await getDocs(query(collection(db2, 'users'), fsLimit(200)));
    if (existingUsers.docs.some((d) => (d.data() as UserProfile).username === cleanUsername)) {
      throw new Error('Username already exists');
    }

    const auth = getFirebaseAuth();
    const previous = auth.currentUser;
    try {
      await createUserWithEmailAndPassword(auth, usernameToEmail(cleanUsername), validPassword);
    } catch (err) {
      throw mapAuthError(err);
    }

    const limits = await getLiveLimits(db2);
    const dailyTokens = clampInt(body.dailyTokenLimit, 0, MAX_DAILY_TOKENS, limits.defaultUserDailyTokens);
    const dailyRequests = clampInt(body.dailyRequestLimit, 0, MAX_DAILY_REQUESTS, limits.defaultUserDailyRequests);
    const newUser: UserProfile = {
      id: auth.currentUser!.uid,
      username: cleanUsername,
      role: newRole,
      status: 'active',
      dailyTokenLimit: dailyTokens,
      monthlyTokenLimit: dailyTokens * 30,
      dailyRequestLimit: dailyRequests,
      monthlyRequestLimit: dailyRequests * 30,
      customLimits: resolveCustomLimits({ dailyTokenLimit: Number(body.dailyTokenLimit), dailyRequestLimit: Number(body.dailyRequestLimit) }, limits),
      usage: emptyUsage(new Date().toISOString()),
      createdAt: new Date().toISOString(),
      lastLogin: new Date().toISOString(),
    };
    await setDoc(doc(db2, 'users', newUser.id), newUser);
    await logAudit(actor, 'ADMIN_CREATE_USER', 'user', `Created user ${newUser.username} with role ${newUser.role}`, newUser.id);

    if (previous) await auth.updateCurrentUser(previous); else await signOut(auth);
    return { success: true, user: newUser };
  }

  if (method === 'PUT') {
    const { id, newPassword, ...patch } = body as Body & { newPassword?: string };
    if (!id) throw new Error('User ID is required');
    const targetSnap = await getDoc(doc(db, 'users', id));
    if (!targetSnap.exists()) throw new Error('User not found');
    const target = targetSnap.data() as UserProfile;

    if (patch.role !== undefined) {
      if (validateRole(patch.role) !== target.role && patch.role === 'super_admin' && actor.role !== 'super_admin') {
        throw new Error('Only Super Admins can promote to Super Admin');
      }
    }
    // Non-super-admins can never modify a super_admin's account.
    if (target.role === 'super_admin' && actor.role !== 'super_admin') {
      throw new Error('Only Super Admins can modify Super Admin accounts');
    }
    if (newPassword) {
      throw new Error('Password resets require the Firebase console (client SDK cannot change other users\' passwords)');
    }

    const updates: Partial<UserProfile> = {};
    if (patch.role !== undefined) updates.role = validateRole(patch.role);
    if (patch.status !== undefined) updates.status = validateStatus(patch.status);
    if (patch.dailyTokenLimit !== undefined) updates.dailyTokenLimit = clampInt(patch.dailyTokenLimit, 0, MAX_DAILY_TOKENS, target.dailyTokenLimit);
    if (patch.monthlyTokenLimit !== undefined) updates.monthlyTokenLimit = clampInt(patch.monthlyTokenLimit, 0, MAX_MONTHLY_TOKENS, target.monthlyTokenLimit);
    if (patch.dailyRequestLimit !== undefined) updates.dailyRequestLimit = clampInt(patch.dailyRequestLimit, 0, MAX_DAILY_REQUESTS, target.dailyRequestLimit);
    if (patch.monthlyRequestLimit !== undefined) updates.monthlyRequestLimit = clampInt(patch.monthlyRequestLimit, 0, MAX_MONTHLY_REQUESTS, target.monthlyRequestLimit);
    if (patch.suspensionUntil !== undefined) updates.suspensionUntil = clampText(patch.suspensionUntil, 40);
    if (patch.notes !== undefined) updates.notes = clampText(patch.notes, 1000);

    // Quotas follow the platform defaults unless the admin pins a personal
    // value (a limit that differs from the current default).
    if (updates.dailyTokenLimit !== undefined || updates.dailyRequestLimit !== undefined) {
      const limits = await getLiveLimits(db);
      updates.customLimits = resolveCustomLimits(
        {
          dailyTokenLimit: updates.dailyTokenLimit ?? target.dailyTokenLimit,
          dailyRequestLimit: updates.dailyRequestLimit ?? target.dailyRequestLimit,
        },
        limits
      );
    }

    await updateDoc(doc(db, 'users', id), stripUndefined(updates));
    await logAudit(actor, 'ADMIN_UPDATE_USER', 'user', `Updated user ${target.username}`, id);
    return { success: true, user: { ...target, ...updates } as UserProfile };
  }

  if (method === 'DELETE') {
    const id = params.get('id');
    if (!id) throw new Error('User ID is required');
    if (id === actor.id) throw new Error('Cannot delete your own account');
    const targetSnap = await getDoc(doc(db, 'users', id));
    if (!targetSnap.exists()) throw new Error('User not found');
    const target = targetSnap.data() as UserProfile;
    if (target.role === 'super_admin' && actor.role !== 'super_admin') {
      throw new Error('Only Super Admin can delete Super Admin accounts');
    }

    await deleteDoc(doc(db, 'users', id));
    await logAudit(actor, 'ADMIN_DELETE_USER', 'user', `Deleted user ${target.username}`, id);
    return { success: true };
  }

  throw new Error('Method not allowed');
}

// ─── Models ───────────────────────────────────────────────────────────────────

async function handleModels(params: URLSearchParams, method: string, body: Body): Promise<any> {
  const db = getFirestoreDb();
  const modelsCol = collection(db, 'models');

  if (method === 'GET') {
    // Any signed-in user may LIST models (the model switcher needs this);
    // raw provider API keys stay locked away in the admin-only modelKeys
    // collection — only masked hints are ever returned here.
    const actor = await requireProfile();
    const isAdmin = ADMIN_ROLES.includes(actor.role);
    const snap = await getDocs(modelsCol);
    const models = snap.docs.map((d) => {
      const data = d.data() as ManagedModel & { apiKey?: string };
      const publicView: ManagedModel = {
        ...data,
        // Decode the doc id back to the real model id (slashes were encoded).
        id: data.id || d.id.replace(/__/g, '/'),
        maskedApiKey: data.maskedApiKey || '••••••••',
        apiKey: undefined,
      } as ManagedModel;
      return publicView;
    });

    if (isAdmin) {
      // Admins get an accurate mask derived from the stored key, if present.
      for (const model of models) {
        try {
          const keySnap = await getDoc(doc(db, 'modelKeys', modelDocId(model.id)));
          if (keySnap.exists()) {
            model.maskedApiKey = maskKey((keySnap.data() as { apiKey?: string }).apiKey);
          }
        } catch { /* keep stored mask */ }
      }
    }
    return { success: true, models };
  }

  const actor = await requireAdmin();

  if (method === 'POST') {
    const data = body as Partial<ManagedModel> & { apiKey?: string };
    const modelId = validateModelId(data.id);
    const ref = doc(modelsCol, modelDocId(modelId));
    const existingSnap = await getDoc(ref);
    const existing = existingSnap.exists() ? (existingSnap.data() as ManagedModel & { apiKey?: string; baseUrl?: string }) : null;

    const record: ManagedModel & { apiKey?: string; baseUrl?: string } = existing
      ? {
          ...existing,
          name: clampText(data.name || existing.name, 120),
          providerRef: (data as any).providerRef || existing.providerRef,
          description: data.description !== undefined ? clampText(data.description, 500) : existing.description,
          enabled: data.enabled !== undefined ? data.enabled : existing.enabled,
          isPublic: data.isPublic !== undefined ? data.isPublic : existing.isPublic,
          allowedRoles: data.allowedRoles || existing.allowedRoles,
          contextWindow: clampInt(data.contextWindow, 1000, 10_000_000, existing.contextWindow),
          rateLimitPerMin: clampInt(data.rateLimitPerMin, 1, 10_000, existing.rateLimitPerMin),
          dailyTokenLimit: clampInt(data.dailyTokenLimit, 0, MAX_MONTHLY_TOKENS, existing.dailyTokenLimit),
          apiKey: data.apiKey || existing.apiKey,
          baseUrl: clampText((data as any).baseUrl, 300) || existing.baseUrl,
        }
      : (() => {
          if (!data.name || !data.provider) throw new Error('Missing required model fields');
          return {
            id: modelId, name: clampText(data.name, 120), provider: data.provider,
            providerRef: (data as any).providerRef || undefined,
            description: clampText(data.description || '', 500),
            enabled: data.enabled !== undefined ? data.enabled : true,
            isPublic: data.isPublic !== undefined ? data.isPublic : true,
            allowedRoles: data.allowedRoles || (['super_admin', 'admin', 'moderator', 'analyst', 'pro', 'user'] as UserRole[]),
            contextWindow: clampInt(data.contextWindow, 1000, 10_000_000, 128000),
            rateLimitPerMin: clampInt(data.rateLimitPerMin, 1, 10_000, 60),
            dailyTokenLimit: clampInt(data.dailyTokenLimit, 0, MAX_MONTHLY_TOKENS, 500000),
            apiKey: data.apiKey,
            baseUrl: clampText((data as any).baseUrl, 300) || undefined,
            createdAt: new Date().toISOString(),
          };
        })();

    record.maskedApiKey = maskKey(record.apiKey);
    // Raw provider keys live in a separate admin-only collection, never in
    // the publicly readable models docs.
    if (record.apiKey) {
      await setDoc(doc(db, 'modelKeys', modelDocId(modelId)), { apiKey: record.apiKey });
    }
    // Firestore rejects undefined values — omit those fields entirely.
    const { apiKey: _stripped, baseUrl: _url, providerRef: _pref, ...rest } = record;
    const publicDoc: Record<string, any> = { ...rest };
    if (_url) publicDoc.baseUrl = _url;
    if (_pref) publicDoc.providerRef = _pref;
    await setDoc(ref, publicDoc);

    // Model ID rename: remove the old doc + key once the new ones exist.
    const renameFrom = typeof body.renameFrom === 'string' ? body.renameFrom : '';
    if (renameFrom && renameFrom !== modelId) {
      const oldId = validateModelId(renameFrom);
      await deleteDoc(doc(modelsCol, modelDocId(oldId)));
      await deleteDoc(doc(db, 'modelKeys', modelDocId(oldId))).catch(() => {});
      await logAudit(actor, 'ADMIN_RENAME_MODEL', 'model', `Renamed model ${oldId} → ${modelId}`, modelId);
    }
    await logAudit(actor, 'ADMIN_SAVE_MODEL', 'model', `Saved model config for ${record.name || record.id}`, record.id);
    return { success: true, model: publicDoc };
  }

  if (method === 'DELETE') {
    const id = params.get('id');
    if (!id) throw new Error('Model ID is required');
    await deleteDoc(doc(modelsCol, modelDocId(id)));
    await deleteDoc(doc(db, 'modelKeys', modelDocId(id))).catch(() => {});
    await logAudit(actor, 'ADMIN_DELETE_MODEL', 'model', `Deleted model ${id}`, id);
    return { success: true };
  }

  throw new Error('Method not allowed');
}

// ─── Providers ────────────────────────────────────────────────────────────────

async function handleProviders(method: string, body: Body): Promise<any> {
  const actor = await requireAdmin();
  const db = getFirestoreDb();

  if (method === 'GET') {
    const snap = await getDocs(collection(db, 'providers'));
    const providers = snap.docs.map((d) => {
      const data = d.data() as ManagedProvider;
      // Build multi-token arrays — backward compat with legacy single apiKey
      const tokens: string[] = data.apiTokens?.length ? data.apiTokens : (data.apiKey ? [data.apiKey] : []);
      const masked: string[] = data.maskedApiKeys?.length ? data.maskedApiKeys : tokens.map(maskKey);
      return {
        ...data,
        id: d.id,
        apiTokens: tokens,
        maskedApiKeys: masked,
        maskedApiKey: masked[0] || '',
      };
    });
    return { success: true, providers };
  }

  if (method === 'POST') {
    const id = body.id || `${(body.name || 'provider').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;
    // On update, merge new tokens with existing tokens.
    let existingTokens: string[] = [];
    let existingMasks: string[] = [];
    if (body.id) {
      try {
        const existing = await getDoc(doc(db, 'providers', id));
        if (existing.exists()) {
          const e = existing.data() as any;
          existingTokens = e.apiTokens?.length ? e.apiTokens : (e.apiKey ? [e.apiKey] : []);
          existingMasks = e.maskedApiKeys?.length ? e.maskedApiKeys : existingTokens.map(maskKey);
        }
      } catch { /* unreadable — treat as new */ }
    }

    // Build the token list: accept a comma-separated string OR an array.
    let incomingTokens: string[] = [];
    if (Array.isArray(body.apiTokens)) {
      incomingTokens = body.apiTokens.map((t: string) => clampText(t, 400)).filter(Boolean);
    } else if (typeof body.apiTokens === 'string' && body.apiTokens.trim()) {
      incomingTokens = body.apiTokens.split(',').map((t: string) => clampText(t.trim(), 400)).filter(Boolean);
    } else if (body.apiKey) {
      // Legacy single-key field
      const k = clampText(body.apiKey, 400);
      if (k) incomingTokens = [k];
    }

    // Merge: new tokens go first, then append existing ones that aren't duplicates.
    const allTokens = incomingTokens.length > 0
      ? [...incomingTokens, ...existingTokens.filter((t) => !incomingTokens.includes(t))]
      : (existingTokens.length > 0 ? existingTokens : []);
    // Deduplicate while preserving order
    const seen = new Set<string>();
    const deduped = allTokens.filter((t) => { if (seen.has(t)) return false; seen.add(t); return true; });
    const tokenList = deduped.length > 0 ? deduped : (clampText(body.apiKey, 400) ? [clampText(body.apiKey, 400)!] : []);
    const maskList = tokenList.map(maskKey);

    const primaryKey = tokenList[0] || '';
    const providerData: Record<string, any> = {
      id,
      name: clampText(body.name, 120) || 'Unnamed Provider',
      baseUrl: clampText(body.baseUrl, 300),
      apiKey: primaryKey,
      apiTokens: tokenList,
      maskedApiKeys: maskList,
      maskedApiKey: maskList[0] || '',
      protocol: (['openai', 'anthropic', 'gemini', 'ollama'] as ProviderProtocol[]).includes(body.protocol)
        ? body.protocol : 'openai',
      enabled: body.enabled !== false,
      discoveredModels: body.discoveredModels || [],
      createdAt: body.createdAt || new Date().toISOString(),
    };
    // Only include optional fields if they have a value (Firestore rejects undefined)
    if (body.lastFetchedAt) providerData.lastFetchedAt = body.lastFetchedAt;
    if (body.activeTokenIndex != null) providerData.activeTokenIndex = body.activeTokenIndex;
    await setDoc(doc(db, 'providers', id), providerData);
    await logAudit(actor, body.id ? 'ADMIN_UPDATE_PROVIDER' : 'ADMIN_CREATE_PROVIDER', 'system', `${body.id ? 'Updated' : 'Created'} provider ${providerData.name} (${tokenList.length} token${tokenList.length !== 1 ? 's' : ''})`);
    const { apiKey: _key, apiTokens: _toks, ...safeProvider } = providerData;
    return { success: true, provider: safeProvider };
  }

  if (method === 'DELETE') {
    const id = body.id;
    if (!id) throw new Error('Provider id required');
    await deleteDoc(doc(db, 'providers', id));
    await logAudit(actor, 'ADMIN_DELETE_PROVIDER', 'system', `Deleted provider ${id}`);
    return { success: true };
  }

  throw new Error('Method not allowed');
}

/**
 * Fetch available models from a provider endpoint.
 * Supports OpenAI-compatible, Anthropic, Gemini, and Ollama protocols.
 */
async function handleFetchModels(body: Body): Promise<any> {
  const actor = await requireAdmin();
  const db = getFirestoreDb();
  const { id } = body as { id?: string };
  if (!id) throw new Error('Provider id required');

  const snap = await getDoc(doc(db, 'providers', id));
  if (!snap.exists()) throw new Error('Provider not found');
  const provider = snap.data() as ManagedProvider & { apiTokens?: string[] };

  // Build token list — backward compat with legacy single apiKey
  const tokens: string[] = provider.apiTokens?.length ? provider.apiTokens : (provider.apiKey ? [provider.apiKey] : []);
  let models: string[] = [];
  const baseUrl = provider.baseUrl.replace(/\/+$/, '');

  async function tryFetchWithKey(key: string): Promise<string[]> {
    const headers: Record<string, string> = {};
    if (key) {
      if (provider.protocol === 'anthropic') {
        headers['x-api-key'] = key;
        headers['anthropic-version'] = '2023-06-01';
      } else {
        headers['Authorization'] = `Bearer ${key}`;
      }
    }
    if (provider.protocol === 'ollama') {
      const res = await fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return (data.models || []).map((m: any) => m.name || m.model || '').filter(Boolean);
    } else if (provider.protocol === 'gemini') {
      const url = `${baseUrl}/models${key ? `?key=${key}` : ''}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return (data.models || []).map((m: any) => m.name || '').filter(Boolean);
    } else {
      const res = await fetch(`${baseUrl}/v1/models`, {
        headers,
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return (data.data || []).map((m: any) => m.id || '').filter(Boolean);
    }
  }

  // Try each token in order until one succeeds (token fallback)
  const errors: string[] = [];
  const startIdx = provider.activeTokenIndex || 0;
  const orderedTokens = tokens.length > 0
    ? [...tokens.slice(startIdx), ...tokens.slice(0, startIdx)]
    : [undefined as unknown as string];
  for (const token of orderedTokens) {
    try {
      models = await tryFetchWithKey(token);
      // Rotate active index: the next token in the cycle becomes the preferred one
      const succeededIdx = tokens.indexOf(token);
      if (succeededIdx >= 0 && tokens.length > 1) {
        await updateDoc(doc(db, 'providers', id), { activeTokenIndex: (succeededIdx + 1) % tokens.length }).catch(() => {});
      }
      break;
    } catch (err: any) {
      errors.push(`${token ? maskKey(token) : 'no-key'}: ${err.message}`);
    }
  }
  if (models.length === 0 && errors.length > 0) {
    throw new Error(`Failed to fetch models from ${provider.name}: all ${errors.length} token(s) failed — ${errors[errors.length - 1]}`);
  }

  const oldSet = new Set(provider.discoveredModels || []);
  const newModels = models.filter((m) => !oldSet.has(m));
  const merged = [...new Set([...provider.discoveredModels || [], ...models])].sort();

  await updateDoc(doc(db, 'providers', id), {
    discoveredModels: merged,
    lastFetchedAt: new Date().toISOString(),
  });
  await logAudit(actor, 'ADMIN_FETCH_MODELS', 'system', `Fetched ${models.length} model(s) from ${provider.name} (${newModels.length} new)`);
  return { success: true, models: merged, newModels };
}

// ─── Settings ─────────────────────────────────────────────────────────────────

async function handleSettings(method: string, body: Body): Promise<any> {
  const db = getFirestoreDb();
  const ref = doc(db, 'settings', 'platform');

  if (method === 'GET') {
    await ensureSeed();
    const snap = await getDoc(ref);
    return { success: true, settings: snap.exists() ? snap.data() : DEFAULT_SETTINGS };
  }

  const actor = await requireAdmin();
  const raw = stripUndefined(body as Partial<PlatformSettings>);
  // Sanitize: only known fields, booleans as booleans, numbers clamped,
  // strings length-capped. A tampered client can't poison settings.
  const patch: Partial<PlatformSettings> = {};
  if (typeof raw.registrationEnabled === 'boolean') patch.registrationEnabled = raw.registrationEnabled;
  if (typeof raw.loginRequired === 'boolean') patch.loginRequired = raw.loginRequired;
  if (typeof raw.maintenanceMode === 'boolean') patch.maintenanceMode = raw.maintenanceMode;
  if (raw.defaultModelId !== undefined) patch.defaultModelId = validateModelId(raw.defaultModelId);
  if (raw.freeModelId !== undefined) patch.freeModelId = raw.freeModelId ? validateModelId(raw.freeModelId) : '';
  if (raw.announcementTitle !== undefined) patch.announcementTitle = clampText(raw.announcementTitle, 200);
  if (raw.announcementMessage !== undefined) patch.announcementMessage = clampText(raw.announcementMessage, 1000);
  if (raw.announcementType !== undefined) {
    patch.announcementType = (['info', 'warning', 'alert'] as const).includes(raw.announcementType as never)
      ? raw.announcementType : 'info';
  }
  if (typeof raw.announcementActive === 'boolean') patch.announcementActive = raw.announcementActive;
  if (raw.maxUploadSizeMB !== undefined) patch.maxUploadSizeMB = clampInt(raw.maxUploadSizeMB, 1, 100, 10);
  if (raw.limits) {
    patch.limits = {
      globalDailyTokens: clampInt(raw.limits.globalDailyTokens, 0, MAX_MONTHLY_TOKENS, DEFAULT_SETTINGS.limits.globalDailyTokens),
      globalMonthlyTokens: clampInt(raw.limits.globalMonthlyTokens, 0, 1_000_000_000, DEFAULT_SETTINGS.limits.globalMonthlyTokens),
      globalDailyRequests: clampInt(raw.limits.globalDailyRequests, 0, 1_000_000, DEFAULT_SETTINGS.limits.globalDailyRequests),
      defaultUserDailyTokens: clampInt(raw.limits.defaultUserDailyTokens, 0, MAX_DAILY_TOKENS, DEFAULT_SETTINGS.limits.defaultUserDailyTokens),
      defaultUserMonthlyTokens: clampInt(raw.limits.defaultUserMonthlyTokens, 0, MAX_MONTHLY_TOKENS, DEFAULT_SETTINGS.limits.defaultUserMonthlyTokens),
      defaultUserDailyRequests: clampInt(raw.limits.defaultUserDailyRequests, 0, MAX_DAILY_REQUESTS, DEFAULT_SETTINGS.limits.defaultUserDailyRequests),
      rateLimitPerMinPerUser: clampInt(raw.limits.rateLimitPerMinPerUser, 1, 10_000, DEFAULT_SETTINGS.limits.rateLimitPerMinPerUser),
    };
  }
  await setDoc(ref, stripUndefined(patch), { merge: true });

  // When the general default limits change, every user that doesn't have
  // admin-pinned custom quotas follows the new defaults automatically.
  if (patch.limits) {
    const limits = await getLiveLimits(db);
    const usersSnap = await getDocs(collection(db, 'users'));
    for (const u of usersSnap.docs) {
      const data = u.data() as UserProfile;
      if (data.customLimits) continue;
      await updateDoc(doc(db, 'users', u.id), {
        dailyTokenLimit: limits.defaultUserDailyTokens,
        monthlyTokenLimit: limits.defaultUserMonthlyTokens,
        dailyRequestLimit: limits.defaultUserDailyRequests,
        monthlyRequestLimit: limits.defaultUserDailyRequests * 30,
      });
    }
  }

  await logAudit(actor, 'ADMIN_UPDATE_SETTINGS', 'settings', 'Updated platform settings / limits');
  const snap = await getDoc(ref);
  return { success: true, settings: snap.data() };
}

// ─── Moderation ───────────────────────────────────────────────────────────────

async function handleModeration(method: string, body: Body): Promise<any> {
  const actor = await requireAdmin();
  const db = getFirestoreDb();

  if (method === 'GET') {
    const snap = await getDocs(query(collection(db, 'moderationHistory'), orderBy('createdAt', 'desc'), fsLimit(100)));
    return { success: true, history: snap.docs.map((d) => d.data()) };
  }

  const { action, reason, days } = body as { userId: string; action: 'suspend' | 'ban' | 'unban'; reason: string; days?: number };
  const userId = String(body.userId ?? '');
  if (!userId || userId.length > 128) throw new Error('Valid userId is required');
  if (!['suspend', 'ban', 'unban'].includes(action)) throw new Error('Unknown moderation action');
  const ref = doc(db, 'users', userId);
  const targetSnap = await getDoc(ref);
  if (!targetSnap.exists()) throw new Error('User not found');
  const target = targetSnap.data() as UserProfile;
  if (target.role === 'super_admin' && actor.role !== 'super_admin') {
    throw new Error('Only Super Admins can moderate Super Admin accounts');
  }
  if (target.id === actor.id) throw new Error('You cannot moderate your own account');
  const cleanReason = clampText(reason, 500) || 'No reason provided';
  const suspendDays = clampInt(days, 1, 365, 7);

  const now = new Date().toISOString();
  let expiresAt: string | undefined;

  if (action === 'ban') {
    await updateDoc(ref, { status: 'banned', suspensionUntil: '' });
  } else if (action === 'suspend') {
    expiresAt = new Date(Date.now() + suspendDays * 24 * 3600 * 1000).toISOString();
    await updateDoc(ref, { status: 'suspended', suspensionUntil: expiresAt });
  } else if (action === 'unban') {
    await updateDoc(ref, { status: 'active', suspensionUntil: '' });
  } else {
    throw new Error('Unknown moderation action');
  }

  const record: ModerationRecord = {
    id: 'mod_' + Date.now(),
    userId: target.id,
    username: target.username,
    action,
    reason: cleanReason,
    adminId: actor.id,
    adminUsername: actor.username,
    createdAt: now,
    expiresAt,
  };
  await setDoc(doc(collection(db, 'moderationHistory')), stripUndefined(record));
  await logAudit(actor, `ADMIN_MODERATE_${action.toUpperCase()}`, 'user', `${action.toUpperCase()} user ${target.username}: ${cleanReason}`, target.id);

  return { success: true, user: { ...target, status: action === 'unban' ? 'active' : action === 'ban' ? 'banned' : 'suspended' } };
}

// ─── Analytics & audit logs ───────────────────────────────────────────────────

async function handleAnalytics(): Promise<{ success: boolean; analytics: AnalyticsSummary }> {
  await requireAdmin();
  const db = getFirestoreDb();
  const snap = await getDocs(collection(db, 'users'));
  const users = snap.docs.map((d) => d.data() as UserProfile);

  const now = Date.now();
  const oneDayAgo = now - 24 * 3600 * 1000;
  const oneWeekAgo = now - 7 * 24 * 3600 * 1000;

  const sum = (fn: (u: UserProfile) => number) => users.reduce((acc, u) => acc + (fn(u) || 0), 0);

  const dailyTrend: AnalyticsSummary['dailyTrend'] = [];
  for (let i = 6; i >= 0; i--) {
    const date = new Date(now - i * 24 * 3600 * 1000).toISOString().split('T')[0];
    const metricsSnap = await getDoc(doc(db, 'dailyMetrics', date));
    const metrics = metricsSnap.exists()
      ? metricsSnap.data() as { requests: number; tokens: number; activeUsers: number }
      : { requests: 0, tokens: 0, activeUsers: 0 };
    dailyTrend.push({ date, requests: metrics.requests, tokens: metrics.tokens, activeUsers: metrics.activeUsers });
  }

  return {
    success: true,
    analytics: {
      totalUsers: users.length,
      activeUsers24h: users.filter((u) => new Date(u.usage.lastActive).getTime() > oneDayAgo).length,
      newUsersThisWeek: users.filter((u) => new Date(u.createdAt).getTime() > oneWeekAgo).length,
      totalRequestsToday: sum((u) => u.usage.requestsToday),
      totalTokensToday: sum((u) => u.usage.tokensToday),
      totalRequestsMonth: sum((u) => u.usage.requestsThisMonth),
      totalTokensMonth: sum((u) => u.usage.tokensThisMonth),
      errorRate: 0,
      bannedUsers: users.filter((u) => u.status === 'banned').length,
      suspendedUsers: users.filter((u) => u.status === 'suspended').length,
      requestsByModel: {},
      tokensByModel: {},
      dailyTrend,
    },
  };
}

async function handleAuditLogs(): Promise<{ success: boolean; logs: AuditLogEntry[] }> {
  await requireAdmin();
  const db = getFirestoreDb();
  const snap = await getDocs(query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc'), fsLimit(100)));
  return { success: true, logs: snap.docs.map((d) => d.data() as AuditLogEntry) };
}

// ─── Free model (admin-controlled, platform-provided key) ───────────────────

function todayKey(): string {
  return new Date().toISOString().split('T')[0];
}

function monthKey(): string {
  return todayKey().slice(0, 7);
}

/**
 * Hard usage gate: blocks AI access once ANY applicable limit is hit —
 * daily tokens, daily requests, monthly tokens, or monthly requests.
 * A limit of 0 means unlimited. Counters reset automatically via
 * fetchProfile's window rollover.
 */
function usageGate(profile: UserProfile): {
  tokensToday: number; requestsToday: number;
  tokensThisMonth: number; requestsThisMonth: number;
  dailyTokenLimit: number; dailyRequestLimit: number;
  monthlyTokenLimit: number; monthlyRequestLimit: number;
  limitReached: boolean; message?: string;
} {
  const u = profile.usage || ({} as UserProfile['usage']);
  const tokensToday = u.tokensToday || 0;
  const requestsToday = u.requestsToday || 0;
  const tokensThisMonth = u.tokensThisMonth || 0;
  const requestsThisMonth = u.requestsThisMonth || 0;
  const dailyTokenLimit = profile.dailyTokenLimit || 0;
  const dailyRequestLimit = profile.dailyRequestLimit || 0;
  const monthlyTokenLimit = profile.monthlyTokenLimit || 0;
  const monthlyRequestLimit = profile.monthlyRequestLimit || 0;

  let exceeded: string | null = null;
  if (dailyTokenLimit > 0 && tokensToday >= dailyTokenLimit) exceeded = 'daily token limit';
  else if (dailyRequestLimit > 0 && requestsToday >= dailyRequestLimit) exceeded = 'daily request limit';
  else if (monthlyTokenLimit > 0 && tokensThisMonth >= monthlyTokenLimit) exceeded = 'monthly token limit';
  else if (monthlyRequestLimit > 0 && requestsThisMonth >= monthlyRequestLimit) exceeded = 'monthly request limit';

  const fmt = (n: number) => n.toLocaleString();
  const detail = exceeded === 'daily token limit'
    ? `${fmt(tokensToday)} / ${fmt(dailyTokenLimit)} tokens today`
    : exceeded === 'daily request limit'
      ? `${fmt(requestsToday)} / ${fmt(dailyRequestLimit)} requests today`
      : exceeded === 'monthly token limit'
        ? `${fmt(tokensThisMonth)} / ${fmt(monthlyTokenLimit)} tokens this month`
        : `${fmt(requestsThisMonth)} / ${fmt(monthlyRequestLimit)} requests this month`;

  return {
    tokensToday,
    requestsToday,
    tokensThisMonth,
    requestsThisMonth,
    dailyTokenLimit,
    dailyRequestLimit,
    monthlyTokenLimit,
    monthlyRequestLimit,
    limitReached: !!exceeded,
    message: exceeded
      ? `You've reached your ${exceeded} (${detail}). AI models are paused until the limit resets${exceeded.startsWith('daily') ? ' tomorrow' : ' next month'} — or ask an administrator to raise your quota.`
      : undefined,
  };
}

/** Live platform default limits from Firestore (falls back to seed defaults). */
async function getLiveLimits(db: ReturnType<typeof getFirestoreDb>): Promise<PlatformSettings['limits']> {
  const snap = await getDoc(doc(db, 'settings', 'platform'));
  const settings = (snap.exists() ? snap.data() : {}) as Partial<PlatformSettings>;
  return { ...DEFAULT_SETTINGS.limits, ...(settings.limits || {}) };
}

/**
 * Quotas follow the platform defaults unless an admin pins a personal value:
 * a provided limit that differs from the default marks the user as custom.
 */
function resolveCustomLimits(
  provided: { dailyTokenLimit?: number; dailyRequestLimit?: number },
  limits: PlatformSettings['limits']
): boolean {
  if (provided.dailyTokenLimit !== undefined && provided.dailyTokenLimit !== limits.defaultUserDailyTokens) return true;
  if (provided.dailyRequestLimit !== undefined && provided.dailyRequestLimit !== limits.defaultUserDailyRequests) return true;
  return false;
}

interface FreeModelConfig {
  modelId: string;
  hasKey: boolean;
  apiKey?: string;
  maskedApiKey?: string;
  name?: string;
  provider?: string;
}

async function readFreeModelConfig(includeKey: boolean): Promise<FreeModelConfig | null> {
  await ensureSeed();
  const db = getFirestoreDb();
  const settingsSnap = await getDoc(doc(db, 'settings', 'platform'));
  const settings = (settingsSnap.exists() ? settingsSnap.data() : {}) as Partial<PlatformSettings>;
  const modelId = settings.freeModelId || '';
  if (!modelId) return null;

  const config: FreeModelConfig = {
    modelId,
    hasKey: false,
  };

  try {
    const keySnap = await getDoc(doc(db, 'freeModel', 'config'));
    if (keySnap.exists()) {
      const data = keySnap.data() as { apiKey?: string };
      config.hasKey = Boolean(data.apiKey);
      if (includeKey && config.hasKey) config.apiKey = data.apiKey;
      if (!includeKey) config.maskedApiKey = maskKey(data.apiKey);
    }
  } catch { /* key doc unreadable for this actor */ }

  try {
    const modelSnap = await getDoc(doc(db, 'models', modelDocId(modelId)));
    if (modelSnap.exists()) {
      const m = modelSnap.data() as ManagedModel;
      config.name = m.name;
      config.provider = m.provider;
    }
  } catch { /* model metadata optional */ }

  return config;
}

/** Admin: view/update the free model, its platform key, and the daily cap. */
async function handleAdminFreeModel(method: string, body: Body): Promise<any> {
  const actor = await requireAdmin();
  const db = getFirestoreDb();

  if (method === 'GET') {
    return { success: true, freeModel: await readFreeModelConfig(false) };
  }

  const { apiKey } = body as { apiKey?: string };
  const modelId = validateModelId(body.modelId);
  if (apiKey !== undefined && (typeof apiKey !== 'string' || apiKey.length > 400)) {
    throw new Error('Invalid API key');
  }

  const settingsPatch: Partial<PlatformSettings> = {
    freeModelId: modelId,
  };
  await setDoc(doc(db, 'settings', 'platform'), settingsPatch, { merge: true });
  if (apiKey !== undefined) {
    await setDoc(doc(db, 'freeModel', 'config'), { apiKey: apiKey.trim() });
  }
  await logAudit(actor, 'ADMIN_UPDATE_FREE_MODEL', 'settings', `Set free model to ${modelId}`);
  return { success: true, freeModel: await readFreeModelConfig(false) };
}

/** User: fetch free-model access (key only while under their usage limits). */
async function handleFreeModel(): Promise<any> {
  const profile = await requireProfile();
  const config = await readFreeModelConfig(true);
  if (!config) return { success: true, freeModel: null };

  // The free model draws from the user's general quotas (daily + monthly).
  const gate = usageGate(profile);

  return {
    success: true,
    freeModel: {
      modelId: config.modelId,
      name: config.name,
      provider: config.provider,
      dailyTokenLimit: gate.dailyTokenLimit,
      monthlyTokenLimit: gate.monthlyTokenLimit,
      tokensToday: gate.tokensToday,
      requestsToday: gate.requestsToday,
      dailyRequestLimit: gate.dailyRequestLimit,
      limitReached: gate.limitReached,
      // The platform key is only handed out while the user is under their cap.
      apiKey: config.hasKey && !gate.limitReached ? config.apiKey : undefined,
      hasKey: config.hasKey,
    },
  };
}

/**
 * User: resolve a vault model's platform key + endpoint (custom providers).
 * The key is only distributed while the user is under their usage caps —
 * same policy as the free model, applied to every platform model.
 */
async function handleModelAccess(body: Body): Promise<any> {
  const profile = await requireProfile();
  const modelId = validateModelId(body.modelId);
  const db = getFirestoreDb();

  const modelSnap = await getDoc(doc(db, 'models', modelDocId(modelId)));
  if (!modelSnap.exists()) return { success: true, access: null };
  const model = modelSnap.data() as ManagedModel & { baseUrl?: string };
  if (!model.enabled || !model.isPublic) return { success: true, access: null };

  // Rank enforcement: the platform key is only distributed to users whose
  // role is in the model's assigned ranks.
  const allowed = model.allowedRoles?.length ? model.allowedRoles : ['super_admin', 'admin', 'moderator', 'analyst', 'pro', 'user'];
  if (!allowed.includes(profile.role)) {
    return { success: true, access: { modelId, provider: model.provider, hasKey: false, allowed: false } };
  }

  const gate = usageGate(profile);

  // Model's own vault key (from modelKeys collection)
  let modelApiKey: string | undefined;
  try {
    const keySnap = await getDoc(doc(db, 'modelKeys', modelDocId(modelId)));
    if (keySnap.exists()) modelApiKey = (keySnap.data() as { apiKey?: string }).apiKey;
  } catch { /* key unreadable for this actor */ }

  // If the model references a custom provider, fetch that provider's tokens.
  // Use providerRef (direct doc ID) when available — O(1) lookup.
  // Fall back to scanning by protocol for legacy models without providerRef.
  let providerTokens: string[] = [];
  let providerBaseUrl = model.baseUrl || '';
  const providerRef = (model as any).providerRef as string | undefined;
  try {
    if (providerRef) {
      // Direct lookup — fast, no scan needed
      const provDoc = await getDoc(doc(db, 'providers', providerRef));
      if (provDoc.exists()) {
        const pdata = provDoc.data() as ManagedProvider & { apiTokens?: string[] };
        if (pdata.enabled) {
          providerTokens = pdata.apiTokens?.length ? pdata.apiTokens : (pdata.apiKey ? [pdata.apiKey] : []);
          if (!providerBaseUrl && pdata.baseUrl) providerBaseUrl = pdata.baseUrl;
        }
      }
    } else if (model.provider) {
      // Legacy: scan by protocol name (small admin dataset)
      const provSnap = await getDocs(collection(db, 'providers'));
      for (const p of provSnap.docs) {
        const pdata = p.data() as ManagedProvider & { apiTokens?: string[] };
        if (pdata.protocol === model.provider && pdata.enabled) {
          providerTokens = pdata.apiTokens?.length ? pdata.apiTokens : (pdata.apiKey ? [pdata.apiKey] : []);
          if (!providerBaseUrl && pdata.baseUrl) providerBaseUrl = pdata.baseUrl;
          break;
        }
      }
    }
  } catch { /* provider lookup is best-effort */ }

  // Build the final key list: model's own key first, then provider tokens
  const allTokens: string[] = [];
  if (modelApiKey && !gate.limitReached) allTokens.push(modelApiKey);
  for (const t of providerTokens) {
    if (!allTokens.includes(t)) allTokens.push(t);
  }
  const masked = allTokens.map(maskKey);

  return {
    success: true,
    access: {
      modelId,
      provider: model.provider,
      baseUrl: providerBaseUrl || undefined,
      // Primary key (backward compat)
      apiKey: allTokens[0] && !gate.limitReached ? allTokens[0] : undefined,
      // Full token list for client-side fallback
      apiTokens: gate.limitReached ? [] : allTokens,
      maskedApiKeys: masked,
      hasKey: allTokens.length > 0,
      limitReached: gate.limitReached,
    },
  };
}

/** User: current usage vs. all limits (daily + monthly) — the hard gate. */
async function handleUsageStatus(): Promise<any> {
  const profile = await requireProfile();
  return { success: true, usage: usageGate(profile) };
}

/** User: report token usage against their profile + daily metrics. */
async function handleUsageRecord(body: Body): Promise<any> {
  const profile = await requireProfile();
  const db = getFirestoreDb();
  const tokens = Math.max(0, Math.round(Number(body.tokens) || 0));
  const nowIso = new Date().toISOString();

  const userRef = doc(db, 'users', profile.id);
  await updateDoc(userRef, {
    'usage.tokensToday': increment(tokens),
    'usage.tokensThisMonth': increment(tokens),
    'usage.totalTokens': increment(tokens),
    'usage.requestsToday': increment(1),
    'usage.requestsThisMonth': increment(1),
    'usage.totalRequests': increment(1),
    'usage.lastActive': nowIso,
  });

  const metricsRef = doc(db, 'dailyMetrics', todayKey());
  await setDoc(metricsRef, { requests: increment(1), tokens: increment(tokens) }, { merge: true });

  // Enforce the user's general quotas (daily + monthly) after recording.
  const projected: UserProfile = {
    ...profile,
    usage: {
      ...(profile.usage || emptyUsage(nowIso)),
      tokensToday: (profile.usage?.tokensToday || 0) + tokens,
      requestsToday: (profile.usage?.requestsToday || 0) + 1,
      tokensThisMonth: (profile.usage?.tokensThisMonth || 0) + tokens,
      requestsThisMonth: (profile.usage?.requestsThisMonth || 0) + 1,
    },
  };
  const gate = usageGate(projected);
  return { success: true, ...gate };
}

// ─── Update Logs (admin CRUD + public read) ──────────────────────────────

async function handleUpdateLogs(method: string, body: Body): Promise<any> {
  const actor = await requireAdmin();
  const db = getFirestoreDb();

  if (method === 'GET') {
    const snap = await getDocs(query(collection(db, 'updateLogs'), orderBy('createdAt', 'desc')));
    return { success: true, entries: snap.docs.map(d => ({ id: d.id, ...d.data() } as UpdateLogEntry)) };
  }

  if (method === 'POST') {
    const entry: UpdateLogEntry = {
      id: body.id || 'ul_' + Date.now(),
      title: String(body.title || 'Update'),
      version: String(body.version || ''),
      body: String(body.body || ''),
      type: (['feature','fix','improvement','breaking','announcement'].includes(body.type) ? body.type : 'feature') as UpdateLogType,
      createdAt: body.id ? (body.createdAt || new Date().toISOString()) : new Date().toISOString(),
    };
    await setDoc(doc(db, 'updateLogs', entry.id), entry);
    await logAudit(actor, body.id ? 'update_log_updated' : 'update_log_created', 'system', `${entry.title} (${entry.version || 'untitled'})`, entry.id);
    return { success: true, entry };
  }

  if (method === 'DELETE') {
    const id = body.id;
    if (!id) throw new Error('Missing update log id');
    await deleteDoc(doc(db, 'updateLogs', id));
    await logAudit(actor, 'update_log_deleted', 'system', id, id);
    return { success: true };
  }

  throw new Error(`Unsupported method: ${method}`);
}

async function handleUpdateLogsPublic(): Promise<any> {
  const db = getFirestoreDb();
  const snap = await getDocs(query(collection(db, 'updateLogs'), orderBy('createdAt', 'desc'), fsLimit(50)));
  return { success: true, entries: snap.docs.map(d => ({ id: d.id, ...d.data() } as UpdateLogEntry)) };
}
