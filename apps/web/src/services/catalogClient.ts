import { FeaturedMovie } from '../components/hero/SpotlightHero';
import { getApiBaseUrl, isStandaloneMode } from '../config/runtimeConfig';
import { StandaloneNativeEngine } from './standaloneNativeEngine';

export interface CatalogHomeRails {
  heroSpotlight: FeaturedMovie[];
  latestReleases: FeaturedMovie[];
  highlights?: FeaturedMovie[];
  trending: FeaturedMovie[];
  top10: FeaturedMovie[];
  airingThisWeek?: FeaturedMovie[];
  thisYear?: FeaturedMovie[];
  hybridMatches?: FeaturedMovie[];
  hollywood: FeaturedMovie[];
  panIndia: FeaturedMovie[];
  bollywood: FeaturedMovie[];
  southIndian: FeaturedMovie[];
  anime: FeaturedMovie[];
  donghua?: FeaturedMovie[];
  classics?: FeaturedMovie[];
  kdrama: FeaturedMovie[];
  upcoming?: FeaturedMovie[];
  genres: {
    action: FeaturedMovie[];
    scifi: FeaturedMovie[];
    thriller: FeaturedMovie[];
    horror: FeaturedMovie[];
    comedy: FeaturedMovie[];
    drama: FeaturedMovie[];
    romanceDrama?: FeaturedMovie[];
  };
}

export interface CollectionSummary {
  id: number;
  name: string;
  overview: string;
  posterUrl: string;
  backdropUrl: string;
  partsCount: number;
  parts?: FeaturedMovie[];
}

export interface PersonSummary {
  id: number;
  name: string;
  profileUrl: string;
  department: string;
  knownForTitles: string[];
}

export interface EngineHealth {
  status: string;
  engine: string;
  port: number;
  providers: Array<{ name: string; label: string; status: string }>;
}

export interface EngineSearchResult {
  id: string;
  provider: string;
  title: string;
  media_type: string;
  year?: string;
  poster_url?: string;
  season_count?: number;
  provider_label: string;
}

export interface ResolvedPlayData {
  mediaId: string;
  provider: string;
  providerMediaId: string;
  title: string;
  season: number;
  episode: number;
  streamUrl: string;
  directStreamUrl: string;
  quality: string;
  availableQualities: Array<{ quality: string; resolution: string; url: string; directUrl: string }>;
  availableDubs: Array<{ id: string; language: string; label: string }>;
  subtitles: Array<{ id?: string; language: string; label: string; url: string; format: string }>;
}

export interface CatalogEpisode {
  id: string;
  season: number;
  episode: number;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  overview: string;
  stillUrl: string;
  thumbnailUrl: string;
  airDate?: string;
  runtime?: number;
  runtimeMins?: number;
  rating?: number;
}

function transformRawItemToFeaturedMovie(m: any): FeaturedMovie {
  const ratingVal = typeof m.rating === 'number' ? m.rating : parseFloat(m.imdbRating || m.rating || '7.5');
  const yearVal = typeof m.releaseYear === 'number' ? m.releaseYear : parseInt(m.year || '2024', 10);
  const runtime =
    typeof m.runtimeMins === 'number'
      ? m.runtimeMins
      : parseInt(String(m.runtime || '120 min').replace(/[^0-9]/g, ''), 10) || 120;
  const resolvedQuality = m.maxQuality || m.quality || (yearVal >= 2022 ? '4K UHD' : '1080p');
  const genres = Array.isArray(m.genres) ? m.genres : Array.isArray(m.genre) ? m.genre : ['Cinema'];
  const isAnime = genres.some((g: string) => g.toLowerCase() === 'anime') || m.mediaType === 'anime';
  const rawType = isAnime ? 'anime' : m.mediaType === 'series' || m.mediaType === 'tv' ? 'tv' : 'movie';

  return {
    id: String(m.id || m.imdb_id || `m_${Math.random()}`),
    title: m.title || m.name || 'Untitled',
    originalTitle: m.originalTitle,
    originalLanguage: m.originalLanguage,
    originCountry: m.originCountry,
    rank: typeof m.rank === 'number' ? m.rank : undefined,
    subtitle: m.subtitle || m.tagline || (m.overview ? m.overview.slice(0, 90) + '...' : undefined),
    overview: m.overview || m.description || 'No overview available.',
    backdropUrl: m.backdropUrl || m.background || m.posterUrl || '',
    posterUrl: m.posterUrl || m.poster || '',
    logoUrl: m.logoUrl,
    matchScore:
      m.matchScore || Math.min(99, Math.max(82, Math.round((isNaN(ratingVal) ? 7.5 : ratingVal) * 10 + 5))),
    rating: isNaN(ratingVal) ? 7.8 : ratingVal,
    releaseYear: isNaN(yearVal) ? 2024 : yearVal,
    runtimeMins: isNaN(runtime) ? 120 : runtime,
    genres,
    quality: resolvedQuality,
    maxQuality: resolvedQuality,
    mediaType: rawType,
    mediaSubtype: m.mediaSubtype || (rawType === 'anime' && m.originCountry === 'CN' ? 'donghua' : rawType),
    canonicalKey: m.canonicalKey,
    externalIds: m.externalIds || {
      ...(m.imdb_id ? { imdb: String(m.imdb_id) } : {}),
      ...(m.tmdb_id ? { tmdb: String(m.tmdb_id) } : {}),
      ...(m.anilist_id ? { anilist: String(m.anilist_id) } : {}),
    },
    seasonsCount: m.seasonsCount,
    trailerYoutubeId: m.trailerYoutubeId,
    officialWatchLinks: Array.isArray(m.officialWatchLinks) ? m.officialWatchLinks : undefined,
    nextEpisodeAirDate: typeof m.nextEpisodeAirDate === 'string' ? m.nextEpisodeAirDate : undefined,
    countdownDays: typeof m.countdownDays === 'number' ? m.countdownDays : undefined,
    cast: Array.isArray(m.cast) ? m.cast : undefined,
    castProfiles: Array.isArray(m.castProfiles) ? m.castProfiles : undefined,
    director: Array.isArray(m.director) ? m.director : undefined,
    imdbRating: typeof m.imdbRating === 'number' ? m.imdbRating : undefined,
    rtCriticsScore: typeof m.rtCriticsScore === 'number' ? m.rtCriticsScore : undefined,
    rtAudienceScore: typeof m.rtAudienceScore === 'number' ? m.rtAudienceScore : undefined,
    isUpcoming: Boolean(m.isUpcoming),
    hasDirectStream: Boolean(m.hasDirectStream),
    releaseDate: typeof m.releaseDate === 'string' ? m.releaseDate : undefined,
    collection: m.collection,
  };
}

const providerResolveCache = new Map<string, { expiresAt: number; data: any }>();
const providerResolveInFlight = new Map<string, Promise<any>>();

export class CatalogClient {
  static async checkEngineHealth(): Promise<EngineHealth | null> {
    try {
      const resp = await fetch('/api/engine/health');
      if (!resp.ok) return null;
      const data = await resp.json();
      if (!data || data.status !== 'healthy') return null;
      return data;
    } catch {
      return null;
    }
  }

  static async fetchItemById(
    id: string,
    typeHint?: 'movie' | 'tv' | 'anime'
  ): Promise<FeaturedMovie | null> {
    try {
      const qs = typeHint ? `?type=${encodeURIComponent(typeHint)}` : '';
      const resp = await fetch(`/api/catalog/item/${encodeURIComponent(id)}${qs}`);
      if (!resp.ok) return null;
      const raw = await resp.json();
      if (!raw || raw.found === false || !raw.title) return null;
      return transformRawItemToFeaturedMovie(raw);
    } catch {
      return null;
    }
  }

  static async resolveProviders(params: {
    id?: string;
    mediaType: 'movie' | 'tv' | 'anime';
    title?: string;
    originalTitle?: string;
    year?: number;
    season?: number;
    episode?: number;
    imdbId?: string;
    tmdbId?: string;
    anilistId?: string;
    preferredDub?: string;
    preferredCandidateProvider?: string;
    preferredCandidateId?: string;
  }): Promise<{
    found: boolean;
    titleMatched?: boolean;
    matchedTitle?: string;
    matchedYear?: number;
    repaired?: boolean;
    tmdbId?: string | null;
    anilistId?: string | null;
    imdbId?: string | null;
    externalIds: Record<string, string>;
    alternateCandidates?: Array<{
      provider: string;
      providerMediaId: string;
      title: string;
      year?: number;
      mediaType?: string;
      score: number;
    }>;
    servers: Array<{
      id: string;
      label: string;
      configured?: boolean;
      available: boolean;
      reason?: string;
      matchedTitle?: string;
      matchedYear?: number;
      matchConfidence?: number;
      method: string;
      provider?: string;
      providerMediaId?: string;
      url: string | null;
      directStreamUrl?: string | null;
      quality?: string | null;
      availableQualities?: Array<{ quality: string; resolution: string; url: string; directUrl: string }>;
      availableDubs?: Array<{ id: string; language: string; label: string }>;
      subtitles?: Array<{ id?: string; language: string; label: string; url: string; format: string }>;
    }>;
  } | null> {
    const cacheKey = `${params.mediaType}::${params.id || ''}::${(params.title || '').toLowerCase()}::${params.season || 1}:${params.episode || 1}::${params.preferredDub || ''}::${params.preferredCandidateProvider || ''}:${params.preferredCandidateId || ''}`;
    const cached = providerResolveCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const inFlight = providerResolveInFlight.get(cacheKey);
    if (inFlight) {
      return inFlight;
    }

    const reqPromise = (async () => {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 28_000) : null;
      try {
        const resp = await fetch('/api/providers/resolve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
          ...(controller ? { signal: controller.signal } : {}),
        });
        if (!resp.ok) return null;
        const data = await resp.json();
        if (data?.servers?.some((s: any) => s.id === 'moviebox-rust' && s.available)) {
          providerResolveCache.set(cacheKey, { expiresAt: Date.now() + 90_000, data });
        }
        return data;
      } catch {
        return null;
      } finally {
        if (timer) clearTimeout(timer);
        providerResolveInFlight.delete(cacheKey);
      }
    })();

    providerResolveInFlight.set(cacheKey, reqPromise);
    return reqPromise;
  }

  static async fetchHomeRails(): Promise<CatalogHomeRails | null> {
    if (isStandaloneMode()) {
      return await StandaloneNativeEngine.getStandaloneHomeRails();
    }

    try {
      const resp = await fetch(getApiBaseUrl('/api/catalog/home'));
      if (resp.ok) {
        const raw = await resp.json();
        return {
          heroSpotlight: (raw.heroSpotlight || []).map(transformRawItemToFeaturedMovie),
          latestReleases: (raw.latestReleases || []).map(transformRawItemToFeaturedMovie),
          highlights: (raw.highlights || []).map(transformRawItemToFeaturedMovie),
          trending: (raw.trending || []).map(transformRawItemToFeaturedMovie),
          top10: (raw.top10 || []).map(transformRawItemToFeaturedMovie),
          airingThisWeek: (raw.airingThisWeek || []).map(transformRawItemToFeaturedMovie),
          thisYear: (raw.thisYear || []).map(transformRawItemToFeaturedMovie),
          hybridMatches: (raw.hybridMatches || []).map(transformRawItemToFeaturedMovie),
          hollywood: (raw.hollywood || []).map(transformRawItemToFeaturedMovie),
          panIndia: (raw.panIndia || []).map(transformRawItemToFeaturedMovie),
          bollywood: (raw.bollywood || []).map(transformRawItemToFeaturedMovie),
          southIndian: (raw.southIndian || []).map(transformRawItemToFeaturedMovie),
          anime: (raw.anime || []).map(transformRawItemToFeaturedMovie),
          donghua: (raw.donghua || []).map(transformRawItemToFeaturedMovie),
          classics: (raw.classics || []).map(transformRawItemToFeaturedMovie),
          kdrama: (raw.kdrama || []).map(transformRawItemToFeaturedMovie),
          upcoming: (raw.upcoming || []).map(transformRawItemToFeaturedMovie),
          genres: {
            action: (raw.genres?.action || []).map(transformRawItemToFeaturedMovie),
            scifi: (raw.genres?.scifi || []).map(transformRawItemToFeaturedMovie),
            thriller: (raw.genres?.thriller || []).map(transformRawItemToFeaturedMovie),
            horror: (raw.genres?.horror || []).map(transformRawItemToFeaturedMovie),
            comedy: (raw.genres?.comedy || []).map(transformRawItemToFeaturedMovie),
            drama: (raw.genres?.drama || []).map(transformRawItemToFeaturedMovie),
            romanceDrama: (raw.genres?.romanceDrama || raw.genres?.drama || []).map(transformRawItemToFeaturedMovie),
          },
        };
      }
    } catch {
      // Quiet fallback to direct Standalone Engine
    }

    return await StandaloneNativeEngine.getStandaloneHomeRails();
  }

  static async fetchDiscoverPage(params: {
    category?: string;
    genre?: string;
    origin?: 'all' | 'JP' | 'CN';
    sort?: 'latest' | 'popular' | 'top_rated' | 'classic';
    page?: number;
    limit?: number;
  }): Promise<{ items: FeaturedMovie[]; hasMore: boolean; page: number }> {
    try {
      const qs = new URLSearchParams();
      if (params.category && params.category !== 'all') qs.set('category', params.category);
      if (params.genre && params.genre !== 'All') qs.set('genre', params.genre);
      if (params.origin && params.origin !== 'all') qs.set('origin', params.origin);
      if (params.sort) qs.set('sort', params.sort);
      qs.set('page', String(params.page || 1));
      qs.set('limit', String(params.limit || 24));
      const resp = await fetch(`/api/catalog/discover?${qs.toString()}`);
      if (!resp.ok) return { items: [], hasMore: false, page: params.page || 1 };
      const data = await resp.json();
      return {
        items: (data.items || []).map(transformRawItemToFeaturedMovie),
        hasMore: Boolean(data.hasMore),
        page: Number(data.page || params.page || 1),
      };
    } catch {
      return { items: [], hasMore: false, page: params.page || 1 };
    }
  }

  static async fetchLatestPillar(
    type: 'all' | 'movie' | 'tv' | 'anime' | 'donghua' = 'all',
    page = 1,
    limit = 24
  ): Promise<{ items: FeaturedMovie[]; hasMore: boolean; page: number; total: number }> {
    try {
      const resp = await fetch(
        `/api/catalog/latest?type=${encodeURIComponent(type)}&page=${page}&limit=${limit}`
      );
      if (!resp.ok) return { items: [], hasMore: false, page, total: 0 };
      const data = await resp.json();
      return {
        items: (data.items || []).map(transformRawItemToFeaturedMovie),
        hasMore: Boolean(data.hasMore),
        page: Number(data.page || page),
        total: Number(data.total || 0),
      };
    } catch {
      return { items: [], hasMore: false, page, total: 0 };
    }
  }

  static async verifyPlaybackIds(params: {
    id: string;
    mediaType?: 'movie' | 'tv' | 'anime';
    title?: string;
    year?: number;
  }): Promise<{
    verified: boolean;
    titleMatched: boolean;
    repaired: boolean;
    tmdbId?: string;
    anilistId?: string;
    imdbId?: string;
    matchedTitle?: string;
    tokenOverlap?: number;
  } | null> {
    try {
      const qs = new URLSearchParams();
      if (params.mediaType) qs.set('mediaType', params.mediaType);
      if (params.title) qs.set('title', params.title);
      if (params.year) qs.set('year', String(params.year));
      const queryStr = qs.toString();
      const resp = await fetch(
        `/api/catalog/verify-playback-ids/${encodeURIComponent(params.id)}${queryStr ? `?${queryStr}` : ''}`
      );
      if (!resp.ok) return null;
      return await resp.json();
    } catch {
      return null;
    }
  }

  static async fetchMoviesHub(): Promise<{
    heroSpotlight: FeaturedMovie[];
    nowPlaying: FeaturedMovie[];
    popular: FeaturedMovie[];
    topRated: FeaturedMovie[];
    upcoming?: FeaturedMovie[];
    bollywood: FeaturedMovie[];
    southIndian: FeaturedMovie[];
    hollywood: FeaturedMovie[];
    allGenres?: Array<{ slug: string; label: string; items: FeaturedMovie[] }>;
  } | null> {
    if (isStandaloneMode()) {
      const rails = await StandaloneNativeEngine.getStandaloneHomeRails();
      return {
        heroSpotlight: rails.heroSpotlight,
        nowPlaying: rails.latestReleases,
        popular: rails.trending,
        topRated: rails.top10,
        bollywood: rails.bollywood,
        southIndian: rails.southIndian,
        hollywood: rails.hollywood,
      };
    }
    try {
      const resp = await fetch(getApiBaseUrl('/api/catalog/movies'));
      if (!resp.ok) return null;
      const raw = await resp.json();
      return {
        heroSpotlight: (raw.heroSpotlight || []).map(transformRawItemToFeaturedMovie),
        nowPlaying: (raw.nowPlaying || []).map(transformRawItemToFeaturedMovie),
        popular: (raw.popular || []).map(transformRawItemToFeaturedMovie),
        topRated: (raw.topRated || []).map(transformRawItemToFeaturedMovie),
        upcoming: (raw.upcoming || []).map(transformRawItemToFeaturedMovie),
        bollywood: (raw.bollywood || []).map(transformRawItemToFeaturedMovie),
        southIndian: (raw.southIndian || []).map(transformRawItemToFeaturedMovie),
        hollywood: (raw.hollywood || []).map(transformRawItemToFeaturedMovie),
        allGenres: Array.isArray(raw.allGenres)
          ? raw.allGenres.map((g: any) => ({
              slug: String(g.slug),
              label: String(g.label),
              items: (g.items || []).map(transformRawItemToFeaturedMovie),
            }))
          : [],
      };
    } catch {
      return null;
    }
  }

  static async fetchTvHub(): Promise<{
    heroSpotlight: FeaturedMovie[];
    airingToday: FeaturedMovie[];
    popular: FeaturedMovie[];
    topRated: FeaturedMovie[];
    upcoming?: FeaturedMovie[];
    kdrama: FeaturedMovie[];
    scifi: FeaturedMovie[];
    allGenres?: Array<{ slug: string; label: string; items: FeaturedMovie[] }>;
  } | null> {
    if (isStandaloneMode()) {
      const rails = await StandaloneNativeEngine.getStandaloneHomeRails();
      return {
        heroSpotlight: rails.heroSpotlight,
        airingToday: rails.kdrama,
        popular: rails.kdrama,
        topRated: rails.kdrama,
        kdrama: rails.kdrama,
        scifi: rails.genres.scifi,
      };
    }
    try {
      const resp = await fetch(getApiBaseUrl('/api/catalog/tv'));
      if (!resp.ok) return null;
      const raw = await resp.json();
      return {
        heroSpotlight: (raw.heroSpotlight || []).map(transformRawItemToFeaturedMovie),
        airingToday: (raw.airingToday || []).map(transformRawItemToFeaturedMovie),
        popular: (raw.popular || []).map(transformRawItemToFeaturedMovie),
        topRated: (raw.topRated || []).map(transformRawItemToFeaturedMovie),
        upcoming: (raw.upcoming || []).map(transformRawItemToFeaturedMovie),
        kdrama: (raw.kdrama || []).map(transformRawItemToFeaturedMovie),
        scifi: (raw.scifi || []).map(transformRawItemToFeaturedMovie),
        allGenres: Array.isArray(raw.allGenres)
          ? raw.allGenres.map((g: any) => ({
              slug: String(g.slug),
              label: String(g.label),
              items: (g.items || []).map(transformRawItemToFeaturedMovie),
            }))
          : [],
      };
    } catch {
      return null;
    }
  }

  static async fetchAnimeHub(): Promise<{
    heroSpotlight: FeaturedMovie[];
    trending: FeaturedMovie[];
    donghua?: FeaturedMovie[];
    popular: FeaturedMovie[];
    upcoming?: FeaturedMovie[];
    action: FeaturedMovie[];
    fantasy: FeaturedMovie[];
    cultivation?: FeaturedMovie[];
    allGenres?: Array<{ slug: string; label: string; items: FeaturedMovie[] }>;
  } | null> {
    if (isStandaloneMode()) {
      return await StandaloneNativeEngine.getStandaloneAnimeHub();
    }
    try {
      const resp = await fetch(getApiBaseUrl('/api/catalog/anime'));
      if (!resp.ok) return await StandaloneNativeEngine.getStandaloneAnimeHub();
      const raw = await resp.json();
      return {
        heroSpotlight: (raw.heroSpotlight || []).map(transformRawItemToFeaturedMovie),
        trending: (raw.trending || []).map(transformRawItemToFeaturedMovie),
        donghua: (raw.donghua || []).map(transformRawItemToFeaturedMovie),
        popular: (raw.popular || []).map(transformRawItemToFeaturedMovie),
        upcoming: (raw.upcoming || []).map(transformRawItemToFeaturedMovie),
        action: (raw.action || []).map(transformRawItemToFeaturedMovie),
        fantasy: (raw.fantasy || []).map(transformRawItemToFeaturedMovie),
        cultivation: (raw.cultivation || []).map(transformRawItemToFeaturedMovie),
        allGenres: Array.isArray(raw.allGenres)
          ? raw.allGenres.map((g: any) => ({
              slug: String(g.slug),
              label: String(g.label),
              items: (g.items || []).map(transformRawItemToFeaturedMovie),
            }))
          : [],
      };
    } catch {
      return await StandaloneNativeEngine.getStandaloneAnimeHub();
    }
  }

  static async fetchDonghuaHub(): Promise<{
    heroSpotlight: FeaturedMovie[];
    airingSchedule: FeaturedMovie[];
    popular: FeaturedMovie[];
    topRated: FeaturedMovie[];
    wuxiaAction?: FeaturedMovie[];
    classicArchive?: FeaturedMovie[];
  } | null> {
    if (isStandaloneMode()) {
      return await StandaloneNativeEngine.getStandaloneDonghuaHub();
    }
    try {
      const resp = await fetch(getApiBaseUrl('/api/catalog/donghua'));
      if (!resp.ok) return await StandaloneNativeEngine.getStandaloneDonghuaHub();
      const raw = await resp.json();
      return {
        heroSpotlight: (raw.heroSpotlight || []).map(transformRawItemToFeaturedMovie),
        airingSchedule: (raw.airingSchedule || []).map(transformRawItemToFeaturedMovie),
        popular: (raw.popular || []).map(transformRawItemToFeaturedMovie),
        topRated: (raw.topRated || []).map(transformRawItemToFeaturedMovie),
        wuxiaAction: (raw.wuxiaAction || []).map(transformRawItemToFeaturedMovie),
        classicArchive: (raw.classicArchive || []).map(transformRawItemToFeaturedMovie),
      };
    } catch {
      return await StandaloneNativeEngine.getStandaloneDonghuaHub();
    }
  }

  static async fetchLiveChannels(params: {
    country?: string;
    language?: string;
    category?: string;
    q?: string;
    httpsOnly?: boolean;
    page?: number;
    limit?: number;
  } = {}): Promise<{
    channels: Array<{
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
    }>;
    total: number;
    hasMore: boolean;
    facets: { countries: string[]; languages: string[]; categories: string[] };
  } | null> {
    if (isStandaloneMode()) {
      return await StandaloneNativeEngine.fetchStandaloneLiveChannels(params);
    }
    try {
      const qs = new URLSearchParams();
      qs.set('country', params.country ?? 'ALL');
      if (params.language) qs.set('language', params.language);
      if (params.category) qs.set('category', params.category);
      if (params.q) qs.set('q', params.q);
      if (params.httpsOnly) qs.set('httpsOnly', 'true');
      qs.set('page', String(params.page || 1));
      qs.set('limit', String(params.limit || 240));
      const resp = await fetch(getApiBaseUrl(`/api/live/channels?${qs.toString()}`));
      if (!resp.ok) return await StandaloneNativeEngine.fetchStandaloneLiveChannels(params);
      return await resp.json();
    } catch {
      return await StandaloneNativeEngine.fetchStandaloneLiveChannels(params);
    }
  }

  static async fetchLiveEpg(): Promise<{
    configured: boolean;
    programs: Array<{
      channelId: string;
      title: string;
      description: string;
      startIso: string;
      stopIso: string;
    }>;
  }> {
    if (isStandaloneMode()) {
      const progs = await StandaloneNativeEngine.fetchStandaloneTvMazeSchedule();
      return { configured: progs.length > 0, programs: progs };
    }
    try {
      const resp = await fetch(getApiBaseUrl('/api/live/epg'));
      if (!resp.ok) return { configured: false, programs: [] };
      return await resp.json();
    } catch {
      return { configured: false, programs: [] };
    }
  }

  static async fetchDetails(type: 'movie' | 'tv' | 'anime', id: string): Promise<FeaturedMovie | null> {
    try {
      const resp = await fetch(`/api/catalog/meta/${type}/${encodeURIComponent(id)}`);
      if (!resp.ok) return null;
      const raw = await resp.json();
      if (!raw || raw.found === false || !raw.title) return null;
      return transformRawItemToFeaturedMovie(raw);
    } catch {
      return null;
    }
  }

  static async fetchSimilar(
    type: 'movie' | 'tv' | 'anime',
    id: string,
    limit = 16
  ): Promise<FeaturedMovie[]> {
    try {
      const resp = await fetch(`/api/catalog/similar/${type}/${encodeURIComponent(id)}?limit=${limit}`);
      if (!resp.ok) return [];
      const data = await resp.json();
      return (data.items || []).map(transformRawItemToFeaturedMovie);
    } catch {
      return [];
    }
  }

  static async computeBlend(params: {
    firstId: string;
    secondId: string;
    mediaTypeFilter?: 'all' | 'movie' | 'tv' | 'anime';
    limit?: number;
  }): Promise<{
    firstItem: FeaturedMovie | null;
    secondItem: FeaturedMovie | null;
    results: Array<
      FeaturedMovie & { blendScore: number; pickAShare: number; pickBShare: number; blendReason: string }
    >;
  }> {
    try {
      const resp = await fetch('/api/ml/blend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (!resp.ok) return { firstItem: null, secondItem: null, results: [] };
      const data = await resp.json();
      return {
        firstItem: data.firstItem ? transformRawItemToFeaturedMovie(data.firstItem) : null,
        secondItem: data.secondItem ? transformRawItemToFeaturedMovie(data.secondItem) : null,
        results: (data.results || []).map((r: any) => ({
          ...transformRawItemToFeaturedMovie(r),
          blendScore: Number(r.blendScore || 0.7),
          pickAShare: Number(r.pickAShare || 50),
          pickBShare: Number(r.pickBShare || 50),
          blendReason: String(r.blendReason || 'Balanced cross-title match'),
        })),
      };
    } catch {
      return { firstItem: null, secondItem: null, results: [] };
    }
  }

  static async resolveCanonicalId(params: {
    mediaType: 'movie' | 'tv' | 'anime';
    title: string;
    year?: number;
    imdbId?: string;
  }): Promise<{ tmdbId?: string; imdbId?: string; anilistId?: string }> {
    try {
      const qs = new URLSearchParams();
      qs.set('mediaType', params.mediaType);
      qs.set('title', params.title);
      if (params.year) qs.set('year', String(params.year));
      if (params.imdbId) qs.set('imdbId', params.imdbId);
      const resp = await fetch(`/api/catalog/resolve-id?${qs.toString()}`);
      if (!resp.ok) return {};
      return await resp.json();
    } catch {
      return {};
    }
  }

  static async searchCatalog(query: string): Promise<FeaturedMovie[]> {
    const clean = query.trim();
    if (!clean) return [];
    if (isStandaloneMode()) {
      return await StandaloneNativeEngine.searchStandaloneCatalog(clean);
    }
    try {
      const resp = await fetch(getApiBaseUrl(`/api/search?q=${encodeURIComponent(clean)}`));
      if (!resp.ok) return await StandaloneNativeEngine.searchStandaloneCatalog(clean);
      const data = await resp.json();
      const mapped = (data.results || []).map(transformRawItemToFeaturedMovie);
      if (typeof window !== 'undefined' && typeof fetch === 'function' && !isStandaloneMode()) {
        void fetch(getApiBaseUrl('/api/analytics/event'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'search',
            query: clean,
            resultCount: mapped.length,
            path: window.location.pathname || '/',
          }),
        }).catch(() => {});
      }
      return mapped;
    } catch {
      return await StandaloneNativeEngine.searchStandaloneCatalog(clean);
    }
  }

  static async searchAllTabs(query: string): Promise<{
    items: FeaturedMovie[];
    people: PersonSummary[];
    collections: CollectionSummary[];
  }> {
    if (!query.trim()) return { items: [], people: [], collections: [] };
    if (isStandaloneMode()) {
      const items = await StandaloneNativeEngine.searchStandaloneCatalog(query.trim());
      return { items, people: [], collections: [] };
    }
    try {
      const resp = await fetch(getApiBaseUrl(`/api/search?q=${encodeURIComponent(query)}`));
      if (!resp.ok) {
        const items = await StandaloneNativeEngine.searchStandaloneCatalog(query.trim());
        return { items, people: [], collections: [] };
      }
      const data = await resp.json();
      return {
        items: (data.results || []).map(transformRawItemToFeaturedMovie),
        people: data.people || [],
        collections: data.collections || [],
      };
    } catch {
      const items = await StandaloneNativeEngine.searchStandaloneCatalog(query.trim());
      return { items, people: [], collections: [] };
    }
  }

  static async fetchGenrePage(params: {
    mediaType: 'movie' | 'tv' | 'anime';
    slug: string;
    sort?: string;
    industry?: string;
    page?: number;
  }): Promise<{ items: FeaturedMovie[]; hasMore: boolean; page: number; total: number }> {
    try {
      const qs = new URLSearchParams();
      if (params.sort) qs.set('sort', params.sort);
      if (params.industry) qs.set('industry', params.industry);
      qs.set('page', String(params.page || 1));
      const resp = await fetch(
        `/api/catalog/genre/${params.mediaType}/${encodeURIComponent(params.slug)}?${qs.toString()}`
      );
      if (!resp.ok) return { items: [], hasMore: false, page: params.page || 1, total: 0 };
      const data = await resp.json();
      return {
        items: (data.items || []).map(transformRawItemToFeaturedMovie),
        hasMore: Boolean(data.hasMore),
        page: Number(data.page || params.page || 1),
        total: Number(data.total || 0),
      };
    } catch {
      return { items: [], hasMore: false, page: params.page || 1, total: 0 };
    }
  }

  static async fetchTrendingPage(params: {
    window?: 'day' | 'week';
    mediaType?: 'all' | 'movie' | 'tv' | 'anime';
    page?: number;
  }): Promise<FeaturedMovie[]> {
    if (isStandaloneMode()) {
      const rails = await StandaloneNativeEngine.getStandaloneHomeRails();
      return params.mediaType === 'anime' ? rails.anime : rails.trending;
    }
    try {
      const qs = new URLSearchParams();
      if (params.window) qs.set('window', params.window);
      if (params.mediaType) qs.set('mediaType', params.mediaType);
      if (params.page) qs.set('page', String(params.page));
      const resp = await fetch(getApiBaseUrl(`/api/catalog/trending?${qs.toString()}`));
      if (!resp.ok) {
        const rails = await StandaloneNativeEngine.getStandaloneHomeRails();
        return params.mediaType === 'anime' ? rails.anime : rails.trending;
      }
      const data = await resp.json();
      return (data.items || []).map(transformRawItemToFeaturedMovie);
    } catch {
      const rails = await StandaloneNativeEngine.getStandaloneHomeRails();
      return params.mediaType === 'anime' ? rails.anime : rails.trending;
    }
  }

  static async fetchCollections(query?: string): Promise<CollectionSummary[]> {
    try {
      const qs = query ? `?q=${encodeURIComponent(query)}` : '';
      const resp = await fetch(`/api/catalog/collections${qs}`);
      if (!resp.ok) return [];
      const data = await resp.json();
      return (data.collections || []).map((c: any) => ({
        ...c,
        parts: Array.isArray(c.parts) ? c.parts.map(transformRawItemToFeaturedMovie) : undefined,
      }));
    } catch {
      return [];
    }
  }

  static async fetchCollectionDetail(id: number | string): Promise<(CollectionSummary & { parts: FeaturedMovie[] }) | null> {
    try {
      const resp = await fetch(`/api/catalog/collections/${encodeURIComponent(String(id))}`);
      if (!resp.ok) return null;
      const data = await resp.json();
      if (!data.collection) return null;
      return {
        ...data.collection,
        parts: (data.collection.parts || []).map(transformRawItemToFeaturedMovie),
      };
    } catch {
      return null;
    }
  }

  static async fetchPeople(mode: 'popular' | 'trending' = 'popular', page = 1): Promise<PersonSummary[]> {
    try {
      const resp = await fetch(`/api/catalog/people?mode=${mode}&page=${page}`);
      if (!resp.ok) return [];
      const data = await resp.json();
      return data.people || [];
    } catch {
      return [];
    }
  }

  static async fetchPersonDetail(id: number | string): Promise<{
    id: number;
    name: string;
    biography: string;
    birthday?: string;
    placeOfBirth?: string;
    department: string;
    profileUrl: string;
    actingCredits: FeaturedMovie[];
    directingCredits: FeaturedMovie[];
  } | null> {
    try {
      const resp = await fetch(`/api/catalog/person/${encodeURIComponent(String(id))}`);
      if (!resp.ok) return null;
      const data = await resp.json();
      if (!data.person) return null;
      return {
        ...data.person,
        actingCredits: (data.person.actingCredits || []).map(transformRawItemToFeaturedMovie),
        directingCredits: (data.person.directingCredits || []).map(transformRawItemToFeaturedMovie),
      };
    } catch {
      return null;
    }
  }

  static async fetchEditorialPlaylists(): Promise<Array<{
    id: string;
    title: string;
    description: string;
    curator: string;
    moodTag: string;
    items: FeaturedMovie[];
  }>> {
    try {
      const resp = await fetch('/api/catalog/playlists');
      if (!resp.ok) return [];
      const data = await resp.json();
      return (data.playlists || []).map((pl: any) => ({
        ...pl,
        items: (pl.items || []).map(transformRawItemToFeaturedMovie),
      }));
    } catch {
      return [];
    }
  }

  static async fetchEpisodes(
    mediaType: 'movie' | 'tv' | 'anime',
    id: string,
    season = 1
  ): Promise<{
    episodes: CatalogEpisode[];
    seasons: number[];
    mappings?: { tmdbId?: string; imdbId?: string; anilistId?: string };
  }> {
    if (isStandaloneMode() && mediaType !== 'movie') {
      const eps = await StandaloneNativeEngine.fetchStandaloneEpisodes(mediaType, id, season);
      return { episodes: eps, seasons: [1, 2] };
    }
    try {
      const resp = await fetch(getApiBaseUrl(`/api/catalog/${mediaType}/${encodeURIComponent(id)}/episodes?season=${season}`));
      if (!resp.ok) return { episodes: [], seasons: [1] };
      return await resp.json();
    } catch {
      return { episodes: [], seasons: [1] };
    }
  }

  static async searchEngine(query: string): Promise<EngineSearchResult[]> {
    if (!query.trim()) return [];
    try {
      const resp = await fetch(`/api/engine/search?q=${encodeURIComponent(query)}&provider=auto`);
      if (!resp.ok) return [];
      const data = await resp.json();
      return data.results || [];
    } catch {
      return [];
    }
  }

  static async resolvePlay(
    title: string,
    year?: number,
    season = 1,
    episode = 1,
    preferredDub?: string,
    imdbId?: string,
    mediaType: 'movie' | 'tv' | 'series' | 'anime' = 'movie'
  ): Promise<ResolvedPlayData | null> {
    try {
      const resp = await fetch('/api/catalog/resolve-play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, year, season, episode, preferredDub, imdbId, mediaType }),
      });
      if (!resp.ok) return null;
      const data = await resp.json();
      if (!data || data.found === false || !data.streamUrl) return null;
      return data;
    } catch {
      return null;
    }
  }
}
