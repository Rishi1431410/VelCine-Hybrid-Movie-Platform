import {
  CatalogItem,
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

export interface ISQLiteDriver {
  execute(sql: string): Promise<void>;
  run(sql: string, values?: unknown[]): Promise<{ changes?: number }>;
  query<T = unknown>(sql: string, values?: unknown[]): Promise<T[]>;
  close(): Promise<void>;
}

export class SQLiteMigrationRunner {
  static async run(driver: ISQLiteDriver): Promise<void> {
    await driver.execute(`
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS catalog_items (
        id TEXT PRIMARY KEY,
        external_id TEXT UNIQUE NOT NULL,
        media_type TEXT NOT NULL,
        title TEXT NOT NULL,
        overview TEXT,
        genres TEXT NOT NULL,
        release_year INTEGER,
        poster_url TEXT,
        backdrop_url TEXT,
        runtime_mins INTEGER,
        languages TEXT NOT NULL,
        rating_avg REAL NOT NULL DEFAULT 0.0,
        embedding TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_cat_external ON catalog_items(external_id);
      CREATE INDEX IF NOT EXISTS idx_cat_media_type ON catalog_items(media_type);
      CREATE INDEX IF NOT EXISTS idx_cat_updated_at ON catalog_items(updated_at);

      CREATE TABLE IF NOT EXISTS user_interactions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        catalog_item_id TEXT NOT NULL,
        rating INTEGER,
        liked INTEGER NOT NULL DEFAULT 0,
        in_watchlist INTEGER NOT NULL DEFAULT 0,
        watch_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT,
        UNIQUE (user_id, catalog_item_id)
      );

      CREATE INDEX IF NOT EXISTS idx_ui_user ON user_interactions(user_id);
      CREATE INDEX IF NOT EXISTS idx_ui_updated ON user_interactions(updated_at);

      CREATE TABLE IF NOT EXISTS watch_progress (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        catalog_item_id TEXT NOT NULL,
        season_num INTEGER NOT NULL DEFAULT 1,
        episode_num INTEGER NOT NULL DEFAULT 1,
        position_seconds REAL NOT NULL DEFAULT 0.0,
        duration_seconds REAL NOT NULL DEFAULT 0.0,
        completed INTEGER NOT NULL DEFAULT 0,
        audio_lang TEXT NOT NULL DEFAULT 'en',
        subtitle_lang TEXT NOT NULL DEFAULT 'none',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT,
        UNIQUE (user_id, catalog_item_id, season_num, episode_num)
      );

      CREATE INDEX IF NOT EXISTS idx_wp_user ON watch_progress(user_id);
      CREATE INDEX IF NOT EXISTS idx_wp_updated ON watch_progress(updated_at);

      CREATE TABLE IF NOT EXISTS offline_downloads_meta (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        catalog_item_id TEXT NOT NULL,
        season_num INTEGER DEFAULT 1,
        episode_num INTEGER DEFAULT 1,
        local_path TEXT NOT NULL,
        quality TEXT NOT NULL,
        file_size_bytes INTEGER NOT NULL,
        subtitles_meta TEXT,
        download_status TEXT NOT NULL,
        downloaded_at TEXT,
        expires_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_odm_user ON offline_downloads_meta(user_id);

      CREATE TABLE IF NOT EXISTS _sync_outbox (
        id TEXT PRIMARY KEY,
        table_name TEXT NOT NULL,
        record_id TEXT NOT NULL,
        operation TEXT NOT NULL,
        payload TEXT NOT NULL,
        client_updated_at TEXT NOT NULL,
        retry_count INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'pending',
        error_message TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_so_status_time ON _sync_outbox(status, client_updated_at);

      CREATE TABLE IF NOT EXISTS media_external_ids (
        id TEXT PRIMARY KEY,
        media_item_id TEXT NOT NULL,
        source TEXT NOT NULL,
        external_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE (source, external_id)
      );

      CREATE INDEX IF NOT EXISTS idx_mei_item ON media_external_ids(media_item_id);

      DELETE FROM user_interactions
      WHERE rowid NOT IN (
        SELECT MIN(rowid) FROM user_interactions GROUP BY user_id, catalog_item_id
      );

      DELETE FROM catalog_items
      WHERE rowid NOT IN (
        SELECT MIN(rowid) FROM catalog_items GROUP BY external_id
      );
    `);

    try {
      await driver.execute(`
        CREATE VIRTUAL TABLE IF NOT EXISTS catalog_fts USING fts5(
          id UNINDEXED,
          title,
          overview,
          genres,
          languages
        );
      `);
    } catch {
      // Driver without FTS5 extension compiled; search will automatically use LIKE fallback
    }
  }
}

class SQLiteWatchProgressRepo implements IWatchProgressRepo {
  constructor(private driver: ISQLiteDriver) {}

  private mapRow(row: Record<string, unknown>): WatchProgress {
    return {
      id: String(row.id),
      user_id: String(row.user_id),
      catalog_item_id: String(row.catalog_item_id),
      season_num: Number(row.season_num),
      episode_num: Number(row.episode_num),
      position_seconds: Number(row.position_seconds),
      duration_seconds: Number(row.duration_seconds),
      completed: Boolean(row.completed),
      audio_lang: String(row.audio_lang),
      subtitle_lang: String(row.subtitle_lang),
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
      deleted_at: row.deleted_at ? String(row.deleted_at) : null
    };
  }

  async getProgress(
    userId: string,
    catalogItemId: string,
    seasonNum = 1,
    episodeNum = 1
  ): Promise<WatchProgress | null> {
    const rows = await this.driver.query<Record<string, unknown>>(
      `SELECT * FROM watch_progress WHERE user_id = ? AND catalog_item_id = ? AND season_num = ? AND episode_num = ? LIMIT 1`,
      [userId, catalogItemId, seasonNum, episodeNum]
    );
    return rows.length > 0 ? this.mapRow(rows[0]) : null;
  }

  async saveProgress(
    progress: Omit<WatchProgress, 'id' | 'updated_at'> & { id?: string; updated_at?: string }
  ): Promise<WatchProgress> {
    const existing = await this.getProgress(
      progress.user_id,
      progress.catalog_item_id,
      progress.season_num ?? 1,
      progress.episode_num ?? 1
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

    await this.driver.run(
      `INSERT INTO watch_progress (
        id, user_id, catalog_item_id, season_num, episode_num, position_seconds, duration_seconds, completed, audio_lang, subtitle_lang, created_at, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id, catalog_item_id, season_num, episode_num) DO UPDATE SET
        position_seconds = excluded.position_seconds,
        duration_seconds = excluded.duration_seconds,
        completed = excluded.completed,
        audio_lang = excluded.audio_lang,
        subtitle_lang = excluded.subtitle_lang,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at`,
      [
        record.id,
        record.user_id,
        record.catalog_item_id,
        record.season_num,
        record.episode_num,
        record.position_seconds,
        record.duration_seconds,
        record.completed ? 1 : 0,
        record.audio_lang,
        record.subtitle_lang,
        record.created_at,
        record.updated_at,
        record.deleted_at
      ]
    );

    return record;
  }

  async getAllProgressForUser(userId: string): Promise<WatchProgress[]> {
    const rows = await this.driver.query<Record<string, unknown>>(
      `SELECT * FROM watch_progress WHERE user_id = ?`,
      [userId]
    );
    return rows.map(r => this.mapRow(r));
  }

  async deleteProgress(id: string): Promise<void> {
    await this.driver.run(`DELETE FROM watch_progress WHERE id = ?`, [id]);
  }

  async clear(): Promise<void> {
    await this.driver.execute(`DELETE FROM watch_progress`);
  }
}

class SQLiteInteractionsRepo implements IInteractionsRepo {
  constructor(private driver: ISQLiteDriver) {}

  private mapRow(row: Record<string, unknown>): UserInteraction {
    return {
      id: String(row.id),
      user_id: String(row.user_id),
      catalog_item_id: String(row.catalog_item_id),
      rating: row.rating !== null && row.rating !== undefined ? Number(row.rating) : null,
      liked: Boolean(row.liked),
      in_watchlist: Boolean(row.in_watchlist),
      watch_count: Number(row.watch_count),
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
      deleted_at: row.deleted_at ? String(row.deleted_at) : null
    };
  }

  async getInteraction(userId: string, catalogItemId: string): Promise<UserInteraction | null> {
    const rows = await this.driver.query<Record<string, unknown>>(
      `SELECT * FROM user_interactions WHERE user_id = ? AND catalog_item_id = ? LIMIT 1`,
      [userId, catalogItemId]
    );
    return rows.length > 0 ? this.mapRow(rows[0]) : null;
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

    await this.driver.run(
      `INSERT INTO user_interactions (
        id, user_id, catalog_item_id, rating, liked, in_watchlist, watch_count, created_at, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id, catalog_item_id) DO UPDATE SET
        rating = excluded.rating,
        liked = excluded.liked,
        in_watchlist = excluded.in_watchlist,
        watch_count = excluded.watch_count,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at`,
      [
        record.id,
        record.user_id,
        record.catalog_item_id,
        record.rating,
        record.liked ? 1 : 0,
        record.in_watchlist ? 1 : 0,
        record.watch_count,
        record.created_at,
        record.updated_at,
        record.deleted_at
      ]
    );

    return record;
  }

  async getWatchlist(userId: string): Promise<UserInteraction[]> {
    const rows = await this.driver.query<Record<string, unknown>>(
      `SELECT * FROM user_interactions WHERE user_id = ? AND in_watchlist = 1 AND deleted_at IS NULL`,
      [userId]
    );
    return rows.map(r => this.mapRow(r));
  }

  async getAllForUser(userId: string): Promise<UserInteraction[]> {
    const rows = await this.driver.query<Record<string, unknown>>(
      `SELECT * FROM user_interactions WHERE user_id = ?`,
      [userId]
    );
    return rows.map(r => this.mapRow(r));
  }

  async deleteInteraction(id: string): Promise<void> {
    await this.driver.run(`DELETE FROM user_interactions WHERE id = ?`, [id]);
  }

  async clear(): Promise<void> {
    await this.driver.execute(`DELETE FROM user_interactions`);
  }
}

class SQLiteCatalogRepo implements ICatalogRepo {
  constructor(private driver: ISQLiteDriver) {}

  private mapRow(row: Record<string, unknown>): CatalogItem {
    return {
      id: String(row.id),
      external_id: String(row.external_id),
      media_type: row.media_type as MediaType,
      title: String(row.title),
      overview: row.overview ? String(row.overview) : null,
      genres: JSON.parse(String(row.genres || '[]')),
      release_year: row.release_year ? Number(row.release_year) : null,
      poster_url: row.poster_url ? String(row.poster_url) : null,
      backdrop_url: row.backdrop_url ? String(row.backdrop_url) : null,
      runtime_mins: row.runtime_mins ? Number(row.runtime_mins) : null,
      languages: JSON.parse(String(row.languages || '[]')),
      rating_avg: Number(row.rating_avg),
      embedding: row.embedding ? JSON.parse(String(row.embedding)) : null,
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
      deleted_at: row.deleted_at ? String(row.deleted_at) : null
    };
  }

  async getItem(id: string): Promise<CatalogItem | null> {
    const rows = await this.driver.query<Record<string, unknown>>(
      `SELECT * FROM catalog_items WHERE id = ? LIMIT 1`,
      [id]
    );
    return rows.length > 0 ? this.mapRow(rows[0]) : null;
  }

  async getByExternalId(externalId: string): Promise<CatalogItem | null> {
    const rows = await this.driver.query<Record<string, unknown>>(
      `SELECT * FROM catalog_items WHERE external_id = ? LIMIT 1`,
      [externalId]
    );
    return rows.length > 0 ? this.mapRow(rows[0]) : null;
  }

  async upsertItem(item: CatalogItem): Promise<CatalogItem> {
    await this.driver.run(
      `INSERT INTO catalog_items (
        id, external_id, media_type, title, overview, genres, release_year, poster_url, backdrop_url, runtime_mins, languages, rating_avg, embedding, created_at, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (external_id) DO UPDATE SET
        title = excluded.title,
        overview = excluded.overview,
        genres = excluded.genres,
        release_year = excluded.release_year,
        poster_url = excluded.poster_url,
        backdrop_url = excluded.backdrop_url,
        runtime_mins = excluded.runtime_mins,
        languages = excluded.languages,
        rating_avg = excluded.rating_avg,
        embedding = excluded.embedding,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at`,
      [
        item.id,
        item.external_id,
        item.media_type,
        item.title,
        item.overview,
        JSON.stringify(item.genres),
        item.release_year,
        item.poster_url,
        item.backdrop_url,
        item.runtime_mins,
        JSON.stringify(item.languages),
        item.rating_avg,
        item.embedding ? JSON.stringify(item.embedding) : null,
        item.created_at,
        item.updated_at,
        item.deleted_at ?? null
      ]
    );

    try {
      await this.driver.run(
        `INSERT INTO catalog_fts (id, title, overview, genres, languages)
         VALUES (?, ?, ?, ?, ?)`,
        [item.id, item.title, item.overview || '', JSON.stringify(item.genres || []), JSON.stringify(item.languages || [])]
      );
    } catch {
      // Ignore if FTS5 not enabled in current SQLite build
    }

    return item;
  }

  async upsertBatch(items: CatalogItem[]): Promise<void> {
    for (const item of items) {
      await this.upsertItem(item);
    }
  }

  async query(filters?: { media_type?: MediaType; genre?: string; limit?: number }): Promise<CatalogItem[]> {
    let sql = `SELECT * FROM catalog_items WHERE deleted_at IS NULL`;
    const params: unknown[] = [];

    if (filters?.media_type) {
      sql += ` AND media_type = ?`;
      params.push(filters.media_type);
    }

    const rows = await this.driver.query<Record<string, unknown>>(sql, params);
    let results = rows.map(r => this.mapRow(r));

    if (filters?.genre) {
      results = results.filter(i => i.genres.includes(filters.genre!));
    }

    if (filters?.limit && filters.limit > 0) {
      results = results.slice(0, filters.limit);
    }

    return results;
  }

  async search(searchQuery: string, limit = 20): Promise<CatalogItem[]> {
    const clean = searchQuery.trim();
    if (!clean) return [];

    try {
      // 1. Try FTS5 MATCH query
      const ftsQuery = `"${clean.replace(/"/g, '""')}*"`;
      const ftsRows = await this.driver.query<{ id: string }>(
        `SELECT id FROM catalog_fts WHERE catalog_fts MATCH ? LIMIT ?`,
        [ftsQuery, limit]
      );
      if (ftsRows && ftsRows.length > 0) {
        const ids = ftsRows.map((r) => r.id);
        const placeholders = ids.map(() => '?').join(',');
        const rows = await this.driver.query<Record<string, unknown>>(
          `SELECT * FROM catalog_items WHERE id IN (${placeholders}) AND deleted_at IS NULL`,
          ids
        );
        return rows.map((r) => this.mapRow(r));
      }
    } catch {
      // FTS5 unavailable; fallback to LIKE
    }

    // 2. Safe LIKE Fallback across title, overview, and genres
    const pattern = `%${clean}%`;
    const rows = await this.driver.query<Record<string, unknown>>(
      `SELECT * FROM catalog_items 
       WHERE deleted_at IS NULL 
         AND (title LIKE ? OR overview LIKE ? OR genres LIKE ?)
       LIMIT ?`,
      [pattern, pattern, pattern, limit]
    );
    return rows.map((r) => this.mapRow(r));
  }

  async clear(): Promise<void> {
    await this.driver.execute(`DELETE FROM catalog_items`);
    try {
      await this.driver.execute(`DELETE FROM catalog_fts`);
    } catch {
      // Ignore
    }
  }
}

class SQLiteDownloadsRepo implements IDownloadsRepo {
  constructor(private driver: ISQLiteDriver) {}

  private mapRow(row: Record<string, unknown>): OfflineDownloadMeta {
    return {
      id: String(row.id),
      user_id: String(row.user_id),
      catalog_item_id: String(row.catalog_item_id),
      season_num: Number(row.season_num),
      episode_num: Number(row.episode_num),
      local_path: String(row.local_path),
      quality: String(row.quality),
      file_size_bytes: Number(row.file_size_bytes),
      subtitles_meta: row.subtitles_meta ? JSON.parse(String(row.subtitles_meta)) : null,
      download_status: row.download_status as OfflineDownloadMeta['download_status'],
      downloaded_at: row.downloaded_at ? String(row.downloaded_at) : null,
      expires_at: row.expires_at ? String(row.expires_at) : null,
      created_at: String(row.created_at),
      updated_at: String(row.updated_at)
    };
  }

  async getDownload(id: string): Promise<OfflineDownloadMeta | null> {
    const rows = await this.driver.query<Record<string, unknown>>(
      `SELECT * FROM offline_downloads_meta WHERE id = ? LIMIT 1`,
      [id]
    );
    return rows.length > 0 ? this.mapRow(rows[0]) : null;
  }

  async saveDownload(download: OfflineDownloadMeta): Promise<OfflineDownloadMeta> {
    await this.driver.run(
      `INSERT INTO offline_downloads_meta (
        id, user_id, catalog_item_id, season_num, episode_num, local_path, quality, file_size_bytes, subtitles_meta, download_status, downloaded_at, expires_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET
        local_path = excluded.local_path,
        quality = excluded.quality,
        file_size_bytes = excluded.file_size_bytes,
        subtitles_meta = excluded.subtitles_meta,
        download_status = excluded.download_status,
        downloaded_at = excluded.downloaded_at,
        expires_at = excluded.expires_at,
        updated_at = excluded.updated_at`,
      [
        download.id,
        download.user_id,
        download.catalog_item_id,
        download.season_num,
        download.episode_num,
        download.local_path,
        download.quality,
        download.file_size_bytes,
        download.subtitles_meta ? JSON.stringify(download.subtitles_meta) : null,
        download.download_status,
        download.downloaded_at,
        download.expires_at,
        download.created_at,
        download.updated_at
      ]
    );
    return download;
  }

  async getDownloadsForUser(userId: string): Promise<OfflineDownloadMeta[]> {
    const rows = await this.driver.query<Record<string, unknown>>(
      `SELECT * FROM offline_downloads_meta WHERE user_id = ?`,
      [userId]
    );
    return rows.map(r => this.mapRow(r));
  }

  async deleteDownload(id: string): Promise<void> {
    await this.driver.run(`DELETE FROM offline_downloads_meta WHERE id = ?`, [id]);
  }

  async clear(): Promise<void> {
    await this.driver.execute(`DELETE FROM offline_downloads_meta`);
  }
}

class SQLiteOutboxRepo implements IOutboxRepo {
  constructor(private driver: ISQLiteDriver) {}

  private mapRow(row: Record<string, unknown>): SyncOutboxRecord {
    return {
      id: String(row.id),
      table_name: row.table_name as SyncOutboxRecord['table_name'],
      record_id: String(row.record_id),
      operation: row.operation as SyncOutboxRecord['operation'],
      payload: JSON.parse(String(row.payload)),
      client_updated_at: String(row.client_updated_at),
      retry_count: Number(row.retry_count),
      status: row.status as SyncOutboxRecord['status'],
      error_message: row.error_message ? String(row.error_message) : null
    };
  }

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

    await this.driver.run(
      `INSERT INTO _sync_outbox (
        id, table_name, record_id, operation, payload, client_updated_at, retry_count, status, error_message
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        fullRecord.id,
        fullRecord.table_name,
        fullRecord.record_id,
        fullRecord.operation,
        JSON.stringify(fullRecord.payload),
        fullRecord.client_updated_at,
        fullRecord.retry_count,
        fullRecord.status,
        null
      ]
    );

    return fullRecord;
  }

  async getPending(limit = 100): Promise<SyncOutboxRecord[]> {
    const rows = await this.driver.query<Record<string, unknown>>(
      `SELECT * FROM _sync_outbox WHERE status IN ('pending', 'failed') ORDER BY client_updated_at ASC LIMIT ?`,
      [limit]
    );
    return rows.map(r => this.mapRow(r));
  }

  async markStatus(id: string, status: SyncOutboxRecord['status'], errorMessage?: string): Promise<void> {
    await this.driver.run(
      `UPDATE _sync_outbox SET status = ?, error_message = ? WHERE id = ?`,
      [status, errorMessage ?? null, id]
    );
  }

  async incrementRetry(id: string, errorMessage?: string, maxRetries = 5): Promise<SyncOutboxRecord['status']> {
    const rows = await this.driver.query<Record<string, unknown>>(
      `SELECT retry_count FROM _sync_outbox WHERE id = ? LIMIT 1`,
      [id]
    );
    if (rows.length === 0) return 'dead_letter';

    const newRetries = Number(rows[0].retry_count) + 1;
    const newStatus: SyncOutboxRecord['status'] = newRetries >= maxRetries ? 'dead_letter' : 'failed';

    await this.driver.run(
      `UPDATE _sync_outbox SET retry_count = ?, status = ?, error_message = ? WHERE id = ?`,
      [newRetries, newStatus, errorMessage ?? null, id]
    );

    return newStatus;
  }

  async getDeadLetters(): Promise<SyncOutboxRecord[]> {
    const rows = await this.driver.query<Record<string, unknown>>(
      `SELECT * FROM _sync_outbox WHERE status = 'dead_letter'`
    );
    return rows.map(r => this.mapRow(r));
  }

  async remove(id: string): Promise<void> {
    await this.driver.run(`DELETE FROM _sync_outbox WHERE id = ?`, [id]);
  }

  async clear(): Promise<void> {
    await this.driver.execute(`DELETE FROM _sync_outbox`);
  }
}

export class AndroidSQLiteAdapter implements IVelCineLocalStore {
  readonly adapterName = 'AndroidSQLiteAdapter';
  readonly watchProgress: IWatchProgressRepo;
  readonly interactions: IInteractionsRepo;
  readonly catalog: ICatalogRepo;
  readonly downloads: IDownloadsRepo;
  readonly outbox: IOutboxRepo;
  readonly vault: ISecureKeyVault;

  constructor(private driver: ISQLiteDriver) {
    this.watchProgress = new SQLiteWatchProgressRepo(this.driver);
    this.interactions = new SQLiteInteractionsRepo(this.driver);
    this.catalog = new SQLiteCatalogRepo(this.driver);
    this.downloads = new SQLiteDownloadsRepo(this.driver);
    this.outbox = new SQLiteOutboxRepo(this.driver);
    this.vault = new SecureKeyVault();
  }

  async init(): Promise<void> {
    await SQLiteMigrationRunner.run(this.driver);
  }

  async close(): Promise<void> {
    await this.driver.close();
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
