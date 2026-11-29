import Dexie, { EntityTable } from 'dexie';
import {
  CatalogItem,
  MediaExternalId,
  MediaType,
  OfflineDownloadMeta,
  SyncOutboxRecord,
  UserInteraction,
  WatchProgress
} from '../types';
import { ISecureKeyVault, SecureKeyVault } from '../vault/secure-vault';
import {
  ICatalogRepo,
  IDownloadsRepo,
  IInteractionsRepo,
  IOutboxRepo,
  IVelCineLocalStore,
  IWatchProgressRepo
} from './interface';

export class VelCineDexieDB extends Dexie {
  catalogItems!: EntityTable<CatalogItem, 'id'>;
  mediaExternalIds!: EntityTable<MediaExternalId, 'id'>;
  userInteractions!: EntityTable<UserInteraction, 'id'>;
  watchProgress!: EntityTable<WatchProgress, 'id'>;
  offlineDownloads!: EntityTable<OfflineDownloadMeta, 'id'>;
  syncOutbox!: EntityTable<SyncOutboxRecord, 'id'>;

  constructor(dbName = 'velcine_db') {
    super(dbName);
    this.version(1).stores({
      catalogItems: 'id, external_id, media_type, release_year, rating_avg, updated_at',
      userInteractions: 'id, user_id, catalog_item_id, [user_id+catalog_item_id], in_watchlist, updated_at',
      watchProgress: 'id, user_id, catalog_item_id, [user_id+catalog_item_id+season_num+episode_num], updated_at',
      offlineDownloads: 'id, user_id, catalog_item_id, download_status, updated_at',
      syncOutbox: 'id, status, client_updated_at, retry_count'
    });

    // Version 2: Canonical identity crosswalk + duplicate Watchlist/Catalog cleanup migration
    this.version(2).stores({
      catalogItems: 'id, external_id, canonical_key, media_type, release_year, rating_avg, updated_at',
      mediaExternalIds: 'id, media_item_id, &[source+external_id], source, external_id',
      userInteractions: 'id, user_id, catalog_item_id, &[user_id+catalog_item_id], in_watchlist, updated_at',
      watchProgress: 'id, user_id, catalog_item_id, &[user_id+catalog_item_id+season_num+episode_num], updated_at',
      offlineDownloads: 'id, user_id, catalog_item_id, download_status, updated_at',
      syncOutbox: 'id, status, client_updated_at, retry_count'
    }).upgrade(async (tx) => {
      // Purge duplicate userInteractions rows before enforcing &[user_id+catalog_item_id]
      const interactionsTable = tx.table<UserInteraction>('userInteractions');
      const allInteractions = await interactionsTable.toArray();
      const seenInteractions = new Set<string>();
      for (const row of allInteractions) {
        const key = `${row.user_id}::${row.catalog_item_id}`;
        if (seenInteractions.has(key)) {
          await interactionsTable.delete(row.id);
        } else {
          seenInteractions.add(key);
        }
      }

      // Purge duplicate catalogItems rows by external_id
      const catalogTable = tx.table<CatalogItem>('catalogItems');
      const allCatalog = await catalogTable.toArray();
      const seenExternal = new Set<string>();
      for (const item of allCatalog) {
        if (item.external_id && seenExternal.has(item.external_id)) {
          await catalogTable.delete(item.id);
        } else if (item.external_id) {
          seenExternal.add(item.external_id);
        }
      }
    });
  }
}

class DexieWatchProgressRepo implements IWatchProgressRepo {
  constructor(private db: VelCineDexieDB) {}

  async getProgress(
    userId: string,
    catalogItemId: string,
    seasonNum = 1,
    episodeNum = 1
  ): Promise<WatchProgress | null> {
    const item = await this.db.watchProgress
      .where('[user_id+catalog_item_id+season_num+episode_num]')
      .equals([userId, catalogItemId, seasonNum, episodeNum])
      .first();
    return item ?? null;
  }

  async saveProgress(
    progress: Omit<WatchProgress, 'id' | 'updated_at'> & { id?: string; updated_at?: string }
  ): Promise<WatchProgress> {
    const existing = await this.getProgress(
      progress.user_id,
      progress.catalog_item_id,
      progress.season_num,
      progress.episode_num
    );

    const record: WatchProgress = {
      ...progress,
      id: progress.id || existing?.id || crypto.randomUUID(),
      season_num: progress.season_num ?? 1,
      episode_num: progress.episode_num ?? 1,
      created_at: existing?.created_at || new Date().toISOString(),
      updated_at: progress.updated_at || new Date().toISOString(),
      deleted_at: progress.deleted_at ?? null
    };

    await this.db.watchProgress.put(record);
    return record;
  }

  async getAllProgressForUser(userId: string): Promise<WatchProgress[]> {
    return this.db.watchProgress.where('user_id').equals(userId).toArray();
  }

  async deleteProgress(id: string): Promise<void> {
    await this.db.watchProgress.delete(id);
  }

  async clear(): Promise<void> {
    await this.db.watchProgress.clear();
  }
}

class DexieInteractionsRepo implements IInteractionsRepo {
  constructor(private db: VelCineDexieDB) {}

  async getInteraction(userId: string, catalogItemId: string): Promise<UserInteraction | null> {
    const item = await this.db.userInteractions
      .where('[user_id+catalog_item_id]')
      .equals([userId, catalogItemId])
      .first();
    return item ?? null;
  }

  async saveInteraction(
    interaction: Omit<UserInteraction, 'id' | 'updated_at'> & { id?: string; updated_at?: string }
  ): Promise<UserInteraction> {
    const existing = await this.getInteraction(interaction.user_id, interaction.catalog_item_id);

    const record: UserInteraction = {
      ...interaction,
      id: interaction.id || existing?.id || crypto.randomUUID(),
      created_at: existing?.created_at || new Date().toISOString(),
      updated_at: interaction.updated_at || new Date().toISOString(),
      deleted_at: interaction.deleted_at ?? null
    };

    await this.db.userInteractions.put(record);
    return record;
  }

  async getWatchlist(userId: string): Promise<UserInteraction[]> {
    const list = await this.db.userInteractions.where('user_id').equals(userId).toArray();
    return list.filter(i => i.in_watchlist && !i.deleted_at);
  }

  async getAllForUser(userId: string): Promise<UserInteraction[]> {
    return this.db.userInteractions.where('user_id').equals(userId).toArray();
  }

  async deleteInteraction(id: string): Promise<void> {
    await this.db.userInteractions.delete(id);
  }

  async clear(): Promise<void> {
    await this.db.userInteractions.clear();
  }
}

class DexieCatalogRepo implements ICatalogRepo {
  constructor(private db: VelCineDexieDB) {}

  async getItem(id: string): Promise<CatalogItem | null> {
    const item = await this.db.catalogItems.get(id);
    return item ?? null;
  }

  async getByExternalId(externalId: string): Promise<CatalogItem | null> {
    const item = await this.db.catalogItems.where('external_id').equals(externalId).first();
    return item ?? null;
  }

  async upsertItem(item: CatalogItem): Promise<CatalogItem> {
    await this.db.catalogItems.put(item);
    return item;
  }

  async upsertBatch(items: CatalogItem[]): Promise<void> {
    await this.db.catalogItems.bulkPut(items);
  }

  async query(filters?: { media_type?: MediaType; genre?: string; limit?: number }): Promise<CatalogItem[]> {
    let collection = this.db.catalogItems.toCollection();

    if (filters?.media_type) {
      collection = this.db.catalogItems.where('media_type').equals(filters.media_type);
    }

    let results = await collection.toArray();

    if (filters?.genre) {
      results = results.filter(item => item.genres.includes(filters.genre!));
    }

    results = results.filter(item => !item.deleted_at);

    if (filters?.limit && filters.limit > 0) {
      return results.slice(0, filters.limit);
    }

    return results;
  }

  async search(query: string, limit = 20): Promise<CatalogItem[]> {
    const q = query.toLowerCase().trim();
    if (!q) return [];

    const all = await this.db.catalogItems.filter(item => !item.deleted_at).toArray();
    const matched = all.filter(item =>
      item.title.toLowerCase().includes(q) ||
      (item.overview && item.overview.toLowerCase().includes(q)) ||
      item.genres.some(g => g.toLowerCase().includes(q))
    );

    return matched.slice(0, limit);
  }

  async clear(): Promise<void> {
    await this.db.catalogItems.clear();
  }
}

class DexieDownloadsRepo implements IDownloadsRepo {
  constructor(private db: VelCineDexieDB) {}

  async getDownload(id: string): Promise<OfflineDownloadMeta | null> {
    const item = await this.db.offlineDownloads.get(id);
    return item ?? null;
  }

  async saveDownload(download: OfflineDownloadMeta): Promise<OfflineDownloadMeta> {
    await this.db.offlineDownloads.put(download);
    return download;
  }

  async getDownloadsForUser(userId: string): Promise<OfflineDownloadMeta[]> {
    return this.db.offlineDownloads.where('user_id').equals(userId).toArray();
  }

  async deleteDownload(id: string): Promise<void> {
    await this.db.offlineDownloads.delete(id);
  }

  async clear(): Promise<void> {
    await this.db.offlineDownloads.clear();
  }
}

class DexieOutboxRepo implements IOutboxRepo {
  constructor(private db: VelCineDexieDB) {}

  async enqueue(
    record: Omit<SyncOutboxRecord, 'id' | 'status' | 'retry_count' | 'client_updated_at'> & {
      id?: string;
      client_updated_at?: string;
    }
  ): Promise<SyncOutboxRecord> {
    const fullRecord: SyncOutboxRecord = {
      ...record,
      id: record.id || crypto.randomUUID(),
      status: 'pending',
      retry_count: 0,
      client_updated_at: record.client_updated_at || new Date().toISOString()
    };
    await this.db.syncOutbox.put(fullRecord);
    return fullRecord;
  }

  async getPending(limit = 100): Promise<SyncOutboxRecord[]> {
    const records = await this.db.syncOutbox
      .where('status')
      .anyOf(['pending', 'failed'])
      .toArray();

    records.sort(
      (a, b) => new Date(a.client_updated_at).getTime() - new Date(b.client_updated_at).getTime()
    );

    return records.slice(0, limit);
  }

  async markStatus(id: string, status: SyncOutboxRecord['status'], errorMessage?: string): Promise<void> {
    await this.db.syncOutbox.update(id, {
      status,
      error_message: errorMessage ?? null
    });
  }

  async incrementRetry(id: string, errorMessage?: string, maxRetries = 5): Promise<SyncOutboxRecord['status']> {
    const item = await this.db.syncOutbox.get(id);
    if (!item) return 'dead_letter';

    const newRetries = item.retry_count + 1;
    const newStatus: SyncOutboxRecord['status'] = newRetries >= maxRetries ? 'dead_letter' : 'failed';

    await this.db.syncOutbox.update(id, {
      retry_count: newRetries,
      status: newStatus,
      error_message: errorMessage ?? null
    });

    return newStatus;
  }

  async getDeadLetters(): Promise<SyncOutboxRecord[]> {
    return this.db.syncOutbox.where('status').equals('dead_letter').toArray();
  }

  async remove(id: string): Promise<void> {
    await this.db.syncOutbox.delete(id);
  }

  async clear(): Promise<void> {
    await this.db.syncOutbox.clear();
  }
}

export class WebDexieAdapter implements IVelCineLocalStore {
  readonly adapterName = 'WebDexieAdapter';
  private db: VelCineDexieDB;

  readonly watchProgress: IWatchProgressRepo;
  readonly interactions: IInteractionsRepo;
  readonly catalog: ICatalogRepo;
  readonly downloads: IDownloadsRepo;
  readonly outbox: IOutboxRepo;
  readonly vault: ISecureKeyVault;

  constructor(dbName = 'velcine_db') {
    this.db = new VelCineDexieDB(dbName);
    this.watchProgress = new DexieWatchProgressRepo(this.db);
    this.interactions = new DexieInteractionsRepo(this.db);
    this.catalog = new DexieCatalogRepo(this.db);
    this.downloads = new DexieDownloadsRepo(this.db);
    this.outbox = new DexieOutboxRepo(this.db);
    this.vault = new SecureKeyVault();
  }

  async init(): Promise<void> {
    if (!this.db.isOpen()) {
      await this.db.open();
    }
  }

  async close(): Promise<void> {
    if (this.db.isOpen()) {
      this.db.close();
    }
  }

  async clearAll(): Promise<void> {
    await Promise.all([
      this.watchProgress.clear(),
      this.interactions.clear(),
      this.catalog.clear(),
      this.downloads.clear(),
      this.outbox.clear(),
      this.vault.clear()
    ]);
  }
}
