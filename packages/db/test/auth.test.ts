import { beforeEach, describe, expect, it } from 'vitest';
import { createVelCineLocalStore } from '../src/adapters/factory';
import { IVelCineLocalStore } from '../src/adapters/interface';
import { AuthManager, InMemoryAuthSessionStorage, ISupabaseAuthClient } from '../src/auth/auth-manager';
import { AuthSession, AuthUser } from '../src/types';

class MockSupabaseAuthClient implements ISupabaseAuthClient {
  public users = new Map<string, { email: string; pass: string; user: AuthUser }>();
  public linkedGuests: Array<{ guestId: string; targetId: string }> = [];

  async signInWithPassword(email: string, pass: string): Promise<{ session: AuthSession | null; error?: string }> {
    const entry = this.users.get(email);
    if (!entry || entry.pass !== pass) {
      return { session: null, error: 'Invalid login credentials' };
    }
    const session: AuthSession = {
      access_token: `jwt_${entry.user.id}`,
      refresh_token: `refresh_${entry.user.id}`,
      expires_at: Date.now() + 3600 * 1000,
      user: entry.user
    };
    return { session };
  }

  async signUp(email: string, pass: string, username?: string): Promise<{ session: AuthSession | null; user: AuthUser | null; error?: string }> {
    const id = crypto.randomUUID();
    const user: AuthUser = {
      id,
      email,
      username: username || email.split('@')[0],
      avatar_url: null,
      is_guest: false,
      created_at: new Date().toISOString()
    };
    this.users.set(email, { email, pass, user });
    const session: AuthSession = {
      access_token: `jwt_${id}`,
      refresh_token: `refresh_${id}`,
      expires_at: Date.now() + 3600 * 1000,
      user
    };
    return { session, user };
  }

  async signInWithOAuth(): Promise<{ url?: string; session?: AuthSession | null }> {
    const id = crypto.randomUUID();
    const user: AuthUser = {
      id,
      email: 'oauth_user@example.com',
      username: 'google_user',
      avatar_url: 'https://lh3.googleusercontent.com/avatar',
      is_guest: false,
      created_at: new Date().toISOString()
    };
    const session: AuthSession = {
      access_token: `oauth_jwt_${id}`,
      refresh_token: `oauth_ref_${id}`,
      expires_at: Date.now() + 3600 * 1000,
      user
    };
    return { session };
  }

  async signOut(): Promise<{ error?: string }> {
    return {};
  }

  async linkGuest(guestUserId: string, targetUserId: string): Promise<{ success: boolean; interactions_linked: number; progress_linked: number }> {
    this.linkedGuests.push({ guestId: guestUserId, targetId: targetUserId });
    return { success: true, interactions_linked: 1, progress_linked: 1 };
  }
}

describe('PART 2: Offline-First Authentication & Guest Migration Suite', () => {
  let store: IVelCineLocalStore;
  let remoteAuth: MockSupabaseAuthClient;
  let sessionStorage: InMemoryAuthSessionStorage;
  let authManager: AuthManager;

  beforeEach(async () => {
    store = createVelCineLocalStore({ type: 'dexie', dbName: `test_auth_${Date.now()}` });
    await store.init();
    await store.clearAll();

    remoteAuth = new MockSupabaseAuthClient();
    sessionStorage = new InMemoryAuthSessionStorage();
    authManager = new AuthManager(store, remoteAuth, sessionStorage);
  });

  describe('Guest Mode & Session Caching', () => {
    it('creates immediate local guest identity with zero network latency', async () => {
      const guest = await authManager.loginAsGuest();

      expect(guest.id).toBeDefined();
      expect(guest.is_guest).toBe(true);
      expect(guest.username).toContain('Guest_');

      const state = authManager.getState();
      expect(state.isGuest).toBe(true);
      expect(state.isAuthenticated).toBe(false);
      expect(state.user?.id).toBe(guest.id);
    });

    it('restores cached session on application launch without blocking network', async () => {
      await authManager.loginAsGuest('cached_guest_id_123');

      // Re-create AuthManager instance simulating app restart
      const freshAuth = new AuthManager(store, remoteAuth, sessionStorage);
      const restoredState = await freshAuth.init();

      expect(restoredState.isGuest).toBe(true);
      expect(restoredState.user?.id).toBe('cached_guest_id_123');
      expect(restoredState.session?.access_token).toContain('cached_guest_id_123');
    });
  });

  describe('Guest to Authenticated Account Data Migration', () => {
    it('seamlessly transfers guest watch history and watchlist to newly signed up user', async () => {
      // 1. User starts as guest
      const guest = await authManager.loginAsGuest();
      const guestId = guest.id;

      // 2. Guest watches 30 minutes of movie 1
      await store.watchProgress.saveProgress({
        user_id: guestId,
        catalog_item_id: 'movie_100',
        season_num: 1,
        episode_num: 1,
        position_seconds: 1800,
        duration_seconds: 7200,
        completed: false,
        audio_lang: 'en',
        subtitle_lang: 'en'
      });

      // 3. Guest adds movie 200 to watchlist
      await store.interactions.saveInteraction({
        user_id: guestId,
        catalog_item_id: 'movie_200',
        rating: 5,
        liked: true,
        in_watchlist: true,
        watch_count: 1
      });

      // Verify guest has records
      const guestProgBefore = await store.watchProgress.getProgress(guestId, 'movie_100', 1, 1);
      expect(guestProgBefore?.position_seconds).toBe(1800);
      const guestWatchlist = await store.interactions.getWatchlist(guestId);
      expect(guestWatchlist.length).toBe(1);

      // 4. Guest decides to sign up with Email
      const session = await authManager.signUpWithEmail('cinemafan@velcine.com', 'SuperSecretPass123', 'cinemafan');
      const targetUserId = session.user.id;

      expect(authManager.getState().isAuthenticated).toBe(true);
      expect(authManager.getState().isGuest).toBe(false);

      // 5. Verify local data migrated to the new authenticated user ID
      const userProgress = await store.watchProgress.getProgress(targetUserId, 'movie_100', 1, 1);
      expect(userProgress).not.toBeNull();
      expect(userProgress?.position_seconds).toBe(1800);

      const userWatchlist = await store.interactions.getWatchlist(targetUserId);
      expect(userWatchlist.length).toBe(1);
      expect(userWatchlist[0].catalog_item_id).toBe('movie_200');

      // 6. Verify old guest records are wiped locally
      const oldGuestProg = await store.watchProgress.getProgress(guestId, 'movie_100', 1, 1);
      expect(oldGuestProg).toBeNull();

      // 7. Verify cloud RPC linkGuest was triggered
      expect(remoteAuth.linkedGuests.length).toBe(1);
      expect(remoteAuth.linkedGuests[0].guestId).toBe(guestId);
      expect(remoteAuth.linkedGuests[0].targetId).toBe(targetUserId);
    });

    it('signs out and clears local session cleanly', async () => {
      await authManager.signUpWithEmail('signout@velcine.com', 'Pass123');
      expect(authManager.getState().isAuthenticated).toBe(true);

      await authManager.signOut();

      expect(authManager.getState().isAuthenticated).toBe(false);
      expect(authManager.getState().user).toBeNull();
      expect(authManager.getState().session).toBeNull();
    });
  });
});
