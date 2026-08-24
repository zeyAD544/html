import crypto from 'crypto';
import { db, hashPassword, verifyPassword } from './db.ts';
import type { UserProfile, AuthSession, AuthResponse, UserRole } from '../src/types/auth.ts';

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, limit = 10, windowMs = 60000): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count++;
  return true;
}

export function sanitizeUser(u: any): UserProfile {
  const { passwordHash, salt, ...rest } = u;
  return rest;
}

export const AuthService = {
  register(username: string, password: string, ip?: string): AuthResponse {
    if (!checkRateLimit(`reg_${ip || 'anon'}`, 5, 60000)) {
      return { success: false, error: 'Too many registration attempts. Please wait 1 minute.' };
    }

    if (!db.settings.registrationEnabled) {
      return { success: false, error: 'Public registration is currently disabled by administrator.' };
    }

    const cleanUsername = (username || '').trim().toLowerCase();
    if (cleanUsername.length < 3 || cleanUsername.length > 24 || !/^[a-zA-Z0-9_-]+$/.test(cleanUsername)) {
      return { success: false, error: 'Username must be 3-24 characters alphanumeric (dashes/underscores allowed).' };
    }

    if (!password || password.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters.' };
    }

    const existing = db.users.find(u => u.username.toLowerCase() === cleanUsername);
    if (existing) {
      return { success: false, error: 'Username is already taken.' };
    }

    const { hash, salt } = hashPassword(password);
    const now = new Date().toISOString();
    const newUser = {
      id: 'usr_' + crypto.randomBytes(6).toString('hex'),
      username: cleanUsername,
      role: 'user' as UserRole,
      status: 'active' as const,
      dailyTokenLimit: db.settings.limits.defaultUserDailyTokens,
      monthlyTokenLimit: db.settings.limits.defaultUserMonthlyTokens,
      dailyRequestLimit: db.settings.limits.defaultUserDailyRequests,
      monthlyRequestLimit: db.settings.limits.defaultUserDailyRequests * 30,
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

    // Create session
    const token = 'tok_' + crypto.randomBytes(32).toString('hex');
    const session: AuthSession = {
      token,
      user: sanitizeUser(newUser),
      expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
    };
    db.sessions.push(session);

    db.auditLogs.unshift({
      id: 'log_' + Date.now(),
      timestamp: now,
      actorId: newUser.id,
      actorUsername: newUser.username,
      actorRole: newUser.role,
      action: 'USER_REGISTER',
      targetType: 'user',
      targetId: newUser.id,
      details: `User registered successfully from IP ${ip || 'unknown'}`,
      ip,
    });

    db.save();
    return { success: true, session, user: session.user };
  },

  login(username: string, password: string, ip?: string): AuthResponse {
    if (!checkRateLimit(`login_${ip || 'anon'}`, 8, 60000)) {
      return { success: false, error: 'Too many login attempts. Please wait 1 minute.' };
    }

    const cleanUsername = (username || '').trim().toLowerCase();
    const user = db.users.find(u => u.username.toLowerCase() === cleanUsername);

    if (!user) {
      return { success: false, error: 'Invalid username or password.' };
    }

    if (user.status === 'banned') {
      return { success: false, error: 'This account has been permanently banned by an administrator.' };
    }

    if (user.status === 'suspended') {
      if (user.suspensionUntil && new Date(user.suspensionUntil) > new Date()) {
        return { success: false, error: `Account suspended until ${new Date(user.suspensionUntil).toLocaleString()}.` };
      } else {
        // Auto lift suspension
        user.status = 'active';
        user.suspensionUntil = undefined;
      }
    }

    if (db.settings.maintenanceMode && user.role !== 'super_admin' && user.role !== 'admin') {
      return { success: false, error: 'System is currently under maintenance. Only administrators may log in.' };
    }

    const isValid = verifyPassword(password, user.passwordHash, user.salt);
    if (!isValid) {
      return { success: false, error: 'Invalid username or password.' };
    }

    const now = new Date().toISOString();
    user.lastLogin = now;
    user.usage.lastActive = now;

    // Create session token
    const token = 'tok_' + crypto.randomBytes(32).toString('hex');
    const session: AuthSession = {
      token,
      user: sanitizeUser(user),
      expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
    };

    // Clean old expired sessions
    const validSessions = db.sessions.filter(s => new Date(s.expiresAt) > new Date());
    validSessions.push(session);
    db.data.sessions = validSessions;

    db.auditLogs.unshift({
      id: 'log_' + Date.now(),
      timestamp: now,
      actorId: user.id,
      actorUsername: user.username,
      actorRole: user.role,
      action: 'USER_LOGIN',
      targetType: 'user',
      targetId: user.id,
      details: `Successful login from IP ${ip || 'unknown'}`,
      ip,
    });

    db.save();
    return { success: true, session, user: session.user };
  },

  validateSession(token: string): UserProfile | null {
    if (!token) return null;
    const session = db.sessions.find(s => s.token === token);
    if (!session) return null;

    if (new Date(session.expiresAt) <= new Date()) {
      db.data.sessions = db.sessions.filter(s => s.token !== token);
      db.save();
      return null;
    }

    const user = db.users.find(u => u.id === session.user.id);
    if (!user || user.status === 'banned') return null;

    return sanitizeUser(user);
  },

  logout(token: string) {
    db.data.sessions = db.sessions.filter(s => s.token !== token);
    db.save();
  }
};
