import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { FeaturedMovie } from '../components/hero/SpotlightHero';
import type { CatalogHomeRails, CatalogEpisode } from './catalogClient';

const ANILIST_GRAPHQL = 'https://graphql.anilist.co';
const TMDB_API_BASE = 'https://api.themoviedb.org/3';
const CINEMETA_BASE = 'https://cinemeta-catalogs.strem.io';
const TVMAZE_BASE = 'https://api.tvmaze.com';
const LIVE_CACHE_STORAGE_KEY = 'velcine_standalone_live_channels_v1';
const ANIME_NAME_REGEX = /\b(anime|animax|abema|muse|donghua|toonami|crunchyroll|aniplus)\b/i;

const STANDALONE_SEED_TITLES: FeaturedMovie[] = [
  {
    id: 'tmdb_157336',
    title: 'Interstellar',
    overview: 'A team of explorers travel through a wormhole in space in an attempt to ensure humanity\'s survival.',
    backdropUrl: 'https://image.tmdb.org/t/p/w1280/xJHokMbljvjADYdit5fK5VQsXEG.jpg',
    posterUrl: 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
    matchScore: 99,
    rating: 8.7,
    releaseYear: 2014,
    runtimeMins: 169,
    genres: ['Sci-Fi', 'Adventure', 'Drama'],
    quality: '4K UHD',
    maxQuality: '4K UHD',
    mediaType: 'movie',
    externalIds: { imdb: 'tt0816692', tmdb: '157336' },
  },
  {
    id: 'tmdb_27205',
    title: 'Inception',
    overview: 'A thief who steals corporate secrets through dream-sharing technology is tasked with planting an idea.',
    backdropUrl: 'https://image.tmdb.org/t/p/w1280/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg',
    posterUrl: 'https://image.tmdb.org/t/p/w500/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg',
    matchScore: 97,
    rating: 8.8,
    releaseYear: 2010,
    runtimeMins: 148,
    genres: ['Action', 'Sci-Fi', 'Thriller'],
    quality: '4K UHD',
    maxQuality: '4K UHD',
    mediaType: 'movie',
    externalIds: { imdb: 'tt1375666', tmdb: '27205' },
  },
  {
    id: 'tmdb_155',
    title: 'The Dark Knight',
    overview: 'Batman confronts the chaos unleashed by the Joker across Gotham City.',
    backdropUrl: 'https://image.tmdb.org/t/p/w1280/dqK9Hag1054tghRQSqLSfrkvQnA.jpg',
    posterUrl: 'https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg',
    matchScore: 96,
    rating: 9.0,
    releaseYear: 2008,
    runtimeMins: 152,
    genres: ['Action', 'Crime', 'Drama'],
    quality: '4K UHD',
    maxQuality: '4K UHD',
    mediaType: 'movie',
    externalIds: { imdb: 'tt0468569', tmdb: '155' },
  },
  {
    id: 'tmdb_693134',
    title: 'Dune: Part Two',
    overview: 'Paul Atreides unites with Chani and the Fremen on a warpath of revenge against conspirators.',
    backdropUrl: 'https://image.tmdb.org/t/p/w1280/xOMo8BRK7PfcJv9JCnx7s5hj0PX.jpg',
    posterUrl: 'https://image.tmdb.org/t/p/w500/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg',
    matchScore: 98,
    rating: 8.5,
    releaseYear: 2024,
    runtimeMins: 166,
    genres: ['Sci-Fi', 'Adventure', 'Action'],
    quality: '4K UHD',
    maxQuality: '4K UHD',
    mediaType: 'movie',
    externalIds: { imdb: 'tt15239678', tmdb: '693134' },
  },
];

export interface StandaloneLiveChannel {
  channelId: string;
  streamId: string;
  name: string;
  country: string;
  languages: string[];
  categories: string[];
  logoUrl: string | null;
  website: string | null;
  streamUrl: string;
  playbackManifestUrl: string;
  backupStreams?: string[];
  backupManifestUrls?: string[];
  quality: string | null;
  hasGuide: boolean;
  healthStatus: string;
  browserCompatible: boolean;
  bestOnAndroidApp: boolean;
  androidBadge: string | null;
  supportsWatchPartySync: false;
}

const STANDALONE_IPTV_FEEDS: Array<{ url: string; country: string; categories: string[] }> = [
  { url: 'https://iptv-org.github.io/iptv/countries/in.m3u', country: 'IN', categories: ['entertainment'] },
  { url: 'https://iptv-org.github.io/iptv/countries/us.m3u', country: 'US', categories: ['entertainment'] },
  { url: 'https://iptv-org.github.io/iptv/categories/animation.m3u', country: 'INT', categories: ['animation', 'anime'] },
  { url: 'https://iptv-org.github.io/iptv/categories/movies.m3u', country: 'INT', categories: ['movies'] },
  { url: 'https://iptv-org.github.io/iptv/categories/sports.m3u', country: 'INT', categories: ['sports'] },
  { url: 'https://iptv-org.github.io/iptv/categories/news.m3u', country: 'INT', categories: ['news'] },
];

async function externalRequestJson<T = any>(
  url: string,
  options: { method?: 'GET' | 'POST'; headers?: Record<string, string>; body?: any } = {}
): Promise<T | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      const resp = await CapacitorHttp.request({
        url,
        method: options.method || 'GET',
        headers: options.headers || { Accept: 'application/json' },
        data: options.body,
        connectTimeout: 8000,
        readTimeout: 8000,
      });
      if (resp.status >= 200 && resp.status < 300) {
        return typeof resp.data === 'string' ? (JSON.parse(resp.data) as T) : (resp.data as T);
      }
      return null;
    }
    const resp = await fetch(url, {
      method: options.method || 'GET',
      headers: options.headers,
      body: options.body ? (typeof options.body === 'string' ? options.body : JSON.stringify(options.body)) : undefined,
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  }
}

async function externalRequestText(url: string): Promise<string | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      const resp = await CapacitorHttp.request({
        url,
        method: 'GET',
        connectTimeout: 9000,
        readTimeout: 9000,
      });
      if (resp.status >= 200 && resp.status < 300) {
        return typeof resp.data === 'string' ? resp.data : String(resp.data || '');
      }
      return null;
    }
    const resp = await fetch(url, { signal: AbortSignal.timeout(9000) });
    if (!resp.ok) return null;
    return await resp.text();
  } catch {
    return null;
  }
}

function getStandaloneTmdbKey(): string {
  try {
    const envKey = String(((import.meta as any).env?.VITE_TMDB_API_KEY as string | undefined) || '').trim();
    if (envKey) return envKey;
    const savedKey = typeof localStorage !== 'undefined' ? localStorage.getItem('velcine_tmdb_api_key') || '' : '';
    return savedKey.trim();
  } catch {
    return '';
  }
}

const STANDALONE_TMDB_GENRES: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  18: 'Drama',
  14: 'Fantasy',
  27: 'Horror',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  53: 'Thriller',
};

function mapTmdbRaw(raw: any, forceType?: 'movie' | 'tv'): FeaturedMovie | null {
  const posterPath = raw?.poster_path;
  if (!raw?.id || !posterPath) return null;
  const mediaType: 'movie' | 'tv' = forceType || (raw.media_type === 'tv' || raw.first_air_date ? 'tv' : 'movie');
  const title = raw.title || raw.name || 'Untitled';
  const dateStr = raw.release_date || raw.first_air_date || '2024-01-01';
  const year = parseInt(String(dateStr).slice(0, 4), 10) || 2024;
  const rating = typeof raw.vote_average === 'number' ? Number(raw.vote_average.toFixed(1)) : 7.6;
  const mappedGenres = Array.isArray(raw.genre_ids)
    ? raw.genre_ids.map((id: number) => STANDALONE_TMDB_GENRES[id]).filter(Boolean)
    : [];

  return {
    id: `tmdb_${raw.id}`,
    title,
    originalTitle: raw.original_title || raw.original_name,
    originalLanguage: raw.original_language,
    overview: raw.overview || 'Stream in theater quality.',
    posterUrl: `https://image.tmdb.org/t/p/w500${posterPath}`,
    backdropUrl: raw.backdrop_path
      ? `https://image.tmdb.org/t/p/w1280${raw.backdrop_path}`
      : `https://image.tmdb.org/t/p/w500${posterPath}`,
    matchScore: Math.min(99, Math.max(82, Math.round(rating * 10 + 5))),
    rating,
    releaseYear: year,
    runtimeMins: mediaType === 'tv' ? 45 : 120,
    genres: mappedGenres.length > 0 ? mappedGenres : ['Cinema'],
    quality: year >= 2020 ? '4K UHD' : '1080p',
    maxQuality: year >= 2020 ? '4K UHD' : '1080p',
    mediaType,
    mediaSubtype: mediaType,
    externalIds: {
      tmdb: String(raw.id),
      ...(mediaType === 'movie' ? { tmdb_movie: String(raw.id) } : { tmdb_tv: String(raw.id) }),
    },
  };
}

function mapAniListNode(m: any, defaultOrigin: 'JP' | 'CN' = 'JP'): FeaturedMovie | null {
  const poster = m?.coverImage?.extraLarge || m?.coverImage?.large;
  if (!m?.id || !poster) return null;
  const origin = String(m.countryOfOrigin || defaultOrigin).toUpperCase() === 'CN' ? 'CN' : 'JP';
  const isDonghua = origin === 'CN';
  const title = m.title?.english || m.title?.romaji || (isDonghua ? 'Donghua' : 'Anime');
  const rating = m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : 8.2;
  const rawGenres: string[] = Array.isArray(m.genres) ? m.genres : [];

  return {
    id: `anilist_${m.id}`,
    title,
    originalTitle: m.title?.romaji || m.title?.native,
    originalLanguage: isDonghua ? 'zh' : 'ja',
    originCountry: origin,
    overview: String(m.description || '').replace(/<[^>]+>/g, '').trim() || 'Animated series.',
    posterUrl: poster,
    backdropUrl: m.bannerImage || poster,
    matchScore: Math.min(99, Math.max(84, Math.round(rating * 10 + 5))),
    rating,
    releaseYear: m.seasonYear || 2024,
    runtimeMins: m.duration || 24,
    genres: Array.from(new Set(isDonghua ? ['Donghua', 'Anime', ...rawGenres] : ['Anime', ...rawGenres])),
    quality: '1080p',
    maxQuality: '1080p',
    mediaType: 'anime',
    mediaSubtype: isDonghua ? 'donghua' : 'anime',
    trailerYoutubeId:
      m.trailer?.site?.toLowerCase() === 'youtube' && m.trailer?.id ? String(m.trailer.id) : undefined,
    externalIds: {
      anilist: String(m.id),
      ...(m.idMal ? { mal: String(m.idMal) } : {}),
    },
  };
}

export function parseStandaloneM3u(
  m3uText: string,
  defaultCountry = 'INT',
  defaultCategories: string[] = ['general']
): StandaloneLiveChannel[] {
  if (!m3uText || !m3uText.includes('#EXTM3U')) return [];
  const out: StandaloneLiveChannel[] = [];
  const seenUrl = new Set<string>();
  const lines = m3uText.split(/\r?\n/);
  let meta: { id?: string; name?: string; logo?: string; country?: string; group?: string; lang?: string } | null = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const attrs = line.split(',')[0] || '';
      const namePart = line.slice(line.indexOf(',') + 1).trim();
      const attr = (k: string) => attrs.match(new RegExp(`${k}="([^"]*)"`, 'i'))?.[1]?.trim() || '';
      meta = {
        id: attr('tvg-id') || undefined,
        name: namePart || attr('tvg-name') || 'Live Channel',
        logo: attr('tvg-logo') || undefined,
        country: attr('tvg-country') || undefined,
        group: attr('group-title') || undefined,
        lang: attr('tvg-language') || undefined,
      };
      continue;
    }
    if (line.startsWith('#')) continue;
    if (/^https?:\/\//i.test(line) && meta) {
      if (seenUrl.has(line)) {
        meta = null;
        continue;
      }
      seenUrl.add(line);
      const cats = (meta.group || '')
        .split(/[;,]/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const baseCats = cats.length > 0 ? cats : defaultCategories;
      if (baseCats.some((c) => ['xxx', 'adult', 'nsfw', 'porn'].includes(c))) {
        meta = null;
        continue;
      }
      const chName = meta.name || 'Live Channel';
      const taggedCats =
        baseCats.includes('animation') || ANIME_NAME_REGEX.test(chName)
          ? Array.from(new Set([...baseCats, 'anime']))
          : baseCats;
      const country = (meta.country || defaultCountry).toUpperCase().slice(0, 3);
      const chId = meta.id || `${chName.toLowerCase().replace(/[^a-z0-9]+/g, '')}.${country.toLowerCase()}`;
      const isHttps = line.toLowerCase().startsWith('https://');
      const isNative = Capacitor.isNativePlatform();
      out.push({
        channelId: chId,
        streamId: `standalone_${chId}_${out.length}`,
        name: chName,
        country,
        languages: meta.lang ? meta.lang.split(/[;,]/).map((s) => s.trim().toLowerCase()).filter(Boolean) : ['eng'],
        categories: taggedCats,
        logoUrl: meta.logo || null,
        website: null,
        streamUrl: line,
        playbackManifestUrl: line, // Direct playback inside native APK / HLS
        backupStreams: [],
        backupManifestUrls: [],
        quality: null,
        hasGuide: false,
        healthStatus: 'healthy',
        browserCompatible: isNative ? true : isHttps,
        bestOnAndroidApp: !isHttps,
        androidBadge: !isHttps ? (isNative ? 'Native Stream' : 'Best on Android App') : null,
        supportsWatchPartySync: false,
      });
      meta = null;
    }
  }
  return out;
}

export class StandaloneNativeEngine {
  private static liveCache: { ts: number; channels: StandaloneLiveChannel[] } | null = null;
  private static aniCache = new Map<string, { ts: number; items: FeaturedMovie[] }>();

  static async fetchTmdbList(endpoint: string, params: Record<string, string | number> = {}, forceType?: 'movie' | 'tv'): Promise<FeaturedMovie[]> {
    const key = getStandaloneTmdbKey();
    if (!key) return [];
    const qs = new URLSearchParams({ api_key: key, language: 'en-US' });
    Object.entries(params).forEach(([k, v]) => qs.set(k, String(v)));
    const data = await externalRequestJson<{ results?: any[] }>(`${TMDB_API_BASE}${endpoint}?${qs.toString()}`);
    return (data?.results || []).map((r) => mapTmdbRaw(r, forceType)).filter((x): x is FeaturedMovie => Boolean(x));
  }

  static async fetchAniListDirect(options: {
    countryOfOrigin: 'JP' | 'CN';
    sort?: string[];
    perPage?: number;
    search?: string;
  }): Promise<FeaturedMovie[]> {
    const cacheKey = `${options.countryOfOrigin}:${(options.sort || ['POPULARITY_DESC']).join(',')}:${options.perPage || 20}:${options.search || ''}`;
    const hit = this.aniCache.get(cacheKey);
    if (hit && Date.now() - hit.ts < 10 * 60 * 1000) return hit.items;

    const query = `
      query ($page: Int, $perPage: Int, $sort: [MediaSort], $country: CountryCode, $search: String) {
        Page(page: $page, perPage: $perPage) {
          media(type: ANIME, countryOfOrigin: $country, sort: $sort, search: $search, isAdult: false) {
            id idMal
            title { english romaji native }
            description(asHtml: false)
            seasonYear duration genres averageScore
            countryOfOrigin
            coverImage { extraLarge large }
            bannerImage
            trailer { id site }
          }
        }
      }
    `;
    const json = await externalRequestJson<{ data?: { Page?: { media?: any[] } } }>(ANILIST_GRAPHQL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: {
        query,
        variables: {
          page: 1,
          perPage: options.perPage || 24,
          sort: options.sort || (options.search ? ['SEARCH_MATCH', 'POPULARITY_DESC'] : ['POPULARITY_DESC']),
          country: options.countryOfOrigin,
          ...(options.search ? { search: options.search } : {}),
        },
      },
    });
    const items = (json?.data?.Page?.media || [])
      .map((m) => mapAniListNode(m, options.countryOfOrigin))
      .filter((x): x is FeaturedMovie => Boolean(x));
    if (items.length > 0) this.aniCache.set(cacheKey, { ts: Date.now(), items });
    return items;
  }

  static async fetchCinemetaDirect(type: 'movie' | 'series' = 'movie'): Promise<FeaturedMovie[]> {
    const data = await externalRequestJson<{ metas?: any[] }>(`${CINEMETA_BASE}/top/catalog/${type}/top.json`);
    return (data?.metas || [])
      .filter((m) => m?.poster && !String(m.poster).includes('null'))
      .slice(0, 30)
      .map((m) => ({
        id: m.imdb_id || String(m.id),
        title: m.name || 'Untitled',
        overview: m.description || 'Featured release.',
        posterUrl: m.poster,
        backdropUrl: m.background || m.poster,
        matchScore: 88,
        rating: parseFloat(m.imdbRating || '7.6') || 7.6,
        releaseYear: parseInt(String(m.year || '2024'), 10) || 2024,
        runtimeMins: type === 'series' ? 45 : 120,
        genres: Array.isArray(m.genres) ? m.genres : ['Cinema'],
        quality: '1080p',
        maxQuality: '1080p',
        mediaType: type === 'series' ? 'tv' : 'movie',
        externalIds: { ...(m.imdb_id ? { imdb: m.imdb_id } : {}) },
      }));
  }

  static async getStandaloneHomeRails(): Promise<CatalogHomeRails> {
    const [
      tmdbTrending,
      tmdbTop,
      tmdbTvTrending,
      tmdbPanIndia,
      tmdbBollywood,
      tmdbSouth,
      tmdbKdrama,
      cinemetaMovies,
      cinemetaTv,
      animeJp,
      donghuaCn,
    ] = await Promise.all([
      this.fetchTmdbList('/trending/movie/week', {}, 'movie'),
      this.fetchTmdbList('/movie/top_rated', {}, 'movie'),
      this.fetchTmdbList('/trending/tv/week', {}, 'tv'),
      this.fetchTmdbList('/discover/movie', { with_origin_country: 'IN', sort_by: 'popularity.desc' }, 'movie'),
      this.fetchTmdbList('/discover/movie', { with_original_language: 'hi', sort_by: 'popularity.desc' }, 'movie'),
      this.fetchTmdbList('/discover/movie', { with_original_language: 'ta|te|ml|kn', sort_by: 'popularity.desc' }, 'movie'),
      this.fetchTmdbList('/discover/tv', { with_origin_country: 'KR', sort_by: 'popularity.desc' }, 'tv'),
      this.fetchCinemetaDirect('movie'),
      this.fetchCinemetaDirect('series'),
      this.fetchAniListDirect({ countryOfOrigin: 'JP', sort: ['TRENDING_DESC'], perPage: 20 }),
      this.fetchAniListDirect({ countryOfOrigin: 'CN', sort: ['POPULARITY_DESC'], perPage: 20 }),
    ]);

    const moviesPool = tmdbTrending.length > 0 ? tmdbTrending : cinemetaMovies.length > 0 ? cinemetaMovies : STANDALONE_SEED_TITLES;
    const tvPool = tmdbTvTrending.length > 0 ? tmdbTvTrending : cinemetaTv.length > 0 ? cinemetaTv : STANDALONE_SEED_TITLES.slice(0, 2);
    const genrePool = [...moviesPool, ...tmdbTop, ...tmdbPanIndia];

    return {
      heroSpotlight: moviesPool.slice(0, 5),
      latestReleases: moviesPool.slice(0, 14),
      trending: moviesPool.slice(0, 14),
      top10: (tmdbTop.length > 0 ? tmdbTop : moviesPool).slice(0, 10).map((m, i) => ({ ...m, rank: i + 1 })),
      hollywood: moviesPool.slice(0, 14),
      panIndia: tmdbPanIndia.slice(0, 14),
      bollywood: tmdbBollywood.slice(0, 14),
      southIndian: tmdbSouth.slice(0, 14),
      anime: animeJp,
      donghua: donghuaCn,
      kdrama: (tmdbKdrama.length > 0 ? tmdbKdrama : tvPool).slice(0, 14),
      genres: {
        action: genrePool.filter((m) => m.genres.some((g) => g.toLowerCase().includes('action'))).slice(0, 12),
        scifi: genrePool.filter((m) => m.genres.some((g) => g.toLowerCase().includes('sci'))).slice(0, 12),
        thriller: genrePool.filter((m) => m.genres.some((g) => g.toLowerCase().includes('thrill'))).slice(0, 12),
        horror: genrePool.filter((m) => m.genres.some((g) => g.toLowerCase().includes('horror'))).slice(0, 12),
        comedy: genrePool.filter((m) => m.genres.some((g) => g.toLowerCase().includes('comedy'))).slice(0, 12),
        drama: genrePool.filter((m) => m.genres.some((g) => g.toLowerCase().includes('drama'))).slice(0, 12),
      },
    };
  }

  static async getStandaloneAnimeHub() {
    const [trending, popular, donghua] = await Promise.all([
      this.fetchAniListDirect({ countryOfOrigin: 'JP', sort: ['TRENDING_DESC'], perPage: 20 }),
      this.fetchAniListDirect({ countryOfOrigin: 'JP', sort: ['SCORE_DESC'], perPage: 20 }),
      this.fetchAniListDirect({ countryOfOrigin: 'CN', sort: ['POPULARITY_DESC'], perPage: 20 }),
    ]);
    return {
      heroSpotlight: trending.filter((a) => Boolean(a.backdropUrl)).slice(0, 5),
      trending,
      donghua,
      popular,
      action: [...trending, ...popular].filter((a) => a.genres.includes('Action')).slice(0, 14),
      fantasy: [...trending, ...popular].filter((a) => a.genres.includes('Fantasy')).slice(0, 14),
    };
  }

  static async getStandaloneDonghuaHub() {
    const [popular, topRated] = await Promise.all([
      this.fetchAniListDirect({ countryOfOrigin: 'CN', sort: ['TRENDING_DESC', 'POPULARITY_DESC'], perPage: 24 }),
      this.fetchAniListDirect({ countryOfOrigin: 'CN', sort: ['SCORE_DESC'], perPage: 24 }),
    ]);
    return {
      heroSpotlight: popular.slice(0, 5),
      airingSchedule: popular.slice(0, 14),
      popular: popular.slice(0, 18),
      topRated: topRated.slice(0, 18),
      wuxiaAction: [...popular, ...topRated].filter((d) => d.genres.includes('Action') || d.genres.includes('Fantasy')).slice(0, 18),
      classicArchive: [...topRated].sort((a, b) => a.releaseYear - b.releaseYear).slice(0, 18),
    };
  }

  static async fetchStandaloneLiveChannels(params: {
    country?: string;
    language?: string;
    category?: string;
    q?: string;
    httpsOnly?: boolean;
    page?: number;
    limit?: number;
  }): Promise<{
    channels: StandaloneLiveChannel[];
    total: number;
    hasMore: boolean;
    facets: { countries: string[]; languages: string[]; categories: string[] };
  }> {
    let allChannels = this.liveCache && Date.now() - this.liveCache.ts < 2 * 60 * 60 * 1000 ? this.liveCache.channels : [];
    if (allChannels.length === 0) {
      try {
        const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(LIVE_CACHE_STORAGE_KEY) : null;
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed?.channels) && Date.now() - (parsed.ts || 0) < 6 * 60 * 60 * 1000) {
            allChannels = parsed.channels;
          }
        }
      } catch {
        // Ignore storage error
      }
    }

    if (allChannels.length === 0) {
      const texts = await Promise.allSettled(STANDALONE_IPTV_FEEDS.map((f) => externalRequestText(f.url)));
      const merged: StandaloneLiveChannel[] = [];
      const seen = new Set<string>();
      texts.forEach((res, idx) => {
        if (res.status !== 'fulfilled' || !res.value) return;
        const parsed = parseStandaloneM3u(res.value, STANDALONE_IPTV_FEEDS[idx].country, STANDALONE_IPTV_FEEDS[idx].categories);
        for (const ch of parsed) {
          if (seen.has(ch.streamUrl)) continue;
          seen.add(ch.streamUrl);
          merged.push(ch);
        }
      });
      allChannels = merged;
      if (allChannels.length > 0) {
        this.liveCache = { ts: Date.now(), channels: allChannels };
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(LIVE_CACHE_STORAGE_KEY, JSON.stringify({ ts: Date.now(), channels: allChannels.slice(0, 1200) }));
          }
        } catch {
          // Ignore quota error
        }
      }
    }

    const country = String(params.country || 'ALL').trim().toUpperCase();
    const cat = String(params.category || '').trim().toLowerCase();
    const q = String(params.q || '').trim().toLowerCase();
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(240, Math.max(1, params.limit || 120));

    const filtered = allChannels.filter((c) => {
      if (params.httpsOnly && !c.streamUrl.startsWith('https://')) return false;
      if (country && country !== 'ALL' && country !== 'GLOBAL' && c.country !== country) return false;
      if (country === 'GLOBAL' && c.country === 'IN') return false;
      if (cat) {
        const tokens = cat.split(',').map((t) => t.trim());
        const matchCat = c.categories.some((x) => tokens.includes(x.toLowerCase())) || (tokens.includes('anime') && ANIME_NAME_REGEX.test(c.name));
        if (!matchCat) return false;
      }
      if (q && !c.name.toLowerCase().includes(q) && !c.country.toLowerCase().includes(q)) return false;
      return true;
    });

    const start = (page - 1) * limit;
    return {
      channels: filtered.slice(start, start + limit),
      total: filtered.length,
      hasMore: start + limit < filtered.length,
      facets: {
        countries: ['IN', 'US', 'GB', 'JP', 'KR', 'INT'],
        languages: ['hin', 'eng', 'jpn', 'zho', 'tam', 'tel'],
        categories: ['anime', 'movies', 'sports', 'news', 'entertainment', 'animation'],
      },
    };
  }

  static async searchStandaloneCatalog(query: string): Promise<FeaturedMovie[]> {
    const [tmdb, aniJp, aniCn] = await Promise.all([
      this.fetchTmdbList('/search/multi', { query }),
      this.fetchAniListDirect({ countryOfOrigin: 'JP', search: query, perPage: 10 }),
      this.fetchAniListDirect({ countryOfOrigin: 'CN', search: query, perPage: 8 }),
    ]);
    return [...tmdb, ...aniJp, ...aniCn].slice(0, 24);
  }

  static async fetchStandaloneEpisodes(type: 'tv' | 'anime', id: string, season = 1): Promise<CatalogEpisode[]> {
    if (type === 'tv' && getStandaloneTmdbKey()) {
      const cleanId = id.replace(/^tmdb_(tv_)?/i, '');
      const data = await externalRequestJson<{ episodes?: any[] }>(`${TMDB_API_BASE}/tv/${cleanId}/season/${season}?api_key=${getStandaloneTmdbKey()}`);
      if (Array.isArray(data?.episodes)) {
        return data.episodes.map((ep) => ({
          id: String(ep.id),
          season: ep.season_number || season,
          episode: ep.episode_number || 1,
          seasonNumber: ep.season_number || season,
          episodeNumber: ep.episode_number || 1,
          title: ep.name || `Episode ${ep.episode_number}`,
          overview: ep.overview || '',
          stillUrl: ep.still_path ? `https://image.tmdb.org/t/p/w500${ep.still_path}` : '',
          thumbnailUrl: ep.still_path ? `https://image.tmdb.org/t/p/w500${ep.still_path}` : '',
          runtime: ep.runtime || 45,
          runtimeMins: ep.runtime || 45,
        }));
      }
    }
    return [];
  }

  static async resolveStandaloneTmdbId(
    title: string,
    mediaType: 'movie' | 'tv',
    imdbId?: string
  ): Promise<string | null> {
    const key = getStandaloneTmdbKey();
    if (!key) return null;
    if (imdbId && /^tt\d+$/i.test(imdbId.trim())) {
      const found = await externalRequestJson<{ movie_results?: any[]; tv_results?: any[] }>(
        `${TMDB_API_BASE}/find/${encodeURIComponent(imdbId.trim())}?api_key=${key}&external_source=imdb_id`
      );
      const list = mediaType === 'tv' ? found?.tv_results : found?.movie_results;
      const hit = Array.isArray(list) && list[0]?.id ? String(list[0].id) : null;
      if (hit) return hit;
    }
    if (title.trim()) {
      const searched = await externalRequestJson<{ results?: any[] }>(
        `${TMDB_API_BASE}/search/${mediaType}?api_key=${key}&query=${encodeURIComponent(title.trim())}`
      );
      const hit = Array.isArray(searched?.results) && searched.results[0]?.id ? String(searched.results[0].id) : null;
      if (hit) return hit;
    }
    return null;
  }

  static async fetchStandaloneTvMazeSchedule(): Promise<Array<{ channelId: string; title: string; description: string; startIso: string; stopIso: string }>> {
    const rows = await externalRequestJson<any[]>(`${TVMAZE_BASE}/schedule?country=US`);
    if (!Array.isArray(rows)) return [];
    return rows.slice(0, 24).map((r) => ({
      channelId: String(r.show?.id || 'tv'),
      title: `${r.show?.name || 'Broadcast'} — ${r.name || 'Live'}`,
      description: `S${r.season || 1}E${r.number || 1}`,
      startIso: String(r.airstamp || new Date().toISOString()),
      stopIso: String(r.airstamp || new Date().toISOString()),
    }));
  }
}
