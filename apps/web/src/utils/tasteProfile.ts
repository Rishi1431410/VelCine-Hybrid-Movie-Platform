import type { IVelCineLocalStore, UserInteraction, WatchProgress } from '@velcine/db';
import type { FeaturedMovie } from '../components/hero/SpotlightHero';

export const TASTE_PROFILE_STORAGE_KEY = 'velcine_taste_profile_v1';

export const TASTE_GENRE_OPTIONS = [
  'Action',
  'Sci-Fi',
  'Thriller',
  'Crime',
  'Drama',
  'Mystery',
  'Fantasy',
  'Horror',
  'Comedy',
  'Romance',
  'Adventure',
  'Animation',
  'Anime',
  'Donghua',
] as const;

export interface TasteProfileSettings {
  /** 0 = Slow-Burn, 100 = High-Octane */
  pacing: number;
  /** 0 = Light / Fun, 100 = Dark / Noir */
  tone: number;
  /** 0 = Popcorn, 100 = Cerebral */
  depth: number;
  /** 0 = Live-Action focus, 100 = Anime & Donghua heavy */
  animeAffinity: number;
  boostGenres: string[];
  excludeGenres: string[];
  updatedAt?: string;
}

export interface TasteMetrics {
  hasActivity: boolean;
  watchedCount: number;
  completedCount: number;
  watchlistCount: number;
  ratedCount: number;
  topGenres: Array<{ genre: string; sharePct: number }>;
  pacingScore: number;
  toneScore: number;
  depthScore: number;
  animeScore: number;
  statusLabel: string;
}

export const DEFAULT_TASTE_SETTINGS: TasteProfileSettings = {
  pacing: 50,
  tone: 50,
  depth: 50,
  animeAffinity: 50,
  boostGenres: [],
  excludeGenres: [],
};

const clampScore = (val: number, min = 0, max = 100) => Math.max(min, Math.min(max, Math.round(val)));

export function normalizeTasteSettings(raw: Partial<TasteProfileSettings> | null | undefined): TasteProfileSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_TASTE_SETTINGS };
  }
  const boostGenres = Array.isArray(raw.boostGenres)
    ? Array.from(new Set(raw.boostGenres.map((g) => String(g).trim()).filter(Boolean)))
    : [];
  const excludeGenres = Array.isArray(raw.excludeGenres)
    ? Array.from(
        new Set(raw.excludeGenres.map((g) => String(g).trim()).filter((g) => g && !boostGenres.includes(g)))
      )
    : [];

  return {
    pacing: clampScore(typeof raw.pacing === 'number' ? raw.pacing : DEFAULT_TASTE_SETTINGS.pacing),
    tone: clampScore(typeof raw.tone === 'number' ? raw.tone : DEFAULT_TASTE_SETTINGS.tone),
    depth: clampScore(typeof raw.depth === 'number' ? raw.depth : DEFAULT_TASTE_SETTINGS.depth),
    animeAffinity: clampScore(
      typeof raw.animeAffinity === 'number' ? raw.animeAffinity : DEFAULT_TASTE_SETTINGS.animeAffinity
    ),
    boostGenres,
    excludeGenres,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function loadTasteProfileSettings(): TasteProfileSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_TASTE_SETTINGS };
  try {
    const raw = window.localStorage.getItem(TASTE_PROFILE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TASTE_SETTINGS };
    return normalizeTasteSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_TASTE_SETTINGS };
  }
}

export function saveTasteProfileSettings(next: TasteProfileSettings): TasteProfileSettings {
  const normalized = normalizeTasteSettings({
    ...next,
    updatedAt: new Date().toISOString(),
  });
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(TASTE_PROFILE_STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent('velcine:taste-updated', { detail: normalized }));
    } catch {
      // Ignore storage quota errors
    }
  }
  return normalized;
}

export function resetTasteProfileSettings(): TasteProfileSettings {
  const reset = { ...DEFAULT_TASTE_SETTINGS, updatedAt: new Date().toISOString() };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(TASTE_PROFILE_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent('velcine:taste-updated', { detail: reset }));
    } catch {
      // Ignore storage quota errors
    }
  }
  return reset;
}

function hasUserTunedSliders(settings: TasteProfileSettings): boolean {
  return (
    settings.pacing !== 50 ||
    settings.tone !== 50 ||
    settings.depth !== 50 ||
    settings.animeAffinity !== 50 ||
    settings.boostGenres.length > 0 ||
    settings.excludeGenres.length > 0
  );
}

export function deriveTasteMetricsFromRecords(params: {
  interactions: UserInteraction[];
  watchProgress: WatchProgress[];
  catalogItems: Array<Pick<FeaturedMovie, 'id' | 'genres' | 'mediaType' | 'mediaSubtype' | 'originCountry'>>;
  settings?: TasteProfileSettings;
}): TasteMetrics {
  const settings = normalizeTasteSettings(params.settings);
  const catalogById = new Map<string, Pick<FeaturedMovie, 'id' | 'genres' | 'mediaType' | 'mediaSubtype' | 'originCountry'>>();
  for (const item of params.catalogItems) {
    catalogById.set(item.id, item);
  }

  const watchlistItems = params.interactions.filter((i) => i.in_watchlist);
  const ratedItems = params.interactions.filter((i) => typeof i.rating === 'number' && i.rating > 0);
  const completedIds = new Set<string>();
  const watchedIds = new Set<string>();

  for (const i of params.interactions) {
    if (i.watch_count > 0 || i.liked) {
      watchedIds.add(i.catalog_item_id);
    }
  }

  for (const wp of params.watchProgress) {
    if (wp.position_seconds > 10 || wp.completed) {
      watchedIds.add(wp.catalog_item_id);
    }
    const pct = wp.duration_seconds > 0 ? wp.position_seconds / wp.duration_seconds : 0;
    if (wp.completed || pct >= 0.8) {
      completedIds.add(wp.catalog_item_id);
    }
  }

  const interactedIds = new Set<string>([
    ...Array.from(watchedIds),
    ...watchlistItems.map((w) => w.catalog_item_id),
    ...ratedItems.map((r) => r.catalog_item_id),
  ]);

  const hasActivity = interactedIds.size > 0;
  const genreCounts = new Map<string, number>();

  let highOctaneCount = 0;
  let darkNoirCount = 0;
  let cerebralCount = 0;
  let animatedCount = 0;
  let resolvedItemCount = 0;

  for (const id of interactedIds) {
    const media = catalogById.get(id);
    if (!media) continue;
    resolvedItemCount += 1;
    const genres = (media.genres || []).map((g) => g.trim()).filter(Boolean);
    for (const g of genres) {
      genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
    }
    const lower = new Set(genres.map((g) => g.toLowerCase()));
    if (lower.has('action') || lower.has('adventure') || lower.has('thriller')) highOctaneCount += 1;
    if (lower.has('crime') || lower.has('thriller') || lower.has('horror') || lower.has('mystery')) darkNoirCount += 1;
    if (lower.has('sci-fi') || lower.has('science fiction') || lower.has('mystery') || lower.has('drama')) {
      cerebralCount += 1;
    }
    if (
      media.mediaType === 'anime' ||
      media.mediaSubtype === 'donghua' ||
      media.originCountry === 'CN' ||
      lower.has('anime') ||
      lower.has('donghua') ||
      lower.has('animation')
    ) {
      animatedCount += 1;
    }
  }

  // Also credit explicitly boosted genres when computing topGenres if activity is light
  for (const boosted of settings.boostGenres) {
    genreCounts.set(boosted, (genreCounts.get(boosted) || 0) + 1);
  }

  const totalGenreVotes = Array.from(genreCounts.values()).reduce((sum, n) => sum + n, 0);
  const topGenres = Array.from(genreCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([genre, count]) => ({
      genre,
      sharePct: totalGenreVotes > 0 ? Math.round((count / totalGenreVotes) * 100) : 0,
    }));

  const observedPacing = resolvedItemCount > 0 ? Math.round((highOctaneCount / resolvedItemCount) * 100) : 50;
  const observedTone = resolvedItemCount > 0 ? Math.round((darkNoirCount / resolvedItemCount) * 100) : 50;
  const observedDepth = resolvedItemCount > 0 ? Math.round((cerebralCount / resolvedItemCount) * 100) : 50;
  const observedAnime = resolvedItemCount > 0 ? Math.round((animatedCount / resolvedItemCount) * 100) : 50;

  // Blend observed library ratio with manual slider preferences (if tuned)
  const tuned = hasUserTunedSliders(settings);
  const weightSlider = resolvedItemCount === 0 ? 1 : tuned ? 0.65 : 0.25;
  const weightObserved = 1 - weightSlider;

  const pacingScore = clampScore(observedPacing * weightObserved + settings.pacing * weightSlider);
  const toneScore = clampScore(observedTone * weightObserved + settings.tone * weightSlider);
  const depthScore = clampScore(observedDepth * weightObserved + settings.depth * weightSlider);
  const animeScore = clampScore(observedAnime * weightObserved + settings.animeAffinity * weightSlider);

  const statusLabel = !hasActivity && !tuned
    ? 'Default Starter Profile — watch or tune sliders to personalize'
    : !hasActivity && tuned
      ? 'Custom Slider Profile — tuned before your first watch'
      : `Active Personal Profile · ${interactedIds.size} tracked title${interactedIds.size === 1 ? '' : 's'}`;

  return {
    hasActivity,
    watchedCount: watchedIds.size,
    completedCount: completedIds.size,
    watchlistCount: watchlistItems.length,
    ratedCount: ratedItems.length,
    topGenres,
    pacingScore,
    toneScore,
    depthScore,
    animeScore,
    statusLabel,
  };
}

export async function computeTasteMetrics(
  localStore: IVelCineLocalStore | null | undefined,
  userId: string,
  catalogItems: FeaturedMovie[],
  watchlistSnapshots: FeaturedMovie[] = []
): Promise<TasteMetrics> {
  const settings = loadTasteProfileSettings();
  const combinedCatalog = [...catalogItems, ...watchlistSnapshots];

  if (!localStore) {
    return deriveTasteMetricsFromRecords({
      interactions: [],
      watchProgress: [],
      catalogItems: combinedCatalog,
      settings,
    });
  }

  try {
    const [interactions, watchProgress] = await Promise.all([
      localStore.interactions.getAllForUser(userId),
      localStore.watchProgress.getAllProgressForUser(userId),
    ]);
    return deriveTasteMetricsFromRecords({
      interactions,
      watchProgress,
      catalogItems: combinedCatalog,
      settings,
    });
  } catch {
    return deriveTasteMetricsFromRecords({
      interactions: [],
      watchProgress: [],
      catalogItems: combinedCatalog,
      settings,
    });
  }
}

export function computePersonalizedMatchScore(
  movie: Pick<FeaturedMovie, 'genres' | 'rating' | 'matchScore' | 'mediaType' | 'mediaSubtype' | 'originCountry'>,
  settings: TasteProfileSettings,
  topGenres: Array<{ genre: string; sharePct: number }> = []
): number {
  const base = typeof movie.rating === 'number' && movie.rating > 0
    ? 66 + Math.min(20, movie.rating * 2.1)
    : movie.matchScore || 80;

  const movieGenresLower = (movie.genres || []).map((g) => g.toLowerCase());
  const isAnimated =
    movie.mediaType === 'anime' ||
    movie.mediaSubtype === 'donghua' ||
    movie.originCountry === 'CN' ||
    movieGenresLower.some((g) => g === 'anime' || g === 'donghua' || g === 'animation');

  let delta = 0;

  for (const ex of settings.excludeGenres) {
    const lowerEx = ex.toLowerCase();
    if (
      movieGenresLower.some((g) => g.includes(lowerEx) || lowerEx.includes(g)) ||
      (lowerEx === 'anime' && movie.mediaType === 'anime' && movie.mediaSubtype !== 'donghua') ||
      (lowerEx === 'donghua' && (movie.mediaSubtype === 'donghua' || movie.originCountry === 'CN'))
    ) {
      delta -= 26;
    }
  }

  for (const boost of settings.boostGenres) {
    const lowerB = boost.toLowerCase();
    if (
      movieGenresLower.some((g) => g.includes(lowerB) || lowerB.includes(g)) ||
      (lowerB === 'anime' && movie.mediaType === 'anime' && movie.mediaSubtype !== 'donghua') ||
      (lowerB === 'donghua' && (movie.mediaSubtype === 'donghua' || movie.originCountry === 'CN'))
    ) {
      delta += 8;
    }
  }

  for (const tg of topGenres.slice(0, 3)) {
    const lowerT = tg.genre.toLowerCase();
    if (movieGenresLower.some((g) => g.includes(lowerT))) {
      delta += 4;
    }
  }

  // Pacing bias (0 slow-burn -> Drama/Mystery; 100 high-octane -> Action/Adventure/Thriller)
  const highOctane = movieGenresLower.some((g) => g === 'action' || g === 'adventure' || g === 'thriller');
  if (highOctane) {
    delta += ((settings.pacing - 50) / 50) * 6;
  } else {
    delta -= ((settings.pacing - 50) / 50) * 2;
  }

  // Tone bias (0 light/fun -> Comedy/Family; 100 dark/noir -> Crime/Horror/Mystery/Thriller)
  const isDark = movieGenresLower.some((g) => g === 'crime' || g === 'horror' || g === 'mystery' || g === 'thriller');
  const isLight = movieGenresLower.some((g) => g === 'comedy' || g === 'family' || g === 'romance');
  if (isDark) delta += ((settings.tone - 50) / 50) * 6;
  if (isLight) delta -= ((settings.tone - 50) / 50) * 5;

  // Depth bias (100 cerebral -> Sci-Fi/Mystery/Drama)
  const isCerebral = movieGenresLower.some((g) => g.includes('sci-fi') || g === 'science fiction' || g === 'mystery' || g === 'drama');
  if (isCerebral) {
    delta += ((settings.depth - 50) / 50) * 5;
  }

  // Animation / Anime & Donghua affinity
  const animeDelta = ((settings.animeAffinity - 50) / 50) * 9;
  delta += isAnimated ? animeDelta : -animeDelta * 0.3;

  return clampScore(base + delta, 52, 99);
}
