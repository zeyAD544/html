import { AuthResponse, UserProfile } from '../../types/auth';
import { isFirebaseConfigured } from '../firebase/firebase';
import { fbRegister, fbLogin, fbLogout, fbGetMe, fbApiRequest, mapBackendError } from './firebaseBackend';

const TOKEN_KEY = 'zeyad_ide_auth_token';

/**
 * Single auth entry point used by the whole UI.
 *
 * When Firebase env vars are present (VITE_FIREBASE_*), everything runs on
 * Firebase Authentication + Firestore and works on static hosting.
 * Otherwise it falls back to the local Vite dev-server middleware
 * (server/apiPlugin.ts) so `npm run dev` still works without any setup.
 */
export const AuthClient = {
  getToken(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },

  setToken(token: string) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {}
  },

  clearToken() {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {}
  },

  /** Legacy HTTP path — only used when Firebase is not configured. */
  async request<T = any>(endpoint: string, options: RequestInit = {}): Promise<T> {
    if (isFirebaseConfigured) {
      return fbApiRequest<T>(endpoint, options);
    }

    // The legacy HTTP backend only exists in the local dev server. On static
    // hosting a missing Firebase config must fail with a clear message, not
    // a cryptic proxy error.
    if (endpoint.startsWith('/api/')) {
      throw new Error(
        'Authentication backend is not configured on this deployment. '
        + 'The VITE_FIREBASE_* environment variables are missing — contact the site owner.'
      );
    }

    const token = this.getToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(endpoint, {
      ...options,
      headers,
    });

    const data = await res.json();
    if (!res.ok) {
      if (res.status === 401 && !endpoint.includes('/api/auth/login')) {
        this.clearToken();
      }
      throw new Error(data.error || `Request failed with status ${res.status}`);
    }

    return data;
  },

  async register(username: string, password: string): Promise<AuthResponse> {
    if (isFirebaseConfigured) {
      try {
        const res = await fbRegister(username, password);
        if (res.session?.token) this.setToken(res.session.token);
        return res;
      } catch (err) {
        throw mapBackendError(err);
      }
    }
    const res = await this.request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    if (res.session?.token) {
      this.setToken(res.session.token);
    }
    return res;
  },

  async login(username: string, password: string): Promise<AuthResponse> {
    if (isFirebaseConfigured) {
      try {
        const res = await fbLogin(username, password);
        if (res.session?.token) this.setToken(res.session.token);
        return res;
      } catch (err) {
        throw mapBackendError(err);
      }
    }
    const res = await this.request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    if (res.session?.token) {
      this.setToken(res.session.token);
    }
    return res;
  },

  async logout(): Promise<void> {
    try {
      if (isFirebaseConfigured) {
        await fbLogout();
      } else {
        await this.request('/api/auth/logout', { method: 'POST' });
      }
    } finally {
      this.clearToken();
    }
  },

  async getMe(): Promise<UserProfile | null> {
    if (isFirebaseConfigured) {
      return fbGetMe();
    }
    const token = this.getToken();
    if (!token) return null;
    try {
      const res = await this.request<{ success: boolean; user: UserProfile }>('/api/auth/me');
      return res.user || null;
    } catch {
      this.clearToken();
      return null;
    }
  },
};
