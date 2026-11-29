import {
  CanonicalMediaItem,
  CanonicalMediaType,
  ExternalIdSource,
  MediaSubtype,
  OfficialWatchLink,
} from './types';

export interface RawProviderCatalogRecord {
  source: ExternalIdSource | 'stremio' | 'cinemeta';
  externalId: string;
  mediaType?: CanonicalMediaType | 'series';
  mediaSubtype?: MediaSubtype;
  originCountry?: string;
  originalLanguage?: string;
  title: string;
  originalTitle?: string;
  releaseYear?: number | string;
  posterUrl?: string | null;
  backdropUrl?: string | null;
  overview?: string | null;
  genres?: string[];
  ratingAvg?: number;
  maxQuality?: string;
  runtimeMins?: number;
  matchScore?: number;
  seasonsCount?: number;
  trailerYoutubeId?: string | null;
  officialWatchLinks?: OfficialWatchLink[];
  nextEpisodeAirDate?: string;
  extraExternalIds?: Partial<Record<ExternalIdSource, string>>;
}

const QUALITY_RANK: Record<string, number> = {
  '4K UHD': 4,
  '4K': 4,
  '2160p': 4,
  '1080p FHD': 3,
  '1080p': 3,
  '720p HD': 2,
  '720p': 2,
  '480p SD': 1,
  '480p': 1,
};

function getQualityScore(q?: string): number {
  if (!q) return 0;
  return QUALITY_RANK[q] ?? (q.toLowerCase().includes('4k') ? 4 : q.includes('1080') ? 3 : 1);
}

/**
 * Deterministic title normalization for canonical deduplication
 */
export function normalizeTitleForKey(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-');
}

export function normalizeMediaType(
  rawType?: CanonicalMediaType | 'series' | string,
  genres: string[] = []
): CanonicalMediaType {
  const t = (rawType || '').toLowerCase();
  if (t === 'anime') return 'anime';
  if (t === 'tv' || t === 'series') {
    const hasAnimeGenre = genres.some((g) => g.toLowerCase() === 'anime');
    return hasAnimeGenre ? 'anime' : 'tv';
  }
  return 'movie';
}

export function computeCanonicalKey(
  mediaType: CanonicalMediaType,
  title: string,
  releaseYear?: number
): string {
  return `${mediaType}::${normalizeTitleForKey(title)}::${releaseYear || 'unknown'}`;
}

/**
 * Deterministic UUID v4-shaped identifier derived from canonicalKey when DB UUID isn't supplied yet
 */
export function deterministicCanonicalUuid(canonicalKey: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;
  for (let i = 0; i < canonicalKey.length; i++) {
    const ch = canonicalKey.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  const hex3 = ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0');
  const hex4 = ((h1 + h2) >>> 0).toString(16).padStart(8, '0');
  return `${hex1}-${hex2.slice(0, 4)}-4${hex2.slice(5, 8)}-8${hex3.slice(1, 4)}-${hex3.slice(4, 8)}${hex4}`;
}

function isValidArtworkUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined' || trimmed.includes('/null')) return false;
  return true;
}

/**
 * Jellyfin-inspired Crosswalk Normalizer
 * Merges multi-provider catalog entries into 1 Canonical UUID + media_external_ids
 */
export class CrosswalkNormalizer {
  private byCanonicalKey = new Map<string, CanonicalMediaItem>();
  private externalIndex = new Map<string, string>(); // `${source}:${externalId}` -> canonicalKey

  constructor(initialItems: CanonicalMediaItem[] = []) {
    for (const item of initialItems) {
      this.registerCanonical(item);
    }
  }

  private registerCanonical(item: CanonicalMediaItem): void {
    this.byCanonicalKey.set(item.canonicalKey, item);
    const tmdbNamespace: ExternalIdSource = item.mediaType === 'movie' ? 'tmdb_movie' : 'tmdb_tv';
    for (const [src, extId] of Object.entries(item.externalIds)) {
      if (!extId) continue;
      if (src === 'tmdb') {
        // Scope bare TMDB IDs by mediaType so a TMDB movie ID NEVER collides with a TMDB TV ID
        this.externalIndex.set(`tmdb:${item.mediaType}:${extId}`, item.canonicalKey);
        this.externalIndex.set(`${tmdbNamespace}:${extId}`, item.canonicalKey);
      } else {
        this.externalIndex.set(`${src}:${extId}`, item.canonicalKey);
      }
    }
  }

  ingest(raw: RawProviderCatalogRecord): CanonicalMediaItem {
    const genres = Array.isArray(raw.genres) ? raw.genres : [];
    const mediaType = normalizeMediaType(raw.mediaType, genres);
    const parsedYear =
      typeof raw.releaseYear === 'number'
        ? raw.releaseYear
        : parseInt(String(raw.releaseYear || '2024'), 10) || 2024;

    const tmdbNsSource: ExternalIdSource = mediaType === 'movie' ? 'tmdb_movie' : 'tmdb_tv';
    const mappedSource: ExternalIdSource =
      raw.source === 'stremio' || raw.source === 'cinemeta'
        ? raw.externalId.startsWith('tt')
          ? 'imdb'
          : tmdbNsSource
        : raw.source === 'tmdb'
          ? tmdbNsSource
          : raw.source;

    const rawExternalIds: Partial<Record<ExternalIdSource, string>> = {
      ...(raw.extraExternalIds || {}),
      [mappedSource]: raw.externalId,
    };
    const allExternalIds: Partial<Record<ExternalIdSource, string>> = {};
    for (const [k, v] of Object.entries(rawExternalIds)) {
      if (!v) continue;
      let clean = String(v).trim();
      if (k === 'tmdb' || k === 'tmdb_movie' || k === 'tmdb_tv') {
        clean = clean.replace(/^tmdb_(movie_|tv_)?/i, '');
      }
      if (k === 'anilist' || k === 'mal' || k === 'kitsu' || k === 'tvmaze') {
        clean = clean.replace(/^(anilist|mal|kitsu|tvmaze)_/i, '');
      }
      if (!clean) continue;

      if (k === 'tmdb') {
        allExternalIds.tmdb = clean;
        allExternalIds[tmdbNsSource] = clean;
      } else if (k === 'tmdb_movie' || k === 'tmdb_tv') {
        // Only copy strictly into matching namespace + scoped tmdb
        if (k === tmdbNsSource) {
          allExternalIds[k] = clean;
          allExternalIds.tmdb = clean;
        }
      } else {
        allExternalIds[k as ExternalIdSource] = clean;
      }
    }

    // 1. Check if any external ID already maps to an existing canonical item (strictly namespaced for TMDB)
    let existingKey: string | undefined;
    for (const [src, extId] of Object.entries(allExternalIds)) {
      if (!extId) continue;
      const lookupKey = src === 'tmdb' ? `tmdb:${mediaType}:${extId}` : `${src}:${extId}`;
      const hit = this.externalIndex.get(lookupKey);
      if (hit) {
        const cand = this.byCanonicalKey.get(hit);
        if (cand && cand.mediaType === mediaType) {
          existingKey = hit;
          break;
        }
      }
    }

    // 2. Fallback to normalized title + mediaType + releaseYear canonicalKey
    const computedKey = computeCanonicalKey(mediaType, raw.title, parsedYear);
    const targetKey = existingKey || computedKey;
    const existing = this.byCanonicalKey.get(targetKey);

    if (existing) {
      const mergedExternalIds = { ...existing.externalIds, ...allExternalIds };
      const bestPoster = isValidArtworkUrl(existing.posterUrl)
        ? existing.posterUrl
        : isValidArtworkUrl(raw.posterUrl)
          ? raw.posterUrl!
          : null;
      const bestBackdrop = isValidArtworkUrl(existing.backdropUrl)
        ? existing.backdropUrl
        : isValidArtworkUrl(raw.backdropUrl)
          ? raw.backdropUrl!
          : null;

      const bestQuality =
        getQualityScore(raw.maxQuality) > getQualityScore(existing.maxQuality)
          ? raw.maxQuality!
          : existing.maxQuality;

      const mergedGenres = Array.from(new Set([...existing.genres, ...genres]));
      const linkMap = new Map<string, OfficialWatchLink>();
      for (const lnk of [...(existing.officialWatchLinks || []), ...(raw.officialWatchLinks || [])]) {
        if (!lnk?.url || !lnk?.provider) continue;
        const lKey = `${lnk.provider.toLowerCase()}::${lnk.url}`;
        if (!linkMap.has(lKey)) linkMap.set(lKey, lnk);
      }

      const updated: CanonicalMediaItem = {
        ...existing,
        originalTitle: existing.originalTitle || raw.originalTitle,
        posterUrl: bestPoster,
        backdropUrl: bestBackdrop,
        overview:
          existing.overview && existing.overview !== 'No synopsis available.'
            ? existing.overview
            : raw.overview || existing.overview,
        genres: mergedGenres,
        ratingAvg: Math.max(existing.ratingAvg, raw.ratingAvg || 0),
        maxQuality: bestQuality,
        runtimeMins: existing.runtimeMins || raw.runtimeMins,
        matchScore: Math.max(existing.matchScore || 0, raw.matchScore || 0) || undefined,
        seasonsCount: existing.seasonsCount || raw.seasonsCount,
        externalIds: mergedExternalIds,
        originCountry: existing.originCountry || raw.originCountry,
        originalLanguage: existing.originalLanguage || raw.originalLanguage,
        mediaSubtype: existing.mediaSubtype || raw.mediaSubtype,
        trailerYoutubeId: existing.trailerYoutubeId || raw.trailerYoutubeId || undefined,
        officialWatchLinks: linkMap.size > 0 ? Array.from(linkMap.values()) : existing.officialWatchLinks,
        nextEpisodeAirDate: raw.nextEpisodeAirDate || existing.nextEpisodeAirDate,
      };

      this.registerCanonical(updated);
      return updated;
    }

    const item: CanonicalMediaItem = {
      id: deterministicCanonicalUuid(computedKey),
      mediaType,
      title: raw.title.trim(),
      originalTitle: raw.originalTitle,
      releaseYear: parsedYear,
      posterUrl: isValidArtworkUrl(raw.posterUrl) ? raw.posterUrl! : null,
      backdropUrl: isValidArtworkUrl(raw.backdropUrl) ? raw.backdropUrl! : null,
      overview: raw.overview || 'No synopsis available.',
      genres: genres.length > 0 ? genres : ['Cinema'],
      ratingAvg: typeof raw.ratingAvg === 'number' && !isNaN(raw.ratingAvg) ? raw.ratingAvg : 7.5,
      maxQuality: raw.maxQuality || (parsedYear >= 2020 ? '4K UHD' : '1080p'),
      canonicalKey: computedKey,
      externalIds: allExternalIds,
      runtimeMins: raw.runtimeMins,
      matchScore: raw.matchScore,
      seasonsCount: raw.seasonsCount,
      originCountry: raw.originCountry,
      originalLanguage: raw.originalLanguage,
      mediaSubtype:
        raw.mediaSubtype ||
        (mediaType === 'anime' && raw.originCountry === 'CN' ? 'donghua' : mediaType),
      trailerYoutubeId: raw.trailerYoutubeId || undefined,
      officialWatchLinks: raw.officialWatchLinks?.length ? raw.officialWatchLinks : undefined,
      nextEpisodeAirDate: raw.nextEpisodeAirDate,
    };

    this.registerCanonical(item);
    return item;
  }

  deduplicateBatch(records: RawProviderCatalogRecord[]): CanonicalMediaItem[] {
    const orderedKeys: string[] = [];
    const seen = new Set<string>();
    for (const rec of records) {
      const canonical = this.ingest(rec);
      if (!seen.has(canonical.id)) {
        seen.add(canonical.id);
        orderedKeys.push(canonical.canonicalKey);
      }
    }
    return orderedKeys.map((k) => this.byCanonicalKey.get(k)!);
  }

  getAll(): CanonicalMediaItem[] {
    return Array.from(this.byCanonicalKey.values());
  }

  findByExternalId(
    source: ExternalIdSource,
    externalId: string,
    mediaTypeHint?: CanonicalMediaType
  ): CanonicalMediaItem | null {
    const clean = externalId.replace(/^tmdb_(movie_|tv_)?|^anilist_/i, '');
    if (source === 'tmdb') {
      if (mediaTypeHint) {
        const key = this.externalIndex.get(`tmdb:${mediaTypeHint}:${clean}`);
        return key ? this.byCanonicalKey.get(key) || null : null;
      }
      const keyMovie = this.externalIndex.get(`tmdb_movie:${clean}`);
      if (keyMovie) return this.byCanonicalKey.get(keyMovie) || null;
      const keyTv = this.externalIndex.get(`tmdb_tv:${clean}`);
      return keyTv ? this.byCanonicalKey.get(keyTv) || null : null;
    }
    const key = this.externalIndex.get(`${source}:${clean}`);
    return key ? this.byCanonicalKey.get(key) || null : null;
  }
}

/**
 * Deduplicates flat frontend movie lists by external ID or canonical (title + year)
 */
export function deduplicateDisplayItems<
  T extends { id: string; title: string; releaseYear?: number; mediaType?: string }
>(items: T[]): T[] {
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const output: T[] = [];

  for (const item of items) {
    const key = `${(item.mediaType || 'movie').toLowerCase()}::${normalizeTitleForKey(item.title)}::${
      item.releaseYear || 'unknown'
    }`;
    if (seenIds.has(item.id) || seenKeys.has(key)) {
      continue;
    }
    seenIds.add(item.id);
    seenKeys.add(key);
    output.push(item);
  }

  return output;
}
