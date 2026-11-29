import fs from 'node:fs';
import path from 'node:path';
import { CrosswalkNormalizer, deduplicateDisplayItems, normalizeTitleForKey } from '@velcine/providers';
import { getTmdbAuthConfig } from '../config/env';
import { tmdbRequestJson } from './tmdb-http';
import type { RailCandidateItem } from './page-rail-composer';
import { isDonghuaItem, isReleasedByDate } from './page-rail-composer';
import { computeCountdownDays, computeHighlightScore } from './highlight-scorer';
import { AniListSourceClient } from './sources/anilist';
import { TvMazeSourceClient } from './sources/tvmaze';
import { sharedBangumiClient } from './sources/bangumi';

const TMDB_API_BASE = 'https://api.themoviedb.org/3';
const ANILIST_GRAPHQL = 'https://graphql.anilist.co';
const CINEMETA_CATALOG_BASE = 'https://cinemeta-catalogs.strem.io';
const MEDIA_ENGINE_BASE = process.env.MEDIA_ENGINE_URL || 'http://127.0.0.1:8787';

const SYNC_CATALOG_FILE = path.resolve(process.cwd(), '.cache', 'velcine-synced-catalog.json');
const SYNC_STATUS_FILE = path.resolve(process.cwd(), '.cache', 'velcine-sync-state.json');
const CACHE_SCHEMA_VERSION = 3;

const TMDB_GENRE_MAP: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  10770: 'TV Movie',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  10759: 'Action & Adventure',
  10765: 'Sci-Fi & Fantasy',
  10768: 'War & Politics',
};

export interface SyncCounts {
  total: number;
  movies: number;
  tv: number;
  anime: number;
  donghua: number;
  classics: number;
  upcoming: number;
  movieboxVerified: number;
  newlyAdded: number;
}

export interface CatalogSyncStatus {
  running: boolean;
  lastSyncedAt: string | null;
  nextScheduledAt: string | null;
  counts: SyncCounts;
  logs: string[];
  lastError: string | null;
}

export interface ForceSyncOptions {
  force?: boolean;
  sources?: Array<'moviebox' | 'tmdb' | 'anilist' | 'bangumi' | 'cinemeta'>;
  pages?: number;
}

export class CatalogSyncManager {
  private pool: RailCandidateItem[] = [];
  private poolLoadedFromDisk = false;
  private inFlightSync: Promise<CatalogSyncStatus> | null = null;
  private intervalHandle: ReturnType<typeof setInterval> | null = null;
  private trendingHandle: ReturnType<typeof setInterval> | null = null;
  private deltaHandle: ReturnType<typeof setInterval> | null = null;
  private dailyHandle: ReturnType<typeof setInterval> | null = null;
  private previousPopularityById = new Map<string, number>();
  private runtimeHooks: {
    onCacheInvalidate?: (changedIds?: string[]) => void;
    getOwnViewsByMediaId?: () => Record<string, number>;
    liveRefreshFn?: () => Promise<void>;
  } = {};

  private status: CatalogSyncStatus = {
    running: false,
    lastSyncedAt: null,
    nextScheduledAt: null,
    counts: {
      total: 0,
      movies: 0,
      tv: 0,
      anime: 0,
      donghua: 0,
      classics: 0,
      upcoming: 0,
      movieboxVerified: 0,
      newlyAdded: 0,
    },
    logs: [],
    lastError: null,
  };

  private customFetchers?: {
    fetchEngineLatest?: (page: number) => Promise<any[]>;
    fetchEnginePopular?: (page: number) => Promise<any[]>;
    fetchTmdb?: (endpoint: string, params?: Record<string, string | number>) => Promise<any>;
    fetchAniList?: (opts: { sort: string; status?: string; countryOfOrigin?: 'JP' | 'CN'; page: number; perPage: number }) => Promise<any[]>;
  };

  constructor(customFetchers?: CatalogSyncManager['customFetchers']) {
    this.customFetchers = customFetchers;
  }

  setRuntimeHooks(hooks: CatalogSyncManager['runtimeHooks']): void {
    this.runtimeHooks = { ...this.runtimeHooks, ...hooks };
  }

  private recomputeHighlightScores(items: RailCandidateItem[], trendingRankByTmdb?: Map<string, number>): RailCandidateItem[] {
    const nowMs = Date.now();
    const ownViewsMap = this.runtimeHooks.getOwnViewsByMediaId?.() || {};
    const maxViews = Object.values(ownViewsMap).reduce((mx, v) => Math.max(mx, v), 10);
    const totalTrending = Math.max(10, trendingRankByTmdb?.size || 20);

    return items.map((item) => {
      const prevPop = item.previousPopularity ?? this.previousPopularityById.get(item.id) ?? item.popularityScore;
      const tmdbKey = item.tmdb_id ? `${item.mediaType === 'movie' ? 'movie' : 'tv'}:${item.tmdb_id}` : '';
      const rankIdx = tmdbKey && trendingRankByTmdb ? trendingRankByTmdb.get(tmdbKey) : undefined;
      const ownViews =
        ownViewsMap[item.id] ||
        (item.externalIds?.tmdb ? ownViewsMap[`tmdb_${item.externalIds.tmdb}`] : 0) ||
        0;

      const score = computeHighlightScore({
        id: item.id,
        releaseDate: item.releaseDate,
        releaseYear: item.releaseYear,
        isUpcoming: item.isUpcoming,
        trendingRankIndex: rankIdx,
        totalTrending,
        popularityScore: item.popularityScore,
        previousPopularity: prevPop,
        ownViews,
        maxOwnViews: maxViews,
        nextEpisodeAirDate: item.nextEpisodeAirDate,
        lastEpisodeAirDate: item.lastEpisodeAirDate,
        rating: item.rating,
        hasTrendingTag: Array.isArray(item.bucketTags) && item.bucketTags.includes('trending'),
        nowMs,
      });

      if (typeof item.popularityScore === 'number') {
        this.previousPopularityById.set(item.id, item.popularityScore);
      }

      return {
        ...item,
        previousPopularity: prevPop,
        heatScore: score.heat,
        countdownDays: item.isUpcoming ? computeCountdownDays(item.releaseDate, nowMs) : null,
      };
    });
  }

  private appendLog(msg: string): void {
    const line = `[${new Date().toISOString().slice(11, 19)}] ${msg}`;
    this.status.logs = [...this.status.logs.slice(-24), line];
  }

  private hydrateFromDisk(): void {
    if (this.poolLoadedFromDisk || process.env.VITEST) return;
    this.poolLoadedFromDisk = true;
    try {
      if (fs.existsSync(SYNC_CATALOG_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(SYNC_CATALOG_FILE, 'utf8'));
        // Cache v2 gate: automatically purge stale v1 poisoned mappings from before TMDB_API_KEY
        if (parsed && !Array.isArray(parsed) && parsed.cacheVersion === CACHE_SCHEMA_VERSION && Array.isArray(parsed.items)) {
          this.pool = parsed.items;
        } else {
          this.pool = [];
          try {
            fs.unlinkSync(SYNC_CATALOG_FILE);
          } catch {
            // Ignore unlink error
          }
        }
      }
      if (fs.existsSync(SYNC_STATUS_FILE) && this.pool.length > 0) {
        const st = JSON.parse(fs.readFileSync(SYNC_STATUS_FILE, 'utf8'));
        if (st && typeof st === 'object' && st.cacheVersion === CACHE_SCHEMA_VERSION) {
          this.status = {
            ...this.status,
            lastSyncedAt: st.lastSyncedAt || null,
            nextScheduledAt: st.nextScheduledAt || null,
            counts: st.counts || this.recomputeCounts(this.pool, 0),
            logs: Array.isArray(st.logs) ? st.logs : [],
            lastError: st.lastError || null,
            running: false,
          };
        }
      }
    } catch {
      this.pool = [];
    }
  }

  private persistToDisk(): void {
    if (process.env.VITEST) return;
    try {
      const dir = path.dirname(SYNC_CATALOG_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(SYNC_CATALOG_FILE, JSON.stringify({ cacheVersion: CACHE_SCHEMA_VERSION, items: this.pool }));
      fs.writeFileSync(SYNC_STATUS_FILE, JSON.stringify({ cacheVersion: CACHE_SCHEMA_VERSION, ...this.status }));
    } catch {
      // Non-fatal
    }
  }

  private recomputeCounts(items: RailCandidateItem[], newlyAdded: number): SyncCounts {
    const todayIso = new Date().toISOString().slice(0, 10);
    return {
      total: items.length,
      movies: items.filter((i) => i.mediaType === 'movie').length,
      tv: items.filter((i) => i.mediaType === 'tv' || i.mediaType === 'series').length,
      anime: items.filter((i) => i.mediaType === 'anime' && !isDonghuaItem(i)).length,
      donghua: items.filter((i) => isDonghuaItem(i)).length,
      classics: items.filter((i) => i.releaseYear <= 2016 || (i.bucketTags || []).includes('classic')).length,
      upcoming: items.filter((i) => !isReleasedByDate(i, todayIso)).length,
      movieboxVerified: items.filter((i) => Boolean(i.hasDirectStream)).length,
      newlyAdded,
    };
  }

  private async fetchTmdbJson<T>(
    endpoint: string,
    params: Record<string, string | number> = {},
    timeoutMs = 7000
  ): Promise<T | null> {
    if (this.customFetchers?.fetchTmdb) {
      return this.customFetchers.fetchTmdb(endpoint, params);
    }
    return tmdbRequestJson<T>(endpoint, params, timeoutMs, 3);
  }

  private mapTmdbResult(
    item: any,
    fallbackMedia: 'movie' | 'tv',
    tag: string,
    todayIso: string,
    forceUpcoming = false
  ): RailCandidateItem | null {
    if (!item?.id || !item?.poster_path) return null;
    const rawMedia =
      item.media_type === 'tv' || item.name
        ? 'tv'
        : item.media_type === 'movie' || item.title
          ? 'movie'
          : fallbackMedia;
    const tmdbId = Number(item.id);
    const title = String(item.title || item.name || '').trim();
    if (!title) return null;

    const releaseDateRaw = String(item.release_date || item.first_air_date || '').trim();
    const releaseDate = /^\d{4}-\d{2}-\d{2}$/.test(releaseDateRaw) ? releaseDateRaw : undefined;
    const yearVal = parseInt((releaseDateRaw || '2024').slice(0, 4), 10) || 2024;
    const ratingVal =
      typeof item.vote_average === 'number' && item.vote_average > 0
        ? Number(item.vote_average.toFixed(1))
        : 7.4;

    const genres: string[] = Array.isArray(item.genre_ids)
      ? item.genre_ids.map((id: number) => TMDB_GENRE_MAP[id]).filter(Boolean)
      : ['Cinema'];
    const origLang = String(item.original_language || 'en').toLowerCase();
    const originCountries: string[] = Array.isArray(item.origin_country) ? item.origin_country : [];
    const originCountry =
      originCountries[0] ||
      (['hi', 'te', 'ta', 'ml', 'kn'].includes(origLang)
        ? 'IN'
        : origLang === 'ko'
          ? 'KR'
          : origLang === 'ja'
            ? 'JP'
            : origLang === 'zh'
              ? 'CN'
              : 'US');
    const isDonghua = tag === 'donghua' || ((origLang === 'zh' || originCountry === 'CN') && genres.includes('Animation'));
    const isAnime = !isDonghua && origLang === 'ja' && genres.includes('Animation');
    const mediaType: RailCandidateItem['mediaType'] =
      isAnime || isDonghua ? 'anime' : rawMedia === 'tv' ? 'tv' : 'movie';
    const mediaSubtype: RailCandidateItem['mediaSubtype'] = isDonghua
      ? 'donghua'
      : isAnime
        ? 'anime'
        : rawMedia === 'tv'
          ? 'tv'
          : 'movie';
    const isUpcoming = forceUpcoming || (releaseDate ? releaseDate > todayIso : yearVal > parseInt(todayIso.slice(0, 4), 10));
    const tmdbNsKey = mediaType === 'movie' ? 'tmdb_movie' : 'tmdb_tv';
    const finalGenres = isDonghua
      ? Array.from(new Set(['Donghua', ...genres]))
      : genres.length > 0
        ? genres
        : ['Cinema'];

    return {
      id: `tmdb_${tmdbId}`,
      tmdb_id: tmdbId,
      title,
      originalTitle: item.original_title || item.original_name,
      originalLanguage: origLang,
      originCountry: isDonghua ? 'CN' : originCountry,
      subtitle: String(item.overview || '').slice(0, 90) || undefined,
      overview: String(item.overview || '').trim() || 'No synopsis available.',
      posterUrl: `https://image.tmdb.org/t/p/w500${item.poster_path}`,
      backdropUrl: item.backdrop_path
        ? `https://image.tmdb.org/t/p/w1280${item.backdrop_path}`
        : `https://image.tmdb.org/t/p/w1280${item.poster_path}`,
      rating: ratingVal,
      releaseYear: yearVal,
      releaseDate,
      runtimeMins: rawMedia === 'tv' || mediaSubtype === 'donghua' || mediaSubtype === 'anime' ? 45 : 128,
      genres: finalGenres,
      quality: isUpcoming ? 'COMING SOON' : yearVal >= 2020 ? '4K UHD' : '1080p',
      maxQuality: isUpcoming ? 'COMING SOON' : yearVal >= 2020 ? '4K UHD' : '1080p',
      mediaType,
      mediaSubtype,
      externalIds: {
        tmdb: String(tmdbId),
        [tmdbNsKey]: String(tmdbId),
      },
      matchScore: Math.min(99, Math.max(80, Math.round(ratingVal * 10 + 4))),
      popularityScore: Number(item.popularity || ratingVal * 10),
      voteCount: Number(item.vote_count || 0),
      bucketTags: isDonghua ? Array.from(new Set([tag, 'donghua'])) : [tag],
      isUpcoming,
    };
  }

  private async fetchEngineCatalogPages(pages: number): Promise<RailCandidateItem[]> {
    const rawItems: any[] = [];
    const reqs: Promise<any[]>[] = [];

    for (let p = 1; p <= pages; p++) {
      if (this.customFetchers?.fetchEngineLatest) {
        reqs.push(this.customFetchers.fetchEngineLatest(p).catch(() => []));
      } else {
        reqs.push(
          fetch(`${MEDIA_ENGINE_BASE}/api/engine/catalog/latest?page=${p}`, { signal: AbortSignal.timeout(7000) })
            .then((r) => (r.ok ? r.json() : { items: [] }))
            .then((d) => d.items || [])
            .catch(() => [])
        );
      }

      if (this.customFetchers?.fetchEnginePopular) {
        reqs.push(this.customFetchers.fetchEnginePopular(p).catch(() => []));
      } else {
        reqs.push(
          fetch(`${MEDIA_ENGINE_BASE}/api/engine/catalog/popular?page=${p}`, { signal: AbortSignal.timeout(7000) })
            .then((r) => (r.ok ? r.json() : { items: [] }))
            .then((d) => d.items || [])
            .catch(() => [])
        );
      }
    }

    const settled = await Promise.allSettled(reqs);
    for (const s of settled) {
      if (s.status === 'fulfilled' && Array.isArray(s.value)) {
        rawItems.push(...s.value);
      }
    }

    // Deduplicate raw MovieBox/4KHDHub/Dramachi entries before TMDB cross-matching
    const seenClean = new Map<string, any>();
    for (const r of rawItems) {
      if (!r?.title || !r?.id) continue;
      const cleanTitle = String(r.title)
        .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
        .replace(/\b(480p|720p|1080p|2160p|4K|WEB-DL|BluRay|HEVC|Dual Audio|Hindi|English|CAM|HDTS|HDCAM|PreDVD|Uncut)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!cleanTitle || cleanTitle.length < 2) continue;
      const year = parseInt(String(r.year || '2025'), 10) || 2025;
      const key = `${normalizeTitleForKey(cleanTitle)}::${year}`;
      if (!seenClean.has(key)) {
        seenClean.set(key, { ...r, cleanTitle, cleanYear: year });
      }
    }

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);
    const hasTmdb = Boolean(getTmdbAuthConfig()) || Boolean(this.customFetchers?.fetchTmdb);

    // Cross-match up to 48 MovieBox-TUI direct-stream titles to verified TMDB entries
    const entries = Array.from(seenClean.values()).slice(0, 48);
    const enriched: RailCandidateItem[] = [];

    const enrichBatchSize = 8;
    for (let i = 0; i < entries.length; i += enrichBatchSize) {
      const slice = entries.slice(i, i + enrichBatchSize);
      const batchRes = await Promise.allSettled(
        slice.map(async (entry): Promise<RailCandidateItem | null> => {
          const mediaType: 'movie' | 'tv' = entry.media_type === 'series' ? 'tv' : 'movie';
          if (hasTmdb) {
            const sr = await this.fetchTmdbJson<{ results: any[] }>(`/search/${mediaType}`, {
              query: entry.cleanTitle,
              ...(entry.cleanYear >= 1950 && entry.cleanYear <= 2026
                ? { [mediaType === 'movie' ? 'year' : 'first_air_date_year']: entry.cleanYear }
                : {}),
            });
            const reqTokens = entry.cleanTitle.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
            const hit = (sr?.results || []).find((cand: any) => {
              if (!cand?.poster_path) return false;
              const candTitle = String(cand.title || cand.name || cand.original_title || cand.original_name || '').toLowerCase();
              const candTokens = candTitle.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
              if (reqTokens.length === 0 || candTokens.length === 0) return false;
              const candSet = new Set(candTokens);
              const shared = reqTokens.filter((t: string) => candSet.has(t)).length;
              const overlap = shared / Math.max(reqTokens.length, candTokens.length);
              return overlap >= 0.6;
            });
            if (hit && hit.poster_path) {
              const mapped = this.mapTmdbResult(hit, mediaType, 'moviebox', todayIso, false);
              if (mapped) {
                return {
                  ...mapped,
                  hasDirectStream: true,
                  providerSyncedAt: nowIso,
                  bucketTags: ['moviebox', 'latest'],
                  externalIds: {
                    ...mapped.externalIds,
                    moviebox: `${entry.provider || 'moviebox'}:${entry.id}`,
                  },
                };
              }
            }
          }

          if (!entry.poster_url) return null;
          return {
            id: `mb_${entry.id}`,
            title: entry.cleanTitle,
            overview: `${entry.cleanTitle} (${entry.cleanYear}) ready for instant multi-audio playback.`,
            posterUrl: entry.poster_url,
            backdropUrl: entry.poster_url,
            rating: 7.5,
            releaseYear: entry.cleanYear,
            runtimeMins: mediaType === 'tv' ? 45 : 125,
            genres: ['Cinema'],
            quality: entry.cleanYear >= 2020 ? '4K UHD' : '1080p',
            maxQuality: entry.cleanYear >= 2020 ? '4K UHD' : '1080p',
            mediaType,
            externalIds: { moviebox: `${entry.provider || 'moviebox'}:${entry.id}` },
            hasDirectStream: true,
            providerSyncedAt: nowIso,
            bucketTags: ['moviebox', 'latest'],
            isUpcoming: false,
          };
        })
      );

      for (const res of batchRes) {
        if (res.status === 'fulfilled' && res.value) {
          enriched.push(res.value);
        }
      }
    }

    return enriched;
  }

  private async fetchTmdbMultiPagePool(pages: number, todayIso: string): Promise<RailCandidateItem[]> {
    if (!getTmdbAuthConfig() && !this.customFetchers?.fetchTmdb) return [];

    const todayDate = new Date(todayIso);
    const ninetyAgo = new Date(todayDate.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    interface QuerySpec {
      endpoint: string;
      params: Record<string, string | number>;
      media: 'movie' | 'tv';
      tag: string;
      pageCount: number;
      upcoming?: boolean;
    }

    const specs: QuerySpec[] = [
      {
        endpoint: '/discover/movie',
        params: {
          'primary_release_date.lte': todayIso,
          'primary_release_date.gte': ninetyAgo,
          with_release_type: '4|3',
          'vote_count.gte': 15,
          sort_by: 'primary_release_date.desc',
          language: 'en-US',
        },
        media: 'movie',
        tag: 'latest',
        pageCount: pages,
      },
      {
        endpoint: '/discover/movie',
        params: {
          'primary_release_date.lte': todayIso,
          'primary_release_date.gte': ninetyAgo,
          with_release_type: '4|3',
          'vote_count.gte': 15,
          sort_by: 'popularity.desc',
          language: 'en-US',
        },
        media: 'movie',
        tag: 'latest',
        pageCount: 1,
      },
      {
        endpoint: '/trending/movie/week',
        params: { language: 'en-US' },
        media: 'movie',
        tag: 'trending',
        pageCount: Math.min(2, pages),
      },
      {
        endpoint: '/trending/tv/week',
        params: { language: 'en-US' },
        media: 'tv',
        tag: 'trending',
        pageCount: Math.min(2, pages),
      },
      {
        endpoint: '/tv/on_the_air',
        params: { language: 'en-US' },
        media: 'tv',
        tag: 'tv_latest',
        pageCount: Math.min(2, pages),
      },
      {
        endpoint: '/discover/tv',
        params: {
          'first_air_date.lte': todayIso,
          'vote_count.gte': 15,
          sort_by: 'first_air_date.desc',
          language: 'en-US',
        },
        media: 'tv',
        tag: 'tv_latest',
        pageCount: 1,
      },
      {
        endpoint: '/discover/tv',
        params: {
          with_genres: 16,
          with_original_language: 'zh',
          'first_air_date.lte': todayIso,
          sort_by: 'first_air_date.desc',
          language: 'en-US',
        },
        media: 'tv',
        tag: 'donghua',
        pageCount: 1,
      },
      {
        endpoint: '/discover/movie',
        params: { with_genres: 28, 'primary_release_date.lte': todayIso, 'vote_count.gte': 60, sort_by: 'popularity.desc', language: 'en-US' },
        media: 'movie',
        tag: 'genre_action',
        pageCount: 1,
      },
      {
        endpoint: '/discover/movie',
        params: { with_genres: 35, 'primary_release_date.lte': todayIso, 'vote_count.gte': 60, sort_by: 'popularity.desc', language: 'en-US' },
        media: 'movie',
        tag: 'genre_comedy',
        pageCount: 1,
      },
      {
        endpoint: '/discover/movie',
        params: { with_genres: 878, 'primary_release_date.lte': todayIso, 'vote_count.gte': 60, sort_by: 'popularity.desc', language: 'en-US' },
        media: 'movie',
        tag: 'genre_scifi',
        pageCount: 1,
      },
      {
        endpoint: '/discover/movie',
        params: { with_genres: '53|80', 'primary_release_date.lte': todayIso, 'vote_count.gte': 60, sort_by: 'popularity.desc', language: 'en-US' },
        media: 'movie',
        tag: 'genre_thriller',
        pageCount: 1,
      },
      {
        endpoint: '/discover/movie',
        params: { with_genres: 27, 'primary_release_date.lte': todayIso, 'vote_count.gte': 40, sort_by: 'popularity.desc', language: 'en-US' },
        media: 'movie',
        tag: 'genre_horror',
        pageCount: 1,
      },
      {
        endpoint: '/discover/movie',
        params: { with_genres: 10749, 'primary_release_date.lte': todayIso, 'vote_count.gte': 50, sort_by: 'popularity.desc', language: 'en-US' },
        media: 'movie',
        tag: 'genre_romance',
        pageCount: 1,
      },
      {
        endpoint: '/discover/movie',
        params: { 'vote_count.gte': 3000, sort_by: 'vote_average.desc', language: 'en-US' },
        media: 'movie',
        tag: 'classic',
        pageCount: pages,
      },
      {
        endpoint: '/discover/movie',
        params: {
          with_original_language: 'en',
          'primary_release_date.lte': todayIso,
          'vote_count.gte': 500,
          sort_by: 'revenue.desc',
          language: 'en-US',
        },
        media: 'movie',
        tag: 'hollywood',
        pageCount: Math.min(2, pages),
      },
      {
        endpoint: '/discover/movie',
        params: {
          with_original_language: 'hi',
          'primary_release_date.lte': todayIso,
          'vote_count.gte': 10,
          sort_by: 'popularity.desc',
        },
        media: 'movie',
        tag: 'bollywood',
        pageCount: Math.min(2, pages),
      },
      {
        endpoint: '/discover/movie',
        params: {
          with_original_language: 'hi',
          'primary_release_date.lte': todayIso,
          sort_by: 'primary_release_date.desc',
          'vote_count.gte': 5,
        },
        media: 'movie',
        tag: 'bollywood',
        pageCount: 1,
      },
      {
        endpoint: '/discover/movie',
        params: {
          with_original_language: 'te|ta|ml|kn',
          'primary_release_date.lte': todayIso,
          sort_by: 'popularity.desc',
          'vote_count.gte': 10,
        },
        media: 'movie',
        tag: 'south_indian',
        pageCount: Math.min(2, pages),
      },
      {
        endpoint: '/discover/tv',
        params: { 'first_air_date.lte': todayIso, sort_by: 'popularity.desc', language: 'en-US' },
        media: 'tv',
        tag: 'tv',
        pageCount: Math.min(2, pages),
      },
      {
        endpoint: '/tv/top_rated',
        params: { language: 'en-US' },
        media: 'tv',
        tag: 'tv_top',
        pageCount: Math.min(2, pages),
      },
      {
        endpoint: '/discover/tv',
        params: { with_original_language: 'ko', 'first_air_date.lte': todayIso, sort_by: 'popularity.desc' },
        media: 'tv',
        tag: 'kdrama',
        pageCount: 1,
      },
      {
        endpoint: '/discover/movie',
        params: { 'primary_release_date.gt': todayIso, sort_by: 'popularity.desc', language: 'en-US' },
        media: 'movie',
        tag: 'upcoming',
        pageCount: 1,
        upcoming: true,
      },
    ];

    const calls: Array<{ spec: QuerySpec; promise: Promise<any> }> = [];
    for (const spec of specs) {
      for (let p = 1; p <= spec.pageCount; p++) {
        calls.push({
          spec,
          promise: this.fetchTmdbJson(spec.endpoint, { ...spec.params, page: p }),
        });
      }
    }

    const settled = await Promise.allSettled(calls.map((c) => c.promise));
    const items: RailCandidateItem[] = [];
    for (let i = 0; i < calls.length; i++) {
      const res = settled[i];
      if (res.status !== 'fulfilled' || !res.value?.results) continue;
      const spec = calls[i].spec;
      for (const raw of res.value.results) {
        const mapped = this.mapTmdbResult(raw, spec.media, spec.tag, todayIso, spec.upcoming);
        if (mapped) items.push(mapped);
      }
    }

    return items;
  }

  private async fetchAniListMultiPool(pages: number): Promise<RailCandidateItem[]> {
    const queryConfigs: Array<{
      sort: string[];
      status?: string;
      countryOfOrigin: 'JP' | 'CN';
      page: number;
      perPage: number;
      tag: string;
      startYear?: number;
      endYear?: number;
    }> = [
      // Latest & Popular Japan Anime (expanding across releasing, popular, top-rated & modern slice)
      { sort: ['TRENDING_DESC', 'UPDATED_AT_DESC'], status: 'RELEASING', countryOfOrigin: 'JP', page: 1, perPage: 35, tag: 'latest' },
      { sort: ['POPULARITY_DESC'], countryOfOrigin: 'JP', page: 1, perPage: 45, tag: 'popular' },
      ...(pages >= 2 ? [{ sort: ['POPULARITY_DESC'], countryOfOrigin: 'JP' as const, page: 2, perPage: 40, tag: 'popular' }] : []),
      { sort: ['SCORE_DESC'], countryOfOrigin: 'JP', page: 1, perPage: 40, tag: 'top_rated' },
      { sort: ['POPULARITY_DESC'], countryOfOrigin: 'JP', page: 1, perPage: 35, tag: 'classic', startYear: 1985, endYear: 2015 },
      { sort: ['TRENDING_DESC'], countryOfOrigin: 'JP', page: 1, perPage: 35, tag: 'latest', startYear: 2024, endYear: 2027 },
      // First-Class Chinese Donghua Pipeline (countryOfOrigin: "CN", sliced across eras 1960..2027)
      { sort: ['TRENDING_DESC', 'UPDATED_AT_DESC'], status: 'RELEASING', countryOfOrigin: 'CN', page: 1, perPage: 35, tag: 'latest' },
      { sort: ['POPULARITY_DESC', 'SCORE_DESC'], countryOfOrigin: 'CN', page: 1, perPage: 50, tag: 'donghua' },
      ...(pages >= 2 ? [{ sort: ['POPULARITY_DESC'], countryOfOrigin: 'CN' as const, page: 2, perPage: 45, tag: 'donghua' }] : []),
      { sort: ['SCORE_DESC'], countryOfOrigin: 'CN', page: 1, perPage: 45, tag: 'top_rated' },
      { sort: ['POPULARITY_DESC'], countryOfOrigin: 'CN', page: 1, perPage: 40, tag: 'donghua', startYear: 1960, endYear: 2019 },
      { sort: ['POPULARITY_DESC'], countryOfOrigin: 'CN', page: 1, perPage: 40, tag: 'donghua', startYear: 2020, endYear: 2027 },
    ];

    const results = await Promise.allSettled(
      queryConfigs.map(async (cfg) => {
        if (this.customFetchers?.fetchAniList) {
          const mockList = await this.customFetchers.fetchAniList({
            sort: cfg.sort[0],
            status: cfg.status,
            countryOfOrigin: cfg.countryOfOrigin,
            page: cfg.page,
            perPage: cfg.perPage,
          });
          return { cfg, items: mockList };
        }
        const gql = `
          query ($page: Int, $perPage: Int, $sort: [MediaSort], $status: MediaStatus, $countryOfOrigin: CountryCode, $startDateGreater: FuzzyDateInt, $startDateLesser: FuzzyDateInt) {
            Page(page: $page, perPage: $perPage) {
              media(
                sort: $sort,
                status: $status,
                countryOfOrigin: $countryOfOrigin,
                startDate_greater: $startDateGreater,
                startDate_lesser: $startDateLesser,
                type: ANIME,
                isAdult: false
              ) {
                id idMal title { english romaji native } description(asHtml: false) seasonYear duration genres averageScore countryOfOrigin coverImage { extraLarge large } bannerImage trailer { id site } externalLinks { site url type } nextAiringEpisode { airingAt episode }
              }
            }
          }
        `;
        const resp = await fetch(ANILIST_GRAPHQL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          signal: AbortSignal.timeout(9000),
          body: JSON.stringify({
            query: gql,
            variables: {
              page: cfg.page,
              perPage: cfg.perPage,
              sort: cfg.sort,
              countryOfOrigin: cfg.countryOfOrigin,
              ...(cfg.status ? { status: cfg.status } : {}),
              ...(cfg.startYear ? { startDateGreater: cfg.startYear * 10000 } : {}),
              ...(cfg.endYear ? { startDateLesser: cfg.endYear * 10000 + 1231 } : {}),
            },
          }),
        });
        if (!resp.ok) return { cfg, items: [] };
        const json = await resp.json();
        return { cfg, items: json?.data?.Page?.media || [] };
      })
    );

    const out: RailCandidateItem[] = [];
    for (const r of results) {
      if (r.status !== 'fulfilled' || !Array.isArray(r.value?.items)) continue;
      const { cfg, items: mediaRows } = r.value;
      for (const m of mediaRows) {
        const poster = m?.coverImage?.extraLarge || m?.coverImage?.large;
        if (!m?.id || !poster) continue;
        const resolvedCountry = m.countryOfOrigin || (this.customFetchers?.fetchAniList ? 'JP' : cfg.countryOfOrigin);
        const isDonghua = resolvedCountry === 'CN';
        const title = m.title?.english || m.title?.romaji || (isDonghua ? 'Donghua' : 'Anime');
        const rating = m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : 8.2;
        const rawGenres: string[] = Array.isArray(m.genres) ? m.genres : [];
        const baseGenres = isDonghua ? ['Donghua', 'Anime', ...rawGenres] : ['Anime', ...rawGenres];

        const rawLinks = Array.isArray(m.externalLinks) ? m.externalLinks : [];
        const officialWatchLinks = rawLinks
          .filter((l: any) => l?.url && l?.site && ['STREAMING', 'INFO'].includes(String(l.type || '').toUpperCase()))
          .map((l: any) => ({
            provider: String(l.site),
            url: String(l.url),
            type: String(l.type || '').toUpperCase() === 'STREAMING' ? ('stream' as const) : ('info' as const),
          }));
        const trailerYt =
          m.trailer?.site && String(m.trailer.site).toLowerCase() === 'youtube' && m.trailer?.id
            ? String(m.trailer.id)
            : undefined;
        const nextEpIso = m.nextAiringEpisode?.airingAt
          ? new Date(Number(m.nextAiringEpisode.airingAt) * 1000).toISOString()
          : undefined;

        out.push({
          id: `anilist_${m.id}`,
          anilist_id: Number(m.id),
          ...(m.idMal ? { mal_id: Number(m.idMal) } : {}),
          title,
          originalTitle: m.title?.romaji || m.title?.native,
          originalLanguage: isDonghua ? 'zh' : 'ja',
          originCountry: resolvedCountry,
          overview: String(m.description || (isDonghua ? 'Donghua series' : 'Anime series')).replace(/<[^>]+>/g, ''),
          posterUrl: poster,
          backdropUrl: m.bannerImage || poster,
          rating,
          releaseYear: m.seasonYear || 2024,
          runtimeMins: m.duration || 24,
          genres: Array.from(new Set(baseGenres)),
          quality: '1080p',
          maxQuality: '1080p',
          mediaType: 'anime',
          mediaSubtype: isDonghua ? 'donghua' : 'anime',
          externalIds: {
            anilist: String(m.id),
            ...(m.idMal ? { mal: String(m.idMal) } : {}),
          },
          ...(trailerYt ? { trailerYoutubeId: trailerYt } : {}),
          ...(officialWatchLinks.length > 0 ? { officialWatchLinks } : {}),
          ...(nextEpIso ? { nextEpisodeAirDate: nextEpIso } : {}),
          matchScore: Math.min(99, Math.max(85, Math.round(rating * 10 + 4))),
          popularityScore: rating * 10 + (cfg.status === 'RELEASING' ? 20 : 0),
          bucketTags: isDonghua
            ? Array.from(new Set(['anime', 'donghua', cfg.tag]))
            : Array.from(new Set(['anime', cfg.tag])),
          seasonsCount: 1,
          isUpcoming: false,
        });
      }
    }
    return out;
  }

  private async fetchBangumiDonghuaPool(): Promise<RailCandidateItem[]> {
    if (!sharedBangumiClient.isEnabled()) return [];
    try {
      const topKeywords = ['斗罗大陆', '完美世界', '仙逆', '吞噬星空', '遮天', '凡人修仙传', '斗破苍穹', '雾山五行'];
      const batch = await Promise.allSettled(
        topKeywords.map((kw) => sharedBangumiClient.searchSubjects(kw))
      );
      const items: RailCandidateItem[] = [];
      for (const res of batch) {
        if (res.status === 'fulfilled' && Array.isArray(res.value)) {
          for (const s of res.value) {
            if (!s.title || !s.posterUrl) continue;
            items.push({
              id: `bangumi_${s.bangumiId}`,
              title: s.titleCn || s.title,
              overview: s.summary || 'Chinese Donghua Animation series.',
              posterUrl: s.posterUrl,
              backdropUrl: s.posterUrl,
              rating: typeof s.score === 'number' ? s.score : 8.0,
              releaseYear: s.releaseDate ? parseInt(s.releaseDate.slice(0, 4), 10) || 2024 : 2024,
              mediaType: 'anime',
              mediaSubtype: 'donghua',
              genres: ['Animation', 'Donghua', 'Action', 'Fantasy'],
              originCountry: 'CN',
              originalLanguage: 'zh',
              quality: '1080p',
              maxQuality: '1080p',
              bucketTags: ['donghua', 'latest'],
              externalIds: { bangumi: String(s.bangumiId) },
            });
          }
        }
      }
      return items;
    } catch {
      return [];
    }
  }

  private async fetchCinemetaFallbackPool(): Promise<RailCandidateItem[]> {
    const settled = await Promise.allSettled([
      fetch(`${CINEMETA_CATALOG_BASE}/top/catalog/movie/top.json`, { signal: AbortSignal.timeout(5000) }).then((r) => r.json()),
      fetch(`${CINEMETA_CATALOG_BASE}/top/catalog/series/top.json`, { signal: AbortSignal.timeout(5000) }).then((r) => r.json()),
    ]);
    const todayIso = new Date().toISOString().slice(0, 10);
    const out: RailCandidateItem[] = [];
    for (let idx = 0; idx < settled.length; idx++) {
      const s = settled[idx];
      if (s.status !== 'fulfilled' || !Array.isArray(s.value?.metas)) continue;
      const mediaType: 'movie' | 'tv' = idx === 1 ? 'tv' : 'movie';
      for (const m of s.value.metas) {
        const poster = m.poster && !String(m.poster).includes('null') ? m.poster : '';
        if (!poster || !m.name) continue;
        const yearVal = parseInt(String(m.year || '2024'), 10) || 2024;
        const ratingVal = parseFloat(String(m.imdbRating || '7.6')) || 7.6;
        const imdbId = m.imdb_id || (String(m.id || '').startsWith('tt') ? String(m.id) : undefined);
        out.push({
          id: imdbId || String(m.id),
          imdb_id: imdbId,
          tmdb_id: m.moviedb_id ? Number(m.moviedb_id) : undefined,
          title: m.name,
          overview: m.description || 'Cinema feature.',
          posterUrl: poster,
          backdropUrl: m.background && !String(m.background).includes('null') ? m.background : poster,
          rating: ratingVal,
          releaseYear: yearVal,
          genres: Array.isArray(m.genres) ? m.genres : Array.isArray(m.genre) ? m.genre : ['Cinema'],
          quality: yearVal >= 2020 ? '4K UHD' : '1080p',
          maxQuality: yearVal >= 2020 ? '4K UHD' : '1080p',
          mediaType,
          externalIds: {
            ...(imdbId ? { imdb: imdbId } : {}),
            ...(m.moviedb_id ? { tmdb: String(m.moviedb_id) } : {}),
          },
          bucketTags: ['classic'],
          isUpcoming: !isReleasedByDate({ releaseYear: yearVal }, todayIso),
        });
      }
    }
    return out;
  }

  private mergeWithCrosswalk(rawCandidates: RailCandidateItem[]): RailCandidateItem[] {
    const crosswalk = new CrosswalkNormalizer();
    const byUuid = new Map<string, RailCandidateItem>();

    for (const item of rawCandidates) {
      if (!item?.title || !item?.posterUrl) continue;
      const cleanTmdb = item.tmdb_id
        ? String(item.tmdb_id)
        : item.externalIds?.tmdb
          ? String(item.externalIds.tmdb).replace(/^tmdb_/i, '')
          : undefined;
      const cleanAni = item.anilist_id
        ? String(item.anilist_id)
        : item.externalIds?.anilist
          ? String(item.externalIds.anilist).replace(/^anilist_/i, '')
          : undefined;

      const tmdbNsSource = item.mediaType === 'movie' ? 'tmdb_movie' : 'tmdb_tv';
      const source = cleanAni
        ? 'anilist'
        : item.imdb_id
          ? 'imdb'
          : cleanTmdb
            ? tmdbNsSource
            : 'moviebox';
      const externalId =
        cleanAni || item.imdb_id || cleanTmdb || item.externalIds?.moviebox || item.id;

      const canonical = crosswalk.ingest({
        source,
        externalId: String(externalId),
        mediaType: item.mediaType === 'series' ? 'tv' : item.mediaType,
        mediaSubtype: item.mediaSubtype,
        originCountry: item.originCountry,
        originalLanguage: item.originalLanguage,
        title: item.title,
        originalTitle: item.originalTitle,
        releaseYear: item.releaseYear,
        posterUrl: item.posterUrl,
        backdropUrl: item.backdropUrl,
        overview: item.overview,
        genres: item.genres,
        ratingAvg: item.rating,
        maxQuality: item.maxQuality || item.quality,
        runtimeMins: item.runtimeMins,
        matchScore: item.matchScore,
        seasonsCount: item.seasonsCount,
        extraExternalIds: {
          ...(item.externalIds || {}),
          ...(cleanTmdb ? { tmdb: cleanTmdb, [tmdbNsSource]: cleanTmdb } : {}),
          ...(item.imdb_id ? { imdb: item.imdb_id } : {}),
          ...(cleanAni ? { anilist: cleanAni } : {}),
        },
      });

      const prev = byUuid.get(canonical.id);
      const mergedTags = Array.from(
        new Set([...(prev?.bucketTags || []), ...(item.bucketTags || [])])
      );
      byUuid.set(canonical.id, {
        ...item,
        ...(prev || {}),
        id: canonical.id,
        canonicalKey: canonical.canonicalKey,
        externalIds: canonical.externalIds,
        posterUrl: canonical.posterUrl || item.posterUrl,
        backdropUrl: canonical.backdropUrl || item.backdropUrl || canonical.posterUrl || item.posterUrl,
        genres: canonical.genres,
        originCountry: prev?.originCountry || item.originCountry || canonical.originCountry,
        originalLanguage: prev?.originalLanguage || item.originalLanguage || canonical.originalLanguage,
        mediaSubtype: prev?.mediaSubtype || item.mediaSubtype || canonical.mediaSubtype,
        releaseDate: prev?.releaseDate || item.releaseDate,
        hasDirectStream: Boolean(prev?.hasDirectStream || item.hasDirectStream),
        providerSyncedAt: prev?.providerSyncedAt || item.providerSyncedAt,
        bucketTags: mergedTags,
        trailerYoutubeId: prev?.trailerYoutubeId || item.trailerYoutubeId || canonical.trailerYoutubeId || undefined,
        officialWatchLinks:
          item.officialWatchLinks?.length
            ? item.officialWatchLinks
            : prev?.officialWatchLinks || canonical.officialWatchLinks,
        nextEpisodeAirDate: item.nextEpisodeAirDate || prev?.nextEpisodeAirDate || canonical.nextEpisodeAirDate,
        popularityScore: Math.max(prev?.popularityScore || 0, item.popularityScore || 0),
        voteCount: Math.max(prev?.voteCount || 0, item.voteCount || 0),
        isUpcoming: prev !== undefined ? Boolean(prev.isUpcoming && item.isUpcoming) : Boolean(item.isUpcoming),
      });
    }

    return deduplicateDisplayItems(Array.from(byUuid.values())) as RailCandidateItem[];
  }

  private async syncToSupabaseIfConfigured(items: RailCandidateItem[]): Promise<void> {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key || process.env.VITEST || items.length === 0) return;

    try {
      const mediaRows = items.slice(0, 200).map((m) => ({
        id: m.id,
        media_type: m.mediaType === 'series' ? 'tv' : m.mediaType,
        title: m.title,
        original_title: m.originalTitle || null,
        release_year: m.releaseYear,
        release_date: m.releaseDate || null,
        poster_url: m.posterUrl,
        backdrop_url: m.backdropUrl || null,
        overview: m.overview || null,
        genres: m.genres || [],
        rating_avg: Math.min(10, Math.max(0, Number(m.rating.toFixed(1)))),
        max_quality: m.maxQuality || '1080p',
        canonical_key: m.canonicalKey || `${m.mediaType}::${normalizeTitleForKey(m.title)}::${m.releaseYear}`,
        has_direct_stream: Boolean(m.hasDirectStream),
        provider_synced_at: m.providerSyncedAt || null,
        bucket_tags: m.bucketTags || [],
        origin_country: m.originCountry || null,
        original_language: m.originalLanguage || null,
        media_subtype: m.mediaSubtype || (m.mediaType === 'series' ? 'tv' : m.mediaType),
      }));

      await fetch(`${url.replace(/\/+$/, '')}/rest/v1/media_items?on_conflict=canonical_key`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: key,
          Authorization: `Bearer ${key}`,
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify(mediaRows),
      });
    } catch {
      // Optional cloud mirror failure is non-fatal
    }
  }

  async forceSync(opts: ForceSyncOptions = {}): Promise<CatalogSyncStatus> {
    if (this.inFlightSync) {
      return this.inFlightSync;
    }

    this.inFlightSync = (async () => {
      this.hydrateFromDisk();
      const prevIds = new Set(this.pool.map((p) => p.id));
      const sources = opts.sources || ['moviebox', 'tmdb', 'anilist', 'bangumi'];
      const pages = Math.min(5, Math.max(1, opts.pages || 3));
      const todayIso = new Date().toISOString().slice(0, 10);

      this.status.running = true;
      this.status.lastError = null;
      this.appendLog(`Sync started (sources=${sources.join(',')}, pages=${pages})`);

      try {
        const harvests = await Promise.allSettled([
          sources.includes('moviebox') ? this.fetchEngineCatalogPages(pages) : Promise.resolve([]),
          sources.includes('tmdb') ? this.fetchTmdbMultiPagePool(pages, todayIso) : Promise.resolve([]),
          sources.includes('anilist') ? this.fetchAniListMultiPool(pages) : Promise.resolve([]),
          sources.includes('bangumi') ? this.fetchBangumiDonghuaPool() : Promise.resolve([]),
        ]);

        const mbItems = harvests[0].status === 'fulfilled' ? harvests[0].value : [];
        const tmdbItems = harvests[1].status === 'fulfilled' ? harvests[1].value : [];
        const aniItems = harvests[2].status === 'fulfilled' ? harvests[2].value : [];
        const bgmItems = harvests[3].status === 'fulfilled' ? harvests[3].value : [];

        this.appendLog(`Harvested: engine=${mbItems.length}, tmdb=${tmdbItems.length}, anilist=${aniItems.length}, bangumi=${bgmItems.length}`);

        let combinedRaw = [...mbItems, ...tmdbItems, ...aniItems, ...bgmItems];
        const useFallbackCinemeta =
          sources.includes('cinemeta') || (!this.customFetchers && combinedRaw.length < 40);
        if (useFallbackCinemeta) {
          const fallbackItems = await this.fetchCinemetaFallbackPool();
          combinedRaw = [...combinedRaw, ...fallbackItems];
          this.appendLog(`Cinemeta supplement added (${fallbackItems.length})`);
        }

        const mergedRaw = this.mergeWithCrosswalk(combinedRaw);
        const merged = this.recomputeHighlightScores(mergedRaw);
        const newlyAdded = merged.filter((m) => !prevIds.has(m.id)).length;
        this.pool = merged;
        this.runtimeHooks.onCacheInvalidate?.();

        await this.syncToSupabaseIfConfigured(merged);

        const nowIso = new Date().toISOString();
        const nextIso = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
        this.status = {
          running: false,
          lastSyncedAt: nowIso,
          nextScheduledAt: nextIso,
          counts: this.recomputeCounts(merged, newlyAdded),
          logs: [...this.status.logs.slice(-20), `[${nowIso.slice(11, 19)}] Sync complete: ${merged.length} unique titles indexed`],
          lastError: null,
        };
        this.persistToDisk();
      } catch (err: any) {
        this.status.running = false;
        this.status.lastError = err?.message || 'Sync failed';
        this.appendLog(`Sync failed: ${this.status.lastError}`);
      } finally {
        this.inFlightSync = null;
      }

      return this.getStatus();
    })();

    return this.inFlightSync;
  }

  getStatus(): CatalogSyncStatus {
    this.hydrateFromDisk();
    return {
      ...this.status,
      counts: this.status.counts.total > 0 ? this.status.counts : this.recomputeCounts(this.pool, 0),
    };
  }

  async ensureReadyPool(): Promise<RailCandidateItem[]> {
    this.hydrateFromDisk();
    if (this.pool.length >= 60) {
      return this.pool;
    }
    if (!process.env.VITEST) {
      await this.forceSync({ force: true, pages: 2 });
    }
    return this.pool;
  }

  getPoolSnapshot(): RailCandidateItem[] {
    this.hydrateFromDisk();
    return this.pool;
  }

  startScheduler(): void {
    if (process.env.VITEST) return;
    this.hydrateFromDisk();

    const lastTs = this.status.lastSyncedAt ? new Date(this.status.lastSyncedAt).getTime() : 0;
    const twoHoursMs = 2 * 60 * 60 * 1000;
    if (!lastTs || Date.now() - lastTs > twoHoursMs || this.pool.length < 60) {
      void this.forceSync({ force: false, pages: 2 }).catch(() => null);
    }

    if (!this.intervalHandle) {
      const sixHoursMs = 6 * 60 * 60 * 1000;
      this.intervalHandle = setInterval(() => {
        void this.run6HourRefresh().catch(() => null);
      }, sixHoursMs);
      this.intervalHandle.unref?.();
    }

    if (!this.trendingHandle) {
      this.trendingHandle = setInterval(() => {
        void this.runTrendingRefresh().catch(() => null);
      }, 30 * 60 * 1000);
      this.trendingHandle.unref?.();
    }

    if (!this.deltaHandle) {
      this.deltaHandle = setInterval(() => {
        void this.runDeltaChangeCheck().catch(() => null);
      }, 60 * 60 * 1000);
      this.deltaHandle.unref?.();
    }

    if (!this.dailyHandle) {
      this.dailyHandle = setInterval(() => {
        void this.runDailyMaintenance().catch(() => null);
      }, 24 * 60 * 60 * 1000);
      this.dailyHandle.unref?.();
    }
  }

  stopSchedulers(): void {
    if (this.intervalHandle) clearInterval(this.intervalHandle);
    if (this.trendingHandle) clearInterval(this.trendingHandle);
    if (this.deltaHandle) clearInterval(this.deltaHandle);
    if (this.dailyHandle) clearInterval(this.dailyHandle);
    this.intervalHandle = null;
    this.trendingHandle = null;
    this.deltaHandle = null;
    this.dailyHandle = null;
  }

  /**
   * 30-min scheduler: TMDB trending day/week + now_playing + upcoming (region=IN) & velocity update
   */
  async runTrendingRefresh(): Promise<{ updatedCount: number }> {
    this.hydrateFromDisk();
    const todayIso = new Date().toISOString().slice(0, 10);
    const [dayTrend, weekTrend, nowIn, upIn] = await Promise.all([
      this.fetchTmdbJson<any>('/trending/all/day', { region: 'IN', page: 1 }),
      this.fetchTmdbJson<any>('/trending/movie/week', { region: 'IN', page: 1 }),
      this.fetchTmdbJson<any>('/movie/now_playing', { region: 'IN', page: 1 }),
      this.fetchTmdbJson<any>('/movie/upcoming', { region: 'IN', page: 1 }),
    ]);

    const rankByTmdb = new Map<string, number>();
    const harvested: RailCandidateItem[] = [];

    const ingestList = (results: any[] | undefined, fallbackMedia: 'movie' | 'tv', tag: string, upcoming = false, trackRank = false) => {
      (results || []).forEach((r, idx) => {
        const mapped = this.mapTmdbResult(r, fallbackMedia, tag, todayIso, upcoming);
        if (!mapped) return;
        harvested.push(mapped);
        if (trackRank && mapped.tmdb_id) {
          const k = `${mapped.mediaType === 'movie' ? 'movie' : 'tv'}:${mapped.tmdb_id}`;
          if (!rankByTmdb.has(k)) rankByTmdb.set(k, idx);
        }
      });
    };

    ingestList(dayTrend?.results, 'movie', 'trending', false, true);
    ingestList(weekTrend?.results, 'movie', 'trending', false, false);
    ingestList(nowIn?.results, 'movie', 'latest', false, false);
    ingestList(upIn?.results, 'movie', 'upcoming', true, false);

    if (harvested.length > 0) {
      const merged = this.mergeWithCrosswalk([...this.pool, ...harvested]);
      this.pool = this.recomputeHighlightScores(merged, rankByTmdb);
      this.persistToDisk();
      this.runtimeHooks.onCacheInvalidate?.();
    } else if (this.pool.length > 0) {
      this.pool = this.recomputeHighlightScores(this.pool, rankByTmdb);
    }

    return { updatedCount: harvested.length };
  }

  /**
   * Hourly delta scheduler: TMDB /movie/changes + /tv/changes + TVMaze /updates/shows intersected strictly with tracked IDs
   */
  async runDeltaChangeCheck(): Promise<{ invalidatedIds: string[] }> {
    this.hydrateFromDisk();
    if (this.pool.length === 0) return { invalidatedIds: [] };

    const trackedMovieTmdb = new Map<number, string>();
    const trackedTvTmdb = new Map<number, string>();
    const trackedTvMaze = new Map<string, string>();
    for (const item of this.pool) {
      if (item.tmdb_id) {
        if (item.mediaType === 'movie') trackedMovieTmdb.set(item.tmdb_id, item.id);
        else trackedTvTmdb.set(item.tmdb_id, item.id);
      }
      if (item.externalIds?.tvmaze) {
        trackedTvMaze.set(String(item.externalIds.tvmaze), item.id);
      }
    }

    const tvMazeClient = new TvMazeSourceClient();
    const [movieChanges, tvChanges, tvMazeUpdates] = await Promise.all([
      this.fetchTmdbJson<{ results?: Array<{ id: number }> }>('/movie/changes', { page: 1 }),
      this.fetchTmdbJson<{ results?: Array<{ id: number }> }>('/tv/changes', { page: 1 }),
      tvMazeClient.fetchUpdatedShows('day').catch(() => ({})),
    ]);

    const invalidatedSet = new Set<string>();
    for (const c of movieChanges?.results || []) {
      const id = trackedMovieTmdb.get(Number(c.id));
      if (id) invalidatedSet.add(id);
    }
    for (const c of tvChanges?.results || []) {
      const id = trackedTvTmdb.get(Number(c.id));
      if (id) invalidatedSet.add(id);
    }
    for (const showId of Object.keys(tvMazeUpdates || {})) {
      const id = trackedTvMaze.get(showId);
      if (id) invalidatedSet.add(id);
    }

    const invalidatedIds = Array.from(invalidatedSet);
    if (invalidatedIds.length > 0) {
      this.pool = this.recomputeHighlightScores(this.pool);
      this.runtimeHooks.onCacheInvalidate?.(invalidatedIds);
      this.appendLog(`Hourly delta invalidated ${invalidatedIds.length} tracked title caches`);
    }
    return { invalidatedIds };
  }

  /**
   * 6-hour scheduler: full catalog sync + 7-day AniList airing schedule + Live TV refresh
   */
  async run6HourRefresh(): Promise<void> {
    await this.forceSync({ force: false, pages: 2 });
    const aniClient = new AniListSourceClient();
    const sched = await aniClient.fetchAiringSchedule(7).catch(() => null);
    if (sched) {
      const airingByAnilist = new Map<number, string>();
      for (const slot of [...sched.anime, ...sched.donghua]) {
        airingByAnilist.set(slot.media.anilistId, slot.airingIso);
      }
      if (airingByAnilist.size > 0) {
        this.pool = this.recomputeHighlightScores(
          this.pool.map((item) => {
            const aniId = item.anilist_id || (item.externalIds?.anilist ? Number(item.externalIds.anilist) : 0);
            const airIso = aniId ? airingByAnilist.get(aniId) : undefined;
            if (!airIso) return item;
            return {
              ...item,
              nextEpisodeAirDate: airIso,
              bucketTags: Array.from(new Set([...(item.bucketTags || []), 'airing_this_week'])),
            };
          })
        );
        this.persistToDisk();
        this.runtimeHooks.onCacheInvalidate?.();
      }
    }
    await this.runtimeHooks.liveRefreshFn?.().catch(() => null);
  }

  /**
   * Daily scheduler: Coming Soon countdown & This Year highlight refresh + Live TV health re-probe
   */
  async runDailyMaintenance(): Promise<void> {
    this.hydrateFromDisk();
    if (this.pool.length > 0) {
      this.pool = this.recomputeHighlightScores(this.pool);
      this.persistToDisk();
      this.runtimeHooks.onCacheInvalidate?.();
    }
    await this.runtimeHooks.liveRefreshFn?.().catch(() => null);
  }

  async getPagedCatalog(params: {
    mediaType?: 'all' | 'movie' | 'tv' | 'anime' | 'donghua';
    sort?: 'latest' | 'popular' | 'top_rated' | 'classic';
    genre?: string;
    industry?: string;
    origin?: 'all' | 'JP' | 'CN';
    page?: number;
    limit?: number;
    includeUpcoming?: boolean;
  }): Promise<{ page: number; limit: number; total: number; hasMore: boolean; items: RailCandidateItem[] }> {
    const pool = await this.ensureReadyPool();
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(48, Math.max(1, params.limit || 24));
    const todayIso = new Date().toISOString().slice(0, 10);

    let list = pool.filter((m) => (params.includeUpcoming ? true : isReleasedByDate(m, todayIso)));

    if (params.mediaType === 'donghua') {
      list = list.filter((m) => isDonghuaItem(m));
    } else if (params.mediaType && params.mediaType !== 'all') {
      list = list.filter((m) =>
        params.mediaType === 'tv' ? m.mediaType === 'tv' || m.mediaType === 'series' : m.mediaType === params.mediaType
      );
    }

    if (params.origin === 'CN') {
      list = list.filter((m) => isDonghuaItem(m));
    } else if (params.origin === 'JP') {
      list = list.filter((m) => m.mediaType === 'anime' && !isDonghuaItem(m));
    }

    if (params.genre && params.genre !== 'All') {
      const gLower = params.genre.toLowerCase();
      list = list.filter((m) =>
        m.genres.some((g) => g.toLowerCase().includes(gLower) || (gLower === 'sci-fi' && g.toLowerCase().includes('science')))
      );
    }

    if (params.industry && params.industry !== 'all') {
      if (params.industry === 'bollywood') list = list.filter((m) => m.originalLanguage === 'hi');
      else if (params.industry === 'southindian') list = list.filter((m) => ['te', 'ta', 'ml', 'kn'].includes(m.originalLanguage || ''));
      else if (params.industry === 'hollywood') list = list.filter((m) => m.originalLanguage === 'en');
      else if (params.industry === 'kdrama') list = list.filter((m) => m.originalLanguage === 'ko');
    }

    const sortMode = params.sort || 'popular';
    list = [...list].sort((a, b) => {
      if (sortMode === 'latest') {
        const da = a.releaseDate || `${a.releaseYear}-01-01`;
        const db = b.releaseDate || `${b.releaseYear}-01-01`;
        return db.localeCompare(da);
      }
      if (sortMode === 'top_rated') return b.rating - a.rating;
      if (sortMode === 'classic') {
        const ca = a.releaseYear <= 2016 ? 1 : 0;
        const cb = b.releaseYear <= 2016 ? 1 : 0;
        if (cb !== ca) return cb - ca;
        return b.rating - a.rating;
      }
      return (b.popularityScore || b.rating * 10) - (a.popularityScore || a.rating * 10);
    });

    const start = (page - 1) * limit;
    const paged = list.slice(start, start + limit);
    return {
      page,
      limit,
      total: list.length,
      hasMore: start + limit < list.length,
      items: paged,
    };
  }
}
