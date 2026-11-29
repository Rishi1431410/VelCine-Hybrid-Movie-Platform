import fs from 'node:fs';
import path from 'node:path';
import { CrosswalkNormalizer, OfficialWatchLink, deduplicateDisplayItems } from '@velcine/providers';
import { getTmdbAuthConfig } from '../config/env';
import { tmdbRequestJson } from './tmdb-http';
import { CatalogSyncManager } from './catalog-sync-manager';
import { AniListSourceClient } from './sources/anilist';
import { JikanSourceClient } from './sources/jikan';
import { enrichAndSortCastProfiles } from './sources/portrait-enrichment';
import {
  BlendedMediaResult,
  computeBlendedMatches,
  normalizeMediaKind,
  rankStrictSimilarTitles,
} from './similarity-blend';
import {
  composeUniquePageRails,
  composeUniqueMoviesHub,
  composeUniqueTvHub,
  composeUniqueAnimeHub,
  composeUniqueDonghuaHub,
} from './page-rail-composer';

const TMDB_API_BASE = 'https://api.themoviedb.org/3';
const CROSSWALK_CACHE_FILE = path.resolve(process.cwd(), '.cache', 'velcine-crosswalk.json');
const CROSSWALK_CACHE_VERSION = 2;

export function pickBestYoutubeTrailerKey(results?: any[]): string | undefined {
  if (!Array.isArray(results) || results.length === 0) return undefined;
  const yt = results.filter((v) => String(v?.site || '').toLowerCase() === 'youtube' && Boolean(v?.key));
  if (yt.length === 0) return undefined;
  const officialTrailer = yt.find((v) => v.official && String(v.type || '') === 'Trailer');
  if (officialTrailer) return String(officialTrailer.key);
  const trailer = yt.find((v) => String(v.type || '') === 'Trailer');
  if (trailer) return String(trailer.key);
  const teaser = yt.find((v) => String(v.type || '') === 'Teaser');
  if (teaser) return String(teaser.key);
  return String(yt[0].key);
}

export function extractTmdbWatchProvidersIN(watchProvidersNode?: any): OfficialWatchLink[] {
  const results = watchProvidersNode?.results;
  if (!results || typeof results !== 'object') return [];
  const regionCode = results.IN ? 'IN' : results.US ? 'US' : Object.keys(results)[0];
  const reg = regionCode ? results[regionCode] : null;
  if (!reg || !reg.link) return [];

  const buckets: Array<{ key: 'flatrate' | 'free' | 'ads' | 'rent' | 'buy'; type: OfficialWatchLink['type'] }> = [
    { key: 'flatrate', type: 'stream' },
    { key: 'free', type: 'free' },
    { key: 'ads', type: 'free' },
    { key: 'rent', type: 'rent' },
    { key: 'buy', type: 'buy' },
  ];

  const seen = new Set<string>();
  const out: OfficialWatchLink[] = [];
  for (const b of buckets) {
    for (const p of reg[b.key] || []) {
      const name = String(p?.provider_name || '').trim();
      if (!name) continue;
      const dedupKey = `${name.toLowerCase()}::${b.type}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      out.push({
        provider: name,
        url: String(reg.link),
        type: b.type,
        region: regionCode,
        logoUrl: p.logo_path ? `https://image.tmdb.org/t/p/original${p.logo_path}` : null,
      });
    }
  }
  return out;
}

function settledValue<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return promise.catch(() => fallback);
}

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
  10762: 'Kids',
  10763: 'News',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
};

const TMDB_GENRE_ID_BY_NAME: Record<string, number> = {
  action: 28,
  adventure: 12,
  animation: 16,
  comedy: 35,
  crime: 80,
  documentary: 99,
  drama: 18,
  family: 10751,
  fantasy: 14,
  history: 36,
  horror: 27,
  music: 10402,
  mystery: 9648,
  romance: 10749,
  'sci-fi': 878,
  'science fiction': 878,
  scifi: 878,
  thriller: 53,
  war: 10752,
  western: 37,
};

export interface CatalogEpisodeItem {
  id: string;
  season: number;
  episode: number;
  episodeNumber: number;
  seasonNumber: number;
  title: string;
  overview: string;
  stillUrl: string;
  thumbnailUrl: string;
  airDate?: string;
  runtime?: number;
  runtimeMins?: number;
  rating?: number;
}

export interface CatalogMediaItem {
  id: string;
  imdb_id?: string;
  tmdb_id?: number;
  anilist_id?: number;
  title: string;
  originalTitle?: string;
  originalLanguage?: string;
  originCountry?: string;
  subtitle?: string;
  overview: string;
  backdropUrl: string;
  posterUrl: string;
  logoUrl?: string;
  rating: number;
  releaseYear: number;
  runtimeMins?: number;
  genres: string[];
  quality: string;
  maxQuality?: string;
  rank?: number;
  mediaType: 'movie' | 'series' | 'tv' | 'anime';
  mediaSubtype?: 'movie' | 'tv' | 'anime' | 'donghua';
  dominantColor?: string;
  canonicalKey?: string;
  externalIds?: Partial<
    Record<
      'tmdb_movie' | 'tmdb_tv' | 'tmdb' | 'imdb' | 'anilist' | 'mal' | 'kitsu' | 'tvmaze' | 'iptv_channel' | 'moviebox' | 'jellyfin' | 'bangumi',
      string
    >
  >;
  mal_id?: number;
  trailerYoutubeId?: string;
  officialWatchLinks?: OfficialWatchLink[];
  nextEpisodeAirDate?: string;
  cast?: string[];
  castProfiles?: Array<{ id?: number; name: string; character?: string; job?: string; profileUrl?: string }>;
  director?: string[];
  matchScore?: number;
  seasonsCount?: number;
  episodes?: CatalogEpisodeItem[];
  imdbRating?: number;
  rtCriticsScore?: number;
  rtAudienceScore?: number;
  releaseDate?: string;
  hasDirectStream?: boolean;
  isUpcoming?: boolean;
  collection?: {
    id: number;
    name: string;
    posterUrl?: string;
    backdropUrl?: string;
  };
}

export interface HomeRailsResponse {
  heroSpotlight: CatalogMediaItem[];
  latestReleases: CatalogMediaItem[];
  highlights?: CatalogMediaItem[];
  trending: CatalogMediaItem[];
  top10: CatalogMediaItem[];
  airingThisWeek?: CatalogMediaItem[];
  thisYear?: CatalogMediaItem[];
  hybridMatches?: CatalogMediaItem[];
  hollywood: CatalogMediaItem[];
  panIndia: CatalogMediaItem[];
  bollywood: CatalogMediaItem[];
  southIndian: CatalogMediaItem[];
  anime: CatalogMediaItem[];
  donghua?: CatalogMediaItem[];
  classics?: CatalogMediaItem[];
  kdrama: CatalogMediaItem[];
  upcoming?: CatalogMediaItem[];
  genres: {
    action: CatalogMediaItem[];
    scifi: CatalogMediaItem[];
    thriller: CatalogMediaItem[];
    horror: CatalogMediaItem[];
    comedy: CatalogMediaItem[];
    drama: CatalogMediaItem[];
    romanceDrama?: CatalogMediaItem[];
  };
}

export interface DiscoverPaginatedResponse {
  page: number;
  limit: number;
  hasMore: boolean;
  total: number;
  items: CatalogMediaItem[];
}

const CINEMETA_CATALOG_BASE = 'https://cinemeta-catalogs.strem.io';
const CINEMETA_V3_BASE = 'https://v3-cinemeta.strem.io';
const ANILIST_GRAPHQL = 'https://graphql.anilist.co';
const ANIZIP_API = 'https://api.ani.zip/mappings';
const OPENSUBTITLES_ADDON = 'https://opensubtitles-v3.strem.io';

// Verified Indian cinema IMDb IDs (Hindi, Telugu, Tamil, Malayalam, Kannada) so Pan-India & South Indian never contain Hollywood films
const VERIFIED_INDIAN_CINEMA_SEEDS: Array<{
  imdbId: string;
  title: string;
  year: number;
  lang: 'hi' | 'te' | 'ta' | 'ml' | 'kn';
  genres: string[];
  rating: number;
}> = [
    { imdbId: 'tt8178634', title: 'RRR', year: 2022, lang: 'te', genres: ['Action', 'Drama'], rating: 7.8 },
    { imdbId: 'tt12735488', title: 'Kalki 2898 AD', year: 2024, lang: 'te', genres: ['Action', 'Sci-Fi', 'Adventure'], rating: 7.1 },
    { imdbId: 'tt15354916', title: 'Jawan', year: 2023, lang: 'hi', genres: ['Action', 'Thriller'], rating: 7.0 },
    { imdbId: 'tt13751694', title: 'Animal', year: 2023, lang: 'hi', genres: ['Action', 'Crime', 'Drama'], rating: 6.2 },
    { imdbId: 'tt10698680', title: 'K.G.F: Chapter 2', year: 2022, lang: 'kn', genres: ['Action', 'Crime', 'Drama'], rating: 8.2 },
    { imdbId: 'tt4849438', title: 'Baahubali 2: The Conclusion', year: 2017, lang: 'te', genres: ['Action', 'Drama'], rating: 8.2 },
    { imdbId: 'tt15327088', title: 'Kantara', year: 2022, lang: 'kn', genres: ['Action', 'Adventure', 'Drama'], rating: 8.2 },
    { imdbId: 'tt1187043', title: '3 Idiots', year: 2009, lang: 'hi', genres: ['Comedy', 'Drama'], rating: 8.4 },
    { imdbId: 'tt5074352', title: 'Dangal', year: 2016, lang: 'hi', genres: ['Action', 'Biography', 'Drama'], rating: 8.3 },
    { imdbId: 'tt15654328', title: 'Leo', year: 2023, lang: 'ta', genres: ['Action', 'Crime', 'Thriller'], rating: 7.2 },
    { imdbId: 'tt13927994', title: 'Salaar: Part 1 - Ceasefire', year: 2023, lang: 'te', genres: ['Action', 'Crime', 'Drama'], rating: 6.5 },
    { imdbId: 'tt9389998', title: 'Pushpa: The Rise - Part 1', year: 2021, lang: 'te', genres: ['Action', 'Crime', 'Drama'], rating: 7.6 },
    { imdbId: 'tt4430212', title: 'Drishyam', year: 2015, lang: 'hi', genres: ['Crime', 'Drama', 'Mystery'], rating: 8.2 },
    { imdbId: 'tt12844910', title: 'Pathaan', year: 2023, lang: 'hi', genres: ['Action', 'Adventure', 'Thriller'], rating: 5.9 },
    { imdbId: 'tt11989890', title: 'Vikram', year: 2022, lang: 'ta', genres: ['Action', 'Crime', 'Thriller'], rating: 8.3 },
    { imdbId: 'tt16539454', title: 'Pushpa 2: The Rule', year: 2024, lang: 'te', genres: ['Action', 'Crime', 'Drama'], rating: 6.8 },
  ];

export class CatalogService {
  public readonly syncManager = new CatalogSyncManager();
  private cache = new Map<string, { timestamp: number; data: any }>();
  private imageHealthCache = new Map<string, { timestamp: number; ok: boolean }>();
  private canonicalStore = new Map<string, CatalogMediaItem>();
  private diskHydrated = false;
  private diskFlushTimer: ReturnType<typeof setTimeout> | null = null;
  private CACHE_TTL_MS = 1000 * 60 * 30;

  invalidateCaches(): void {
    this.cache.clear();
    const synced = this.syncManager.getPoolSnapshot();
    if (synced.length > 0) {
      this.indexItems(synced);
    }
  }

  private hydrateCrosswalkFromDisk(): void {
    if (this.diskHydrated || process.env.VITEST) return;
    this.diskHydrated = true;
    try {
      if (fs.existsSync(CROSSWALK_CACHE_FILE)) {
        const raw = JSON.parse(fs.readFileSync(CROSSWALK_CACHE_FILE, 'utf8'));
        // Purge legacy Array / v1 crosswalk cache automatically
        if (raw && !Array.isArray(raw) && raw.cacheVersion === CROSSWALK_CACHE_VERSION && Array.isArray(raw.items)) {
          for (const item of raw.items) {
            if (item?.id) this.indexItemKeys(item);
          }
        } else {
          try {
            fs.unlinkSync(CROSSWALK_CACHE_FILE);
          } catch {
            // Ignore unlink error
          }
        }
      }
    } catch {
      // Ignore corrupt cache file
    }
  }

  private scheduleDiskPersist(): void {
    if (process.env.VITEST || this.diskFlushTimer) return;
    this.diskFlushTimer = setTimeout(() => {
      this.diskFlushTimer = null;
      try {
        const dir = path.dirname(CROSSWALK_CACHE_FILE);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const unique = new Map<string, CatalogMediaItem>();
        for (const v of this.canonicalStore.values()) {
          if (v?.id) unique.set(v.id, v);
        }
        fs.writeFileSync(
          CROSSWALK_CACHE_FILE,
          JSON.stringify({
            cacheVersion: CROSSWALK_CACHE_VERSION,
            items: Array.from(unique.values()).slice(0, 1000),
          })
        );
      } catch {
        // Non-fatal
      }
    }, 500);
  }

  private indexItemKeys(item: CatalogMediaItem): void {
    if (!item || !item.id) return;
    const normType = item.mediaType === 'series' ? 'tv' : item.mediaType;
    this.canonicalStore.set(item.id, item);
    if (item.canonicalKey) this.canonicalStore.set(item.canonicalKey, item);
    const tmdb =
      normType === 'movie'
        ? item.externalIds?.tmdb_movie || item.externalIds?.tmdb || (item.tmdb_id ? String(item.tmdb_id) : '')
        : item.externalIds?.tmdb_tv || item.externalIds?.tmdb || (item.tmdb_id ? String(item.tmdb_id) : '');
    const cleanTmdb = String(tmdb).replace(/^tmdb_(movie_|tv_)?/i, '');
    if (cleanTmdb && /^\d+$/.test(cleanTmdb)) {
      const ns = normType === 'movie' ? 'tmdb_movie' : 'tmdb_tv';
      this.canonicalStore.set(`${ns}:${cleanTmdb}`, item);
      this.canonicalStore.set(`${normType}:tmdb:${cleanTmdb}`, item);
      if (!this.canonicalStore.has(`tmdb_${cleanTmdb}`)) {
        this.canonicalStore.set(`tmdb_${cleanTmdb}`, item);
      }
    }
    const imdb = item.externalIds?.imdb || item.imdb_id;
    if (imdb) {
      this.canonicalStore.set(`${normType}:imdb:${imdb}`, item);
      this.canonicalStore.set(imdb, item);
    }
    const anilist = (item.externalIds?.anilist || (item.anilist_id ? String(item.anilist_id) : '')).replace(/^anilist_/i, '');
    if (anilist && /^\d+$/.test(anilist)) {
      this.canonicalStore.set(`anilist_${anilist}`, item);
    }
  }

  private indexItems(items: CatalogMediaItem[]): void {
    this.hydrateCrosswalkFromDisk();
    let changed = false;
    for (const item of items) {
      if (item?.id) {
        this.indexItemKeys(item);
        changed = true;
      }
    }
    if (changed) this.scheduleDiskPersist();
  }

  private async fetchJson<T>(url: string, timeoutMs = 6000): Promise<T | null> {
    const cached = this.cache.get(url);
    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL_MS) {
      return cached.data as T;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const resp = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'VelCine/1.0 (Media Catalog Client)',
          'Accept': 'application/json',
        },
      });
      clearTimeout(timer);
      if (!resp.ok) return null;
      const data = await resp.json();
      this.cache.set(url, { timestamp: Date.now(), data });
      return data as T;
    } catch {
      return null;
    }
  }

  private async fetchTmdbJson<T>(
    endpoint: string,
    params: Record<string, string | number> = {},
    timeoutMs = 6000
  ): Promise<T | null> {
    const auth = getTmdbAuthConfig();
    if (!auth) return null;

    const search = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && String(v) !== '') {
        search.set(k, String(v));
      }
    }
    const cacheKey = `tmdb_${endpoint}_${search.toString()}`;
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL_MS) {
      return cached.data as T;
    }

    const data = await tmdbRequestJson<T>(endpoint, params, timeoutMs, 3);
    if (data) {
      this.cache.set(cacheKey, { timestamp: Date.now(), data });
    }
    return data;
  }

  private transformTmdbItem(item: any, fallbackMediaType: 'movie' | 'tv' = 'movie'): CatalogMediaItem | null {
    if (!item || !item.id || !item.poster_path) return null;
    const rawMedia = item.media_type === 'tv' || item.name ? 'tv' : item.media_type === 'movie' || item.title ? 'movie' : fallbackMediaType;
    const tmdbId = Number(item.id);
    const title = String(item.title || item.name || '').trim();
    if (!title) return null;

    const releaseStr = String(item.release_date || item.first_air_date || '2024');
    const yearVal = parseInt(releaseStr.slice(0, 4), 10) || 2024;
    const ratingVal = typeof item.vote_average === 'number' && item.vote_average > 0 ? Number(item.vote_average.toFixed(1)) : 7.6;

    const genres: string[] = Array.isArray(item.genres)
      ? item.genres.map((g: any) => String(g.name || '')).filter(Boolean)
      : Array.isArray(item.genre_ids)
        ? item.genre_ids.map((id: number) => TMDB_GENRE_MAP[id]).filter(Boolean)
        : ['Cinema'];

    const origLang = String(item.original_language || 'en').toLowerCase();
    const isIndianLang = ['hi', 'te', 'ta', 'ml', 'kn'].includes(origLang);
    const originCountries: string[] = Array.isArray(item.origin_country) ? item.origin_country : [];
    const originCountry = originCountries[0] || (isIndianLang ? 'IN' : origLang === 'ko' ? 'KR' : origLang === 'ja' ? 'JP' : 'US');
    const isAnime = origLang === 'ja' && genres.includes('Animation');
    const isDonghua = (origLang === 'zh' || originCountry === 'CN') && genres.includes('Animation');
    const mediaType: CatalogMediaItem['mediaType'] = isAnime || isDonghua ? 'anime' : rawMedia === 'tv' ? 'tv' : 'movie';
    const mediaSubtype: CatalogMediaItem['mediaSubtype'] = isDonghua ? 'donghua' : isAnime ? 'anime' : rawMedia === 'tv' ? 'tv' : 'movie';

    const posterUrl = `https://image.tmdb.org/t/p/w500${item.poster_path}`;
    const backdropUrl = item.backdrop_path
      ? `https://image.tmdb.org/t/p/w1280${item.backdrop_path}`
      : `https://image.tmdb.org/t/p/w1280${item.poster_path}`;

    const imdbId = item.external_ids?.imdb_id ? String(item.external_ids.imdb_id) : undefined;
    const overview = String(item.overview || '').trim() || 'No synopsis available.';
    const tmdbNsKey = mediaType === 'movie' ? 'tmdb_movie' : 'tmdb_tv';

    return {
      id: imdbId || `tmdb_${tmdbId}`,
      imdb_id: imdbId,
      tmdb_id: tmdbId,
      title,
      originalTitle: item.original_title || item.original_name,
      originalLanguage: origLang,
      originCountry: isDonghua ? 'CN' : originCountry,
      subtitle: overview.length > 85 ? overview.slice(0, 82) + '...' : overview,
      overview,
      backdropUrl,
      posterUrl,
      rating: ratingVal,
      releaseYear: yearVal,
      runtimeMins: typeof item.runtime === 'number' && item.runtime > 0 ? item.runtime : rawMedia === 'tv' ? 45 : 130,
      genres: isDonghua ? Array.from(new Set(['Donghua', ...genres])) : genres.length > 0 ? genres : ['Cinema'],
      quality: yearVal >= 2020 ? '4K UHD' : '1080p',
      maxQuality: yearVal >= 2020 ? '4K UHD' : '1080p',
      mediaType,
      mediaSubtype,
      externalIds: {
        tmdb: String(tmdbId),
        [tmdbNsKey]: String(tmdbId),
        ...(imdbId ? { imdb: imdbId } : {}),
      },
      matchScore: Math.min(99, Math.max(82, Math.round(ratingVal * 10 + 4))),
      seasonsCount: typeof item.number_of_seasons === 'number' ? item.number_of_seasons : undefined,
    };
  }

  private async enrichTmdbHeroItem(item: CatalogMediaItem): Promise<CatalogMediaItem> {
    if (!getTmdbAuthConfig() || process.env.VITEST) return item;

    let tmdbId = item.tmdb_id || (item.externalIds?.tmdb ? Number(item.externalIds.tmdb) : undefined);
    if (!tmdbId && item.imdb_id) {
      const found = await this.fetchTmdbJson<any>(`/find/${encodeURIComponent(item.imdb_id)}`, {
        external_source: 'imdb_id',
      });
      const hit = found?.movie_results?.[0] || found?.tv_results?.[0];
      if (hit?.id) tmdbId = Number(hit.id);
    }

    if (!tmdbId) return item;

    const kind = item.mediaType === 'tv' || item.mediaType === 'series' ? 'tv' : 'movie';
    const heroCacheKey = `__hero_meta_${kind}_${tmdbId}__`;
    const cachedHero = this.cache.get(heroCacheKey);
    if (cachedHero && Date.now() - cachedHero.timestamp < 1000 * 60 * 15) {
      return {
        ...item,
        ...cachedHero.data,
        id: cachedHero.data.imdb_id || item.id,
        externalIds: { ...item.externalIds, ...cachedHero.data.externalIds },
      };
    }

    const meta = await this.fetchTmdbJson<any>(`/${kind}/${tmdbId}`, {
      append_to_response: 'images,external_ids,videos',
      include_image_language: 'en,null',
      include_video_language: 'en,hi,te,ta,ml,kn,ja,ko,zh,es,fr,null',
    });
    if (!meta) return item;

    const logos: any[] = meta.images?.logos || [];
    const englishLogo = logos.find((l) => l.iso_639_1 === 'en') || logos[0];
    const logoUrl = englishLogo?.file_path ? `https://image.tmdb.org/t/p/w500${englishLogo.file_path}` : undefined;
    const imdbId = item.imdb_id || (meta.external_ids?.imdb_id ? String(meta.external_ids.imdb_id) : undefined);
    const ytTrailer = pickBestYoutubeTrailerKey(meta.videos?.results);

    const patch = {
      imdb_id: imdbId,
      tmdb_id: tmdbId,
      logoUrl: logoUrl || item.logoUrl,
      trailerYoutubeId: ytTrailer || item.trailerYoutubeId,
      runtimeMins: typeof meta.runtime === 'number' && meta.runtime > 0 ? meta.runtime : item.runtimeMins,
      externalIds: {
        ...item.externalIds,
        tmdb: String(tmdbId),
        ...(imdbId ? { imdb: imdbId } : {}),
      },
    };
    this.cache.set(heroCacheKey, { timestamp: Date.now(), data: patch });

    return {
      ...item,
      ...patch,
      id: imdbId || item.id,
    };
  }

  /**
   * Live HTTP HEAD validation ensuring Metahub / CDN poster URLs actually return HTTP 200 image bytes (not 404).
   */
  async validateArtworkUrl(url?: string | null): Promise<boolean> {
    if (!url || typeof url !== 'string' || url.trim() === '' || url.includes('null') || url.includes('undefined')) {
      return false;
    }
    const clean = url.trim();
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      return false;
    }

    if (process.env.VITEST) {
      return true;
    }

    // Trust non-empty CDN paths returned directly from official TMDB / AniList APIs without flooding 80+ HEAD requests
    if (clean.startsWith('https://image.tmdb.org/t/p/') || clean.startsWith('https://s4.anilist.co/')) {
      return true;
    }

    const cached = this.imageHealthCache.get(clean);
    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL_MS) {
      return cached.ok;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const resp = await fetch(clean, { method: 'HEAD', signal: controller.signal });
      clearTimeout(timer);
      const contentLen = parseInt(resp.headers.get('content-length') || '1000', 10);
      const contentType = resp.headers.get('content-type') || 'image/';
      const ok = resp.ok && contentType.startsWith('image/') && contentLen > 400;
      this.imageHealthCache.set(clean, { timestamp: Date.now(), ok });
      return ok;
    } catch {
      this.imageHealthCache.set(clean, { timestamp: Date.now(), ok: false });
      return false;
    }
  }

  private async filterHealthyArtwork(items: CatalogMediaItem[], requireBackdrop = false): Promise<CatalogMediaItem[]> {
    if (process.env.VITEST) {
      return items.filter((m) => Boolean(m.posterUrl) && (!requireBackdrop || Boolean(m.backdropUrl)));
    }

    const checks = await Promise.all(
      items.map(async (item) => {
        const posterOk = await this.validateArtworkUrl(item.posterUrl);
        if (!posterOk) return null;
        if (requireBackdrop) {
          const backdropOk = await this.validateArtworkUrl(item.backdropUrl);
          if (!backdropOk) return null;
        }
        return item;
      })
    );
    return checks.filter((x): x is CatalogMediaItem => x !== null);
  }

  private async fetchAniListCatalog(
    page = 1,
    perPage = 16,
    sort: 'TRENDING_DESC' | 'POPULARITY_DESC' = 'TRENDING_DESC',
    countryOfOrigin?: 'JP' | 'CN'
  ): Promise<CatalogMediaItem[]> {
    const cacheKey = `anilist_${countryOfOrigin || 'ALL'}_${sort}_${page}_${perPage}`;
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL_MS) {
      return cached.data as CatalogMediaItem[];
    }

    const query = `
      query ($page: Int, $perPage: Int, $sort: [MediaSort], $countryOfOrigin: CountryCode) {
        Page(page: $page, perPage: $perPage) {
          media(sort: $sort, countryOfOrigin: $countryOfOrigin, type: ANIME, isAdult: false) {
            id
            title { english romaji native }
            description(asHtml: false)
            seasonYear
            episodes
            duration
            genres
            averageScore
            countryOfOrigin
            coverImage { extraLarge large color }
            bannerImage
          }
        }
      }
    `;

    try {
      const resp = await fetch(ANILIST_GRAPHQL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query,
          variables: {
            page,
            perPage,
            sort: [sort],
            ...(countryOfOrigin ? { countryOfOrigin } : {}),
          },
        }),
      });
      if (!resp.ok) return [];
      const json = await resp.json();
      const mediaList: any[] = json?.data?.Page?.media || [];
      const items: CatalogMediaItem[] = mediaList
        .filter((m) => m.coverImage?.extraLarge || m.coverImage?.large)
        .map((m) => {
          const origin = m.countryOfOrigin || countryOfOrigin || 'JP';
          const isDonghua = origin === 'CN';
          const title = m.title?.english || m.title?.romaji || (isDonghua ? 'Donghua' : 'Anime Title');
          const cleanOverview = String(m.description || (isDonghua ? 'Donghua series' : 'Anime series')).replace(/<[^>]+>/g, '');
          const rating = m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : 8.2;
          return {
            id: `anilist_${m.id}`,
            anilist_id: Number(m.id),
            title,
            originalTitle: m.title?.romaji || m.title?.native,
            originalLanguage: isDonghua ? 'zh' : 'ja',
            originCountry: origin,
            subtitle: cleanOverview.slice(0, 80) + '...',
            overview: cleanOverview,
            posterUrl: m.coverImage?.extraLarge || m.coverImage?.large,
            backdropUrl: m.bannerImage || m.coverImage?.extraLarge || m.coverImage?.large,
            rating,
            releaseYear: m.seasonYear || 2024,
            runtimeMins: m.duration || 24,
            genres: Array.from(new Set([...(isDonghua ? ['Donghua', 'Anime'] : ['Anime']), ...(Array.isArray(m.genres) ? m.genres : [])])),
            dominantColor: m.coverImage?.color || undefined,
            quality: '1080p',
            maxQuality: '1080p',
            mediaType: 'anime',
            mediaSubtype: isDonghua ? 'donghua' : 'anime',
            externalIds: { anilist: String(m.id) },
            matchScore: Math.min(99, Math.max(85, Math.round(rating * 10 + 4))),
            seasonsCount: 1,
          };
        });
      this.cache.set(cacheKey, { timestamp: Date.now(), data: items });
      return items;
    } catch {
      return [];
    }
  }

  private async fetchIndianCinemaCatalog(filterLangs?: string[]): Promise<CatalogMediaItem[]> {
    const targetSeeds = filterLangs
      ? VERIFIED_INDIAN_CINEMA_SEEDS.filter((s) => filterLangs.includes(s.lang))
      : VERIFIED_INDIAN_CINEMA_SEEDS;

    const hasTmdb = Boolean(getTmdbAuthConfig());

    const results = await Promise.allSettled(
      targetSeeds.map(async (seed): Promise<CatalogMediaItem | null> => {
        if (hasTmdb && !process.env.VITEST) {
          const found = await this.fetchTmdbJson<any>(`/find/${encodeURIComponent(seed.imdbId)}`, {
            external_source: 'imdb_id',
          });
          const hit = found?.movie_results?.[0];
          if (hit) {
            const transformed = this.transformTmdbItem({ ...hit, external_ids: { imdb_id: seed.imdbId } }, 'movie');
            if (transformed) {
              return {
                ...transformed,
                id: `tmdb_${hit.id}`,
                imdb_id: seed.imdbId,
                tmdb_id: Number(hit.id),
                originalLanguage: seed.lang,
                originCountry: 'IN',
                genres: Array.from(new Set([...(transformed.genres || []), ...seed.genres])),
                externalIds: { tmdb: String(hit.id), imdb: seed.imdbId },
              };
            }
          }
          // Fall through to Cinemeta / seed fallback if TMDB /find failed or timed out
        }

        const metaRaw = await this.fetchJson<{ meta: any }>(`${CINEMETA_V3_BASE}/meta/movie/${seed.imdbId}.json`, 4500);
        if (metaRaw?.meta) {
          const item = this.transformCinemetaMeta(metaRaw.meta);
          return {
            ...item,
            originalLanguage: seed.lang,
            originCountry: 'IN',
            genres: Array.from(new Set([...(item.genres || []), ...seed.genres])),
          };
        }

        return null;
      })
    );

    const resolvedItems = results
      .filter((r): r is PromiseFulfilledResult<CatalogMediaItem | null> => r.status === 'fulfilled')
      .map((r) => r.value)
      .filter((x): x is CatalogMediaItem => x !== null);

    return this.filterHealthyArtwork(resolvedItems);
  }

  private transformCinemetaMeta(item: any): CatalogMediaItem {
    const ratingVal = parseFloat(item.imdbRating || '7.5');
    const runtimeStr = item.runtime || '120 min';
    const runtimeMins = parseInt(runtimeStr.replace(/[^0-9]/g, ''), 10) || 120;
    const yearVal = parseInt(item.year || item.releaseInfo || '2024', 10) || 2024;
    const imdbId = item.imdb_id || (String(item.id || '').startsWith('tt') ? String(item.id) : undefined);

    const hasExplicitPoster = Boolean(item.poster && !String(item.poster).includes('null'));
    const hasExplicitBackdrop = Boolean(item.background && !String(item.background).includes('null'));

    const poster = hasExplicitPoster
      ? item.poster
      : imdbId && yearVal <= 2025
        ? `https://images.metahub.space/poster/medium/${imdbId}/img`
        : '';

    const backdrop = hasExplicitBackdrop
      ? item.background
      : poster || (imdbId && yearVal <= 2025 ? `https://images.metahub.space/background/medium/${imdbId}/img` : '');

    const ytTrailer = item.trailerStreams?.[0]?.ytId || item.trailers?.[0]?.source;
    const genres = Array.isArray(item.genres)
      ? item.genres
      : Array.isArray(item.genre)
        ? item.genre
        : ['Cinema'];
    const isAnime = genres.some((g: string) => g.toLowerCase() === 'anime');
    const mediaType: CatalogMediaItem['mediaType'] = isAnime
      ? 'anime'
      : item.type === 'series'
        ? 'tv'
        : 'movie';

    const episodes: CatalogEpisodeItem[] | undefined = Array.isArray(item.videos)
      ? item.videos
        .filter((v: any) => typeof v.season === 'number' && v.season > 0)
        .map((v: any) => {
          const epNum = Number(v.episode ?? v.number ?? 1);
          const seasonNum = Number(v.season);
          const still = v.thumbnail || backdrop || poster;
          return {
            id: v.id || `s${seasonNum}e${epNum}`,
            season: seasonNum,
            episode: epNum,
            seasonNumber: seasonNum,
            episodeNumber: epNum,
            title: v.title || v.name || `Episode ${epNum}`,
            overview: v.overview || 'Episode synopsis unavailable.',
            stillUrl: still,
            thumbnailUrl: still,
            airDate: v.released ? String(v.released).slice(0, 10) : undefined,
            runtime: runtimeMins,
            runtimeMins,
            rating: ratingVal,
          };
        })
      : undefined;

    const maxSeason = episodes && episodes.length > 0 ? Math.max(...episodes.map((e) => e.season)) : undefined;

    const country = String(item.country || '').toUpperCase();
    const origLang = String(item.language || '').toLowerCase();
    const isIndian = country.includes('INDIA') || ['hindi', 'telugu', 'tamil', 'malayalam', 'kannada'].some((l) => origLang.includes(l));

    return {
      id: imdbId || String(item.id),
      imdb_id: imdbId,
      tmdb_id: item.moviedb_id ? Number(item.moviedb_id) : undefined,
      title: item.name,
      originalLanguage: isIndian ? 'hi' : 'en',
      originCountry: isIndian ? 'IN' : 'US',
      subtitle: item.description ? item.description.slice(0, 80) + '...' : undefined,
      overview: item.description || 'No synopsis available.',
      backdropUrl: backdrop,
      posterUrl: poster,
      rating: isNaN(ratingVal) ? 7.8 : ratingVal,
      releaseYear: yearVal,
      runtimeMins,
      genres,
      quality: yearVal >= 2020 ? '4K UHD' : '1080p',
      maxQuality: yearVal >= 2020 ? '4K UHD' : '1080p',
      mediaType,
      externalIds: {
        ...(imdbId ? { imdb: imdbId } : {}),
        ...(item.moviedb_id ? { tmdb: String(item.moviedb_id) } : {}),
      },
      trailerYoutubeId: ytTrailer,
      cast: item.cast || [],
      director: item.director || [],
      matchScore: Math.min(99, Math.max(85, Math.round((isNaN(ratingVal) ? 7.5 : ratingVal) * 10 + 5))),
      seasonsCount: maxSeason,
      episodes,
    };
  }

  private normalizeAndDeduplicate(items: CatalogMediaItem[]): CatalogMediaItem[] {
    const crosswalk = new CrosswalkNormalizer();
    const valid = items.filter((m) => Boolean(m.title));
    const canonicalByRawId = new Map<string, CatalogMediaItem>();

    for (const item of valid) {
      const cleanTmdb = item.tmdb_id
        ? String(item.tmdb_id)
        : item.id.startsWith('tmdb_')
          ? item.id.replace('tmdb_', '')
          : /^\d+$/.test(item.id)
            ? item.id
            : undefined;
      const source = item.anilist_id ? 'anilist' : item.imdb_id ? 'imdb' : 'tmdb';
      const externalId =
        source === 'anilist'
          ? String(item.anilist_id)
          : source === 'imdb'
            ? String(item.imdb_id)
            : String(cleanTmdb || item.id);

      const canonical = crosswalk.ingest({
        source,
        externalId,
        mediaType: item.mediaType === 'series' ? 'tv' : item.mediaType,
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
          ...(cleanTmdb ? { tmdb: cleanTmdb } : {}),
          ...(item.imdb_id ? { imdb: item.imdb_id } : {}),
          ...(item.anilist_id ? { anilist: String(item.anilist_id) } : {}),
        },
      });

      if (!canonicalByRawId.has(canonical.id)) {
        canonicalByRawId.set(canonical.id, {
          ...item,
          id: canonical.id,
          canonicalKey: canonical.canonicalKey,
          externalIds: canonical.externalIds,
          posterUrl: canonical.posterUrl || item.posterUrl,
          backdropUrl: canonical.backdropUrl || item.backdropUrl,
          genres: canonical.genres,
        });
      }
    }

    const resultList = deduplicateDisplayItems(Array.from(canonicalByRawId.values()));
    this.indexItems(resultList);
    return resultList;
  }

  async getHomeRails(): Promise<HomeRailsResponse> {
    if (!process.env.VITEST) {
      const cachedHome = this.cache.get('__home_rails_full__');
      if (cachedHome && Date.now() - cachedHome.timestamp < 1000 * 60 * 5) {
        return cachedHome.data as HomeRailsResponse;
      }

      const syncedPool = await this.syncManager.ensureReadyPool();
      if (syncedPool.length >= 25) {
        const composed = composeUniquePageRails({ pool: syncedPool });
        const heroEnriched = (
          await Promise.allSettled(composed.heroSpotlight.map((h) => this.enrichTmdbHeroItem(h)))
        ).map((r, i) => (r.status === 'fulfilled' ? r.value : composed.heroSpotlight[i]));
        const finalRails: HomeRailsResponse = {
          ...composed,
          heroSpotlight: heroEnriched,
        };
        this.indexItems([
          ...finalRails.heroSpotlight,
          ...finalRails.latestReleases,
          ...(finalRails.highlights || []),
          ...finalRails.trending,
          ...finalRails.top10,
          ...(finalRails.airingThisWeek || []),
          ...(finalRails.thisYear || []),
          ...(finalRails.hybridMatches || []),
          ...finalRails.hollywood,
          ...finalRails.panIndia,
          ...finalRails.anime,
          ...(finalRails.donghua || []),
          ...(finalRails.classics || []),
          ...finalRails.kdrama,
          ...(finalRails.upcoming || []),
          ...finalRails.genres.action,
          ...finalRails.genres.comedy,
          ...finalRails.genres.scifi,
          ...finalRails.genres.thriller,
          ...finalRails.genres.horror,
          ...(finalRails.genres.romanceDrama || finalRails.genres.drama),
        ]);
        this.cache.set('__home_rails_full__', { timestamp: Date.now(), data: finalRails });
        return finalRails;
      }
    }

    // 1. Fetch primary top movies & series safely with allSettled so partial failures NEVER collapse Home
    const [topMoviesSettled, topSeriesSettled] = await Promise.allSettled([
      this.fetchJson<{ metas: any[] }>(`${CINEMETA_CATALOG_BASE}/top/catalog/movie/top.json`),
      this.fetchJson<{ metas: any[] }>(`${CINEMETA_CATALOG_BASE}/top/catalog/series/top.json`),
    ]);
    const topMoviesRaw = topMoviesSettled.status === 'fulfilled' ? topMoviesSettled.value : null;
    const topSeriesRaw = topSeriesSettled.status === 'fulfilled' ? topSeriesSettled.value : null;

    const rawMovies = (topMoviesRaw?.metas || []).map((m) => this.transformCinemetaMeta(m));
    const rawSeries = (topSeriesRaw?.metas || []).map((s) => this.transformCinemetaMeta(s));

    // In live mode (non-VITEST), also pull dedicated genre feeds, AniList anime, & real Indian regional cinema
    let aniListItems: CatalogMediaItem[] = [];
    let indianPool: CatalogMediaItem[] = [];
    let sciFiRaw: CatalogMediaItem[] = [];
    let actionRaw: CatalogMediaItem[] = [];
    let thrillerRaw: CatalogMediaItem[] = [];
    let horrorRaw: CatalogMediaItem[] = [];
    let comedyRaw: CatalogMediaItem[] = [];
    let dramaRaw: CatalogMediaItem[] = [];

    if (!process.env.VITEST) {
      const hasTmdb = Boolean(getTmdbAuthConfig());
      const tmdbPromises = hasTmdb
        ? Promise.allSettled([
          this.fetchTmdbJson<{ results: any[] }>('/trending/movie/week', { language: 'en-US', page: 1 }),
          this.fetchTmdbJson<{ results: any[] }>('/movie/now_playing', { language: 'en-US', region: 'US', page: 1 }),
          this.fetchTmdbJson<{ results: any[] }>('/discover/movie', {
            with_original_language: 'hi|te|ta|ml|kn',
            sort_by: 'popularity.desc',
            'vote_count.gte': 15,
            page: 1,
          }),
          this.fetchTmdbJson<{ results: any[] }>('/discover/movie', { with_genres: '878', sort_by: 'popularity.desc', 'vote_count.gte': 80, page: 1 }),
          this.fetchTmdbJson<{ results: any[] }>('/discover/tv', { with_original_language: 'ko', sort_by: 'popularity.desc', 'vote_count.gte': 15, page: 1 }),
          this.fetchTmdbJson<{ results: any[] }>('/discover/movie', { with_genres: '28', sort_by: 'popularity.desc', 'vote_count.gte': 80, page: 1 }),
          this.fetchTmdbJson<{ results: any[] }>('/discover/movie', { with_genres: '53', sort_by: 'popularity.desc', 'vote_count.gte': 80, page: 1 }),
          this.fetchTmdbJson<{ results: any[] }>('/discover/movie', { with_genres: '27', sort_by: 'popularity.desc', 'vote_count.gte': 80, page: 1 }),
          this.fetchTmdbJson<{ results: any[] }>('/discover/movie', { with_genres: '35', sort_by: 'popularity.desc', 'vote_count.gte': 80, page: 1 }),
          this.fetchTmdbJson<{ results: any[] }>('/discover/movie', { with_genres: '18', sort_by: 'popularity.desc', 'vote_count.gte': 80, page: 1 }),
        ])
        : Promise.resolve(null);

      const settledBatch = await Promise.allSettled([
        this.fetchAniListCatalog(1, 16, 'TRENDING_DESC'),
        this.fetchIndianCinemaCatalog(),
        hasTmdb ? Promise.resolve(null) : this.fetchJson<{ metas: any[] }>(`${CINEMETA_V3_BASE}/catalog/movie/top/genre=Sci-Fi.json`),
        hasTmdb ? Promise.resolve(null) : this.fetchJson<{ metas: any[] }>(`${CINEMETA_V3_BASE}/catalog/movie/top/genre=Action.json`),
        hasTmdb ? Promise.resolve(null) : this.fetchJson<{ metas: any[] }>(`${CINEMETA_V3_BASE}/catalog/movie/top/genre=Thriller.json`),
        hasTmdb ? Promise.resolve(null) : this.fetchJson<{ metas: any[] }>(`${CINEMETA_V3_BASE}/catalog/movie/top/genre=Horror.json`),
        hasTmdb ? Promise.resolve(null) : this.fetchJson<{ metas: any[] }>(`${CINEMETA_V3_BASE}/catalog/movie/top/genre=Comedy.json`),
        hasTmdb ? Promise.resolve(null) : this.fetchJson<{ metas: any[] }>(`${CINEMETA_V3_BASE}/catalog/movie/top/genre=Drama.json`),
        tmdbPromises,
      ]);

      const getVal = <T,>(idx: number, fb: T): T =>
        settledBatch[idx]?.status === 'fulfilled' ? (settledBatch[idx] as PromiseFulfilledResult<T>).value : fb;

      aniListItems = getVal(0, []);
      indianPool = getVal(1, []);
      const sf = getVal<{ metas: any[] } | null>(2, null);
      const act = getVal<{ metas: any[] } | null>(3, null);
      const thr = getVal<{ metas: any[] } | null>(4, null);
      const hor = getVal<{ metas: any[] } | null>(5, null);
      const com = getVal<{ metas: any[] } | null>(6, null);
      const dra = getVal<{ metas: any[] } | null>(7, null);
      const tmdbBundle = getVal<PromiseSettledResult<{ results: any[] } | null>[] | null>(8, null);

      sciFiRaw = (sf?.metas || []).map((m) => this.transformCinemetaMeta(m));
      actionRaw = (act?.metas || []).map((m) => this.transformCinemetaMeta(m));
      thrillerRaw = (thr?.metas || []).map((m) => this.transformCinemetaMeta(m));
      horrorRaw = (hor?.metas || []).map((m) => this.transformCinemetaMeta(m));
      comedyRaw = (com?.metas || []).map((m) => this.transformCinemetaMeta(m));
      dramaRaw = (dra?.metas || []).map((m) => this.transformCinemetaMeta(m));

      if (Array.isArray(tmdbBundle)) {
        const unwrapTmdb = (idx: number) =>
          tmdbBundle[idx]?.status === 'fulfilled' ? (tmdbBundle[idx] as PromiseFulfilledResult<{ results: any[] } | null>).value : null;
        const mapMovies = (res: { results: any[] } | null) =>
          (res?.results || [])
            .map((r) => this.transformTmdbItem(r, 'movie'))
            .filter((x): x is CatalogMediaItem => x !== null);
        const mapTv = (res: { results: any[] } | null) =>
          (res?.results || [])
            .map((r) => this.transformTmdbItem(r, 'tv'))
            .filter((x): x is CatalogMediaItem => x !== null);

        const trendItems = mapMovies(unwrapTmdb(0));
        const nowPlayingItems = mapMovies(unwrapTmdb(1));
        const tmdbIndItems = mapMovies(unwrapTmdb(2));
        const tmdbKdItems = mapTv(unwrapTmdb(4));

        if (trendItems.length > 0 || nowPlayingItems.length > 0) {
          rawMovies.length = 0;
          rawMovies.push(...trendItems, ...nowPlayingItems);
        }
        if (tmdbIndItems.length > 0) {
          indianPool = this.normalizeAndDeduplicate([...tmdbIndItems, ...indianPool]);
        }
        if (tmdbKdItems.length > 0) {
          rawSeries.length = 0;
          rawSeries.push(...tmdbKdItems);
        }
        const sfList = mapMovies(unwrapTmdb(3));
        const actList = mapMovies(unwrapTmdb(5));
        const thrList = mapMovies(unwrapTmdb(6));
        const horList = mapMovies(unwrapTmdb(7));
        const comList = mapMovies(unwrapTmdb(8));
        const draList = mapMovies(unwrapTmdb(9));
        if (sfList.length > 0) sciFiRaw = sfList;
        if (actList.length > 0) actionRaw = actList;
        if (thrList.length > 0) thrillerRaw = thrList;
        if (horList.length > 0) horrorRaw = horList;
        if (comList.length > 0) comedyRaw = comList;
        if (draList.length > 0) dramaRaw = draList;
      }
    }

    const hasTmdbActive = Boolean(getTmdbAuthConfig()) && !process.env.VITEST;
    const maxYearAllowed = process.env.VITEST || hasTmdbActive ? 2027 : 2025;

    // Strict live artwork verification rejecting 404/broken Metahub URLs
    const cleanMoviesPool = await this.filterHealthyArtwork(
      this.normalizeAndDeduplicate(
        rawMovies.filter((m) => m.title && m.posterUrl && !m.posterUrl.includes('null') && m.releaseYear <= maxYearAllowed)
      )
    );
    const cleanSeriesPool = await this.filterHealthyArtwork(
      this.normalizeAndDeduplicate(
        rawSeries.filter((s) => s.title && s.posterUrl && !s.posterUrl.includes('null') && s.releaseYear <= maxYearAllowed)
      )
    );

    const heroVerified = await this.filterHealthyArtwork(
      cleanMoviesPool.filter((m) => (process.env.VITEST ? true : m.releaseYear <= maxYearAllowed)),
      true
    );

    const rawHero = (heroVerified.length > 0 ? heroVerified : cleanMoviesPool).slice(0, 5);
    const heroSpotlight = (await Promise.allSettled(rawHero.map((h) => this.enrichTmdbHeroItem(h))))
      .map((r, i) => (r.status === 'fulfilled' ? r.value : rawHero[i]));
    this.indexItems(heroSpotlight);

    const latestReleases = cleanMoviesPool
      .filter((m) => m.releaseYear >= 2023 && (process.env.VITEST ? true : m.releaseYear <= maxYearAllowed))
      .slice(0, 14);

    const trending = cleanMoviesPool
      .filter((m) => (process.env.VITEST ? true : m.releaseYear <= maxYearAllowed && !m.genres.includes('Documentary')))
      .slice(0, 14);

    const top10Released = cleanMoviesPool.filter((m) =>
      process.env.VITEST ? true : m.releaseYear >= 2022 && m.releaseYear <= maxYearAllowed && !m.genres.includes('Documentary')
    );
    const top10Fallback = cleanMoviesPool.filter((m) => !top10Released.some((r) => r.id === m.id));
    const top10Pool = [...top10Released, ...top10Fallback]
      .slice(0, 10)
      .map((item, idx) => ({ ...item, rank: idx + 1 }));

    const hollywood = cleanMoviesPool
      .filter(
        (m) =>
          m.originCountry !== 'IN' &&
          m.originalLanguage === 'en' &&
          !m.genres.includes('Animation') &&
          !m.genres.includes('Documentary') &&
          Boolean(m.posterUrl && m.backdropUrl) &&
          (process.env.VITEST ? true : m.releaseYear <= maxYearAllowed)
      )
      .slice(0, 14);

    // Strictly Indian-language/origin movies ONLY (ZERO Hollywood films allowed!)
    const indianFromCinemeta = cleanMoviesPool.filter(
      (m) => m.originCountry === 'IN' || ['hi', 'te', 'ta', 'ml', 'kn'].includes(m.originalLanguage || '')
    );
    const panIndia = this.normalizeAndDeduplicate([...indianPool, ...indianFromCinemeta]);
    const bollywood = panIndia.filter((m) => m.originalLanguage === 'hi').slice(0, 12);
    const southIndian = panIndia.filter((m) => ['te', 'ta', 'ml', 'kn'].includes(m.originalLanguage || '')).slice(0, 12);

    // Anime strictly from AniList / mediaType === 'anime' (ZERO Western titles like Steps)
    const anime = this.normalizeAndDeduplicate([
      ...aniListItems,
      ...cleanSeriesPool.filter((s) => s.mediaType === 'anime' || s.genres.some((g) => g.toLowerCase() === 'anime')),
    ]).slice(0, 14);

    // Strictly filter each genre pool so genre criteria are NEVER violated
    const strictGenre = async (pool: CatalogMediaItem[], keywords: string[]): Promise<CatalogMediaItem[]> => {
      const merged = this.normalizeAndDeduplicate([...pool, ...cleanMoviesPool]);
      const matching = merged.filter((m) =>
        m.genres.some((g) => keywords.some((kw) => g.toLowerCase().includes(kw.toLowerCase())))
      );
      return (await this.filterHealthyArtwork(matching)).slice(0, 12);
    };

    const [action, scifi, thriller, horror, comedy, drama] = await Promise.all([
      settledValue(strictGenre(actionRaw, ['action']), []),
      settledValue(strictGenre(sciFiRaw, ['sci-fi', 'science fiction']), []),
      settledValue(strictGenre(thrillerRaw, ['thriller']), []),
      settledValue(strictGenre(horrorRaw, ['horror']), []),
      settledValue(strictGenre(comedyRaw, ['comedy']), []),
      settledValue(strictGenre(dramaRaw, ['drama']), []),
    ]);

    const guaranteedFallback = cleanMoviesPool.slice(0, 14);
    const enrichedHome = {
      heroSpotlight,
      latestReleases: latestReleases.length > 0 ? latestReleases : guaranteedFallback,
      trending: trending.length > 0 ? trending : guaranteedFallback,
      top10: top10Pool.length > 0 ? top10Pool : guaranteedFallback.slice(0, 10).map((m, i) => ({ ...m, rank: i + 1 })),
      hollywood: hollywood.length > 0 ? hollywood : guaranteedFallback,
      panIndia,
      bollywood,
      southIndian,
      anime,
      kdrama: cleanSeriesPool.slice(0, 12),
      genres: {
        action,
        scifi,
        thriller,
        horror,
        comedy,
        drama,
      },
    };
    if (!process.env.VITEST && (enrichedHome.trending.length > 0 || enrichedHome.latestReleases.length > 0)) {
      this.cache.set('__home_rails_full__', { timestamp: Date.now(), data: enrichedHome });
    }
    return enrichedHome;
  }

  /**
   * Real paginated discovery for "See All ->" links and Genre chips
   */
  async discoverPaginated(params: {
    category?: string;
    genre?: string;
    sort?: 'latest' | 'popular' | 'top_rated' | 'classic';
    origin?: 'all' | 'JP' | 'CN';
    page?: number;
    limit?: number;
  }): Promise<DiscoverPaginatedResponse> {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(48, Math.max(1, params.limit || 24));
    const category = (params.category || 'all').toLowerCase();
    const genre = params.genre?.trim();

    if (!process.env.VITEST && this.syncManager.getPoolSnapshot().length >= 60) {
      const mediaType: 'all' | 'movie' | 'tv' | 'anime' | 'donghua' =
        category === 'donghua' || params.origin === 'CN'
          ? 'donghua'
          : category === 'anime'
            ? 'anime'
            : category === 'tv' || category === 'series' || category === 'kdrama'
              ? 'tv'
              : category === 'movies' || category === 'bollywood' || category === 'southindian' || category === 'panindia' || category === 'hollywood' || category === 'latest' || category === 'classics'
                ? 'movie'
                : 'all';
      const industry =
        category === 'bollywood'
          ? 'bollywood'
          : category === 'southindian' || category === 'panindia'
            ? 'southindian'
            : category === 'hollywood'
              ? 'hollywood'
              : category === 'kdrama'
                ? 'kdrama'
                : 'all';
      const sortMode = params.sort || (category === 'latest' ? 'latest' : category === 'classics' ? 'classic' : 'popular');
      const paged = await this.syncManager.getPagedCatalog({
        mediaType,
        genre,
        industry,
        origin: params.origin,
        sort: sortMode,
        page,
        limit,
      });
      if (paged.items.length > 0) {
        return {
          page: paged.page,
          limit: paged.limit,
          hasMore: paged.hasMore,
          total: paged.total,
          items: paged.items,
        };
      }
    }

    let items: CatalogMediaItem[] = [];
    let hasMore = false;

    if (category === 'anime') {
      items = await this.fetchAniListCatalog(page, limit, 'POPULARITY_DESC');
      hasMore = items.length >= limit;
    } else if (!process.env.VITEST && getTmdbAuthConfig()) {
      const tmdbMedia: 'movie' | 'tv' = category === 'tv' || category === 'series' ? 'tv' : 'movie';
      const genreId = genre && genre.toLowerCase() !== 'all' ? TMDB_GENRE_ID_BY_NAME[genre.toLowerCase()] : undefined;

      let endpoint = `/discover/${tmdbMedia}`;
      const queryParams: Record<string, string | number> = {
        page,
        sort_by: 'popularity.desc',
        'vote_count.gte': 25,
      };

      if (category === 'trending' || category === 'top10') {
        endpoint = `/trending/${tmdbMedia}/week`;
      } else if (category === 'latest') {
        endpoint = '/movie/now_playing';
        queryParams.region = 'US';
      } else if (category === 'panindia') {
        queryParams.with_original_language = 'hi|te|ta|ml|kn';
      } else if (category === 'bollywood') {
        queryParams.with_original_language = 'hi';
      } else if (category === 'southindian') {
        queryParams.with_original_language = 'te|ta|ml|kn';
      } else if (category === 'hollywood') {
        queryParams.with_original_language = 'en';
        queryParams.without_genres = '16,99';
      } else if (category === 'kdrama') {
        queryParams.with_original_language = 'ko';
      }

      if (genreId) {
        queryParams.with_genres = String(genreId);
      }

      const raw = await this.fetchTmdbJson<{ results: any[]; total_pages?: number }>(endpoint, queryParams);
      if (Array.isArray(raw?.results) && raw.results.length > 0) {
        const mapped = raw.results
          .map((r) => this.transformTmdbItem(r, tmdbMedia))
          .filter((x): x is CatalogMediaItem => x !== null);
        items = await this.filterHealthyArtwork(this.normalizeAndDeduplicate(mapped));
        hasMore = page < (raw.total_pages || 1);
      }
    }

    if (items.length === 0 && (category === 'panindia' || category === 'bollywood' || category === 'southindian')) {
      const langs =
        category === 'bollywood'
          ? ['hi']
          : category === 'southindian'
            ? ['te', 'ta', 'ml', 'kn']
            : undefined;
      const allIndian = await this.fetchIndianCinemaCatalog(langs);
      const start = (page - 1) * limit;
      items = allIndian.slice(start, start + limit);
      hasMore = start + limit < allIndian.length;
    } else if (items.length === 0 && category !== 'anime') {
      const mediaType = category === 'tv' || category === 'series' ? 'series' : 'movie';
      const skip = (page - 1) * limit;
      const baseUrl =
        genre && genre.toLowerCase() !== 'all'
          ? `${CINEMETA_V3_BASE}/catalog/${mediaType}/top/genre=${encodeURIComponent(genre)}&skip=${skip}.json`
          : `${CINEMETA_V3_BASE}/catalog/${mediaType}/top/skip=${skip}.json`;

      const raw = await this.fetchJson<{ metas: any[] }>(baseUrl);
      const mapped = (raw?.metas || []).map((m) => this.transformCinemetaMeta(m));
      const deduped = this.normalizeAndDeduplicate(
        mapped.filter((m) => m.title && m.posterUrl && !m.posterUrl.includes('null') && (process.env.VITEST ? true : m.releaseYear <= 2025))
      );
      items = await this.filterHealthyArtwork(deduped);
      hasMore = (raw?.metas || []).length >= 20;
    }

    return {
      page,
      limit,
      hasMore,
      total: items.length,
      items: items.slice(0, limit),
    };
  }

  /**
   * Real Episode Metadata & Thumbnail Pipeline (/api/catalog/:mediaType/:id/episodes)
   */
  async getEpisodes(
    mediaType: 'movie' | 'tv' | 'series' | 'anime',
    id: string,
    season = 1
  ): Promise<{
    episodes: CatalogEpisodeItem[];
    seasons: number[];
    mappings?: { tmdbId?: string; imdbId?: string; anilistId?: string };
  }> {
    if (mediaType === 'anime' || id.startsWith('anilist_')) {
      const anilistId = id.replace('anilist_', '');
      const aniZip = await this.fetchJson<any>(`${ANIZIP_API}?anilist_id=${encodeURIComponent(anilistId)}`, 6000);
      const mappings = aniZip?.mappings
        ? {
          tmdbId: aniZip.mappings.themoviedb_id ? String(aniZip.mappings.themoviedb_id) : undefined,
          imdbId: aniZip.mappings.imdb_id ? String(aniZip.mappings.imdb_id) : undefined,
          anilistId,
        }
        : { anilistId };

      if (aniZip?.episodes && typeof aniZip.episodes === 'object') {
        const dedupedEps = new Map<number, CatalogEpisodeItem>();
        for (const [k, ep] of Object.entries<any>(aniZip.episodes)) {
          if (!/^\d+$/.test(k)) continue;
          // Prefer ani.zip's absolute key `k` or `absoluteEpisodeNumber` so multi-arc series (One Piece 1100+) never collide on per-arc episode numbers
          const epNum = Number(ep?.absoluteEpisodeNumber || k || ep?.episodeNumber || ep?.episode);
          if (!Number.isFinite(epNum) || epNum <= 0 || dedupedEps.has(epNum)) continue;
          const still = ep?.image || aniZip.images?.find((i: any) => i.coverType === 'Fanart')?.url || '';
          dedupedEps.set(epNum, {
            id: `${anilistId}_ep_${epNum}`,
            season: 1,
            episode: epNum,
            seasonNumber: 1,
            episodeNumber: epNum,
            title: ep?.title?.en || ep?.title?.['x-jat'] || `Episode ${epNum}`,
            overview: ep?.summary || ep?.overview || 'Episode synopsis unavailable.',
            stillUrl: still,
            thumbnailUrl: still,
            airDate: ep?.airdate || undefined,
            runtime: ep?.length || 24,
            runtimeMins: ep?.length || 24,
            rating: ep?.rating ? Number(ep.rating) : undefined,
          });
        }
        const parsedEpisodes = Array.from(dedupedEps.values()).sort(
          (a, b) => a.episodeNumber - b.episodeNumber
        );

        if (parsedEpisodes.length > 0) {
          return { episodes: parsedEpisodes, seasons: [1], mappings };
        }
      }

      // Fallback to AniList GraphQL streamingEpisodes + episodes count / nextAiringEpisode
      const query = `
        query ($id: Int) {
          Media(id: $id, type: ANIME) {
            episodes
            duration
            bannerImage
            coverImage { extraLarge }
            nextAiringEpisode { episode }
            streamingEpisodes { title thumbnail }
          }
        }
      `;
      try {
        const resp = await fetch(ANILIST_GRAPHQL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query, variables: { id: Number(anilistId) } }),
        });
        if (resp.ok) {
          const json = await resp.json();
          const media = json?.data?.Media;
          if (media) {
            const fallbackThumb = media.bannerImage || media.coverImage?.extraLarge || '';
            const streamEps: any[] = Array.isArray(media.streamingEpisodes) ? media.streamingEpisodes : [];
            const airedCount =
              typeof media.episodes === 'number' && media.episodes > 0
                ? media.episodes
                : typeof media.nextAiringEpisode?.episode === 'number' && media.nextAiringEpisode.episode > 1
                  ? media.nextAiringEpisode.episode - 1
                  : streamEps.length;
            const totalCount = Math.max(airedCount || 0, streamEps.length);
            if (totalCount > 0) {
              const streamByEp = new Map<number, any>();
              streamEps.forEach((s, idx) => {
                const m = String(s?.title || '').match(/(?:Episode|Ep\.?)\s*(\d+)/i);
                const epNum = m ? Number(m[1]) : idx + 1;
                if (!streamByEp.has(epNum)) streamByEp.set(epNum, s);
              });
              const outEps: CatalogEpisodeItem[] = Array.from({ length: Math.min(totalCount, 2000) }, (_, i) => {
                const epNum = i + 1;
                const matched = streamByEp.get(epNum);
                return {
                  id: `${anilistId}_ep_${epNum}`,
                  season: 1,
                  episode: epNum,
                  seasonNumber: 1,
                  episodeNumber: epNum,
                  title: matched?.title || `Episode ${epNum}`,
                  overview: 'Episode ready to stream.',
                  stillUrl: matched?.thumbnail || fallbackThumb,
                  thumbnailUrl: matched?.thumbnail || fallbackThumb,
                  runtime: media.duration || 24,
                  runtimeMins: media.duration || 24,
                };
              });
              return {
                seasons: [1],
                mappings,
                episodes: outEps,
              };
            }
          }
        }
      } catch {
        // Ignore and return empty gracefully
      }
    }

    // TV Series via TMDB (if key configured, resolving IMDb -> TMDB ID when needed) and Cinemeta v3 fallback
    let resolvedTmdbId = id.startsWith('tmdb_') ? id.replace('tmdb_', '') : /^\d+$/.test(id) ? id : undefined;
    if (!resolvedTmdbId && getTmdbAuthConfig() && id.startsWith('tt')) {
      const found = await this.fetchTmdbJson<any>(`/find/${encodeURIComponent(id)}`, {
        external_source: 'imdb_id',
      });
      const tvHit = found?.tv_results?.[0];
      if (tvHit?.id) resolvedTmdbId = String(tvHit.id);
    }

    if (getTmdbAuthConfig() && resolvedTmdbId) {
      const [tmdbTv, tmdbSeason] = await Promise.all([
        this.fetchTmdbJson<any>(`/tv/${resolvedTmdbId}`, { append_to_response: 'external_ids' }),
        this.fetchTmdbJson<any>(`/tv/${resolvedTmdbId}/season/${season}`),
      ]);
      if (Array.isArray(tmdbSeason?.episodes)) {
        const seasonsList: number[] = Array.isArray(tmdbTv?.seasons)
          ? tmdbTv.seasons.filter((s: any) => s.season_number > 0).map((s: any) => Number(s.season_number))
          : [season];
        return {
          seasons: seasonsList.length > 0 ? seasonsList : [season],
          mappings: {
            tmdbId: resolvedTmdbId,
            imdbId: tmdbTv?.external_ids?.imdb_id || (id.startsWith('tt') ? id : undefined),
          },
          episodes: tmdbSeason.episodes.map((ep: any) => {
            const still = ep.still_path ? `https://image.tmdb.org/t/p/w500${ep.still_path}` : '';
            return {
              id: `tmdb_${resolvedTmdbId}_s${season}e${ep.episode_number}`,
              season,
              episode: Number(ep.episode_number),
              seasonNumber: season,
              episodeNumber: Number(ep.episode_number),
              title: ep.name || `Episode ${ep.episode_number}`,
              overview: ep.overview || 'Episode synopsis unavailable.',
              stillUrl: still,
              thumbnailUrl: still,
              airDate: ep.air_date,
              runtime: ep.runtime || 45,
              runtimeMins: ep.runtime || 45,
              rating: ep.vote_average,
            };
          }),
        };
      }
    }

    const cinemetaRaw = await this.fetchJson<{ meta: any }>(`${CINEMETA_V3_BASE}/meta/series/${encodeURIComponent(id)}.json`);
    if (cinemetaRaw?.meta) {
      const transformed = this.transformCinemetaMeta(cinemetaRaw.meta);
      const allEps = transformed.episodes || [];
      const seasonSet = Array.from(new Set(allEps.map((e) => e.seasonNumber))).sort((a, b) => a - b);
      return {
        episodes: season ? allEps.filter((e) => e.seasonNumber === season) : allEps,
        seasons: seasonSet.length > 0 ? seasonSet : [1],
        mappings: {
          imdbId: transformed.imdb_id,
          tmdbId: transformed.tmdb_id ? String(transformed.tmdb_id) : undefined,
        },
      };
    }

    return { episodes: [], seasons: [1] };
  }

  /**
   * Free fallback subtitles via Stremio OpenSubtitles v3 addon when upstream engine returns 0 subtitles
   */
  async getFallbackSubtitles(
    mediaType: 'movie' | 'tv' | 'series' | 'anime',
    imdbId: string,
    season = 1,
    episode = 1
  ): Promise<Array<{ id: string; language: string; label: string; url: string; format: 'vtt' }>> {
    if (!imdbId || !imdbId.startsWith('tt')) return [];
    const stremioType = mediaType === 'movie' ? 'movie' : 'series';
    const resource = stremioType === 'movie' ? imdbId : `${imdbId}:${season}:${episode}`;
    const raw = await this.fetchJson<{ subtitles: any[] }>(
      `${OPENSUBTITLES_ADDON}/subtitles/${stremioType}/${encodeURIComponent(resource)}.json`,
      5000
    );
    if (!Array.isArray(raw?.subtitles)) return [];

    return raw.subtitles
      .filter((s) => typeof s.url === 'string' && s.url.startsWith('http'))
      .slice(0, 12)
      .map((s, idx) => ({
        id: s.id || `os_${idx}`,
        language: s.lang || 'eng',
        label: `${String(s.lang || 'English').toUpperCase()} (OpenSubtitles)`,
        url: `/api/proxy/subtitle?url=${encodeURIComponent(s.url)}`,
        format: 'vtt' as const,
      }));
  }

  async getCatalogItemById(rawId: string, typeHint?: 'movie' | 'series' | 'tv' | 'anime'): Promise<CatalogMediaItem | null> {
    this.hydrateCrosswalkFromDisk();
    const cleanSlugId = decodeURIComponent(String(rawId || '')).trim();
    if (!cleanSlugId) return null;

    const normHint = typeHint === 'series' ? 'tv' : typeHint;
    const cleanNum = cleanSlugId.replace(/^tmdb_(movie_|tv_)?/i, '');
    const syncedPool = this.syncManager.getPoolSnapshot();
    if (syncedPool.length > 0) {
      const poolHit = syncedPool.find((p) => {
        const pNorm = p.mediaType === 'series' ? 'tv' : p.mediaType;
        if (normHint && pNorm !== normHint) {
          // Only match non-matching type on exact UUID or imdb/anilist ID
          return p.id === cleanSlugId || p.externalIds?.imdb === cleanSlugId || `anilist_${p.externalIds?.anilist}` === cleanSlugId;
        }
        const pTmdb = p.mediaType === 'movie' ? p.externalIds?.tmdb_movie || p.externalIds?.tmdb : p.externalIds?.tmdb_tv || p.externalIds?.tmdb;
        return (
          p.id === cleanSlugId ||
          `tmdb_${pTmdb}` === cleanSlugId ||
          pTmdb === cleanNum ||
          p.externalIds?.imdb === cleanSlugId ||
          `anilist_${p.externalIds?.anilist}` === cleanSlugId
        );
      });
      if (poolHit) {
        this.indexItems([poolHit]);
        return this.enrichResolvedItem(poolHit, typeHint);
      }
    }

    // Lookup namespaced keys FIRST before falling back to bare tmdb_<id>
    const directHit =
      (normHint && /^\d+$/.test(cleanNum)
        ? this.canonicalStore.get(`${normHint === 'movie' ? 'tmdb_movie' : 'tmdb_tv'}:${cleanNum}`) ||
        this.canonicalStore.get(`${normHint}:tmdb:${cleanNum}`)
        : undefined) ||
      (normHint && cleanSlugId.startsWith('tt') ? this.canonicalStore.get(`${normHint}:imdb:${cleanSlugId}`) : undefined) ||
      this.canonicalStore.get(cleanSlugId);

    if (directHit) {
      const hitNorm = directHit.mediaType === 'series' ? 'tv' : directHit.mediaType;
      if (!normHint || hitNorm === normHint || cleanSlugId === directHit.id) {
        return this.enrichResolvedItem(directHit, typeHint);
      }
    }

    // If looking up a UUID that hasn't been indexed in this runtime yet, warm primary hubs once
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanSlugId);
    if (isUuid && !process.env.VITEST) {
      await Promise.allSettled([this.getHomeRails(), this.getMoviesHub(), this.getTvHub(), this.getAnimeHub()]);
      const warmed = this.canonicalStore.get(cleanSlugId);
      if (warmed) return this.enrichResolvedItem(warmed, typeHint);
    }

    // Fallback to normal getDetails for tmdb_ / tt / anilist_ / numeric IDs
    const normType = typeHint === 'series' ? 'tv' : typeHint || 'movie';
    return this.getDetails(normType, cleanSlugId);
  }

  private async enrichResolvedItem(
    base: CatalogMediaItem,
    typeHint?: 'movie' | 'series' | 'tv' | 'anime'
  ): Promise<CatalogMediaItem> {
    const resolvedType = typeHint === 'series' ? 'tv' : typeHint || (base.mediaType === 'series' ? 'tv' : base.mediaType);
    const extId =
      resolvedType === 'anime' && (base.externalIds?.anilist || base.anilist_id)
        ? `anilist_${base.externalIds?.anilist || base.anilist_id}`
        : base.externalIds?.tmdb || base.tmdb_id
          ? `tmdb_${String(base.externalIds?.tmdb || base.tmdb_id).replace(/^tmdb_/, '')}`
          : base.externalIds?.imdb || base.imdb_id;

    if (
      extId &&
      (extId !== base.id || !base.castProfiles?.length || !base.trailerYoutubeId || !base.officialWatchLinks?.length)
    ) {
      const full = await this.getDetails(resolvedType, extId).catch(() => null);
      if (full) {
        const merged: CatalogMediaItem = {
          ...full,
          id: base.id,
          canonicalKey: base.canonicalKey || full.canonicalKey,
          externalIds: {
            ...(full.externalIds || {}),
            ...(base.externalIds || {}),
          },
        };
        this.indexItems([merged]);
        return merged;
      }
    }

    // Auto-resolve missing TMDB/AniList external IDs via title + year
    if ((resolvedType === 'movie' || resolvedType === 'tv') && !base.externalIds?.tmdb) {
      const resIds = await this.resolveCanonicalExternalId({
        mediaType: resolvedType,
        title: base.title,
        year: base.releaseYear,
        imdbId: base.externalIds?.imdb || base.imdb_id,
      });
      if (resIds.tmdbId) {
        const patched: CatalogMediaItem = {
          ...base,
          tmdb_id: Number(resIds.tmdbId),
          externalIds: { ...(base.externalIds || {}), tmdb: resIds.tmdbId },
        };
        this.indexItems([patched]);
        return patched;
      }
    }
    if (resolvedType === 'anime' && !base.externalIds?.anilist) {
      const resIds = await this.resolveCanonicalExternalId({
        mediaType: 'anime',
        title: base.title,
        year: base.releaseYear,
      });
      if (resIds.anilistId) {
        const patched: CatalogMediaItem = {
          ...base,
          anilist_id: Number(resIds.anilistId),
          externalIds: { ...(base.externalIds || {}), anilist: resIds.anilistId },
        };
        this.indexItems([patched]);
        return patched;
      }
    }
    return base;
  }

  async getDetails(type: 'movie' | 'series' | 'tv' | 'anime', id: string): Promise<CatalogMediaItem | null> {
    this.hydrateCrosswalkFromDisk();
    const cachedHit = this.canonicalStore.get(id);
    if (
      cachedHit &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id) &&
      cachedHit.castProfiles?.length &&
      cachedHit.trailerYoutubeId
    ) {
      return cachedHit;
    }

    const detailCacheKey = `__details__${type}::${id}`;
    const cachedDetail = this.cache.get(detailCacheKey);
    if (cachedDetail && Date.now() - cachedDetail.timestamp < 1000 * 60 * 15) {
      return cachedDetail.data;
    }

    if (type === 'anime' || id.startsWith('anilist_')) {
      const anilistId = id.replace(/^anilist_/i, '');
      const aniClient = new AniListSourceClient();
      const jikanClient = new JikanSourceClient();
      let found = this.canonicalStore.get(`anilist_${anilistId}`) || cachedHit;

      const needsAniEnrich =
        (!found || !found.trailerYoutubeId || !found.officialWatchLinks?.length || !found.castProfiles?.length) &&
        /^\d+$/.test(anilistId);

      // Run AniList detail fetch and Episode bundle fetch in parallel so One Piece (1100+ eps) doesn't stall sequentially
      const [aniNode, epBundle] = await Promise.all([
        needsAniEnrich ? aniClient.fetchById(Number(anilistId)).catch(() => null) : Promise.resolve(null),
        this.getEpisodes('anime', id, 1).catch(() => ({ episodes: [], seasons: [1], mappings: undefined })),
      ]);

      if (aniNode) {
        found = {
          ...(found || {}),
          id: `anilist_${aniNode.anilistId}`,
          anilist_id: aniNode.anilistId,
          ...(aniNode.malId ? { mal_id: aniNode.malId } : {}),
          title: aniNode.title,
          originalTitle: aniNode.originalTitle,
          originalLanguage: aniNode.originalLanguage,
          originCountry: aniNode.originCountry,
          overview: aniNode.overview,
          posterUrl: aniNode.posterUrl,
          backdropUrl: aniNode.backdropUrl,
          rating: aniNode.rating,
          releaseYear: aniNode.releaseYear,
          runtimeMins: aniNode.runtimeMins,
          genres: aniNode.genres,
          quality: '1080p',
          maxQuality: '1080p',
          mediaType: 'anime',
          mediaSubtype: aniNode.mediaSubtype,
          dominantColor: aniNode.dominantColor || found?.dominantColor,
          trailerYoutubeId: aniNode.trailerYoutubeId || found?.trailerYoutubeId,
          officialWatchLinks:
            aniNode.officialWatchLinks.length > 0
              ? aniNode.officialWatchLinks
              : found?.officialWatchLinks,
          nextEpisodeAirDate: aniNode.nextEpisodeAirDate || found?.nextEpisodeAirDate,
          castProfiles: aniNode.castProfiles?.length ? aniNode.castProfiles : found?.castProfiles,
          externalIds: {
            ...(found?.externalIds || {}),
            anilist: String(aniNode.anilistId),
            ...(aniNode.malId ? { mal: String(aniNode.malId) } : {}),
          },
        };
      }
      if (!found) {
        const items = await this.fetchAniListCatalog(1, 20, 'TRENDING_DESC');
        found = items.find((i) => String(i.anilist_id) === anilistId);
      }
      if (found && jikanClient.isEnabled() && (!found.trailerYoutubeId || !found.overview || found.overview.length < 30)) {
        const malNum = found.mal_id || (found.externalIds?.mal ? Number(found.externalIds.mal) : undefined);
        const jikanExtra = malNum
          ? await jikanClient.fetchByMalId(malNum).catch(() => null)
          : await jikanClient.searchForMalEnrichment(found.title).catch(() => null);
        if (jikanExtra) {
          found = {
            ...found,
            mal_id: found.mal_id || jikanExtra.malId,
            overview:
              found.overview && found.overview !== 'Animated series.' && found.overview.length > 30
                ? found.overview
                : jikanExtra.synopsis || found.overview,
            trailerYoutubeId: found.trailerYoutubeId || jikanExtra.trailerYoutubeId,
            officialWatchLinks: [
              ...(found.officialWatchLinks || []),
              ...(jikanExtra.url
                ? [{ provider: 'MyAnimeList', url: jikanExtra.url, type: 'info' as const }]
                : []),
            ],
            externalIds: {
              ...found.externalIds,
              mal: String(found.mal_id || jikanExtra.malId),
            },
          };
        }
      }
      if (found) {
        const tmdbTv = epBundle.mappings?.tmdbId;
        const enrichedAnime: CatalogMediaItem = {
          ...found,
          imdb_id: epBundle.mappings?.imdbId || found.imdb_id,
          tmdb_id: tmdbTv ? Number(tmdbTv) : found.tmdb_id,
          externalIds: {
            ...found.externalIds,
            anilist: anilistId,
            ...(epBundle.mappings?.imdbId ? { imdb: epBundle.mappings.imdbId } : {}),
            ...(tmdbTv ? { tmdb: tmdbTv, tmdb_tv: tmdbTv } : {}),
          },
          episodes: epBundle.episodes,
        };
        this.cache.set(detailCacheKey, { timestamp: Date.now(), data: enrichedAnime });
        this.indexItems([enrichedAnime]);
        return enrichedAnime;
      }
    }

    let cinemetaItem: CatalogMediaItem | null = null;
    if (getTmdbAuthConfig() && (id.startsWith('tmdb_') || /^\d+$/.test(id))) {
      const tmdbId = id.replace(/^tmdb_(movie_|tv_)?/i, '');
      const kind = type === 'series' || type === 'tv' ? 'tv' : 'movie';
      const rawTmdb = await this.fetchTmdbJson<any>(`/${kind}/${tmdbId}`, {
        append_to_response:
          kind === 'tv'
            ? 'credits,aggregate_credits,images,videos,external_ids,watch/providers'
            : 'credits,images,videos,external_ids,watch/providers',
        include_image_language: 'en,null',
        include_video_language: 'en,hi,te,ta,ml,kn,ja,ko,zh,es,fr,null',
      });
      const transformed = this.transformTmdbItem(rawTmdb, kind);
      if (transformed) {
        const logos: any[] = rawTmdb.images?.logos || [];
        const englishLogo = logos.find((l) => l.iso_639_1 === 'en') || logos[0];
        const ytTrailer = pickBestYoutubeTrailerKey(rawTmdb.videos?.results);
        const officialWatchLinks = extractTmdbWatchProvidersIN(rawTmdb['watch/providers']);
        const aggCast = Array.isArray(rawTmdb.aggregate_credits?.cast) ? rawTmdb.aggregate_credits.cast : [];
        const stdCast = Array.isArray(rawTmdb.credits?.cast) ? rawTmdb.credits.cast : [];
        const castArr = (aggCast.length > 0 ? aggCast : stdCast).slice(0, 14);
        const crewRaw = [
          ...(Array.isArray(rawTmdb.credits?.crew) ? rawTmdb.credits.crew : []),
          ...(Array.isArray(rawTmdb.aggregate_credits?.crew) ? rawTmdb.aggregate_credits.crew : []),
        ];
        const directorCrew = crewRaw.filter(
          (c: any) =>
            c.job === 'Director' ||
            (Array.isArray(c.jobs) && c.jobs.some((j: any) => j.job === 'Director'))
        );
        const creatorCrew = Array.isArray(rawTmdb.created_by) ? rawTmdb.created_by : [];
        const rawDirectors = [
          ...creatorCrew.slice(0, 2).map((c: any) => ({
            id: c.id ? Number(c.id) : undefined,
            name: String(c.name),
            job: 'Creator',
            profileUrl: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : undefined,
          })),
          ...directorCrew.slice(0, 2).map((c: any) => ({
            id: c.id ? Number(c.id) : undefined,
            name: String(c.name),
            job: 'Director',
            profileUrl: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : undefined,
          })),
        ];
        const rawCast = castArr.map((c: any) => ({
          id: c.id ? Number(c.id) : undefined,
          name: String(c.name),
          character: c.character
            ? String(c.character)
            : Array.isArray(c.roles) && c.roles[0]?.character
              ? String(c.roles[0].character)
              : undefined,
          profileUrl: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : undefined,
        }));
        const castProfiles = await enrichAndSortCastProfiles(rawDirectors, rawCast);
        const collection = rawTmdb.belongs_to_collection?.id
          ? {
            id: Number(rawTmdb.belongs_to_collection.id),
            name: String(rawTmdb.belongs_to_collection.name),
            posterUrl: rawTmdb.belongs_to_collection.poster_path
              ? `https://image.tmdb.org/t/p/w500${rawTmdb.belongs_to_collection.poster_path}`
              : undefined,
            backdropUrl: rawTmdb.belongs_to_collection.backdrop_path
              ? `https://image.tmdb.org/t/p/w1280${rawTmdb.belongs_to_collection.backdrop_path}`
              : undefined,
          }
          : undefined;
        const epBundle = kind === 'tv' ? await this.getEpisodes('tv', tmdbId, 1) : undefined;
        const enrichedDetail: CatalogMediaItem = {
          ...transformed,
          logoUrl: englishLogo?.file_path ? `https://image.tmdb.org/t/p/w500${englishLogo.file_path}` : undefined,
          trailerYoutubeId: ytTrailer,
          officialWatchLinks,
          nextEpisodeAirDate: rawTmdb.next_episode_to_air?.air_date || undefined,
          cast: castArr.map((c: any) => String(c.name)),
          castProfiles,
          director: directorCrew.map((c: any) => String(c.name)),
          episodes: epBundle?.episodes,
          seasonsCount: epBundle?.seasons?.length || transformed.seasonsCount,
          collection,
        };
        this.indexItems([enrichedDetail]);
        return enrichedDetail;
      }
    }

    if (getTmdbAuthConfig() && id.startsWith('tt')) {
      const kind = type === 'series' || type === 'tv' ? 'tv' : 'movie';
      const found = await this.fetchTmdbJson<any>(`/find/${encodeURIComponent(id)}`, { external_source: 'imdb_id' });
      const hit = kind === 'tv' ? found?.tv_results?.[0] : found?.movie_results?.[0] || found?.tv_results?.[0];
      if (hit?.id) {
        return this.getDetails(type, `tmdb_${hit.id}`);
      }
    }

    const cinemetaType = type === 'movie' ? 'movie' : 'series';
    const raw = await this.fetchJson<{ meta: any }>(`${CINEMETA_V3_BASE}/meta/${cinemetaType}/${id}.json`);
    if (!raw?.meta) return cinemetaItem;
    const baseItem = this.transformCinemetaMeta(raw.meta);
    return getTmdbAuthConfig() ? this.enrichTmdbHeroItem(baseItem) : baseItem;
  }

  /**
   * Dedicated Movies-ONLY Hub (/api/catalog/movies) with Movies Hero Spotlight
   */
  async getMoviesHub(): Promise<{
    heroSpotlight: CatalogMediaItem[];
    nowPlaying: CatalogMediaItem[];
    popular: CatalogMediaItem[];
    topRated: CatalogMediaItem[];
    bollywood: CatalogMediaItem[];
    southIndian: CatalogMediaItem[];
    hollywood: CatalogMediaItem[];
  }> {
    if (!process.env.VITEST) {
      const cached = this.cache.get('__movies_hub__');
      if (cached && Date.now() - cached.timestamp < 1000 * 60 * 5) {
        return cached.data;
      }
      const pool = await this.syncManager.ensureReadyPool();
      if (pool.length >= 25) {
        const composed = composeUniqueMoviesHub(pool);
        const heroSpotlight = (
          await Promise.allSettled(composed.heroSpotlight.map((h) => this.enrichTmdbHeroItem(h)))
        ).map((r, i) => (r.status === 'fulfilled' ? r.value : composed.heroSpotlight[i]));
        const out = { ...composed, heroSpotlight };
        this.indexItems([
          ...out.heroSpotlight,
          ...out.nowPlaying,
          ...out.popular,
          ...out.topRated,
          ...out.bollywood,
          ...out.southIndian,
          ...out.hollywood,
        ]);
        this.cache.set('__movies_hub__', { timestamp: Date.now(), data: out });
        return out;
      }
    }
    if (getTmdbAuthConfig() && !process.env.VITEST) {
      const settled = await Promise.allSettled([
        this.fetchTmdbJson<{ results: any[] }>('/trending/movie/week', { language: 'en-US', page: 1 }),
        this.fetchTmdbJson<{ results: any[] }>('/movie/now_playing', { language: 'en-US', region: 'US', page: 1 }),
        this.fetchTmdbJson<{ results: any[] }>('/movie/popular', { language: 'en-US', page: 1 }),
        this.fetchTmdbJson<{ results: any[] }>('/movie/top_rated', { language: 'en-US', page: 1 }),
        this.fetchTmdbJson<{ results: any[] }>('/discover/movie', { with_original_language: 'hi', sort_by: 'popularity.desc', 'vote_count.gte': 15 }),
        this.fetchTmdbJson<{ results: any[] }>('/discover/movie', { with_original_language: 'te|ta|ml|kn', sort_by: 'popularity.desc', 'vote_count.gte': 10 }),
        this.fetchTmdbJson<{ results: any[] }>('/discover/movie', { with_original_language: 'en', without_genres: '16,99', sort_by: 'popularity.desc', 'vote_count.gte': 100 }),
      ]);
      const unwrap = (idx: number) =>
        settled[idx]?.status === 'fulfilled' ? (settled[idx] as PromiseFulfilledResult<{ results: any[] } | null>).value : null;
      const toMovies = (res: { results: any[] } | null) =>
        this.normalizeAndDeduplicate(
          (res?.results || [])
            .map((r) => this.transformTmdbItem(r, 'movie'))
            .filter((x): x is CatalogMediaItem => x !== null && x.mediaType === 'movie')
        );
      const trending = toMovies(unwrap(0));
      const heroRaw = trending.filter((m) => Boolean(m.backdropUrl && m.posterUrl)).slice(0, 5);
      const heroSpotlight = (await Promise.allSettled(heroRaw.map((h) => this.enrichTmdbHeroItem(h))))
        .map((r, i) => (r.status === 'fulfilled' ? r.value : heroRaw[i]));
      this.indexItems(heroSpotlight);
      if (trending.length > 0) {
        const popMovies = toMovies(unwrap(2));
        return {
          heroSpotlight,
          nowPlaying: toMovies(unwrap(1)).slice(0, 14),
          popular: (popMovies.length > 0 ? popMovies : trending).slice(0, 14),
          topRated: toMovies(unwrap(3)).slice(0, 14),
          bollywood: toMovies(unwrap(4)).slice(0, 14),
          southIndian: toMovies(unwrap(5)).slice(0, 14),
          hollywood: toMovies(unwrap(6)).slice(0, 14),
        };
      }
    }
    const home = await this.getHomeRails();
    return {
      heroSpotlight: home.heroSpotlight.filter((m) => m.mediaType === 'movie'),
      nowPlaying: home.latestReleases,
      popular: home.trending,
      topRated: home.top10,
      bollywood: home.bollywood,
      southIndian: home.southIndian,
      hollywood: home.hollywood,
    };
  }

  /**
   * Dedicated TV Series-ONLY Hub (/api/catalog/tv) with TV Hero Spotlight
   */
  async getTvHub(): Promise<{
    heroSpotlight: CatalogMediaItem[];
    airingToday: CatalogMediaItem[];
    popular: CatalogMediaItem[];
    topRated: CatalogMediaItem[];
    kdrama: CatalogMediaItem[];
    scifi: CatalogMediaItem[];
  }> {
    if (!process.env.VITEST) {
      const cached = this.cache.get('__tv_hub__');
      if (cached && Date.now() - cached.timestamp < 1000 * 60 * 5) {
        return cached.data;
      }
      const pool = await this.syncManager.ensureReadyPool();
      const tvItems = pool.filter((p) => p.mediaType === 'tv' || p.mediaType === 'series');
      if (tvItems.length >= 16) {
        const composed = composeUniqueTvHub(pool);
        const heroSpotlight = (
          await Promise.allSettled(composed.heroSpotlight.map((h) => this.enrichTmdbHeroItem(h)))
        ).map((r, i) => (r.status === 'fulfilled' ? r.value : composed.heroSpotlight[i]));
        const out = { ...composed, heroSpotlight };
        this.indexItems([
          ...out.heroSpotlight,
          ...out.airingToday,
          ...out.popular,
          ...out.topRated,
          ...out.kdrama,
          ...out.scifi,
        ]);
        this.cache.set('__tv_hub__', { timestamp: Date.now(), data: out });
        return out;
      }
    }
    if (getTmdbAuthConfig() && !process.env.VITEST) {
      const settled = await Promise.allSettled([
        this.fetchTmdbJson<{ results: any[] }>('/trending/tv/week', { language: 'en-US', page: 1 }),
        this.fetchTmdbJson<{ results: any[] }>('/tv/on_the_air', { language: 'en-US', page: 1 }),
        this.fetchTmdbJson<{ results: any[] }>('/tv/popular', { language: 'en-US', page: 1 }),
        this.fetchTmdbJson<{ results: any[] }>('/tv/top_rated', { language: 'en-US', page: 1 }),
        this.fetchTmdbJson<{ results: any[] }>('/discover/tv', { with_original_language: 'ko', sort_by: 'popularity.desc', 'vote_count.gte': 15 }),
        this.fetchTmdbJson<{ results: any[] }>('/discover/tv', { with_genres: '10765', sort_by: 'popularity.desc', 'vote_count.gte': 50 }),
      ]);
      const unwrap = (idx: number) =>
        settled[idx]?.status === 'fulfilled' ? (settled[idx] as PromiseFulfilledResult<{ results: any[] } | null>).value : null;
      const toTv = (res: { results: any[] } | null) =>
        this.normalizeAndDeduplicate(
          (res?.results || [])
            .map((r) => this.transformTmdbItem({ ...r, media_type: 'tv' }, 'tv'))
            .filter((x): x is CatalogMediaItem => x !== null && x.mediaType === 'tv')
        );
      const trending = toTv(unwrap(0));
      const heroRaw = trending.filter((m) => Boolean(m.backdropUrl && m.posterUrl)).slice(0, 5);
      const heroSpotlight = (await Promise.allSettled(heroRaw.map((h) => this.enrichTmdbHeroItem(h))))
        .map((r, i) => (r.status === 'fulfilled' ? r.value : heroRaw[i]));
      this.indexItems(heroSpotlight);
      if (trending.length > 0) {
        return {
          heroSpotlight,
          airingToday: toTv(unwrap(1)).slice(0, 14),
          popular: toTv(unwrap(2)).slice(0, 14),
          topRated: toTv(unwrap(3)).slice(0, 14),
          kdrama: toTv(unwrap(4)).slice(0, 14),
          scifi: toTv(unwrap(5)).slice(0, 14),
        };
      }
    }
    const page = await this.discoverPaginated({ category: 'tv', page: 1, limit: 20 });
    return {
      heroSpotlight: page.items.slice(0, 5),
      airingToday: page.items.slice(0, 12),
      popular: page.items.slice(0, 12),
      topRated: page.items.slice(0, 12),
      kdrama: [],
      scifi: page.items.filter((i) => i.genres.some((g) => g.toLowerCase().includes('sci'))),
    };
  }

  /**
   * Dedicated Anime-ONLY Hub (/api/catalog/anime) strictly sourced from AniList HD banners & posters
   */
  async getAnimeHub(): Promise<{
    heroSpotlight: CatalogMediaItem[];
    trending: CatalogMediaItem[];
    donghua: CatalogMediaItem[];
    popular: CatalogMediaItem[];
    action: CatalogMediaItem[];
    fantasy: CatalogMediaItem[];
  }> {
    if (!process.env.VITEST) {
      const cached = this.cache.get('__anime_hub__');
      if (cached && Date.now() - cached.timestamp < 1000 * 60 * 5) {
        return cached.data;
      }
      const pool = await this.syncManager.ensureReadyPool();
      const aniItems = pool.filter((p) => p.mediaType === 'anime');
      if (aniItems.length >= 20) {
        const out = composeUniqueAnimeHub(pool);
        const aniClient = new AniListSourceClient();
        const enrichedHero = await Promise.allSettled(
          out.heroSpotlight.map(async (h) => {
            if (h.trailerYoutubeId) return h;
            const aniId = h.anilist_id || (h.externalIds?.anilist ? Number(h.externalIds.anilist) : undefined);
            if (!aniId) return this.enrichTmdbHeroItem(h);
            const ani = await aniClient.fetchById(aniId).catch(() => null);
            return ani ? { ...h, trailerYoutubeId: ani.trailerYoutubeId || h.trailerYoutubeId, dominantColor: ani.dominantColor || h.dominantColor } : h;
          })
        );
        out.heroSpotlight = enrichedHero.map((r, i) => (r.status === 'fulfilled' ? r.value : out.heroSpotlight[i]));
        this.indexItems([
          ...out.heroSpotlight,
          ...out.trending,
          ...(out.donghua || []),
          ...out.popular,
          ...out.action,
          ...out.fantasy,
        ]);
        this.cache.set('__anime_hub__', { timestamp: Date.now(), data: out });
        return out;
      }
    }
    const [trending, donghua, popular] = await Promise.all([
      this.fetchAniListCatalog(1, 18, 'TRENDING_DESC', 'JP'),
      this.fetchAniListCatalog(1, 18, 'TRENDING_DESC', 'CN'),
      this.fetchAniListCatalog(1, 20, 'POPULARITY_DESC', 'JP'),
    ]);
    const heroSpotlight = trending.filter((a) => Boolean(a.backdropUrl && a.posterUrl)).slice(0, 5);
    return {
      heroSpotlight: heroSpotlight.length > 0 ? heroSpotlight : popular.slice(0, 5),
      trending: trending.slice(0, 14),
      donghua: donghua.slice(0, 14),
      popular: popular.slice(0, 14),
      action: [...trending, ...popular, ...donghua].filter((a) => a.genres.includes('Action')).slice(0, 14),
      fantasy: [...trending, ...popular, ...donghua].filter((a) => a.genres.includes('Fantasy')).slice(0, 14),
    };
  }

  /**
   * Dedicated Chinese Animation (Donghua) Hub (/api/catalog/donghua)
   */
  async getDonghuaHub(): Promise<{
    heroSpotlight: CatalogMediaItem[];
    airingSchedule: CatalogMediaItem[];
    popular: CatalogMediaItem[];
    topRated: CatalogMediaItem[];
    wuxiaAction?: CatalogMediaItem[];
    classicArchive?: CatalogMediaItem[];
  }> {
    if (!process.env.VITEST) {
      const cached = this.cache.get('__donghua_hub__');
      if (cached && Date.now() - cached.timestamp < 1000 * 60 * 5) {
        return cached.data;
      }
      const pool = await this.syncManager.ensureReadyPool();
      const donghuaPool = pool.filter((p) => p.mediaSubtype === 'donghua' || (p.originCountry === 'CN' && p.mediaType === 'anime'));
      if (donghuaPool.length >= 8) {
        const out = composeUniqueDonghuaHub(pool);
        const aniClient = new AniListSourceClient();
        const enrichedHero = await Promise.allSettled(
          out.heroSpotlight.map(async (h) => {
            if (h.trailerYoutubeId) return h;
            const aniId = h.anilist_id || (h.externalIds?.anilist ? Number(h.externalIds.anilist) : undefined);
            if (!aniId) return this.enrichTmdbHeroItem(h);
            const ani = await aniClient.fetchById(aniId).catch(() => null);
            return ani ? { ...h, trailerYoutubeId: ani.trailerYoutubeId || h.trailerYoutubeId, dominantColor: ani.dominantColor || h.dominantColor } : h;
          })
        );
        out.heroSpotlight = enrichedHero.map((r, i) => (r.status === 'fulfilled' ? r.value : out.heroSpotlight[i]));
        this.indexItems([
          ...out.heroSpotlight,
          ...out.airingSchedule,
          ...out.popular,
          ...out.topRated,
        ]);
        this.cache.set('__donghua_hub__', { timestamp: Date.now(), data: out });
        return out;
      }
    }

    const aniClient = new AniListSourceClient();
    const [airing, popularRaw] = await Promise.all([
      this.fetchAniListCatalog(1, 18, 'TRENDING_DESC', 'CN'),
      aniClient.fetchCatalog({ countryOfOrigin: 'CN', sort: ['SCORE_DESC'], page: 1, perPage: 18 }),
    ]);
    const popular = popularRaw.map((n) => ({
      id: `anilist_${n.anilistId}`,
      anilist_id: n.anilistId,
      mal_id: n.malId,
      title: n.title,
      originalTitle: n.originalTitle,
      originalLanguage: 'zh',
      originCountry: 'CN',
      overview: n.overview,
      posterUrl: n.posterUrl,
      backdropUrl: n.backdropUrl,
      rating: n.rating,
      releaseYear: n.releaseYear,
      runtimeMins: n.runtimeMins,
      genres: n.genres,
      quality: '1080p',
      maxQuality: '1080p',
      mediaType: 'anime' as const,
      mediaSubtype: 'donghua' as const,
      dominantColor: n.dominantColor,
      trailerYoutubeId: n.trailerYoutubeId,
      officialWatchLinks: n.officialWatchLinks,
      nextEpisodeAirDate: n.nextEpisodeAirDate,
      externalIds: {
        anilist: String(n.anilistId),
        ...(n.malId ? { mal: String(n.malId) } : {}),
      },
    }));
    const heroSpotlight = [...popular, ...airing].filter((d) => Boolean(d.backdropUrl)).slice(0, 5);
    return {
      heroSpotlight,
      airingSchedule: airing.slice(0, 14),
      popular: popular.slice(0, 14),
      topRated: [...popular].sort((a, b) => b.rating - a.rating).slice(0, 14),
    };
  }

  /**
   * Automated Highlights Engine feed (/api/catalog/highlights)
   */
  async getHighlightsHub() {
    const home = await this.getHomeRails();
    return {
      highlights: home.highlights || home.trending,
      airingThisWeek: home.airingThisWeek || [],
      thisYear: home.thisYear || [],
      comingSoon: home.upcoming || [],
    };
  }

  private async fetchOfficialRecommendations(source: CatalogMediaItem): Promise<CatalogMediaItem[]> {
    const kind = normalizeMediaKind(source);
    const recCacheKey = `__official_recs_${kind}_${source.id}__`;
    const cached = this.cache.get(recCacheKey);
    if (cached && Date.now() - cached.timestamp < 1000 * 60 * 15) {
      return cached.data;
    }

    const out: CatalogMediaItem[] = [];
    if (kind === 'anime') {
      const aniNum = source.anilist_id || (source.externalIds?.anilist ? Number(source.externalIds.anilist) : undefined);
      if (aniNum && !process.env.VITEST) {
        const aniClient = new AniListSourceClient();
        const recs = await aniClient.fetchRecommendationsById(aniNum, 12).catch(() => []);
        for (const r of recs) {
          out.push({
            id: `anilist_${r.anilistId}`,
            anilist_id: r.anilistId,
            mal_id: r.malId,
            title: r.title,
            originalTitle: r.originalTitle,
            originalLanguage: r.originalLanguage,
            originCountry: r.originCountry,
            overview: r.overview,
            posterUrl: r.posterUrl,
            backdropUrl: r.backdropUrl,
            rating: r.rating,
            releaseYear: r.releaseYear,
            runtimeMins: r.runtimeMins,
            genres: r.genres,
            quality: '1080p',
            maxQuality: '1080p',
            mediaType: 'anime',
            mediaSubtype: r.mediaSubtype,
            trailerYoutubeId: r.trailerYoutubeId,
            officialWatchLinks: r.officialWatchLinks,
            externalIds: { anilist: String(r.anilistId), ...(r.malId ? { mal: String(r.malId) } : {}) },
          });
        }
      }
    } else if (getTmdbAuthConfig() && !process.env.VITEST) {
      const tmdbId =
        source.tmdb_id ||
        (source.externalIds?.tmdb ? Number(String(source.externalIds.tmdb).replace(/^tmdb_/, '')) : undefined);
      if (tmdbId) {
        const tmdbKind = kind === 'tv' ? 'tv' : 'movie';
        const [recRes, simRes] = await Promise.allSettled([
          this.fetchTmdbJson<{ results?: any[] }>(`/${tmdbKind}/${tmdbId}/recommendations`, { language: 'en-US', page: 1 }),
          this.fetchTmdbJson<{ results?: any[] }>(`/${tmdbKind}/${tmdbId}/similar`, { language: 'en-US', page: 1 }),
        ]);
        const rawList = [
          ...(recRes.status === 'fulfilled' ? recRes.value?.results || [] : []),
          ...(simRes.status === 'fulfilled' ? simRes.value?.results || [] : []),
        ];
        for (const r of rawList) {
          const item = this.transformTmdbItem({ ...r, media_type: tmdbKind }, tmdbKind);
          if (item) out.push(item);
        }
      }
    }

    if (out.length > 0) this.indexItems(out);
    this.cache.set(recCacheKey, { timestamp: Date.now(), data: out });
    return out;
  }

  /**
   * Strict genre-overlapping, mediaType-isolated "More Like This" endpoint (/api/catalog/similar/:mediaType/:id)
   */
  async getSimilarTitles(
    mediaType: 'movie' | 'series' | 'tv' | 'anime',
    id: string,
    limit = 16
  ): Promise<CatalogMediaItem[]> {
    const source = (await this.getCatalogItemById(id, mediaType)) || (await this.getDetails(mediaType, id));
    if (!source) return [];

    const officialRecs = await this.fetchOfficialRecommendations(source);
    const pool = [
      ...Array.from(this.canonicalStore.values()),
      ...(process.env.VITEST ? [] : await this.syncManager.ensureReadyPool().catch(() => [])),
    ];
    return rankStrictSimilarTitles(source, pool, officialRecs, limit);
  }

  /**
   * Dual-Title ML Blend endpoint (POST /api/ml/blend)
   */
  async blendTitles(params: {
    firstId: string;
    secondId: string;
    mediaTypeFilter?: 'all' | 'movie' | 'tv' | 'anime';
    limit?: number;
  }): Promise<{
    firstItem: CatalogMediaItem | null;
    secondItem: CatalogMediaItem | null;
    results: BlendedMediaResult[];
  }> {
    const [firstItem, secondItem] = await Promise.all([
      this.getCatalogItemById(params.firstId).catch(() => null),
      this.getCatalogItemById(params.secondId).catch(() => null),
    ]);
    if (!firstItem || !secondItem) {
      return { firstItem, secondItem, results: [] };
    }

    const [firstRecs, secondRecs, syncedPool] = await Promise.all([
      this.fetchOfficialRecommendations(firstItem),
      this.fetchOfficialRecommendations(secondItem),
      process.env.VITEST ? Promise.resolve([]) : this.syncManager.ensureReadyPool().catch(() => []),
    ]);

    const pool = [...Array.from(this.canonicalStore.values()), ...syncedPool];
    const results = computeBlendedMatches({
      firstItem,
      secondItem,
      firstRecs,
      secondRecs,
      pool,
      mediaTypeFilter: params.mediaTypeFilter || 'all',
      limit: params.limit || 16,
    });
    return { firstItem, secondItem, results };
  }

  /**
   * 4-Pillar Freshness Endpoint Helper (/api/catalog/latest?type={all|movie|tv|anime|donghua}&page=1)
   */
  async getLatestByPillar(params: {
    type?: 'all' | 'movie' | 'tv' | 'anime' | 'donghua';
    page?: number;
    limit?: number;
  }): Promise<DiscoverPaginatedResponse> {
    const pillar = params.type || 'all';
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(48, Math.max(1, params.limit || 24));
    const todayIso = new Date().toISOString().slice(0, 10);

    if (pillar === 'anime') {
      const items = await this.syncManager.getPagedCatalog({ mediaType: 'anime', origin: 'JP', sort: 'latest', page, limit });
      if (items.items.length > 0 || page === 1) return { page: items.page, limit: items.limit, hasMore: items.hasMore, total: items.total, items: items.items };
    }
    if (pillar === 'donghua') {
      const items = await this.syncManager.getPagedCatalog({ mediaType: 'donghua', origin: 'CN', sort: 'latest', page, limit });
      if (items.items.length > 0) return { page: items.page, limit: items.limit, hasMore: items.hasMore, total: items.total, items: items.items };
      const liveCn = await this.fetchAniListCatalog(page, limit, 'TRENDING_DESC', 'CN');
      return { page, limit, hasMore: liveCn.length >= limit, total: liveCn.length, items: liveCn };
    }

    if (getTmdbAuthConfig() && !process.env.VITEST && page > 1) {
      if (pillar === 'movie' || pillar === 'all') {
        const ninetyAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const raw = await this.fetchTmdbJson<{ results: any[]; total_pages?: number; total_results?: number }>('/discover/movie', {
          'primary_release_date.lte': todayIso,
          'primary_release_date.gte': ninetyAgo,
          with_release_type: '4|3',
          'vote_count.gte': 15,
          sort_by: 'primary_release_date.desc',
          page,
        });
        if (Array.isArray(raw?.results)) {
          const items = this.normalizeAndDeduplicate(
            raw.results.map((r) => ({ ...this.transformTmdbItem({ ...r, media_type: 'movie' }, 'movie')!, mediaType: 'movie' as const })).filter(Boolean)
          );
          return { page, limit, hasMore: page < (raw.total_pages || 1), total: raw.total_results || items.length, items };
        }
      }
      if (pillar === 'tv') {
        const raw = await this.fetchTmdbJson<{ results: any[]; total_pages?: number; total_results?: number }>('/discover/tv', {
          'first_air_date.lte': todayIso,
          'vote_count.gte': 15,
          sort_by: 'first_air_date.desc',
          page,
        });
        if (Array.isArray(raw?.results)) {
          const items = this.normalizeAndDeduplicate(
            raw.results.map((r) => ({ ...this.transformTmdbItem({ ...r, media_type: 'tv' }, 'tv')!, mediaType: 'tv' as const })).filter(Boolean)
          );
          return { page, limit, hasMore: page < (raw.total_pages || 1), total: raw.total_results || items.length, items };
        }
      }
    }

    const paged = await this.syncManager.getPagedCatalog({
      mediaType: pillar === 'all' ? 'all' : pillar,
      sort: 'latest',
      page,
      limit,
    });
    return { page: paged.page, limit: paged.limit, hasMore: paged.hasMore, total: paged.total, items: paged.items };
  }

  /**
   * Strict Canonical External ID Lookup (/api/catalog/resolve-id)
   */
  async resolveCanonicalExternalId(params: {
    mediaType: 'movie' | 'tv' | 'series' | 'anime';
    title: string;
    year?: number;
    imdbId?: string;
  }): Promise<{ tmdbId?: string; imdbId?: string; anilistId?: string }> {
    const { mediaType, title, year, imdbId } = params;
    if (mediaType === 'anime') {
      const query = `
        query ($search: String) {
          Media(search: $search, type: ANIME) { id }
        }
      `;
      try {
        const resp = await fetch(ANILIST_GRAPHQL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query, variables: { search: title } }),
        });
        if (resp.ok) {
          const json = await resp.json();
          const aid = json?.data?.Media?.id;
          if (aid) return { anilistId: String(aid) };
        }
      } catch {
        // Ignore network failure
      }
      return {};
    }

    if (!getTmdbAuthConfig()) {
      return imdbId ? { imdbId } : {};
    }

    const kind = mediaType === 'tv' || mediaType === 'series' ? 'tv' : 'movie';
    if (imdbId && imdbId.startsWith('tt')) {
      const found = await this.fetchTmdbJson<any>(`/find/${encodeURIComponent(imdbId)}`, { external_source: 'imdb_id' });
      const hit = kind === 'tv' ? found?.tv_results?.[0] : found?.movie_results?.[0] || found?.tv_results?.[0];
      if (hit?.id) return { tmdbId: String(hit.id), imdbId };
    }

    const searchRes = await this.fetchTmdbJson<{ results: any[] }>(`/search/${kind}`, {
      query: title,
      ...(year ? { [kind === 'movie' ? 'year' : 'first_air_date_year']: year } : {}),
    });
    const first = searchRes?.results?.[0];
    if (first?.id) return { tmdbId: String(first.id), ...(imdbId ? { imdbId } : {}) };
    return {};
  }

  /**
   * 1. Dedicated Paginated Genre Endpoint (/api/catalog/genre/:type/:slug)
   */
  async getGenrePage(params: {
    mediaType: 'movie' | 'tv' | 'anime';
    slug: string;
    sort?: 'popularity.desc' | 'vote_average.desc' | 'primary_release_date.desc';
    industry?: 'all' | 'hollywood' | 'bollywood' | 'southindian' | 'kdrama';
    origin?: 'all' | 'JP' | 'CN';
    page?: number;
  }): Promise<DiscoverPaginatedResponse> {
    const page = Math.max(1, params.page || 1);
    const limit = 20;
    const rawSlug = params.slug.toLowerCase();
    const genreIdMatch = rawSlug.match(/^(\d+)/);
    const slugWord = rawSlug.replace(/^\d+-?/, '').replace(/-/g, ' ').trim();
    const todayIso = new Date().toISOString().slice(0, 10);

    if (params.mediaType === 'anime') {
      const originFilter = params.origin && params.origin !== 'all' ? params.origin : undefined;
      const aniItems = await this.fetchAniListCatalog(page, limit, 'POPULARITY_DESC', originFilter);
      const filtered =
        slugWord && slugWord !== 'all'
          ? aniItems.filter((a) => a.genres.some((g) => g.toLowerCase().includes(slugWord)))
          : aniItems;
      const items = filtered.length > 0 ? filtered : aniItems;
      return { page, limit, hasMore: aniItems.length >= limit, total: items.length, items };
    }

    const tmdbType: 'movie' | 'tv' = params.mediaType === 'tv' ? 'tv' : 'movie';
    const genreId = genreIdMatch ? genreIdMatch[1] : String(TMDB_GENRE_ID_BY_NAME[slugWord] || '');
    const sortBy =
      params.sort === 'primary_release_date.desc' && tmdbType === 'tv'
        ? 'first_air_date.desc'
        : params.sort || 'popularity.desc';

    const expectedGenreName = genreId ? TMDB_GENRE_MAP[Number(genreId)] : undefined;
    const matchesStrictGenre = (item: CatalogMediaItem): boolean => {
      if (item.mediaType !== tmdbType) return false;
      if (!expectedGenreName && !slugWord) return true;
      const targetKw = (expectedGenreName || slugWord).toLowerCase();
      return item.genres.some((g) => {
        const gl = g.toLowerCase();
        if (targetKw.includes('sci') || targetKw.includes('science fiction')) {
          return gl.includes('sci-fi') || gl.includes('science fiction');
        }
        return gl.includes(targetKw) || targetKw.includes(gl);
      });
    };

    if (getTmdbAuthConfig() && !process.env.VITEST) {
      const queryParams: Record<string, string | number> = {
        page,
        sort_by: sortBy,
        'vote_count.gte': sortBy.includes('vote_average') ? 250 : 20,
        ...(tmdbType === 'movie'
          ? { 'primary_release_date.lte': todayIso }
          : { 'first_air_date.lte': todayIso }),
      };
      if (genreId) queryParams.with_genres = genreId;
      if (params.industry === 'hollywood') queryParams.with_original_language = 'en';
      else if (params.industry === 'bollywood') queryParams.with_original_language = 'hi';
      else if (params.industry === 'southindian') queryParams.with_original_language = 'te|ta|ml|kn';
      else if (params.industry === 'kdrama') queryParams.with_original_language = 'ko';

      const raw = await this.fetchTmdbJson<{ results: any[]; total_pages?: number; total_results?: number }>(
        `/discover/${tmdbType}`,
        queryParams
      );
      if (Array.isArray(raw?.results)) {
        const mapped: CatalogMediaItem[] = raw.results
          .map((r): CatalogMediaItem | null => {
            const base = this.transformTmdbItem({ ...r, media_type: tmdbType }, tmdbType);
            if (!base) return null;
            // When specifically discovering /discover/movie or /discover/tv, preserve the requested mediaType strictly
            return {
              ...base,
              mediaType: tmdbType,
              mediaSubtype: tmdbType,
              externalIds: {
                ...base.externalIds,
                [tmdbType === 'movie' ? 'tmdb_movie' : 'tmdb_tv']: String(r.id),
                tmdb: String(r.id),
              },
            };
          })
          .filter((x): x is CatalogMediaItem => x !== null)
          .filter(matchesStrictGenre);

        const items = this.normalizeAndDeduplicate(mapped);
        return {
          page,
          limit,
          hasMore: page < (raw.total_pages || 1),
          total: raw.total_results || items.length,
          items,
        };
      }
    }

    const fallback = await this.discoverPaginated({ category: tmdbType === 'tv' ? 'tv' : 'movies', genre: expectedGenreName || slugWord || 'All', page, limit });
    const strictItems = fallback.items.filter(matchesStrictGenre);
    return {
      ...fallback,
      items: strictItems,
      total: strictItems.length,
    };
  }

  /**
   * 2. Dedicated Trending Hub (/api/catalog/trending)
   */
  async getTrendingFeed(params: {
    window?: 'day' | 'week';
    mediaType?: 'all' | 'movie' | 'tv' | 'anime';
    page?: number;
  }): Promise<{ window: 'day' | 'week'; mediaType: string; items: CatalogMediaItem[] }> {
    const windowVal = params.window === 'day' ? 'day' : 'week';
    const mediaType = params.mediaType || 'all';
    const page = Math.max(1, params.page || 1);

    if (mediaType === 'anime') {
      const ani = await this.fetchAniListCatalog(page, 20, windowVal === 'day' ? 'TRENDING_DESC' : 'POPULARITY_DESC');
      return {
        window: windowVal,
        mediaType,
        items: ani.slice(0, 20).map((item, idx) => ({ ...item, rank: (page - 1) * 20 + idx + 1 })),
      };
    }

    if (getTmdbAuthConfig() && !process.env.VITEST) {
      const endpoint = `/trending/${mediaType === 'tv' ? 'tv' : mediaType === 'movie' ? 'movie' : 'all'}/${windowVal}`;
      const raw = await this.fetchTmdbJson<{ results: any[] }>(endpoint, { language: 'en-US', page });
      if (Array.isArray(raw?.results)) {
        const items = this.normalizeAndDeduplicate(
          raw.results
            .filter((r) => r.media_type !== 'person')
            .map((r) => this.transformTmdbItem(r, mediaType === 'tv' ? 'tv' : 'movie'))
            .filter((x): x is CatalogMediaItem => x !== null)
        )
          .slice(0, 20)
          .map((item, idx) => ({ ...item, rank: (page - 1) * 20 + idx + 1 }));
        return { window: windowVal, mediaType, items };
      }
    }

    const home = await this.getHomeRails();
    return {
      window: windowVal,
      mediaType,
      items: home.trending.slice(0, 20).map((item, idx) => ({ ...item, rank: idx + 1 })),
    };
  }

  /**
   * 3. Franchise Collections Hub (/api/catalog/collections & /api/catalog/collections/:id)
   */
  async getCollectionsList(query?: string): Promise<Array<{
    id: number;
    name: string;
    overview: string;
    posterUrl: string;
    backdropUrl: string;
    partsCount: number;
    parts?: CatalogMediaItem[];
  }>> {
    const CURATED_COLLECTION_IDS = [
      86311,  // The Avengers
      726871, // Dune
      263,    // The Dark Knight
      131635, // The Hunger Games
      404609, // John Wick
      531241, // Spider-Man (Avengers/MCU)
      119,    // The Lord of the Rings
      435259, // Baahubali
      968052, // K.G.F
      1241,   // Harry Potter
      87096,  // Avatar
      87359,  // Mission: Impossible
    ];

    if (!getTmdbAuthConfig() || process.env.VITEST) {
      return [];
    }

    if (query && query.trim()) {
      const searchRes = await this.fetchTmdbJson<{ results: any[] }>('/search/collection', {
        query: query.trim(),
        language: 'en-US',
      });
      return (searchRes?.results || [])
        .filter((c) => Boolean(c.poster_path))
        .slice(0, 12)
        .map((c) => ({
          id: Number(c.id),
          name: String(c.name),
          overview: String(c.overview || 'Curated franchise collection.'),
          posterUrl: `https://image.tmdb.org/t/p/w500${c.poster_path}`,
          backdropUrl: c.backdrop_path
            ? `https://image.tmdb.org/t/p/w1280${c.backdrop_path}`
            : `https://image.tmdb.org/t/p/w1280${c.poster_path}`,
          partsCount: 0,
        }));
    }

    const settledDetails = await Promise.allSettled(
      CURATED_COLLECTION_IDS.map((cid) => this.fetchTmdbJson<any>(`/collection/${cid}`, { language: 'en-US' }))
    );
    const details = settledDetails
      .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled')
      .map((r) => r.value);

    return details
      .filter((c): c is any => Boolean(c && c.id && (c.poster_path || c.parts?.[0]?.poster_path)))
      .map((c) => {
        const posterPath = c.poster_path || c.parts?.[0]?.poster_path;
        const backdropPath = c.backdrop_path || c.parts?.[0]?.backdrop_path || posterPath;
        const parts = (c.parts || [])
          .map((p: any) => this.transformTmdbItem(p, 'movie'))
          .filter((x: CatalogMediaItem | null): x is CatalogMediaItem => x !== null)
          .sort((a: CatalogMediaItem, b: CatalogMediaItem) => a.releaseYear - b.releaseYear);
        return {
          id: Number(c.id),
          name: String(c.name),
          overview: String(c.overview || 'Complete theatrical franchise collection.'),
          posterUrl: `https://image.tmdb.org/t/p/w500${posterPath}`,
          backdropUrl: `https://image.tmdb.org/t/p/w1280${backdropPath}`,
          partsCount: parts.length,
          parts,
        };
      });
  }

  async getCollectionDetail(collectionId: string): Promise<{
    id: number;
    name: string;
    overview: string;
    posterUrl: string;
    backdropUrl: string;
    parts: CatalogMediaItem[];
  } | null> {
    if (!getTmdbAuthConfig() || !/^\d+$/.test(collectionId)) return null;
    const raw = await this.fetchTmdbJson<any>(`/collection/${collectionId}`, { language: 'en-US' });
    if (!raw?.id) return null;
    const parts = (raw.parts || [])
      .map((p: any) => this.transformTmdbItem(p, 'movie'))
      .filter((x: CatalogMediaItem | null): x is CatalogMediaItem => x !== null)
      .sort((a: CatalogMediaItem, b: CatalogMediaItem) => a.releaseYear - b.releaseYear);
    const posterPath = raw.poster_path || parts[0]?.posterUrl || '';
    const backdropPath = raw.backdrop_path || parts[0]?.backdropUrl || posterPath;
    return {
      id: Number(raw.id),
      name: String(raw.name),
      overview: String(raw.overview || ''),
      posterUrl: posterPath.startsWith('http') ? posterPath : `https://image.tmdb.org/t/p/w500${posterPath}`,
      backdropUrl: backdropPath.startsWith('http') ? backdropPath : `https://image.tmdb.org/t/p/w1280${backdropPath}`,
      parts,
    };
  }

  /**
   * 4. People & Filmography Hub (/api/catalog/people & /api/catalog/person/:id)
   */
  async getPeopleList(mode: 'popular' | 'trending' = 'popular', page = 1): Promise<Array<{
    id: number;
    name: string;
    profileUrl: string;
    department: string;
    knownForTitles: string[];
  }>> {
    if (!getTmdbAuthConfig() || process.env.VITEST) return [];
    const endpoint = mode === 'trending' ? '/trending/person/week' : '/person/popular';
    const raw = await this.fetchTmdbJson<{ results: any[] }>(endpoint, { language: 'en-US', page });
    return (raw?.results || [])
      .filter((p) => Boolean(p.profile_path))
      .slice(0, 24)
      .map((p) => ({
        id: Number(p.id),
        name: String(p.name),
        profileUrl: `https://image.tmdb.org/t/p/w342${p.profile_path}`,
        department: String(p.known_for_department || 'Acting'),
        knownForTitles: (p.known_for || []).slice(0, 3).map((k: any) => String(k.title || k.name || '')).filter(Boolean),
      }));
  }

  async getPersonDetail(personId: string): Promise<{
    id: number;
    name: string;
    biography: string;
    birthday?: string;
    placeOfBirth?: string;
    department: string;
    profileUrl: string;
    actingCredits: CatalogMediaItem[];
    directingCredits: CatalogMediaItem[];
  } | null> {
    if (!getTmdbAuthConfig() || !/^\d+$/.test(personId)) return null;
    const raw = await this.fetchTmdbJson<any>(`/person/${personId}`, {
      append_to_response: 'combined_credits',
      language: 'en-US',
    });
    if (!raw?.id) return null;

    const mapCredit = (c: any) =>
      this.transformTmdbItem(
        {
          ...c,
          media_type: c.media_type === 'tv' ? 'tv' : 'movie',
        },
        c.media_type === 'tv' ? 'tv' : 'movie'
      );

    const castSeen = new Set<string>();
    const actingCredits = (raw.combined_credits?.cast || [])
      .sort((a: any, b: any) => (b.popularity || 0) - (a.popularity || 0))
      .map(mapCredit)
      .filter((x: CatalogMediaItem | null): x is CatalogMediaItem => {
        if (!x || castSeen.has(x.id)) return false;
        castSeen.add(x.id);
        return true;
      })
      .slice(0, 24);

    const crewSeen = new Set<string>();
    const directingCredits = (raw.combined_credits?.crew || [])
      .filter((c: any) => c.job === 'Director' || c.department === 'Directing')
      .sort((a: any, b: any) => (b.popularity || 0) - (a.popularity || 0))
      .map(mapCredit)
      .filter((x: CatalogMediaItem | null): x is CatalogMediaItem => {
        if (!x || crewSeen.has(x.id)) return false;
        crewSeen.add(x.id);
        return true;
      })
      .slice(0, 20);

    return {
      id: Number(raw.id),
      name: String(raw.name),
      biography: String(raw.biography || 'Biography unavailable.'),
      birthday: raw.birthday || undefined,
      placeOfBirth: raw.place_of_birth || undefined,
      department: String(raw.known_for_department || 'Acting'),
      profileUrl: raw.profile_path ? `https://image.tmdb.org/t/p/w500${raw.profile_path}` : '',
      actingCredits,
      directingCredits,
    };
  }

  /**
   * 5. Curated Editorial Playlists (/api/catalog/playlists)
   */
  async getEditorialPlaylists(): Promise<Array<{
    id: string;
    title: string;
    description: string;
    curator: string;
    moodTag: string;
    items: CatalogMediaItem[];
  }>> {
    const home = await this.getHomeRails();
    return [
      {
        id: 'mind-bending-scifi',
        title: 'Mind-Bending Sci-Fi',
        description: 'High-concept temporal puzzles, cosmic voyages, and speculative futures.',
        curator: 'VelCine Editorial',
        moodTag: 'Cerebral',
        items: home.genres.scifi.slice(0, 8),
      },
      {
        id: 'late-night-noir',
        title: 'Late-Night Neo-Noir & Thrillers',
        description: 'Tension-soaked mysteries and neon-drenched detective dramas.',
        curator: 'VelCine Editorial',
        moodTag: 'Atmospheric',
        items: home.genres.thriller.slice(0, 8),
      },
      {
        id: 'pan-india-epics',
        title: 'Pan-India & Grand Epics',
        description: 'Larger-than-life Telugu, Tamil, Kannada, Malayalam & Hindi cinema spectacles.',
        curator: 'VelCine Editorial',
        moodTag: 'Epic Scale',
        items: home.panIndia.slice(0, 8),
      },
      {
        id: 'top-rated-anime',
        title: 'Top Rated Anime Marathons',
        description: 'Essential shonen & fantasy adventures ready for continuous multi-episode watch parties.',
        curator: 'VelCine Editorial',
        moodTag: 'High Energy',
        items: home.anime.slice(0, 8),
      },
    ];
  }

  /**
   * White-label Multi-Source Search (/api/search?q=...) returning items + people + collections
   */
  async searchMultiExtended(query: string): Promise<{
    items: CatalogMediaItem[];
    people: Array<{ id: number; name: string; profileUrl: string; department: string; knownForTitles: string[] }>;
    collections: Array<{ id: number; name: string; overview: string; posterUrl: string; backdropUrl: string; partsCount: number }>;
  }> {
    const clean = query.trim();
    if (!clean) return { items: [], people: [], collections: [] };

    const [items, personRes, collectionRes] = await Promise.all([
      this.searchCatalog(clean),
      getTmdbAuthConfig() && !process.env.VITEST
        ? this.fetchTmdbJson<{ results: any[] }>('/search/person', { query: clean, language: 'en-US' })
        : Promise.resolve(null),
      getTmdbAuthConfig() && !process.env.VITEST
        ? this.fetchTmdbJson<{ results: any[] }>('/search/collection', { query: clean, language: 'en-US' })
        : Promise.resolve(null),
    ]);

    const people = (personRes?.results || [])
      .filter((p) => Boolean(p.profile_path))
      .slice(0, 12)
      .map((p) => ({
        id: Number(p.id),
        name: String(p.name),
        profileUrl: `https://image.tmdb.org/t/p/w342${p.profile_path}`,
        department: String(p.known_for_department || 'Acting'),
        knownForTitles: (p.known_for || []).slice(0, 3).map((k: any) => String(k.title || k.name || '')).filter(Boolean),
      }));

    const collections = (collectionRes?.results || [])
      .filter((c) => Boolean(c.poster_path))
      .slice(0, 10)
      .map((c) => ({
        id: Number(c.id),
        name: String(c.name),
        overview: String(c.overview || 'Curated franchise collection.'),
        posterUrl: `https://image.tmdb.org/t/p/w500${c.poster_path}`,
        backdropUrl: c.backdrop_path ? `https://image.tmdb.org/t/p/w1280${c.backdrop_path}` : `https://image.tmdb.org/t/p/w1280${c.poster_path}`,
        partsCount: 0,
      }));

    return { items, people, collections };
  }

  /**
   * White-label Multi-Source Search (/api/search?q=...) returning canonical TMDB & AniList items
   */
  async searchCatalog(query: string): Promise<CatalogMediaItem[]> {
    const clean = query.trim();
    if (!clean) return [];

    const aniQuery = `
      query ($search: String) {
        Page(page: 1, perPage: 16) {
          media(search: $search, type: ANIME, isAdult: false, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
            id title { english romaji native } description(asHtml: false) seasonYear duration genres averageScore coverImage { extraLarge } bannerImage countryOfOrigin trailer { id site }
          }
        }
      }
    `;

    const [tmdbMulti, aniResp] = await Promise.all([
      getTmdbAuthConfig() ? this.fetchTmdbJson<{ results: any[] }>('/search/multi', { query: clean, language: 'en-US' }) : Promise.resolve(null),
      fetch(ANILIST_GRAPHQL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: aniQuery, variables: { search: clean } }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]);

    const tmdbItems = (tmdbMulti?.results || [])
      .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
      .map((r) => this.transformTmdbItem(r, r.media_type))
      .filter((x): x is CatalogMediaItem => x !== null);

    const aniItems: CatalogMediaItem[] = ((aniResp?.data?.Page?.media as any[]) || [])
      .filter((m) => m.coverImage?.extraLarge)
      .map((m) => {
        const origin = String(m.countryOfOrigin || 'JP').toUpperCase();
        const isDonghua = origin === 'CN';
        return {
          id: `anilist_${m.id}`,
          anilist_id: Number(m.id),
          title: m.title?.english || m.title?.romaji || 'Anime',
          overview: String(m.description || '').replace(/<[^>]+>/g, ''),
          posterUrl: m.coverImage.extraLarge,
          backdropUrl: m.bannerImage || m.coverImage.extraLarge,
          rating: m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : 8.0,
          releaseYear: m.seasonYear || 2024,
          runtimeMins: m.duration || 24,
          genres: isDonghua ? ['Donghua', ...(m.genres || [])] : ['Anime', ...(m.genres || [])],
          quality: '1080p',
          maxQuality: '1080p',
          mediaType: 'anime' as const,
          mediaSubtype: isDonghua ? ('donghua' as const) : ('anime' as const),
          originCountry: origin,
          externalIds: { anilist: String(m.id) },
          matchScore: 90,
        };
      });

    const cleanLower = clean.toLowerCase();
    const localHits = Array.from(this.canonicalStore.values())
      .filter((item) => item.title.toLowerCase().includes(cleanLower))
      .slice(0, 8);

    if (tmdbItems.length > 0 || aniItems.length > 0 || localHits.length > 0) {
      return this.normalizeAndDeduplicate([...tmdbItems, ...aniItems, ...localHits]).slice(0, 24);
    }

    const cinemetaRaw = await this.fetchJson<{ metas: any[] }>(`${CINEMETA_V3_BASE}/catalog/movie/top/search=${encodeURIComponent(clean)}.json`);
    return this.normalizeAndDeduplicate((cinemetaRaw?.metas || []).map((m) => this.transformCinemetaMeta(m))).slice(0, 12);
  }

  private computeTokenOverlap(a: string, b: string): number {
    const tok = (s: string) =>
      String(s || '')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/&/g, ' and ')
        .replace(/[^a-z0-9\s]+/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    const wa = tok(a);
    const wb = tok(b);
    if (wa.length === 0 || wb.length === 0) return 0;
    if (wa.join('') === wb.join('')) return 1.0;
    const setB = new Set(wb);
    const shared = wa.filter((w) => setB.has(w)).length;
    return Number((shared / Math.max(wa.length, wb.length)).toFixed(3));
  }

  /**
   * Live TMDB / AniList Verification Gate Before Playing (/api/catalog/verify-playback-ids/:id)
   * Prevents TMDB Movie vs TV collisions and repairs mismatched/stale cached IDs before player mount.
   */
  async verifyPlaybackIds(
    rawId: string,
    mediaTypeHint?: 'movie' | 'tv' | 'series' | 'anime',
    titleHint?: string,
    yearHint?: number
  ): Promise<{
    verified: boolean;
    titleMatched: boolean;
    repaired: boolean;
    mediaType: 'movie' | 'tv' | 'anime';
    mediaSubtype?: 'movie' | 'tv' | 'anime' | 'donghua';
    originCountry?: string;
    tmdbId?: string;
    tmdb_movie?: string;
    tmdb_tv?: string;
    imdbId?: string;
    anilistId?: string;
    matchedTitle: string;
    matchedYear?: number;
    tokenOverlap: number;
  }> {
    this.hydrateCrosswalkFromDisk();
    const normHint = mediaTypeHint === 'series' ? 'tv' : mediaTypeHint;
    const verifyCacheKey = `verify::${normHint || 'auto'}::${rawId}::${titleHint || ''}`;
    if (!process.env.VITEST) {
      const cached = this.cache.get(verifyCacheKey);
      if (cached && Date.now() - cached.timestamp < 1000 * 60 * 10) {
        return cached.data;
      }
    }
    let item = await this.getCatalogItemById(rawId, normHint).catch(() => null);

    const mediaType: 'movie' | 'tv' | 'anime' =
      normHint ||
      (item?.mediaType === 'series' ? 'tv' : item?.mediaType) ||
      (rawId.startsWith('anilist_') ? 'anime' : 'movie');
    const cardTitle = String(item?.title || titleHint || '').trim();
    const cardOrigTitle = String(item?.originalTitle || '').trim();
    const cardYear = item?.releaseYear || yearHint;

    const bestOverlapAgainst = (candidates: Array<string | undefined | null>) =>
      Math.max(
        0,
        ...candidates
          .filter((c): c is string => Boolean(c && String(c).trim()))
          .flatMap((c) => [
            this.computeTokenOverlap(cardTitle, c),
            cardOrigTitle ? this.computeTokenOverlap(cardOrigTitle, c) : 0,
          ])
      );

    // 1. Anime & Donghua Verification via AniList + api.ani.zip
    if (mediaType === 'anime' || rawId.startsWith('anilist_') || item?.mediaSubtype === 'donghua') {
      let anilistId = (item?.externalIds?.anilist || (rawId.startsWith('anilist_') ? rawId.replace(/^anilist_/i, '') : '') || '')
        .replace(/^anilist_/i, '')
        .trim();
      let imdbId = item?.externalIds?.imdb || item?.imdb_id;
      let tmdbTvId = (item?.externalIds?.tmdb_tv || item?.externalIds?.tmdb || '').replace(/^tmdb_(tv_)?/i, '') || undefined;
      let matchedTitle = cardTitle;
      let repaired = false;
      let overlap = 1.0;

      if (/^\d+$/.test(anilistId) && !process.env.VITEST) {
        try {
          const gql = `query ($id: Int) { Media(id: $id, type: ANIME) { id countryOfOrigin title { english romaji native } seasonYear } }`;
          const resp = await fetch(ANILIST_GRAPHQL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(5000),
            body: JSON.stringify({ query: gql, variables: { id: Number(anilistId) } }),
          });
          if (resp.ok) {
            const json = await resp.json();
            const m = json?.data?.Media;
            if (m?.id) {
              const candNames = [m.title?.english, m.title?.romaji, m.title?.native];
              overlap = cardTitle ? bestOverlapAgainst(candNames) : 1.0;
              matchedTitle = m.title?.english || m.title?.romaji || cardTitle;
              if (cardTitle && overlap < 0.6 && !m.title?.native) {
                anilistId = ''; // trigger re-search below
              }
            }
          }
        } catch {
          // Keep existing anilistId if AniList rate-limited
        }
      }

      if (!/^\d+$/.test(anilistId) && cardTitle) {
        const res = await this.resolveCanonicalExternalId({ mediaType: 'anime', title: cardTitle, year: cardYear });
        if (res.anilistId) {
          anilistId = res.anilistId;
          repaired = true;
          overlap = 1.0;
        }
      }

      if (/^\d+$/.test(anilistId) && (!tmdbTvId || !imdbId)) {
        const aniZip = await this.fetchJson<any>(`${ANIZIP_API}?anilist_id=${encodeURIComponent(anilistId)}`, 4000);
        if (aniZip?.mappings) {
          if (!tmdbTvId && aniZip.mappings.themoviedb_id) tmdbTvId = String(aniZip.mappings.themoviedb_id);
          if (!imdbId && aniZip.mappings.imdb_id) imdbId = String(aniZip.mappings.imdb_id);
        }
      }

      if (item && anilistId) {
        const updated: CatalogMediaItem = {
          ...item,
          anilist_id: Number(anilistId),
          externalIds: {
            ...item.externalIds,
            anilist: anilistId,
            ...(tmdbTvId ? { tmdb_tv: tmdbTvId, tmdb: tmdbTvId } : {}),
            ...(imdbId ? { imdb: imdbId } : {}),
          },
        };
        this.indexItems([updated]);
      }

      return {
        verified: Boolean(/^\d+$/.test(anilistId)),
        titleMatched: Boolean(/^\d+$/.test(anilistId)) && overlap >= 0.6,
        repaired,
        mediaType: 'anime',
        mediaSubtype: item?.mediaSubtype || (item?.originCountry === 'CN' ? 'donghua' : 'anime'),
        originCountry: item?.originCountry || 'JP',
        anilistId: anilistId || undefined,
        tmdbId: tmdbTvId,
        tmdb_tv: tmdbTvId,
        imdbId,
        matchedTitle: matchedTitle || cardTitle,
        matchedYear: cardYear,
        tokenOverlap: Number(overlap.toFixed(3)),
      };
    }

    // 2. Movie & TV Verification against TMDB /3/movie/{id} or /3/tv/{id} (overlap >= 0.6)
    const kind: 'movie' | 'tv' = mediaType === 'tv' ? 'tv' : 'movie';
    const tmdbNsKey = kind === 'movie' ? 'tmdb_movie' : 'tmdb_tv';
    let currentTmdbId = (
      item?.externalIds?.[tmdbNsKey] ||
      item?.externalIds?.tmdb ||
      (item?.tmdb_id ? String(item.tmdb_id) : '') ||
      (rawId.startsWith('tmdb_') ? rawId.replace(/^tmdb_(movie_|tv_)?/i, '') : /^\d+$/.test(rawId) ? rawId : '')
    )
      .replace(/^tmdb_(movie_|tv_)?/i, '')
      .trim();
    let currentImdbId = item?.externalIds?.imdb || item?.imdb_id || (rawId.startsWith('tt') ? rawId : undefined);
    let repaired = false;
    let overlap = 0;
    let matchedTitle = cardTitle;
    let matchedYear = cardYear;

    if (getTmdbAuthConfig()) {
      let existingValid = false;
      if (/^\d+$/.test(currentTmdbId)) {
        const tmdbMeta = await this.fetchTmdbJson<any>(`/${kind}/${currentTmdbId}`, { append_to_response: 'external_ids' });
        if (tmdbMeta?.id) {
          const remoteTitle = tmdbMeta.title || tmdbMeta.name;
          const remoteOrig = tmdbMeta.original_title || tmdbMeta.original_name;
          const remoteYearStr = String(tmdbMeta.release_date || tmdbMeta.first_air_date || '');
          const remoteYear = /^\d{4}/.test(remoteYearStr) ? parseInt(remoteYearStr.slice(0, 4), 10) : undefined;
          overlap = cardTitle ? bestOverlapAgainst([remoteTitle, remoteOrig]) : 1.0;
          const yearOk = !cardYear || !remoteYear || kind === 'tv' || Math.abs(remoteYear - cardYear) <= 2;

          if ((!cardTitle || overlap >= 0.6) && yearOk) {
            existingValid = true;
            matchedTitle = remoteTitle || remoteOrig || cardTitle;
            matchedYear = remoteYear || cardYear;
            if (!currentImdbId && tmdbMeta.external_ids?.imdb_id) {
              currentImdbId = String(tmdbMeta.external_ids.imdb_id);
            }
          } else {
            console.warn(
              `[TMDB Verify Mismatch] "${cardTitle}" (${kind}) id=${currentTmdbId} returned "${remoteTitle}" (overlap=${overlap}, year=${remoteYear})`
            );
          }
        }
      }

      if (!existingValid && (cardTitle || currentImdbId)) {
        const prevId = currentTmdbId;
        let candidateHit: any = null;
        if (currentImdbId && currentImdbId.startsWith('tt')) {
          const found = await this.fetchTmdbJson<any>(`/find/${encodeURIComponent(currentImdbId)}`, { external_source: 'imdb_id' });
          candidateHit = kind === 'tv' ? found?.tv_results?.[0] : found?.movie_results?.[0];
        }
        if (!candidateHit && cardTitle) {
          const queries = [
            { query: cardTitle, ...(cardYear ? { [kind === 'movie' ? 'year' : 'first_air_date_year']: cardYear } : {}) },
            ...(cardYear ? [{ query: cardTitle }] : []),
          ];
          for (const qParams of queries) {
            const sr = await this.fetchTmdbJson<{ results: any[] }>(`/search/${kind}`, qParams);
            const scored = (sr?.results || [])
              .map((r) => ({
                r,
                ov: bestOverlapAgainst([r.title || r.name, r.original_title || r.original_name]),
              }))
              .filter((x) => x.ov >= 0.6)
              .sort((a, b) => b.ov - a.ov);
            if (scored.length > 0) {
              candidateHit = scored[0].r;
              overlap = scored[0].ov;
              break;
            }
          }
        }

        if (candidateHit?.id) {
          currentTmdbId = String(candidateHit.id);
          matchedTitle = candidateHit.title || candidateHit.name || cardTitle;
          const ry = String(candidateHit.release_date || candidateHit.first_air_date || '');
          matchedYear = /^\d{4}/.test(ry) ? parseInt(ry.slice(0, 4), 10) : cardYear;
          overlap = Math.max(overlap, bestOverlapAgainst([matchedTitle, candidateHit.original_title || candidateHit.original_name]));
          repaired = prevId !== currentTmdbId;
          const fullMeta = await this.fetchTmdbJson<any>(`/${kind}/${currentTmdbId}`, { append_to_response: 'external_ids' });
          if (fullMeta?.external_ids?.imdb_id) {
            currentImdbId = String(fullMeta.external_ids.imdb_id);
          }
          console.log(`[TMDB Auto-Repair] Repaired "${cardTitle}" (${kind}): ${prevId || 'none'} -> ${currentTmdbId}`);
        }
      }
    } else if (/^\d+$/.test(currentTmdbId)) {
      overlap = 1.0;
    }

    if (item && /^\d+$/.test(currentTmdbId)) {
      const updatedItem: CatalogMediaItem = {
        ...item,
        mediaType: kind,
        tmdb_id: Number(currentTmdbId),
        imdb_id: currentImdbId || item.imdb_id,
        externalIds: {
          ...item.externalIds,
          tmdb: currentTmdbId,
          [tmdbNsKey]: currentTmdbId,
          ...(currentImdbId ? { imdb: currentImdbId } : {}),
        },
      };
      this.indexItems([updatedItem]);
    }

    const verified = /^\d+$/.test(currentTmdbId);
    const titleMatched = verified && (!getTmdbAuthConfig() || overlap >= 0.6);

    const resultPayload = {
      verified,
      titleMatched,
      repaired,
      mediaType: kind,
      mediaSubtype: item?.mediaSubtype || kind,
      originCountry: item?.originCountry,
      tmdbId: verified ? currentTmdbId : undefined,
      [tmdbNsKey]: verified ? currentTmdbId : undefined,
      imdbId: currentImdbId,
      matchedTitle: matchedTitle || cardTitle,
      matchedYear,
      tokenOverlap: Number(overlap.toFixed(3)),
    };
    if (!process.env.VITEST && verified && titleMatched) {
      this.cache.set(verifyCacheKey, { timestamp: Date.now(), data: resultPayload });
    }
    return resultPayload;
  }

  async pingTmdbOnStartup(): Promise<boolean> {
    if (!getTmdbAuthConfig() || process.env.VITEST) return false;
    const res = await this.fetchTmdbJson<any>('/configuration', {}, 4000);
    const ok = Boolean(res?.images?.secure_base_url);
    console.log(ok ? 'TMDB Verified: OK (200)' : '[VelCine TMDB Ping] FAILED (network check)');
    return ok;
  }

  async discover(genre?: string, type: 'movie' | 'series' = 'movie'): Promise<CatalogMediaItem[]> {
    const url = genre
      ? `${CINEMETA_V3_BASE}/catalog/${type}/top/genre=${encodeURIComponent(genre)}.json`
      : `${CINEMETA_CATALOG_BASE}/top/catalog/${type}/top.json`;
    const raw = await this.fetchJson<{ metas: any[] }>(url);
    const items = (raw?.metas || []).map((m) => this.transformCinemetaMeta(m));
    return this.normalizeAndDeduplicate(items);
  }

  async searchSyncedPool(query?: string, limit = 24): Promise<CatalogMediaItem[]> {
    const pool = [
      ...Array.from(this.canonicalStore.values()),
      ...(process.env.VITEST ? [] : await this.syncManager.ensureReadyPool().catch(() => [])),
    ];
    const unique = this.normalizeAndDeduplicate(pool);
    const clean = String(query || '').trim().toLowerCase();
    const matched = clean
      ? unique.filter(
          (item) =>
            item.title.toLowerCase().includes(clean) ||
            item.id.toLowerCase().includes(clean) ||
            (item.genres || []).some((g) => g.toLowerCase().includes(clean))
        )
      : unique;
    return matched.slice(0, limit);
  }

  applyHomeCmsOverrides(
    rails: HomeRailsResponse,
    overrides?: { pinnedHeroIds?: string[]; hiddenMediaIds?: string[] }
  ): HomeRailsResponse {
    if (!overrides) return rails;
    const hiddenSet = new Set((overrides.hiddenMediaIds || []).filter(Boolean));
    const pinnedIds = (overrides.pinnedHeroIds || []).filter((id) => Boolean(id) && !hiddenSet.has(id));
    if (hiddenSet.size === 0 && pinnedIds.length === 0) return rails;

    const filterList = (list?: CatalogMediaItem[]) =>
      Array.isArray(list) ? list.filter((m) => !hiddenSet.has(m.id)) : list;

    const pinnedItems: CatalogMediaItem[] = [];
    for (const id of pinnedIds) {
      const hit = this.canonicalStore.get(id);
      if (hit && !hiddenSet.has(hit.id) && !pinnedItems.some((p) => p.id === hit.id)) {
        pinnedItems.push(hit);
      }
    }

    const baseHero = filterList(rails.heroSpotlight) || [];
    const mergedHero = [
      ...pinnedItems,
      ...baseHero.filter((h) => !pinnedItems.some((p) => p.id === h.id)),
    ].slice(0, 6);

    return {
      ...rails,
      heroSpotlight: mergedHero,
      latestReleases: filterList(rails.latestReleases) || [],
      highlights: filterList(rails.highlights),
      trending: filterList(rails.trending) || [],
      top10: filterList(rails.top10) || [],
      airingThisWeek: filterList(rails.airingThisWeek),
      thisYear: filterList(rails.thisYear),
      hybridMatches: filterList(rails.hybridMatches),
      hollywood: filterList(rails.hollywood) || [],
      panIndia: filterList(rails.panIndia) || [],
      bollywood: filterList(rails.bollywood) || [],
      southIndian: filterList(rails.southIndian) || [],
      anime: filterList(rails.anime) || [],
      donghua: filterList(rails.donghua),
      classics: filterList(rails.classics),
      kdrama: filterList(rails.kdrama) || [],
      upcoming: filterList(rails.upcoming),
      genres: {
        action: filterList(rails.genres.action) || [],
        comedy: filterList(rails.genres.comedy) || [],
        scifi: filterList(rails.genres.scifi) || [],
        thriller: filterList(rails.genres.thriller) || [],
        horror: filterList(rails.genres.horror) || [],
        drama: filterList(rails.genres.drama) || [],
        romanceDrama: filterList(rails.genres.romanceDrama),
      },
    };
  }
}
