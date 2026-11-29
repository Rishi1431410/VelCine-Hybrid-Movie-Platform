import { beforeEach, describe, expect, it } from 'vitest';
import { createVelCineLocalStore } from '../src/adapters/factory';
import { IVelCineLocalStore } from '../src/adapters/interface';
import {
  resolveGenericLWW,
  resolveWatchProgressConflict
} from '../src/sync/conflict-resolver';
import {
  ISupabaseSyncClient,
  RemotePullResult,
  SyncManager
} from '../src/sync/sync-manager';
import { SyncOutboxRecord, WatchProgress } from '../src/types';

class MockSupabaseClient implements ISupabaseSyncClient {
  public pushedRecords: SyncOutboxRecord[] = [];
  public failCount = 0;
  public customPullData: RemotePullResult = {
    timestamp: new Date().toISOString(),
    catalog_items: [],
    user_interactions: [],
    watch_progress: [],
    profiles: []
  };

  async pushMutation(record: SyncOutboxRecord): Promise<{ success: boolean; error?: string }> {
    if (this.failCount > 0) {
      this.failCount--;
      return { success: false, error: 'Simulated 503 Service Unavailable' };
    }
    this.pushedRecords.push(record);
    return { success: true };
  }

  async pullChanges(): Promise<RemotePullResult> {
    return this.customPullData;
  }
}

describe('Sync Engine & Conflict Resolution Suite', () => {
  let store: IVelCineLocalStore;
  let mockSupabase: MockSupabaseClient;
  let syncManager: SyncManager;

  beforeEach(async () => {
    store = createVelCineLocalStore({ type: 'dexie', dbName: `test_sync_${Date.now()}` });
    await store.init();
    await store.clearAll();

    mockSupabase = new MockSupabaseClient();
    syncManager = new SyncManager(store, mockSupabase);
  });

  describe('Offline-First Optimistic Writes & Outbox Flush', () => {
    it('queues mutations when offline and flushes cleanly on reconnect', async () => {
      syncManager.setOnline(false);

      // Perform optimistic writes while offline
      const progress = await syncManager.saveWatchProgressOptimistic({
        user_id: 'user_offline',
        catalog_item_id: 'movie_1',
        season_num: 1,
        episode_num: 1,
        position_seconds: 450,
        duration_seconds: 7200,
        completed: false,
        audio_lang: 'en',
        subtitle_lang: 'none'
      });

      const interaction = await syncManager.saveInteractionOptimistic({
        user_id: 'user_offline',
        catalog_item_id: 'movie_1',
        rating: 5,
        liked: true,
        in_watchlist: true,
        watch_count: 1
      });

      // Verify local store has immediate data (0ms optimistic latency)
      const localProg = await store.watchProgress.getProgress('user_offline', 'movie_1', 1, 1);
      expect(localProg?.position_seconds).toBe(450);

      const localInter = await store.interactions.getInteraction('user_offline', 'movie_1');
      expect(localInter?.liked).toBe(true);

      // Verify outbox queued both mutations
      const pendingBefore = await store.outbox.getPending();
      expect(pendingBefore.length).toBe(2);
      expect(mockSupabase.pushedRecords.length).toBe(0);

      // Reconnect to network and flush
      syncManager.setOnline(true);
      const flushResult = await syncManager.flushOutbox(mockSupabase);

      expect(flushResult.syncedCount).toBe(2);
      expect(flushResult.failedCount).toBe(0);
      expect(mockSupabase.pushedRecords.length).toBe(2);

      // Outbox should be completely empty after successful sync
      const pendingAfter = await store.outbox.getPending();
      expect(pendingAfter.length).toBe(0);
    });

    it('handles transient network failure with retry and dead-letter queueing', async () => {
      syncManager.setOnline(true);
      mockSupabase.failCount = 5; // Cause 5 consecutive failures

      await store.outbox.enqueue({
        table_name: 'watch_progress',
        record_id: 'transient_rec',
        operation: 'update',
        payload: { position_seconds: 100 }
      });

      // Flush attempt 1 -> fails, retry=1, status='failed'
      const res1 = await syncManager.flushOutbox(mockSupabase);
      expect(res1.failedCount).toBe(1);

      // Flush attempts 2, 3, 4
      await syncManager.flushOutbox(mockSupabase);
      await syncManager.flushOutbox(mockSupabase);
      await syncManager.flushOutbox(mockSupabase);

      // Flush attempt 5 -> hits maxRetries (5), transitions to dead_letter
      const res5 = await syncManager.flushOutbox(mockSupabase);
      expect(res5.deadLetterCount).toBe(1);

      const deadLetters = await store.outbox.getDeadLetters();
      expect(deadLetters.length).toBe(1);
      expect(deadLetters[0].record_id).toBe('transient_rec');
    });
  });

  describe('Conflict Resolution Engine', () => {
    it('resolves generic conflicts using Last-Write-Wins (LWW)', () => {
      const older = { id: '1', rating: 3, updated_at: '2026-11-24T10:00:00.000Z' };
      const newer = { id: '1', rating: 5, updated_at: '2026-11-24T12:00:00.000Z' };

      const res1 = resolveGenericLWW(older, newer);
      expect(res1.winner.rating).toBe(5);
      expect(res1.resolvedVia).toBe('remote_lww');

      const res2 = resolveGenericLWW(newer, older);
      expect(res2.winner.rating).toBe(5);
      expect(res2.resolvedVia).toBe('local_lww');
    });

    it('smart-merges watch progress within 10-second skew threshold', () => {
      // Device A (phone): 450 seconds, timestamp 12:00:05
      // Device B (laptop): 120 seconds, timestamp 12:00:00 (5 seconds delta)
      const phoneProgress: WatchProgress = {
        id: 'prog_1',
        user_id: 'u1',
        catalog_item_id: 'm1',
        season_num: 1,
        episode_num: 1,
        position_seconds: 450.0,
        duration_seconds: 7200,
        completed: false,
        audio_lang: 'en',
        subtitle_lang: 'en',
        created_at: '2026-11-24T10:00:00.000Z',
        updated_at: '2026-11-24T12:00:05.000Z'
      };

      const laptopProgress: WatchProgress = {
        id: 'prog_1',
        user_id: 'u1',
        catalog_item_id: 'm1',
        season_num: 1,
        episode_num: 1,
        position_seconds: 120.0,
        duration_seconds: 7200,
        completed: false,
        audio_lang: 'en',
        subtitle_lang: 'en',
        created_at: '2026-11-24T10:00:00.000Z',
        updated_at: '2026-11-24T12:00:00.000Z'
      };

      // Even if laptop progress was the newer or older record, it keeps the higher position (450s)
      const result = resolveWatchProgressConflict(laptopProgress, phoneProgress, 10000);
      expect(result.resolvedVia).toBe('smart_merge_watch_progress');
      expect(result.winner.position_seconds).toBe(450.0);
    });

    it('falls back to LWW for watch progress outside 10-second threshold', () => {
      const dayOldRewatch: WatchProgress = {
        id: 'prog_1',
        user_id: 'u1',
        catalog_item_id: 'm1',
        season_num: 1,
        episode_num: 1,
        position_seconds: 6800.0,
        duration_seconds: 7200,
        completed: true,
        audio_lang: 'en',
        subtitle_lang: 'en',
        created_at: '2026-11-20T10:00:00.000Z',
        updated_at: '2026-11-20T12:00:00.000Z'
      };

      const todayRestart: WatchProgress = {
        id: 'prog_1',
        user_id: 'u1',
        catalog_item_id: 'm1',
        season_num: 1,
        episode_num: 1,
        position_seconds: 30.0, // user restarted the movie today
        duration_seconds: 7200,
        completed: false,
        audio_lang: 'en',
        subtitle_lang: 'en',
        created_at: '2026-11-20T10:00:00.000Z',
        updated_at: '2026-11-24T12:00:00.000Z'
      };

      // 4 days apart: LWW applies, today's restart wins
      const result = resolveWatchProgressConflict(dayOldRewatch, todayRestart, 10000);
      expect(result.resolvedVia).toBe('remote_lww');
      expect(result.winner.position_seconds).toBe(30.0);
      expect(result.winner.completed).toBe(false);
    });
  });

  describe('Delta Ingestion (Pull deltas)', () => {
    it('ingests remote deltas and updates local state idempotently', async () => {
      mockSupabase.customPullData = {
        timestamp: '2026-11-24T12:00:00.000Z',
        catalog_items: [
          {
            id: 'cloud_item_1',
            external_id: 'tmdb_999',
            media_type: 'movie',
            title: 'Cloud Synced Feature',
            overview: 'Pulled from cloud',
            genres: ['Sci-Fi'],
            release_year: 2025,
            poster_url: null,
            backdrop_url: null,
            runtime_mins: 110,
            languages: ['en'],
            rating_avg: 8.0,
            created_at: '2026-11-24T11:00:00.000Z',
            updated_at: '2026-11-24T11:00:00.000Z'
          }
        ],
        user_interactions: [
          {
            id: 'inter_cloud_1',
            user_id: 'user_test',
            catalog_item_id: 'cloud_item_1',
            rating: 5,
            liked: true,
            in_watchlist: true,
            watch_count: 1,
            created_at: '2026-11-24T11:00:00.000Z',
            updated_at: '2026-11-24T11:00:00.000Z'
          }
        ],
        watch_progress: [
          {
            id: 'prog_cloud_1',
            user_id: 'user_test',
            catalog_item_id: 'cloud_item_1',
            season_num: 1,
            episode_num: 1,
            position_seconds: 1200,
            duration_seconds: 6600,
            completed: false,
            audio_lang: 'en',
            subtitle_lang: 'none',
            created_at: '2026-11-24T11:00:00.000Z',
            updated_at: '2026-11-24T11:00:00.000Z'
          }
        ],
        profiles: []
      };

      const pullResult = await syncManager.pullRemoteDeltas(mockSupabase);
      expect(pullResult.catalogCount).toBe(1);
      expect(pullResult.interactionsCount).toBe(1);
      expect(pullResult.progressCount).toBe(1);

      // Verify local store received cloud records
      const item = await store.catalog.getItem('cloud_item_1');
      expect(item?.title).toBe('Cloud Synced Feature');

      const progress = await store.watchProgress.getProgress('user_test', 'cloud_item_1', 1, 1);
      expect(progress?.position_seconds).toBe(1200);

      // Pulling again should be idempotent
      const secondPull = await syncManager.pullRemoteDeltas(mockSupabase);
      expect(secondPull.catalogCount).toBe(1);
    });
  });
});
