import { normalizeTitleForKey } from '@velcine/providers';
import type { CatalogMediaItem, HomeRailsResponse } from './catalog-service';
import { computeCountdownDays } from './highlight-scorer';

export interface RailCandidateItem extends CatalogMediaItem {
  releaseDate?: string;
  hasDirectStream?: boolean;
  providerSyncedAt?: string;
  bucketTags?: string[];
  popularityScore?: number;
  previousPopularity?: number;
  heatScore?: number;
  lastEpisodeAirDate?: string;
  nextEpisodeAirDate?: string;
  countdownDays?: number | null;
  voteCount?: number;
  isUpcoming?: boolean;
  mediaSubtype?: 'movie' | 'tv' | 'anime' | 'donghua';
}

export function normalizeRailTitleKey(title: string): string {
  return normalizeTitleForKey(String(title || ''));
}

export function isReleasedByDate(
  item: { releaseDate?: string; releaseYear?: number; isUpcoming?: boolean },
  todayIso: string = new Date().toISOString().slice(0, 10)
): boolean {
  if (item.isUpcoming) return false;
  if (item.releaseDate && /^\d{4}-\d{2}-\d{2}$/.test(item.releaseDate)) {
    return item.releaseDate <= todayIso;
  }
  const currentYear = parseInt(todayIso.slice(0, 4), 10);
  if (typeof item.releaseYear === 'number' && item.releaseYear > currentYear) {
    return false;
  }
  return true;
}

function getItemKeys(item: CatalogMediaItem): { id: string; titleKey: string; extKeys: string[] } {
  const id = String(item.id || '');
  const titleKey = normalizeRailTitleKey(item.title || '');
  const extKeys: string[] = [];
  const tmdbMovie = item.externalIds?.tmdb_movie;
  const tmdbTv = item.externalIds?.tmdb_tv;
  const tmdb = item.externalIds?.tmdb || (item.tmdb_id ? String(item.tmdb_id) : '');
  const imdb = item.externalIds?.imdb || item.imdb_id || '';
  const anilist = item.externalIds?.anilist || (item.anilist_id ? String(item.anilist_id) : '');
  const nsPrefix = item.mediaType === 'movie' ? 'tmdb_movie' : 'tmdb_tv';
  if (tmdbMovie) extKeys.push(`tmdb_movie:${String(tmdbMovie).replace(/^tmdb_(movie_)?/i, '')}`);
  if (tmdbTv) extKeys.push(`tmdb_tv:${String(tmdbTv).replace(/^tmdb_(tv_)?/i, '')}`);
  if (tmdb) extKeys.push(`${nsPrefix}:${String(tmdb).replace(/^tmdb_(movie_|tv_)?/i, '')}`);
  if (imdb) extKeys.push(`imdb:${imdb}`);
  if (anilist) extKeys.push(`anilist:${String(anilist).replace(/^anilist_/i, '')}`);
  return { id, titleKey, extKeys };
}

export class PageRailTracker {
  private seenIds = new Set<string>();
  private seenTitles = new Set<string>();
  private seenExternal = new Set<string>();

  has(item: CatalogMediaItem): boolean {
    const { id, titleKey, extKeys } = getItemKeys(item);
    if (id && this.seenIds.has(id)) return true;
    if (titleKey && this.seenTitles.has(titleKey)) return true;
    for (const ek of extKeys) {
      if (this.seenExternal.has(ek)) return true;
    }
    return false;
  }

  mark(item: CatalogMediaItem): void {
    const { id, titleKey, extKeys } = getItemKeys(item);
    if (id) this.seenIds.add(id);
    if (titleKey) this.seenTitles.add(titleKey);
    for (const ek of extKeys) {
      this.seenExternal.add(ek);
    }
  }

  takeUnique<T extends CatalogMediaItem>(
    pool: T[],
    limit: number,
    predicate?: (item: T) => boolean
  ): T[] {
    const out: T[] = [];
    for (const item of pool) {
      if (out.length >= limit) break;
      if (!item?.title || !item?.posterUrl || String(item.posterUrl).includes('null')) continue;
      if (predicate && !predicate(item)) continue;
      if (this.has(item)) continue;
      this.mark(item);
      out.push(item);
    }
    return out;
  }
}

export interface ComposeHomeInput {
  pool: RailCandidateItem[];
  todayIso?: string;
}

export interface ExtendedHomeRailsResponse extends HomeRailsResponse {
  highlights: CatalogMediaItem[];
  airingThisWeek: CatalogMediaItem[];
  thisYear: CatalogMediaItem[];
  hybridMatches: CatalogMediaItem[];
  classics: CatalogMediaItem[];
  upcoming: CatalogMediaItem[];
  donghua: CatalogMediaItem[];
}

export function isDonghuaItem(item: Partial<RailCandidateItem>): boolean {
  if (item.mediaSubtype === 'donghua') return true;
  if (Array.isArray(item.bucketTags) && item.bucketTags.includes('donghua')) return true;
  if (item.genres?.some((g) => g.toLowerCase() === 'donghua')) return true;
  if (
    item.originCountry === 'CN' &&
    (item.mediaType === 'anime' || item.genres?.some((g) => g.toLowerCase() === 'animation'))
  ) {
    return true;
  }
  return false;
}

export function composeUniquePageRails(input: ComposeHomeInput): ExtendedHomeRailsResponse {
  const todayIso = input.todayIso || new Date().toISOString().slice(0, 10);
  const tracker = new PageRailTracker();

  const releasedPool = input.pool.filter((item) => isReleasedByDate(item, todayIso));
  const upcomingPool = input.pool
    .filter((item) => !isReleasedByDate(item, todayIso))
    .map((item) => ({ ...item, isUpcoming: true }));

  const hasTag = (item: RailCandidateItem, tag: string) =>
    Array.isArray(item.bucketTags) && item.bucketTags.includes(tag);

  // 1. Hero Spotlight (5 verified TMDB theatrical/TV released hits — keeps anime/donghua in their dedicated Latest rails)
  const heroCandidates = [...releasedPool].sort((a, b) => {
    const aVerified = (a.tmdb_id || a.externalIds?.tmdb) && a.backdropUrl !== a.posterUrl ? 50 : 0;
    const bVerified = (b.tmdb_id || b.externalIds?.tmdb) && b.backdropUrl !== b.posterUrl ? 50 : 0;
    const aScore = aVerified + (a.hasDirectStream ? 10 : 0) + a.rating;
    const bScore = bVerified + (b.hasDirectStream ? 10 : 0) + b.rating;
    return bScore - aScore;
  });
  const heroSpotlight = tracker.takeUnique(
    heroCandidates,
    5,
    (m) =>
      (m.mediaType === 'movie' || m.mediaType === 'tv' || m.mediaType === 'series') &&
      Boolean(m.backdropUrl && m.posterUrl && !m.genres.includes('Documentary'))
  );

  // 2. Latest Releases (Fresh playable Movies & Series prioritized by MovieBox stream + release_date)
  const latestSorted = [...releasedPool].sort((a, b) => {
    const aTmdb = a.tmdb_id || a.externalIds?.tmdb ? 1 : 0;
    const bTmdb = b.tmdb_id || b.externalIds?.tmdb ? 1 : 0;
    const aScore = aTmdb * 10 + (a.hasDirectStream || hasTag(a, 'moviebox') ? 4 : hasTag(a, 'latest') || hasTag(a, 'tv_latest') ? 2 : 0);
    const bScore = bTmdb * 10 + (b.hasDirectStream || hasTag(b, 'moviebox') ? 4 : hasTag(b, 'latest') || hasTag(b, 'tv_latest') ? 2 : 0);
    if (bScore !== aScore) return bScore - aScore;
    const aDate = a.releaseDate || `${a.releaseYear || 2000}-01-01`;
    const bDate = b.releaseDate || `${b.releaseYear || 2000}-01-01`;
    return bDate.localeCompare(aDate);
  });
  const latestReleases = tracker.takeUnique(
    latestSorted,
    14,
    (m) =>
      (m.mediaType === 'movie' || m.mediaType === 'tv' || m.mediaType === 'series') &&
      !m.genres.includes('Documentary') &&
      (m.releaseYear >= parseInt(todayIso.slice(0, 4), 10) - 2 || Boolean(m.hasDirectStream) || hasTag(m, 'latest') || hasTag(m, 'tv_latest'))
  );

  // 3. Trending Now (strictly distinct from Latest & Hero)
  const trendingCandidates = releasedPool.filter(
    (m) => m.mediaType === 'movie' && !m.genres.includes('Documentary') && (hasTag(m, 'trending') || m.rating >= 6.5)
  );
  const trending = tracker.takeUnique(trendingCandidates, 14);

  // 4. Global Top 10 (box office / top popularity distinct from above)
  const top10Candidates = [...releasedPool]
    .filter((m) => m.mediaType === 'movie' && !m.genres.includes('Documentary'))
    .sort((a, b) => (b.popularityScore || b.rating * 10) - (a.popularityScore || a.rating * 10));
  const top10 = tracker.takeUnique(top10Candidates, 10).map((item, idx) => ({ ...item, rank: idx + 1 }));

  // 5. Latest Anime (JP) — strictly Japanese anime (excluding CN Donghua)
  const animeCandidates = [...releasedPool].sort((a, b) => {
    const aFresh = hasTag(a, 'latest') ? 10 : 0;
    const bFresh = hasTag(b, 'latest') ? 10 : 0;
    if (bFresh !== aFresh) return bFresh - aFresh;
    return (b.releaseYear - a.releaseYear) * 5 + (b.rating - a.rating);
  });
  const anime = tracker.takeUnique(
    animeCandidates,
    14,
    (m) => (m.mediaType === 'anime' || m.genres.some((g) => g.toLowerCase() === 'anime')) && !isDonghuaItem(m)
  );

  // 6. Latest Donghua (CN) — strictly Chinese Animation, prioritizing AniList-mapped releasing titles
  const donghuaCandidates = [...releasedPool].sort((a, b) => {
    const aAni = a.anilist_id || a.externalIds?.anilist ? 20 : 0;
    const bAni = b.anilist_id || b.externalIds?.anilist ? 20 : 0;
    const aFresh = hasTag(a, 'latest') ? 10 : 0;
    const bFresh = hasTag(b, 'latest') ? 10 : 0;
    if (bAni + bFresh !== aAni + aFresh) return bAni + bFresh - (aAni + aFresh);
    return (b.popularityScore || b.rating * 10) - (a.popularityScore || a.rating * 10);
  });
  const donghua = tracker.takeUnique(donghuaCandidates, 14, (m) => isDonghuaItem(m));

  // 6b. Acclaimed Classics & All-Time Greats (claim pre-2016 & tagged classics before general genre/hollywood rails)
  const classicsSorted = [...releasedPool]
    .filter((m) => m.mediaType === 'movie' && !m.genres.includes('Documentary'))
    .sort((a, b) => {
      const aClassic = hasTag(a, 'classic') || a.releaseYear <= 2016 ? 1 : 0;
      const bClassic = hasTag(b, 'classic') || b.releaseYear <= 2016 ? 1 : 0;
      if (bClassic !== aClassic) return bClassic - aClassic;
      return b.rating - a.rating;
    });
  const classics = tracker.takeUnique(
    classicsSorted,
    14,
    (m) => hasTag(m, 'classic') || m.releaseYear <= 2016
  );

  // 6c. Automated Highlights / Most-Watched (Heat formula across released catalog)
  const highlightsSorted = [...releasedPool]
    .filter((m) => !m.genres.includes('Documentary') && Boolean(m.backdropUrl))
    .sort((a, b) => (b.heatScore ?? (b.popularityScore || 0) / 100) - (a.heatScore ?? (a.popularityScore || 0) / 100));
  const highlights = tracker.takeUnique(highlightsSorted, 12);

  // 6d. Airing This Week (TV / Anime / Donghua episodes airing within 7d or tagged airing_this_week)
  const nowMs = Date.parse(todayIso) || Date.now();
  const weekAheadMs = nowMs + 8 * 24 * 3600 * 1000;
  const twoDaysAgoMs = nowMs - 2 * 24 * 3600 * 1000;
  const isAiringThisWeekItem = (m: RailCandidateItem) => {
    if (hasTag(m, 'airing_this_week')) return true;
    const epTs = m.nextEpisodeAirDate ? Date.parse(m.nextEpisodeAirDate) : NaN;
    if (Number.isFinite(epTs) && epTs >= twoDaysAgoMs && epTs <= weekAheadMs) return true;
    return (m.mediaType === 'tv' || m.mediaType === 'series' || m.mediaType === 'anime') && hasTag(m, 'latest');
  };
  const airingThisWeek = tracker.takeUnique(
    highlightsSorted.filter(isAiringThisWeekItem),
    12
  );

  // 6e. This Year Highlights (Released titles in current calendar year)
  const currentYearNum = parseInt(todayIso.slice(0, 4), 10);
  const thisYearSorted = [...releasedPool]
    .filter((m) => m.releaseYear === currentYearNum && !m.genres.includes('Documentary'))
    .sort((a, b) => (b.heatScore ?? b.rating / 10) - (a.heatScore ?? a.rating / 10));
  const thisYear = tracker.takeUnique(thisYearSorted, 12);

  // 7. Strict Genre Movie Rails (Movie-only, zero cross-rail repeats)
  const byMovieGenre = (kwList: string[], preferTag?: string) => {
    const sorted = [...releasedPool].sort((a, b) => {
      const at = preferTag && hasTag(a, preferTag) ? 20 : 0;
      const bt = preferTag && hasTag(b, preferTag) ? 20 : 0;
      if (bt !== at) return bt - at;
      return (b.popularityScore || b.rating * 10) - (a.popularityScore || a.rating * 10);
    });
    return tracker.takeUnique(
      sorted,
      12,
      (m) =>
        m.mediaType === 'movie' &&
        !m.genres.includes('Documentary') &&
        m.genres.some((g) => kwList.some((kw) => g.toLowerCase().includes(kw)))
    );
  };
  const horror = byMovieGenre(['horror'], 'genre_horror');
  const comedy = byMovieGenre(['comedy'], 'genre_comedy');
  const scifi = byMovieGenre(['sci-fi', 'science fiction'], 'genre_scifi');
  const action = byMovieGenre(['action'], 'genre_action');
  const thriller = byMovieGenre(['thriller', 'crime'], 'genre_thriller');
  const romanceDrama = byMovieGenre(['romance', 'drama'], 'genre_romance');

  // 8. Bollywood & Pan-India Cinema
  const panIndia = tracker.takeUnique(
    releasedPool,
    24,
    (m) =>
      m.mediaType === 'movie' &&
      (m.originCountry === 'IN' || ['hi', 'te', 'ta', 'ml', 'kn'].includes(m.originalLanguage || ''))
  );
  const bollywood = panIndia.filter((m) => m.originalLanguage === 'hi').slice(0, 12);
  const southIndian = panIndia.filter((m) => ['te', 'ta', 'ml', 'kn'].includes(m.originalLanguage || '')).slice(0, 12);

  // 9. Top Hybrid Matches For You
  const hybridCandidates = [...releasedPool]
    .filter((m) => m.mediaType === 'movie' && !m.genres.includes('Documentary'))
    .sort((a, b) => (b.matchScore || b.rating * 10) - (a.matchScore || a.rating * 10));
  const hybridMatches = tracker.takeUnique(hybridCandidates, 14);

  // 10. Hollywood Blockbusters (English studio movies)
  const hollywood = tracker.takeUnique(
    releasedPool,
    14,
    (m) =>
      m.mediaType === 'movie' &&
      m.originalLanguage === 'en' &&
      m.originCountry !== 'IN' &&
      !m.genres.includes('Animation') &&
      !m.genres.includes('Documentary')
  );

  // 11. Latest TV Series & K-Dramas
  const tvSorted = [...releasedPool]
    .filter((m) => m.mediaType === 'tv' || m.mediaType === 'series')
    .sort((a, b) => {
      const af = hasTag(a, 'tv_latest') ? 10 : 0;
      const bf = hasTag(b, 'tv_latest') ? 10 : 0;
      if (bf !== af) return bf - af;
      return (b.popularityScore || b.rating * 10) - (a.popularityScore || a.rating * 10);
    });
  const kdrama = tracker.takeUnique(tvSorted, 12);

  // 13. Upcoming / Coming Soon (Strictly Unreleased Future Titles Isolated Here w/ Countdown Days)
  const upcoming = tracker.takeUnique(upcomingPool, 14).map((m) => ({
    ...m,
    countdownDays: m.countdownDays ?? computeCountdownDays(m.releaseDate, nowMs),
    quality: 'COMING SOON',
    maxQuality: 'COMING SOON',
  }));

  return {
    heroSpotlight,
    latestReleases,
    highlights,
    trending,
    top10,
    airingThisWeek,
    thisYear,
    hybridMatches,
    hollywood,
    panIndia,
    bollywood,
    southIndian,
    anime,
    donghua,
    classics,
    kdrama,
    upcoming,
    genres: {
      action,
      scifi,
      thriller,
      horror,
      comedy,
      drama: romanceDrama,
      romanceDrama,
    },
  };
}

export interface GenreShowcaseRail {
  slug: string;
  label: string;
  items: RailCandidateItem[];
}

function buildAllGenreRails(
  pool: RailCandidateItem[],
  defs: Array<{ slug: string; label: string; keywords: string[] }>,
  limitPerGenre = 14
): GenreShowcaseRail[] {
  const sorted = [...pool].sort(
    (a, b) => (b.popularityScore || b.rating * 10) - (a.popularityScore || a.rating * 10)
  );
  return defs
    .map((def) => {
      // Per-genre tracker allows multi-genre titles to appear in each genre they belong to
      // while strictly preventing duplicates within the same genre row.
      const genreTracker = new PageRailTracker();
      const items = genreTracker.takeUnique(sorted, limitPerGenre, (m) =>
        m.genres?.some((g) => def.keywords.some((kw) => g.toLowerCase().includes(kw)))
      );
      return {
        slug: def.slug,
        label: def.label,
        items,
      };
    })
    .filter((rail) => rail.items.length > 0);
}

export function composeUniqueMoviesHub(
  pool: RailCandidateItem[],
  todayIso: string = new Date().toISOString().slice(0, 10)
) {
  const tracker = new PageRailTracker();
  const released = pool.filter((m) => m.mediaType === 'movie' && isReleasedByDate(m, todayIso));
  const upcomingPool = pool.filter((m) => m.mediaType === 'movie' && !isReleasedByDate(m, todayIso));

  const heroPool = [...released].sort((a, b) => {
    const aTmdb = (a.tmdb_id || a.externalIds?.tmdb) && a.backdropUrl !== a.posterUrl ? 50 : 0;
    const bTmdb = (b.tmdb_id || b.externalIds?.tmdb) && b.backdropUrl !== b.posterUrl ? 50 : 0;
    return bTmdb + b.rating - (aTmdb + a.rating);
  });
  const heroSpotlight = tracker.takeUnique(
    heroPool,
    5,
    (m) => Boolean(m.backdropUrl && !m.genres.includes('Documentary'))
  );
  const nowPlaying = tracker.takeUnique(released, 14, (m) => m.releaseYear >= parseInt(todayIso.slice(0, 4), 10) - 2);
  const popular = tracker.takeUnique(released, 14);
  const topRated = tracker.takeUnique(
    [...released].sort((a, b) => b.rating - a.rating),
    14
  );
  const upcoming = tracker.takeUnique(upcomingPool, 14).map((m) => ({
    ...m,
    countdownDays: m.countdownDays ?? computeCountdownDays(m.releaseDate, Date.now()),
    quality: 'COMING SOON',
    maxQuality: 'COMING SOON',
  }));

  const bollywood = tracker.takeUnique(released, 14, (m) => m.originalLanguage === 'hi');
  const southIndian = tracker.takeUnique(released, 14, (m) =>
    ['te', 'ta', 'ml', 'kn'].includes(m.originalLanguage || '')
  );
  const hollywood = tracker.takeUnique(
    released,
    14,
    (m) => m.originalLanguage === 'en' && !m.genres.includes('Documentary')
  );

  const allGenres = buildAllGenreRails(released, [
    { slug: '28-action', label: 'Action Movies', keywords: ['action'] },
    { slug: '12-adventure', label: 'Adventure Movies', keywords: ['adventure'] },
    { slug: '16-animation', label: 'Animation Movies', keywords: ['animation'] },
    { slug: '35-comedy', label: 'Comedy Movies', keywords: ['comedy'] },
    { slug: '80-crime', label: 'Crime Movies', keywords: ['crime'] },
    { slug: '18-drama', label: 'Drama Movies', keywords: ['drama'] },
    { slug: '10751-family', label: 'Family Movies', keywords: ['family'] },
    { slug: '14-fantasy', label: 'Fantasy Movies', keywords: ['fantasy'] },
    { slug: '36-history', label: 'History Movies', keywords: ['history'] },
    { slug: '27-horror', label: 'Horror Movies', keywords: ['horror'] },
    { slug: '9648-mystery', label: 'Mystery Movies', keywords: ['mystery'] },
    { slug: '10749-romance', label: 'Romance Movies', keywords: ['romance'] },
    { slug: '878-science-fiction', label: 'Sci-Fi Movies', keywords: ['sci-fi', 'science fiction'] },
    { slug: '53-thriller', label: 'Thriller Movies', keywords: ['thriller'] },
    { slug: '10752-war', label: 'War Movies', keywords: ['war'] },
    { slug: '37-western', label: 'Western Movies', keywords: ['western'] },
  ]);

  const bySlug = (slug: string) => allGenres.find((g) => g.slug === slug)?.items || [];

  return {
    heroSpotlight,
    nowPlaying,
    popular,
    topRated,
    upcoming,
    action: bySlug('28-action'),
    scifi: bySlug('878-science-fiction'),
    thriller: bySlug('53-thriller'),
    comedy: bySlug('35-comedy'),
    horror: bySlug('27-horror'),
    romance: bySlug('10749-romance'),
    fantasy: bySlug('14-fantasy'),
    bollywood,
    southIndian,
    hollywood,
    allGenres,
  };
}

export function composeUniqueTvHub(
  pool: RailCandidateItem[],
  todayIso: string = new Date().toISOString().slice(0, 10)
) {
  const tracker = new PageRailTracker();
  const tvPool = pool.filter((m) => (m.mediaType === 'tv' || m.mediaType === 'series') && isReleasedByDate(m, todayIso));
  const upcomingTv = pool.filter((m) => (m.mediaType === 'tv' || m.mediaType === 'series') && !isReleasedByDate(m, todayIso));

  const heroSpotlight = tracker.takeUnique(tvPool, 5, (m) => Boolean(m.backdropUrl));
  const airingToday = tracker.takeUnique(tvPool, 14);
  const popular = tracker.takeUnique(tvPool, 14);
  const topRated = tracker.takeUnique([...tvPool].sort((a, b) => b.rating - a.rating), 14);
  const upcoming = tracker.takeUnique(upcomingTv, 14).map((m) => ({
    ...m,
    countdownDays: m.countdownDays ?? computeCountdownDays(m.releaseDate, Date.now()),
    quality: 'COMING SOON',
    maxQuality: 'COMING SOON',
  }));

  const kdrama = tracker.takeUnique(tvPool, 14, (m) => m.originalLanguage === 'ko' || m.originCountry === 'KR');

  const allGenres = buildAllGenreRails(tvPool, [
    { slug: '10759-action-and-adventure', label: 'Action & Adventure TV', keywords: ['action', 'adventure'] },
    { slug: '16-animation', label: 'Animated Series', keywords: ['animation'] },
    { slug: '35-comedy', label: 'Comedy Series', keywords: ['comedy'] },
    { slug: '80-crime', label: 'Crime Series', keywords: ['crime'] },
    { slug: '18-drama', label: 'Drama Series', keywords: ['drama'] },
    { slug: '10751-family', label: 'Family Series', keywords: ['family'] },
    { slug: '9648-mystery', label: 'Mystery Series', keywords: ['mystery'] },
    { slug: '10765-sci-fi-and-fantasy', label: 'Sci-Fi & Fantasy TV', keywords: ['sci', 'fantasy'] },
    { slug: '10764-reality', label: 'Reality TV', keywords: ['reality'] },
    { slug: '99-documentary', label: 'Documentary Series', keywords: ['documentary'] },
    { slug: '10768-war-and-politics', label: 'War & Politics TV', keywords: ['war', 'politics'] },
    { slug: '37-western', label: 'Western Series', keywords: ['western'] },
  ]);

  const bySlug = (slug: string) => allGenres.find((g) => g.slug === slug)?.items || [];

  return {
    heroSpotlight,
    airingToday,
    popular,
    topRated,
    upcoming,
    kdrama,
    scifi: bySlug('10765-sci-fi-and-fantasy'),
    drama: bySlug('18-drama'),
    comedy: bySlug('35-comedy'),
    action: bySlug('10759-action-and-adventure'),
    mystery: bySlug('9648-mystery'),
    allGenres,
  };
}

export function composeUniqueAnimeHub(
  pool: RailCandidateItem[],
  todayIso: string = new Date().toISOString().slice(0, 10)
) {
  const tracker = new PageRailTracker();
  const animePool = pool.filter((m) => m.mediaType === 'anime' || isDonghuaItem(m));
  const released = animePool.filter((m) => isReleasedByDate(m, todayIso));
  const upcomingAnime = animePool.filter((m) => !isReleasedByDate(m, todayIso));

  const heroSpotlight = tracker.takeUnique(released, 5, (m) => Boolean(m.backdropUrl));
  const donghua = tracker.takeUnique(released, 14, (m) => isDonghuaItem(m));
  const trending = tracker.takeUnique(released, 14, (m) => !isDonghuaItem(m));
  const popular = tracker.takeUnique([...released].sort((a, b) => b.rating - a.rating), 14, (m) => !isDonghuaItem(m));
  const upcoming = tracker.takeUnique(upcomingAnime, 14).map((m) => ({
    ...m,
    countdownDays: m.countdownDays ?? computeCountdownDays(m.releaseDate, Date.now()),
    quality: 'COMING SOON',
    maxQuality: 'COMING SOON',
  }));

  const cultivation = new PageRailTracker().takeUnique(
    released,
    14,
    (m) =>
      isDonghuaItem(m) &&
      m.genres?.some((g) => ['xianxia', 'cultivation', 'action', 'fantasy'].includes(g.toLowerCase()))
  );

  const allGenres = buildAllGenreRails(released, [
    { slug: 'action', label: 'Action & Shonen Anime', keywords: ['action', 'shonen'] },
    { slug: 'fantasy', label: 'Fantasy & Isekai Anime', keywords: ['fantasy', 'isekai', 'magic'] },
    { slug: 'adventure', label: 'Adventure Anime', keywords: ['adventure'] },
    { slug: 'comedy', label: 'Comedy Anime', keywords: ['comedy'] },
    { slug: 'drama', label: 'Drama Anime', keywords: ['drama'] },
    { slug: 'romance', label: 'Romance & Slice of Life', keywords: ['romance', 'slice of life'] },
    { slug: 'sci-fi', label: 'Sci-Fi & Mecha Anime', keywords: ['sci-fi', 'mecha', 'cyberpunk'] },
    { slug: 'mystery', label: 'Mystery & Supernatural Anime', keywords: ['mystery', 'supernatural', 'thriller', 'horror'] },
  ]);

  const bySlug = (slug: string) => allGenres.find((g) => g.slug === slug)?.items || [];

  return {
    heroSpotlight,
    trending,
    donghua,
    popular,
    upcoming,
    action: bySlug('action'),
    fantasy: bySlug('fantasy'),
    cultivation,
    romance: bySlug('romance'),
    scifi: bySlug('sci-fi'),
    allGenres,
  };
}

export function composeUniqueDonghuaHub(
  pool: RailCandidateItem[],
  todayIso: string = new Date().toISOString().slice(0, 10)
) {
  const tracker = new PageRailTracker();
  const donghuaPool = pool.filter((m) => isDonghuaItem(m));
  const heroPool = [...donghuaPool].sort((a, b) => {
    const at = a.trailerYoutubeId ? 30 : 0;
    const bt = b.trailerYoutubeId ? 30 : 0;
    return bt + b.rating - (at + a.rating);
  });

  const heroSpotlight = tracker.takeUnique(heroPool, 5, (m) => Boolean(m.backdropUrl));
  const airingSchedule = tracker.takeUnique(
    donghuaPool.filter((m) => isReleasedByDate(m, todayIso) || hasTag(m, 'airing_this_week') || Boolean(m.nextEpisodeAirDate)),
    14
  );
  const popular = tracker.takeUnique(
    [...donghuaPool].sort((a, b) => (b.popularityScore || b.rating * 10) - (a.popularityScore || a.rating * 10)),
    18
  );
  const topRated = tracker.takeUnique([...donghuaPool].sort((a, b) => b.rating - a.rating), 18);
  const wuxiaAction = new PageRailTracker().takeUnique(
    donghuaPool,
    18,
    (m) => m.genres?.some((g) => ['action', 'fantasy', 'martial arts', 'adventure'].includes(g.toLowerCase()))
  );
  const classicArchive = new PageRailTracker().takeUnique(
    [...donghuaPool]
      .filter((m) => (m.releaseYear || 2024) >= 1960 && (m.releaseYear || 2024) <= 2026)
      .sort((a, b) => (a.releaseYear || 2024) - (b.releaseYear || 2024)),
    18
  );

  return { heroSpotlight, airingSchedule, popular, topRated, wuxiaAction, classicArchive };
}

function hasTag(item: RailCandidateItem, tag: string): boolean {
  return Array.isArray(item.bucketTags) && item.bucketTags.includes(tag);
}
