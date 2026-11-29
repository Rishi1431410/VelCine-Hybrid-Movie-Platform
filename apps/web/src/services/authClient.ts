import { getApiBaseUrl, getServerOrigin, isStandaloneMode } from '../config/runtimeConfig';

export interface AuthUserProfile {
  id: string;
  email: string;
  username: string;
  avatarUrl?: string | null;
  role: 'user' | 'moderator' | 'admin';
}

const TOKEN_STORAGE_KEY = 'velcine_auth_token';
const USER_STORAGE_KEY = 'velcine_auth_user';

export class AuthClient {
  static getToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  }

  static getStoredUser(): AuthUserProfile | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem(USER_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as AuthUserProfile) : null;
    } catch {
      return null;
    }
  }

  static saveSession(token: string, user: AuthUserProfile): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  }

  static clearSession(): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
  }

  static getAuthHeaders(): Record<string, string> {
    const token = AuthClient.getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  static async fetchMe(): Promise<AuthUserProfile | null> {
    if (isStandaloneMode() && !getServerOrigin()) {
      return AuthClient.getStoredUser();
    }
    try {
      const resp = await fetch(getApiBaseUrl('/api/auth/me'), {
        headers: AuthClient.getAuthHeaders(),
        credentials: 'include',
      });
      if (!resp.ok) return null;
      const data = await resp.json();
      if (data?.authenticated && data?.user) {
        if (typeof window !== 'undefined') {
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
        }
        return data.user as AuthUserProfile;
      }
      return null;
    } catch {
      return AuthClient.getStoredUser();
    }
  }

  static async login(
    email: string,
    password: string
  ): Promise<{ user?: AuthUserProfile; token?: string; error?: string }> {
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.user || !data?.token) {
        return { error: data?.error || 'Invalid email or password' };
      }
      AuthClient.saveSession(data.token, data.user);
      return { user: data.user, token: data.token };
    } catch {
      return { error: 'Network error communicating with authentication server' };
    }
  }

  static async signup(params: {
    email: string;
    password: string;
    username?: string;
  }): Promise<{ user?: AuthUserProfile; token?: string; error?: string }> {
    try {
      const resp = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(params),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.user || !data?.token) {
        return { error: data?.error || 'Could not create account' };
      }
      AuthClient.saveSession(data.token, data.user);
      return { user: data.user, token: data.token };
    } catch {
      return { error: 'Network error communicating with authentication server' };
    }
  }

  static async logout(): Promise<void> {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: AuthClient.getAuthHeaders(),
        credentials: 'include',
      });
    } catch {
      // Non-fatal
    }
    AuthClient.clearSession();
  }

  static async getGoogleOAuthUrl(): Promise<{ configured: boolean; url?: string; message?: string }> {
    try {
      const resp = await fetch('/api/auth/google/url');
      if (!resp.ok) return { configured: false, message: 'Google OAuth is not configured on this server.' };
      return await resp.json();
    } catch {
      return { configured: false, message: 'Google OAuth check failed.' };
    }
  }
}
