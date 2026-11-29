import { beforeEach, describe, expect, it } from 'vitest';
import { createVelCineLocalStore } from '../src/adapters/factory';
import { IVelCineLocalStore } from '../src/adapters/interface';
import { ISupabaseSyncClient, RemotePullResult, SyncManager } from '../src/sync/sync-manager';
import { SyncOutboxRecord } from '../src/types';

class MockSyncClient implements ISupabaseSyncClient {
  public pushedRecords: SyncOutboxRecord[] = [];

  async pushMutation(record: SyncOutboxRecord): Promise<{ success: boolean }> {
    this.pushedRecords.push(record);
    return { success: true };
  }

  async pullChanges(): Promise<RemotePullResult> {
    return {
      timestamp: new Date().toISOString(),
      catalog_items: [],
      user_interactions: [],
      watch_progress: [],
      profiles: []
    };
  }
}

describe('Suggestion 1: Differential Delta Outbox Compaction Suite', () => {
  let store: IVelCineLocalStore;
  let syncManager: SyncManager;
  let mockClient: MockSyncClient;

  beforeEach(async () => {
    store = createVelCineLocalStore({ type: 'dexie', dbName: `test_compaction_${Date.now()}` });
    await store.init();
    await store.clearAll();

    mockClient = new MockSyncClient();
    syncManager = new SyncManager(store, mockClient);
    syncManager.setOnline(false); // Offline to queue mutations
  });

  it('compacts 10 consecutive offline video seeks into 1 final state record', async () => {
    const baseTime = Date.now();

    // User seeks 10 times during offline playback
    for (let i = 1; i <= 10; i++) {
      await store.outbox.enqueue({
        table_name: 'watch_progress',
        record_id: 'rec_wp_movie1',
        operation: 'update',
        payload: {
          catalog_item_id: 'movie1',
          position_seconds: i * 30, // 30s, 60s, ..., 300s
          completed: false
        },
        client_updated_at: new Date(baseTime + i * 1000).toISOString()
      });
    }

    const pendingBefore = await store.outbox.getPending(100);
    expect(pendingBefore.length).toBe(10);

    // Run compaction
    const compactionResult = await syncManager.compactOutbox();
    expect(compactionResult.originalCount).toBe(10);
    expect(compactionResult.compactedCount).toBe(1);
    expect(compactionResult.savedMutations).toBe(9);

    // Verify remaining mutation has the latest state (300s)
    const pendingAfter = await store.outbox.getPending(100);
    expect(pendingAfter.length).toBe(1);
    expect(pendingAfter[0].payload.position_seconds).toBe(300);

    // Reconnect and flush: only 1 mutation should be pushed to Supabase
    syncManager.setOnline(true);
    const flushRes = await syncManager.flushOutbox(mockClient);
    expect(flushRes.syncedCount).toBe(1);
    expect(mockClient.pushedRecords.length).toBe(1);
    expect(mockClient.pushedRecords[0].payload.position_seconds).toBe(300);
  });

  it('preserves distinct mutations across different items while compacting each', async () => {
    const baseTime = Date.now();

    // 3 seeks for Movie A
    for (let i = 1; i <= 3; i++) {
      await store.outbox.enqueue({
        table_name: 'watch_progress',
        record_id: 'rec_movie_A',
        operation: 'update',
        payload: { position_seconds: i * 100 },
        client_updated_at: new Date(baseTime + i * 100).toISOString()
      });
    }

    // 4 seeks for Movie B
    for (let i = 1; i <= 4; i++) {
      await store.outbox.enqueue({
        table_name: 'watch_progress',
        record_id: 'rec_movie_B',
        operation: 'update',
        payload: { position_seconds: i * 50 },
        client_updated_at: new Date(baseTime + 500 + i * 100).toISOString()
      });
    }

    const before = await store.outbox.getPending(100);
    expect(before.length).toBe(7);

    const result = await syncManager.compactOutbox();
    expect(result.compactedCount).toBe(2);
    expect(result.savedMutations).toBe(5);

    const remaining = await store.outbox.getPending(100);
    const itemA = remaining.find(r => r.record_id === 'rec_movie_A');
    const itemB = remaining.find(r => r.record_id === 'rec_movie_B');

    expect(itemA?.payload.position_seconds).toBe(300);
    expect(itemB?.payload.position_seconds).toBe(200);
  });

  it('cancels outbox mutations entirely if created locally and deleted offline before syncing', async () => {
    const baseTime = Date.now();

    await store.outbox.enqueue({
      table_name: 'user_interactions',
      record_id: 'temp_like_1',
      operation: 'insert',
      payload: { liked: true },
      client_updated_at: new Date(baseTime).toISOString()
    });

    await store.outbox.enqueue({
      table_name: 'user_interactions',
      record_id: 'temp_like_1',
      operation: 'delete',
      payload: {},
      client_updated_at: new Date(baseTime + 1000).toISOString()
    });

    const before = await store.outbox.getPending(100);
    expect(before.length).toBe(2);

    const result = await syncManager.compactOutbox();
    expect(result.compactedCount).toBe(0);
    expect(result.savedMutations).toBe(2);

    const remaining = await store.outbox.getPending(100);
    expect(remaining.length).toBe(0);
  });
});
