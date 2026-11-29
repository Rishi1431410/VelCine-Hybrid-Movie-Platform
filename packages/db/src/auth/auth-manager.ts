import { IVelCineLocalStore } from '../adapters/interface';
import { AuthSession, AuthState, AuthUser } from '../types';

export interface ISupabaseAuthClient {
  signInWithPassword(
    email: string,
    password: string
  ): Promise<{ session: AuthSession | null; error?: string }>;
  signUp(
    email: string,
    password: string,
    username?: string
  ): Promise<{ session: AuthSession | null; user: AuthUser | null; error?: string }>;
  signInWithOAuth(
    provider: 'google'
  ): Promise<{ url?: string; session?: AuthSession | null; error?: string }>;
  signOut(): Promise<{ error?: string }>;
  linkGuest(
    guestUserId: string,
    targetUserId: string
  ): Promise<{ success: boolean; interactions_linked: number; progress_linked: number; error?: string }>;
}

export interface IAuthSessionStorage {
  getSession(): Promise<AuthSession | null>;
  setSession(session: AuthSession): Promise<void>;
  clearSession(): Promise<void>;
}

export class InMemoryAuthSessionStorage implements IAuthSessionStorage {
  private currentSession: AuthSession | null = null;

  async getSession(): Promise<AuthSession | null> {
    return this.currentSession;
  }

  async setSession(session: AuthSession): Promise<void> {
    this.currentSession = session;
  }

  async clearSession(): Promise<void> {
    this.currentSession = null;
  }
}

export class LocalStorageAuthSessionStorage implements IAuthSessionStorage {
  private key = 'velcine_auth_session';

  async getSession(): Promise<AuthSession | null> {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(this.key);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  async setSession(session: AuthSession): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(this.key, JSON.stringify(session));
  }

  async clearSession(): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(this.key);
  }
}

export class AuthManager {
  private state: AuthState = {
    user: null,
    session: null,
    isLoading: true,
    isAuthenticated: false,
    isGuest: false
  };

  private listeners = new Set<(state: AuthState) => void>();
  private sessionStorage: IAuthSessionStorage;

  constructor(
    private store: IVelCineLocalStore,
    private remoteAuth?: ISupabaseAuthClient,
    sessionStorage?: IAuthSessionStorage
  ) {
    this.sessionStorage =
      sessionStorage ??
      (typeof localStorage !== 'undefined'
        ? new LocalStorageAuthSessionStorage()
        : new InMemoryAuthSessionStorage());
  }

  async init(): Promise<AuthState> {
    const cached = await this.sessionStorage.getSession();

    if (cached) {
      this.updateState({
        user: cached.user,
        session: cached,
        isLoading: false,
        isAuthenticated: !cached.user.is_guest,
        isGuest: cached.user.is_guest
      });
    } else {
      this.updateState({
        user: null,
        session: null,
        isLoading: false,
        isAuthenticated: false,
        isGuest: false
      });
    }

    return this.state;
  }

  getState(): AuthState {
    return { ...this.state };
  }

  onAuthStateChange(listener: (state: AuthState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => this.listeners.delete(listener);
  }

  private updateState(partial: Partial<AuthState>): void {
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  /**
   * Offline-First Guest Mode:
   * Generates a persistent guest user identity instantly without network calls.
   */
  async loginAsGuest(customGuestId?: string): Promise<AuthUser> {
    const guestId = customGuestId || crypto.randomUUID();
    const guestUser: AuthUser = {
      id: guestId,
      email: null,
      username: `Guest_${guestId.slice(0, 6)}`,
      avatar_url: null,
      is_guest: true,
      created_at: new Date().toISOString()
    };

    const session: AuthSession = {
      access_token: `guest_token_${guestId}`,
      refresh_token: null,
      expires_at: Date.now() + 365 * 24 * 60 * 60 * 1000,
      user: guestUser
    };

    await this.sessionStorage.setSession(session);
    this.updateState({
      user: guestUser,
      session,
      isLoading: false,
      isAuthenticated: false,
      isGuest: true
    });

    return guestUser;
  }

  /**
   * Email & Password Authentication.
   * If user was previously in Guest Mode, seamlessly migrates all guest history to the new account.
   */
  async loginWithEmail(email: string, pass: string): Promise<AuthSession> {
    if (!this.remoteAuth) {
      throw new Error('Supabase auth client not configured');
    }

    const previousGuestId = this.state.isGuest ? this.state.user?.id : null;

    const { session, error } = await this.remoteAuth.signInWithPassword(email, pass);
    if (error || !session) {
      throw new Error(error || 'Authentication failed');
    }

    await this.sessionStorage.setSession(session);
    this.updateState({
      user: session.user,
      session,
      isLoading: false,
      isAuthenticated: true,
      isGuest: false
    });

    if (previousGuestId) {
      await this.migrateGuestData(previousGuestId, session.user.id);
    }

    return session;
  }

  /**
   * Email Signup with automatic guest data migration.
   */
  async signUpWithEmail(email: string, pass: string, username?: string): Promise<AuthSession> {
    if (!this.remoteAuth) {
      throw new Error('Supabase auth client not configured');
    }

    const previousGuestId = this.state.isGuest ? this.state.user?.id : null;

    const { session, user, error } = await this.remoteAuth.signUp(email, pass, username);
    if (error) {
      throw new Error(error);
    }

    const activeSession: AuthSession = session || {
      access_token: `mock_jwt_${user?.id}`,
      refresh_token: null,
      expires_at: Date.now() + 3600 * 1000,
      user: user!
    };

    await this.sessionStorage.setSession(activeSession);
    this.updateState({
      user: activeSession.user,
      session: activeSession,
      isLoading: false,
      isAuthenticated: true,
      isGuest: false
    });

    if (previousGuestId && activeSession.user.id) {
      await this.migrateGuestData(previousGuestId, activeSession.user.id);
    }

    return activeSession;
  }

  /**
   * Google OAuth Sign-In.
   */
  async loginWithGoogle(): Promise<{ url?: string; session?: AuthSession }> {
    if (!this.remoteAuth) {
      throw new Error('Supabase auth client not configured');
    }

    const previousGuestId = this.state.isGuest ? this.state.user?.id : null;
    const result = await this.remoteAuth.signInWithOAuth('google');

    if (result.session) {
      await this.sessionStorage.setSession(result.session);
      this.updateState({
        user: result.session.user,
        session: result.session,
        isLoading: false,
        isAuthenticated: true,
        isGuest: false
      });

      if (previousGuestId) {
        await this.migrateGuestData(previousGuestId, result.session.user.id);
      }
    }

    return { url: result.url, session: result.session ?? undefined };
  }

  async signOut(): Promise<void> {
    if (this.remoteAuth && this.state.isAuthenticated) {
      await this.remoteAuth.signOut();
    }
    await this.sessionStorage.clearSession();
    this.updateState({
      user: null,
      session: null,
      isLoading: false,
      isAuthenticated: false,
      isGuest: false
    });
  }

  /**
   * Migrates local IndexedDB / SQLite guest interactions and watch progress
   * to the authenticated user ID and triggers the remote link_guest_data RPC.
   */
  async migrateGuestData(
    guestUserId: string,
    targetUserId: string
  ): Promise<{ interactionsMigrated: number; progressMigrated: number }> {
    let progressMigrated = 0;
    let interactionsMigrated = 0;

    // 1. Migrate Local Watch Progress
    const guestProgress = await this.store.watchProgress.getAllProgressForUser(guestUserId);
    for (const p of guestProgress) {
      await this.store.watchProgress.saveProgress({
        ...p,
        user_id: targetUserId,
        id: crypto.randomUUID(),
        updated_at: new Date().toISOString()
      });
      await this.store.watchProgress.deleteProgress(p.id);
      progressMigrated++;
    }

    // 2. Migrate Local Interactions (Watchlist & Ratings)
    const guestInteractions = await this.store.interactions.getAllForUser(guestUserId);
    for (const i of guestInteractions) {
      await this.store.interactions.saveInteraction({
        ...i,
        user_id: targetUserId,
        id: crypto.randomUUID(),
        updated_at: new Date().toISOString()
      });
      await this.store.interactions.deleteInteraction(i.id);
      interactionsMigrated++;
    }

    // 3. Notify Remote Cloud via RPC if configured
    if (this.remoteAuth) {
      try {
        await this.remoteAuth.linkGuest(guestUserId, targetUserId);
      } catch {
        // Local migration already succeeded; remote RPC failure won't block UI
      }
    }

    return { progressMigrated, interactionsMigrated };
  }
}
