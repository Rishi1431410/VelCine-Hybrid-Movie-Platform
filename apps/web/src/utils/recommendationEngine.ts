import { FeaturedMovie } from '../components/hero/SpotlightHero';
import { isExcludedByTaste } from './syncMoodEngine';
import { loadTasteProfileSettings, TasteProfileSettings } from './tasteProfile';

export interface ScoredRecommendation {
  movie: FeaturedMovie;
  score: number;
  fitReason: string;
}

export interface HistoryQuickPair {
  id: string;
  label: string;
  subtitle: string;
  pickA: FeaturedMovie;
  pickB: FeaturedMovie;
}

function getFormatKey(item: FeaturedMovie): 'donghua' | 'anime' | 'tv' | 'movie' {
  if (item.mediaSubtype === 'donghua' || item.originCountry === 'CN') return 'donghua';
  if (item.mediaType === 'anime') return 'anime';
  if (item.mediaType === 'tv') return 'tv';
  return 'movie';
}

export function scoreRecommendationsForTitle(
  baseTitle: FeaturedMovie,
  candidates: FeaturedMovie[],
  options?: {
    tasteProfile?: TasteProfileSettings;
    limit?: number;
    allowCrossFormat?: boolean;
  }
): ScoredRecommendation[] {
  const taste = options?.tasteProfile || loadTasteProfileSettings();
  const limit = options?.limit ?? 12;
  const allowCrossFormat = options?.allowCrossFormat ?? true;
  const baseGenres = new Set((baseTitle.genres || []).map((g) => g.toLowerCase()));
  const baseFormat = getFormatKey(baseTitle);
  const boostSet = new Set((taste.boostGenres || []).map((g) => g.toLowerCase()));
  const seen = new Set<string>([baseTitle.id]);
  const seenTitles = new Set<string>([baseTitle.title.toLowerCase().trim()]);

  const results: ScoredRecommendation[] = [];

  for (const cand of candidates) {
    if (!cand?.id || seen.has(cand.id)) continue;
    const normTitle = (cand.title || '').toLowerCase().trim();
    if (!normTitle || seenTitles.has(normTitle)) continue;
    if (isExcludedByTaste(cand, taste)) continue;

    const candFormat = getFormatKey(cand);
    if (!allowCrossFormat && candFormat !== baseFormat) continue;

    seen.add(cand.id);
    seenTitles.add(normTitle);

    const sharedGenres = (cand.genres || []).filter((g) => baseGenres.has(g.toLowerCase()));
    const sharedTasteBoost = (cand.genres || []).filter((g) => boostSet.has(g.toLowerCase()));

    let score = 55;
    score += Math.min(24, sharedGenres.length * 9);
    if (candFormat === baseFormat) score += 10;
    else if ((baseFormat === 'anime' && candFormat === 'donghua') || (baseFormat === 'donghua' && candFormat === 'anime')) {
      score += 5;
    }
    if (cand.originCountry && baseTitle.originCountry && cand.originCountry === baseTitle.originCountry) {
      score += 5;
    }
    if (sharedTasteBoost.length > 0) {
      score += Math.min(10, sharedTasteBoost.length * 5);
    }
    if (taste.animeAffinity >= 65 && (candFormat === 'anime' || candFormat === 'donghua')) {
      score += 4;
    }
    score += Math.min(10, (cand.rating || 7.2) * 1.1);

    if (sharedGenres.length === 0 && candFormat !== baseFormat && sharedTasteBoost.length === 0) {
      score -= 12;
    }

    const reasonParts: string[] = [];
    if (sharedGenres.length > 0) {
      reasonParts.push(`Shared ${sharedGenres.slice(0, 2).join(' & ')}`);
    } else if (candFormat === baseFormat) {
      reasonParts.push(`Matching ${candFormat.toUpperCase()} vibe`);
    }
    if (sharedTasteBoost.length > 0) {
      reasonParts.push(`Boosts your ${sharedTasteBoost[0]} taste`);
    }
    if (reasonParts.length === 0) {
      reasonParts.push(`High-rated ${(cand.rating || 7.5).toFixed(1)}★ match`);
    }

    results.push({
      movie: {
        ...cand,
        matchScore: Math.max(70, Math.min(99, Math.round(score))),
      },
      score: Math.round(score),
      fitReason: reasonParts.join(' · '),
    });
  }

  results.sort((a, b) => b.score - a.score || (b.movie.rating || 0) - (a.movie.rating || 0));
  return results.slice(0, limit);
}

/**
 * Picks the best complementary Pick B for 1-Click Auto-Blend from a base title:
 * prefers a title sharing >=1 genre while bringing fresh cross-title or cross-era contrast.
 */
export function pickBestComplementaryPair(
  baseTitle: FeaturedMovie,
  candidates: FeaturedMovie[],
  tasteProfile?: TasteProfileSettings
): FeaturedMovie | null {
  const scored = scoreRecommendationsForTitle(baseTitle, candidates, {
    tasteProfile,
    limit: 16,
    allowCrossFormat: true,
  });
  if (scored.length === 0) return null;

  const baseFormat = getFormatKey(baseTitle);
  // Prefer a high-scoring complementary pick (ideally different format or secondary genre contrast)
  const crossContrast = scored.find(
    (s) =>
      getFormatKey(s.movie) !== baseFormat &&
      (s.movie.genres || []).some((g) => (baseTitle.genres || []).includes(g))
  );
  return (crossContrast || scored[0]).movie;
}

/**
 * Picks the closest top-rated alternative for 1-Click Auto-Compare.
 */
export function pickClosestCompareAlternative(
  baseTitle: FeaturedMovie,
  candidates: FeaturedMovie[],
  tasteProfile?: TasteProfileSettings
): FeaturedMovie | null {
  const sameFormat = scoreRecommendationsForTitle(baseTitle, candidates, {
    tasteProfile,
    limit: 6,
    allowCrossFormat: false,
  });
  if (sameFormat.length > 0) return sameFormat[0].movie;

  const anyFormat = scoreRecommendationsForTitle(baseTitle, candidates, {
    tasteProfile,
    limit: 4,
    allowCrossFormat: true,
  });
  return anyFormat[0]?.movie || null;
}

/**
 * Dynamically generates quick-start Blend / Compare pairs from the user's watch history & top-rated catalog.
 */
export function buildHistoryQuickPairs(
  historyItems: FeaturedMovie[],
  catalog: FeaturedMovie[],
  tasteProfile?: TasteProfileSettings
): HistoryQuickPair[] {
  const taste = tasteProfile || loadTasteProfileSettings();
  const cleanHistory = historyItems.filter((h) => h?.id && !isExcludedByTaste(h, taste));
  const pairs: HistoryQuickPair[] = [];
  const usedSeeds = new Set<string>();

  for (const seed of cleanHistory) {
    if (usedSeeds.has(seed.id)) continue;
    const partner = pickBestComplementaryPair(seed, catalog, taste);
    if (!partner || partner.id === seed.id) continue;
    usedSeeds.add(seed.id);
    pairs.push({
      id: `hist_${seed.id}_${partner.id}`,
      label: `${seed.title} + ${partner.title}`,
      subtitle: `From your watch history · ${(seed.genres || []).slice(0, 2).join(' & ')}`,
      pickA: seed,
      pickB: partner,
    });
    if (pairs.length >= 3) break;
  }

  return pairs;
}
