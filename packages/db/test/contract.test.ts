import { beforeEach, describe, expect, it } from 'vitest';
import { createVelCineLocalStore } from '../src/adapters/factory';
import { IVelCineLocalStore } from '../src/adapters/interface';
import { CatalogItem } from '../src/types';

describe.each([
  { adapterName: 'WebDexieAdapter', type: 'dexie' as const },
  { adapterName: 'AndroidSQLiteAdapter', type: 'in-memory-sqlite' as const }
])('Contract Test Suite: $adapterName', ({ type }) => {
  let store: IVelCineLocalStore;

  beforeEach(async () => {
    store = createVelCineLocalStore({ type, dbName: `test_db_${Date.now()}_${Math.random()}` });
    await store.init();
    await store.clearAll();
  });

  describe('WatchProgress Repository', () => {
    it('saves, retrieves, and updates watch progress with compound key', async () => {
      const saved = await store.watchProgress.saveProgress({
        user_id: 'user_1',
        catalog_item_id: 'movie_1',
        season_num: 1,
        episode_num: 1,
        position_seconds: 120.5,
        duration_seconds: 7200,
        completed: false,
        audio_lang: 'en',
        subtitle_lang: 'en'
      });

      expect(saved.id).toBeDefined();
      expect(saved.position_seconds).toBe(120.5);

      const retrieved = await store.watchProgress.getProgress('user_1', 'movie_1', 1, 1);
      expect(retrieved).not.toBeNull();
      expect(retrieved?.id).toBe(saved.id);
      expect(retrieved?.position_seconds).toBe(120.5);

      // Update position on same user + item + season + episode
      const updated = await store.watchProgress.saveProgress({
        user_id: 'user_1',
        catalog_item_id: 'movie_1',
        season_num: 1,
        episode_num: 1,
        position_seconds: 3600.0,
        duration_seconds: 7200,
        completed: false,
        audio_lang: 'en',
        subtitle_lang: 'es'
      });

      expect(updated.id).toBe(saved.id);
      expect(updated.position_seconds).toBe(3600.0);
      expect(updated.subtitle_lang).toBe('es');

      const all = await store.watchProgress.getAllProgressForUser('user_1');
      expect(all.length).toBe(1);
    });

    it('deletes progress cleanly', async () => {
      const saved = await store.watchProgress.saveProgress({
        user_id: 'user_1',
        catalog_item_id: 'movie_2',
        season_num: 1,
        episode_num: 1,
        position_seconds: 50,
        duration_seconds: 6000,
        completed: false,
        audio_lang: 'en',
        subtitle_lang: 'none'
      });

      await store.watchProgress.deleteProgress(saved.id);
      const retrieved = await store.watchProgress.getProgress('user_1', 'movie_2', 1, 1);
      expect(retrieved).toBeNull();
    });
  });

  describe('Interactions Repository', () => {
    it('manages ratings, likes, and watchlist status', async () => {
      const interaction = await store.interactions.saveInteraction({
        user_id: 'user_1',
        catalog_item_id: 'item_100',
        rating: 5,
        liked: true,
        in_watchlist: true,
        watch_count: 2
      });

      expect(interaction.rating).toBe(5);
      expect(interaction.liked).toBe(true);

      const fetched = await store.interactions.getInteraction('user_1', 'item_100');
      expect(fetched).not.toBeNull();
      expect(fetched?.in_watchlist).toBe(true);

      const watchlist = await store.interactions.getWatchlist('user_1');
      expect(watchlist.length).toBe(1);
      expect(watchlist[0].catalog_item_id).toBe('item_100');

      // Remove from watchlist
      await store.interactions.saveInteraction({
        user_id: 'user_1',
        catalog_item_id: 'item_100',
        rating: 5,
        liked: true,
        in_watchlist: false,
        watch_count: 2
      });

      const updatedWatchlist = await store.interactions.getWatchlist('user_1');
      expect(updatedWatchlist.length).toBe(0);
    });
  });

  describe('Catalog Repository', () => {
    it('upserts and queries catalog items with filters', async () => {
      const item1: CatalogItem = {
        id: 'cat_1',
        external_id: 'tmdb_10',
        media_type: 'movie',
        title: 'Interstellar Odyssey',
        overview: 'Epic space journey',
        genres: ['Sci-Fi', 'Adventure'],
        release_year: 2024,
        poster_url: 'https://example.com/poster.jpg',
        backdrop_url: 'https://example.com/back.jpg',
        runtime_mins: 150,
        languages: ['en'],
        rating_avg: 8.9,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const item2: CatalogItem = {
        id: 'cat_2',
        external_id: 'tmdb_20',
        media_type: 'series',
        title: 'Dark Neon',
        overview: 'Cyberpunk mystery',
        genres: ['Sci-Fi', 'Thriller'],
        release_year: 2023,
        poster_url: 'https://example.com/poster2.jpg',
        backdrop_url: 'https://example.com/back2.jpg',
        runtime_mins: 45,
        languages: ['en', 'ja'],
        rating_avg: 8.5,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      await store.catalog.upsertBatch([item1, item2]);

      const byExt = await store.catalog.getByExternalId('tmdb_10');
      expect(byExt).not.toBeNull();
      expect(byExt?.title).toBe('Interstellar Odyssey');

      const moviesOnly = await store.catalog.query({ media_type: 'movie' });
      expect(moviesOnly.length).toBe(1);
      expect(moviesOnly[0].id).toBe('cat_1');

      const sciFiOnly = await store.catalog.query({ genre: 'Sci-Fi' });
      expect(sciFiOnly.length).toBe(2);

      const thrillerOnly = await store.catalog.query({ genre: 'Thriller' });
      expect(thrillerOnly.length).toBe(1);
      expect(thrillerOnly[0].id).toBe('cat_2');
    });
  });

  describe('Downloads Repository', () => {
    it('tracks offline downloads metadata strictly locally', async () => {
      const download = await store.downloads.saveDownload({
        id: 'dl_1',
        user_id: 'user_1',
        catalog_item_id: 'cat_1',
        season_num: 1,
        episode_num: 1,
        local_path: '/data/user/0/app.velcine/files/cat_1.mp4',
        quality: '1080p',
        file_size_bytes: 1450200000,
        download_status: 'completed',
        downloaded_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });

      expect(download.file_size_bytes).toBe(1450200000);

      const userDownloads = await store.downloads.getDownloadsForUser('user_1');
      expect(userDownloads.length).toBe(1);
      expect(userDownloads[0].local_path).toContain('cat_1.mp4');

      await store.downloads.deleteDownload('dl_1');
      const empty = await store.downloads.getDownloadsForUser('user_1');
      expect(empty.length).toBe(0);
    });
  });

  describe('Outbox Repository', () => {
    it('enqueues mutations in FIFO order and handles retries', async () => {
      const now = Date.now();
      await store.outbox.enqueue({
        table_name: 'watch_progress',
        record_id: 'rec_1',
        operation: 'insert',
        payload: { progress: 10 },
        client_updated_at: new Date(now - 1000).toISOString()
      });

      await store.outbox.enqueue({
        table_name: 'user_interactions',
        record_id: 'rec_2',
        operation: 'update',
        payload: { liked: true },
        client_updated_at: new Date(now).toISOString()
      });

      const pending = await store.outbox.getPending();
      expect(pending.length).toBe(2);
      expect(pending[0].record_id).toBe('rec_1');
      expect(pending[1].record_id).toBe('rec_2');

      // Retry progression
      await store.outbox.incrementRetry(pending[0].id, 'Network timeout', 3);
      await store.outbox.incrementRetry(pending[0].id, 'Network timeout', 3);
      const status3 = await store.outbox.incrementRetry(pending[0].id, 'Network timeout', 3);
      expect(status3).toBe('dead_letter');

      const deadLetters = await store.outbox.getDeadLetters();
      expect(deadLetters.length).toBe(1);
      expect(deadLetters[0].id).toBe(pending[0].id);
    });
  });
});
