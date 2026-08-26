import type { Plugin } from 'vite';
import bodyParser from 'body-parser';
import { AuthService } from './authService.ts';
import { AdminService } from './adminService.ts';
import type { UserProfile } from '../src/types/auth.ts';

function getBearerToken(req: any): string | null {
  const authHeader = req.headers['authorization'] || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

function authenticate(req: any, res: any): UserProfile | null {
  const token = getBearerToken(req);
  if (!token) {
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Unauthorized: Missing or invalid token' }));
    return null;
  }
  const user = AuthService.validateSession(token);
  if (!user) {
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Unauthorized: Session expired or invalid' }));
    return null;
  }
  return user;
}

function requireAdmin(req: any, res: any): UserProfile | null {
  const user = authenticate(req, res);
  if (!user) return null;
  if (!['super_admin', 'admin', 'moderator', 'analyst'].includes(user.role)) {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Forbidden: Administrator permissions required' }));
    return null;
  }
  return user;
}

export function authAndAdminPlugin(): Plugin {
  return {
    name: 'vite-plugin-auth-and-admin-api',
    configureServer(server) {
      server.middlewares.use(bodyParser.json());

      // POST /api/auth/register
      server.middlewares.use('/api/auth/register', (req: any, res: any) => {
        if (req.method !== 'POST') return res.end();
        const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
        const { username, password } = req.body || {};
        const result = AuthService.register(username, password, String(ip));
        res.statusCode = result.success ? 200 : 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(result));
      });

      // POST /api/auth/login
      server.middlewares.use('/api/auth/login', (req: any, res: any) => {
        if (req.method !== 'POST') return res.end();
        const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
        const { username, password } = req.body || {};
        const result = AuthService.login(username, password, String(ip));
        res.statusCode = result.success ? 200 : 401;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(result));
      });

      // POST /api/auth/logout
      server.middlewares.use('/api/auth/logout', (req: any, res: any) => {
        if (req.method !== 'POST') return res.end();
        const token = getBearerToken(req);
        if (token) AuthService.logout(token);
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true }));
      });

      // GET /api/auth/me
      server.middlewares.use('/api/auth/me', (req: any, res: any) => {
        if (req.method !== 'GET') return res.end();
        const user = authenticate(req, res);
        if (!user) return;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true, user }));
      });

      // /api/admin/users (CRUD)
      server.middlewares.use('/api/admin/users', (req: any, res: any) => {
        const actor = requireAdmin(req, res);
        if (!actor) return;
        res.setHeader('Content-Type', 'application/json');
        try {
          if (req.method === 'GET') {
            const url = new URL(req.url, 'http://localhost');
            const users = AdminService.getUsers(actor, url.searchParams.get('search') || '', url.searchParams.get('role') || '', url.searchParams.get('status') || '');
            return res.end(JSON.stringify({ success: true, users }));
          }
          if (req.method === 'POST') {
            const user = AdminService.createUser(actor, req.body || {});
            return res.end(JSON.stringify({ success: true, user }));
          }
          if (req.method === 'PUT') {
            const { id, ...patch } = req.body || {};
            const user = AdminService.updateUser(actor, id, patch);
            return res.end(JSON.stringify({ success: true, user }));
          }
          if (req.method === 'DELETE') {
            const id = new URL(req.url, 'http://localhost').searchParams.get('id');
            if (!id) throw new Error('User ID is required');
            AdminService.deleteUser(actor, id);
            return res.end(JSON.stringify({ success: true }));
          }
        } catch (err: any) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ success: false, error: err.message }));
        }
      });

      // /api/admin/models (CRUD)
      server.middlewares.use('/api/admin/models', (req: any, res: any) => {
        const actor = requireAdmin(req, res);
        if (!actor) return;
        res.setHeader('Content-Type', 'application/json');
        try {
          if (req.method === 'GET') {
            return res.end(JSON.stringify({ success: true, models: AdminService.getModels(actor) }));
          }
          if (req.method === 'POST') {
            const model = AdminService.saveModel(actor, req.body || {});
            return res.end(JSON.stringify({ success: true, model }));
          }
          if (req.method === 'DELETE') {
            const id = new URL(req.url, 'http://localhost').searchParams.get('id');
            if (!id) throw new Error('Model ID is required');
            AdminService.deleteModel(actor, id);
            return res.end(JSON.stringify({ success: true }));
          }
        } catch (err: any) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ success: false, error: err.message }));
        }
      });

      // /api/admin/settings (GET / POST)
      server.middlewares.use('/api/admin/settings', (req: any, res: any) => {
        const actor = requireAdmin(req, res);
        if (!actor) return;
        res.setHeader('Content-Type', 'application/json');
        try {
          if (req.method === 'GET') return res.end(JSON.stringify({ success: true, settings: AdminService.getSettings() }));
          if (req.method === 'POST') return res.end(JSON.stringify({ success: true, settings: AdminService.updateSettings(actor, req.body || {}) }));
        } catch (err: any) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ success: false, error: err.message }));
        }
      });

      // /api/admin/moderation (GET / POST)
      server.middlewares.use('/api/admin/moderation', (req: any, res: any) => {
        const actor = requireAdmin(req, res);
        if (!actor) return;
        res.setHeader('Content-Type', 'application/json');
        try {
          if (req.method === 'GET') return res.end(JSON.stringify({ success: true, history: AdminService.getModerationHistory() }));
          if (req.method === 'POST') {
            const { userId, action, reason, days } = req.body || {};
            const user = AdminService.moderateUser(actor, userId, action, reason, days);
            return res.end(JSON.stringify({ success: true, user }));
          }
        } catch (err: any) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ success: false, error: err.message }));
        }
      });

      // /api/admin/providers (CRUD + fetch models)
      server.middlewares.use('/api/admin/providers', (req: any, res: any) => {
        const actor = requireAdmin(req, res);
        if (!actor) return;
        res.setHeader('Content-Type', 'application/json');
        try {
          if (req.method === 'GET') {
            return res.end(JSON.stringify({ success: true, providers: AdminService.getProviders(actor) }));
          }
          if (req.method === 'POST') {
            const provider = AdminService.saveProvider(actor, req.body || {});
            return res.end(JSON.stringify({ success: true, provider }));
          }
          if (req.method === 'DELETE') {
            const id = new URL(req.url, 'http://localhost').searchParams.get('id');
            if (!id) throw new Error('Provider ID is required');
            AdminService.deleteProvider(actor, id);
            return res.end(JSON.stringify({ success: true }));
          }
        } catch (err: any) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ success: false, error: err.message }));
        }
      });

      // POST /api/admin/providers/fetch-models — discover models from a provider endpoint
      server.middlewares.use('/api/admin/providers/fetch-models', async (req: any, res: any) => {
        const actor = requireAdmin(req, res);
        if (!actor) return;
        res.setHeader('Content-Type', 'application/json');
        try {
          const { id } = req.body || {};
          if (!id) throw new Error('Provider ID is required');
          const provider = AdminService.getProviderWithKey(id);
          if (!provider) throw new Error('Provider not found');
          const models = await AdminService.fetchProviderModels(provider);
          const merged = [...new Set([...(provider.discoveredModels || []), ...models])];
          AdminService.updateProviderModels(actor, id, merged, new Date().toISOString());
          return res.end(JSON.stringify({ success: true, models: merged, newModels: models }));
        } catch (err: any) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ success: false, error: err.message }));
        }
      });

      // GET /api/admin/analytics
      server.middlewares.use('/api/admin/analytics', (req: any, res: any) => {
        if (req.method !== 'GET') return res.end();
        const actor = requireAdmin(req, res);
        if (!actor) return;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true, analytics: AdminService.getAnalytics() }));
      });

      // GET /api/admin/audit-logs
      server.middlewares.use('/api/admin/audit-logs', (req: any, res: any) => {
        if (req.method !== 'GET') return res.end();
        const actor = requireAdmin(req, res);
        if (!actor) return;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true, logs: AdminService.getAuditLogs() }));
      });
    }
  };
}
