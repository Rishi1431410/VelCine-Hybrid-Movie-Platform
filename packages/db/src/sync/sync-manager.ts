import { IVelCineLocalStore } from '../adapters/interface';
import {
  CatalogItem,
  SyncOutboxRecord,
  UserInteraction,
  WatchProgress
} from '../types';
import {
  resolveInteractionConflict,
  resolveWatchProgressConflict
} from './conflict-resolver';

export interface RemotePullResult {
  timestamp: string;
  catalog_items: CatalogItem[];
  user_interactions: UserInteraction[];
  watch_progress: WatchProgress[];
  profiles: unknown[];
}

export interface ISupabaseSyncClient {
  pushMutation(record: SyncOutboxRecord): Promise<{ success: boolean; error?: string }>;
  pullChanges(lastPulledAt?: string): Promise<RemotePullResult>;
}

export interface SyncFlushResult {
  syncedCount: number;
  failedCount: number;
  deadLetterCount: number;
}

export class SyncManager {
  private isOnline = true;
  private flushPromise: Promise<SyncFlushResult> | null = null;
  private lastPulledAt: string = '1970-01-01T00:00:00.000Z';

  constructor(
    private store: IVelCineLocalStore,
    private remoteClient?: ISupabaseSyncClient
  ) {
    if (typeof window !== 'undefined' && typeof window.addEventListener !== 'undefined') {
      window.addEventListener('online', () => {
        this.setOnline(true);
      });
      window.addEventListener('offline', () => {
        this.setOnline(false);
      });
      this.isOnline = navigator.onLine ?? true;
    }
  }

  setOnline(online: boolean): void {
    const wasOffline = !this.isOnline;
    this.isOnline = online;
    if (wasOffline && online && this.remoteClient) {
      void this.flushOutbox();
    }
  }

  getOnlineStatus(): boolean {
    return this.isOnline;
  }

  setRemoteClient(client: ISupabaseSyncClient): void {
    this.remoteClient = client;
  }

  /**
   * 0ms Optimistic UI Write:
   * Writes to local storage immediately and queues a mutation into _sync_outbox.
   */
  async saveWatchProgressOptimistic(
    progress: Omit<WatchProgress, 'id' | 'updated_at'> & { id?: string; updated_at?: string }
  ): Promise<WatchProgress> {
    const saved = await this.store.watchProgress.saveProgress(progress);

    await this.store.outbox.enqueue({
      table_name: 'watch_progress',
      record_id: saved.id,
      operation: 'update',
      payload: saved as unknown as Record<string, unknown>
    });

    if (this.isOnline && this.remoteClient) {
      void this.flushOutbox();
    }

    return saved;
  }

  /**
   * 0ms Optimistic UI Write for User Interactions (Ratings, Watchlist, Likes)
   */
  async saveInteractionOptimistic(
    interaction: Omit<UserInteraction, 'id' | 'updated_at'> & { id?: string; updated_at?: string }
  ): Promise<UserInteraction> {
    const saved = await this.store.interactions.saveInteraction(interaction);

    await this.store.outbox.enqueue({
      table_name: 'user_interactions',
      record_id: saved.id,
      operation: 'update',
      payload: saved as unknown as Record<string, unknown>
    });

    if (this.isOnline && this.remoteClient) {
      void this.flushOutbox();
    }

    return saved;
  }

  /**
   * Differential Delta Compaction:
   * Squashes multiple consecutive mutations for the same table and record into a single
   * optimized payload before transmitting over the network.
   */
  async compactOutbox(): Promise<{ originalCount: number; compactedCount: number; savedMutations: number }> {
    const pending = await this.store.outbox.getPending(500);
    if (pending.length <= 1) {
      return { originalCount: pending.length, compactedCount: pending.length, savedMutations: 0 };
    }

    const groups = new Map<string, SyncOutboxRecord[]>();
    for (const record of pending) {
      const key = `${record.table_name}::${record.record_id}`;
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)!.push(record);
    }

    let savedMutations = 0;

    for (const [, records] of groups.entries()) {
      if (records.length <= 1) continue;

      records.sort(
        (a, b) => new Date(a.client_updated_at).getTime() - new Date(b.client_updated_at).getTime()
      );

      const first = records[0];
      const last = records[records.length - 1];

      if (first.operation === 'insert' && last.operation === 'delete') {
        // Created and deleted offline -> remove all entries
        for (const r of records) {
          await this.store.outbox.remove(r.id);
          savedMutations++;
        }
      } else if (last.operation === 'delete') {
        // Multiple updates then deleted -> delete older updates, keep last delete
        for (let i = 0; i < records.length - 1; i++) {
          await this.store.outbox.remove(records[i].id);
          savedMutations++;
        }
      } else {
        // Multiple updates: keep only the latest record
        for (let i = 0; i < records.length - 1; i++) {
          await this.store.outbox.remove(records[i].id);
          savedMutations++;
        }
      }
    }

    const remaining = await this.store.outbox.getPending(500);
    return {
      originalCount: pending.length,
      compactedCount: remaining.length,
      savedMutations
    };
  }

  /**
   * Flushes pending mutations in the local _sync_outbox to Supabase in FIFO order
   * with exponential backoff retry.
   */
  async flushOutbox(client?: ISupabaseSyncClient): Promise<SyncFlushResult> {
    const activeClient = client || this.remoteClient;
    if (!activeClient || !this.isOnline) {
      return { syncedCount: 0, failedCount: 0, deadLetterCount: 0 };
    }

    if (this.flushPromise) {
      return this.flushPromise;
    }

    this.flushPromise = (async () => {
      let syncedCount = 0;
      let failedCount = 0;
      let deadLetterCount = 0;

      try {
        await this.compactOutbox();
        const pending = await this.store.outbox.getPending(50);

        for (const record of pending) {
          await this.store.outbox.markStatus(record.id, 'syncing');

          try {
            const result = await activeClient.pushMutation(record);

            if (result.success) {
              await this.store.outbox.remove(record.id);
              syncedCount++;
            } else {
              const nextStatus = await this.store.outbox.incrementRetry(
                record.id,
                result.error || 'Push failed'
              );
              if (nextStatus === 'dead_letter') {
                deadLetterCount++;
              } else {
                failedCount++;
              }
            }
          } catch (err: unknown) {
            const errMsg = err instanceof Error ? err.message : String(err);
            const nextStatus = await this.store.outbox.incrementRetry(record.id, errMsg);
            if (nextStatus === 'dead_letter') {
              deadLetterCount++;
            } else {
              failedCount++;
            }
          }
        }
      } finally {
        this.flushPromise = null;
      }

      return { syncedCount, failedCount, deadLetterCount };
    })();

    return this.flushPromise;
  }

  /**
   * Pulls incremental deltas from Supabase and applies domain-aware conflict resolution.
   */
  async pullRemoteDeltas(client?: ISupabaseSyncClient): Promise<{
    catalogCount: number;
    interactionsCount: number;
    progressCount: number;
  }> {
    const activeClient = client || this.remoteClient;
    if (!activeClient) {
      return { catalogCount: 0, interactionsCount: 0, progressCount: 0 };
    }

    const deltas = await activeClient.pullChanges(this.lastPulledAt);

    // 1. Catalog items (read-only cache upsert)
    if (deltas.catalog_items.length > 0) {
      await this.store.catalog.upsertBatch(deltas.catalog_items);
    }

    // 2. User Interactions with LWW conflict resolution
    let interactionsCount = 0;
    for (const remoteInteraction of deltas.user_interactions) {
      const local = await this.store.interactions.getInteraction(
        remoteInteraction.user_id,
        remoteInteraction.catalog_item_id
      );

      if (!local) {
        await this.store.interactions.saveInteraction(remoteInteraction);
        interactionsCount++;
      } else {
        const resolution = resolveInteractionConflict(local, remoteInteraction);
        if (resolution.winner !== local) {
          await this.store.interactions.saveInteraction(resolution.winner);
          interactionsCount++;
        }
      }
    }

    // 3. Watch Progress with smart-merge (10-second threshold)
    let progressCount = 0;
    for (const remoteProgress of deltas.watch_progress) {
      const local = await this.store.watchProgress.getProgress(
        remoteProgress.user_id,
        remoteProgress.catalog_item_id,
        remoteProgress.season_num,
        remoteProgress.episode_num
      );

      if (!local) {
        await this.store.watchProgress.saveProgress(remoteProgress);
        progressCount++;
      } else {
        const resolution = resolveWatchProgressConflict(local, remoteProgress);
        if (resolution.winner !== local || resolution.resolvedVia === 'smart_merge_watch_progress') {
          await this.store.watchProgress.saveProgress(resolution.winner);
          progressCount++;
        }
      }
    }

    if (deltas.timestamp) {
      this.lastPulledAt = deltas.timestamp;
    }

    return {
      catalogCount: deltas.catalog_items.length,
      interactionsCount,
      progressCount
    };
  }

  getLastPulledAt(): string {
    return this.lastPulledAt;
  }
}
