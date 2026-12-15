import { FeaturedMovie } from '../components/hero/SpotlightHero';
import { loadTasteProfileSettings, TasteProfileSettings } from './tasteProfile';

export interface DetectedMoodResult {
  moodLabel: string;
  sentiment: 'comfort' | 'playful' | 'adrenaline' | 'cerebral' | 'noir' | 'epic-animation' | 'nostalgic' | 'balanced';
  pacing: 'Relaxed' | 'Steady' | 'High-Octane';
  boostGenres: string[];
  avoidGenres: string[];
  maxYear?: number;
  preferAnimation?: boolean;
  toneSummary: string;
}

export interface SyncRankedPick {
  movie: FeaturedMovie;
  matchScore: number;
  fitReason: string;
}

export const QUICK_MOOD_CHIPS = [
  { label: 'Need a Laugh', prompt: 'I need a laugh — give me lighthearted, feel-good comedies' },
  { label: 'Mind-Bending', prompt: 'Mind-bending cerebral sci-fi or mystery with twists' },
  { label: 'Adrenaline Rush', prompt: 'I want an adrenaline rush — high-octane action & thrillers' },
  { label: 'Cozy / Comfort', prompt: 'Long tiring day, need something cozy and comforting to unwind' },
  { label: 'Dark & Gritty', prompt: 'Dark, gritty neo-noir crime thriller for tonight' },
  { label: 'Epic Anime / Donghua', prompt: 'Epic high-stakes anime or donghua fantasy action' },
] as const;

export function detectMoodAndSentiment(rawInput: string): DetectedMoodResult {
  const text = String(rawInput || '').toLowerCase();

  if (/\b(anime|donghua|cultivation|wuxia|isekai|shonen|manga)\b/.test(text)) {
    return {
      moodLabel: 'Epic Anime & Donghua',
      sentiment: 'epic-animation',
      pacing: 'High-Octane',
      boostGenres: ['Anime', 'Donghua', 'Animation', 'Fantasy', 'Action', 'Adventure'],
      avoidGenres: [],
      preferAnimation: true,
      toneSummary: 'High-energy animated worlds & progression arcs',
    };
  }

  if (/\b(stress|stressed|tired|exhausted|long day|overwhelmed|unwind|cozy|comfort|relax|chill|sad|heartbroken|down|lonely|uplift|warm)\b/.test(text)) {
    return {
      moodLabel: 'Unwind & Comfort',
      sentiment: 'comfort',
      pacing: 'Relaxed',
      boostGenres: ['Comedy', 'Animation', 'Adventure', 'Romance', 'Drama'],
      avoidGenres: ['Horror'],
      toneSummary: 'Warm, soothing & low-stress pacing',
    };
  }

  if (/\b(laugh|funny|comedy|humor|hilarious|lighthearted|cheer up|feel-good|feel good)\b/.test(text)) {
    return {
      moodLabel: 'Lighthearted & Fun',
      sentiment: 'playful',
      pacing: 'Relaxed',
      boostGenres: ['Comedy', 'Animation', 'Adventure', 'Romance'],
      avoidGenres: ['Horror'],
      toneSummary: 'Upbeat & crowd-pleasing humor',
    };
  }

  if (/\b(bored|hype|hyped|adrenaline|action|rush|pumped|fast|intense|explosive|fight)\b/.test(text)) {
    return {
      moodLabel: 'Adrenaline Rush',
      sentiment: 'adrenaline',
      pacing: 'High-Octane',
      boostGenres: ['Action', 'Thriller', 'Sci-Fi', 'Adventure'],
      avoidGenres: [],
      toneSummary: 'Fast-paced kinetic tension & momentum',
    };
  }

  if (/\b(curious|deep|mind-bending|mind bending|twist|cerebral|brain|puzzle|philosophy|sci-fi|scifi|mystery|smart)\b/.test(text)) {
    return {
      moodLabel: 'Mind-Bending & Cerebral',
      sentiment: 'cerebral',
      pacing: 'Steady',
      boostGenres: ['Sci-Fi', 'Mystery', 'Thriller', 'Drama'],
      avoidGenres: [],
      toneSummary: 'Layered puzzles, big ideas & sharp twists',
    };
  }

  if (/\b(dark|gritty|noir|rain|rainy|moody|crime|detective|brooding)\b/.test(text)) {
    return {
      moodLabel: 'Dark & Gritty Noir',
      sentiment: 'noir',
      pacing: 'Steady',
      boostGenres: ['Crime', 'Thriller', 'Mystery', 'Drama'],
      avoidGenres: ['Comedy'],
      toneSummary: 'Atmospheric shadows, tension & moral gray areas',
    };
  }

  if (/\b(nostalgic|classic|retro|throwback|old school|90s|80s)\b/.test(text)) {
    return {
      moodLabel: 'Nostalgic Classics',
      sentiment: 'nostalgic',
      pacing: 'Steady',
      boostGenres: ['Drama', 'Adventure', 'Sci-Fi', 'Crime'],
      avoidGenres: [],
      maxYear: 2012,
      toneSummary: 'Timeless favorites & acclaimed classics',
    };
  }

  return {
    moodLabel: 'Curated Discovery',
    sentiment: 'balanced',
    pacing: 'Steady',
    boostGenres: ['Drama', 'Sci-Fi', 'Action', 'Thriller'],
    avoidGenres: [],
    toneSummary: 'Balanced mix tailored to your Taste Profile',
  };
}

export function isExcludedByTaste(movie: FeaturedMovie, taste: TasteProfileSettings): boolean {
  if (!taste.excludeGenres || taste.excludeGenres.length === 0) return false;
  const excludedSet = new Set(taste.excludeGenres.map((g) => g.toLowerCase()));
  const movieGenres = (movie.genres || []).map((g) => g.toLowerCase());
  if (movieGenres.some((g) => excludedSet.has(g))) return true;
  if (movie.mediaType === 'anime' && excludedSet.has('anime')) return true;
  if ((movie.mediaSubtype === 'donghua' || movie.originCountry === 'CN') && excludedSet.has('donghua')) {
    return true;
  }
  return false;
}

export function rankCatalogForSyncAI(
  catalog: FeaturedMovie[],
  rawPrompt: string,
  options?: {
    tasteProfile?: TasteProfileSettings;
    completedIds?: Set<string>;
    watchlistIds?: Set<string>;
    limit?: number;
  }
): { mood: DetectedMoodResult; picks: SyncRankedPick[] } {
  const mood = detectMoodAndSentiment(rawPrompt);
  const taste = options?.tasteProfile || loadTasteProfileSettings();
  const completedIds = options?.completedIds || new Set<string>();
  const watchlistIds = options?.watchlistIds || new Set<string>();
  const limit = options?.limit ?? 3;
  const promptLower = rawPrompt.toLowerCase();
  const allowRewatch = /\b(rewatch|again|already watched)\b/.test(promptLower);

  const terms = promptLower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(
      (w) =>
        w.length >= 3 &&
        ![
          'find',
          'show',
          'best',
          'movie',
          'movies',
          'watch',
          'tonight',
          'need',
          'give',
          'something',
          'want',
          'feel',
          'like',
          'feeling',
          'really',
        ].includes(w)
    );

  const boostSet = new Set((taste.boostGenres || []).map((g) => g.toLowerCase()));
  const moodBoostSet = new Set(mood.boostGenres.map((g) => g.toLowerCase()));
  const moodAvoidSet = new Set(mood.avoidGenres.map((g) => g.toLowerCase()));

  const deduped: FeaturedMovie[] = [];
  const seenIds = new Set<string>();
  for (const item of catalog) {
    if (!item?.id || seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    deduped.push(item);
  }

  const scored: SyncRankedPick[] = [];
  for (const movie of deduped) {
    if (isExcludedByTaste(movie, taste)) continue;

    const exactTitleMentioned = promptLower.includes(movie.title.toLowerCase());
    if (!allowRewatch && !exactTitleMentioned && completedIds.has(movie.id)) {
      continue;
    }

    const genresLower = (movie.genres || []).map((g) => g.toLowerCase());
    let score = 62 + Math.min(14, (movie.rating || 7.2) * 1.4);
    const reasons: string[] = [];

    if (exactTitleMentioned) {
      score += 28;
      reasons.push('Direct title match');
    }

    const moodHits = mood.boostGenres.filter(
      (mg) =>
        genresLower.includes(mg.toLowerCase()) ||
        (mg.toLowerCase() === 'anime' && movie.mediaType === 'anime') ||
        (mg.toLowerCase() === 'donghua' && movie.mediaSubtype === 'donghua')
    );
    if (moodHits.length > 0) {
      score += Math.min(18, moodHits.length * 7);
      reasons.push(`Fits ${mood.moodLabel} (${moodHits.slice(0, 2).join(', ')})`);
    }

    if (genresLower.some((g) => moodAvoidSet.has(g))) {
      score -= 18;
    }

    const tasteHits = (taste.boostGenres || []).filter(
      (bg) =>
        genresLower.includes(bg.toLowerCase()) ||
        (bg.toLowerCase() === 'anime' && movie.mediaType === 'anime') ||
        (bg.toLowerCase() === 'donghua' && movie.mediaSubtype === 'donghua')
    );
    if (tasteHits.length > 0) {
      score += Math.min(14, tasteHits.length * 6);
      reasons.push(`Boosted ${tasteHits[0]} taste`);
    }

    // Pacing & tone alignment from Taste Profile sliders
    if (taste.pacing >= 65 && (genresLower.includes('action') || genresLower.includes('thriller'))) {
      score += 4;
    } else if (taste.pacing <= 35 && (genresLower.includes('drama') || genresLower.includes('mystery'))) {
      score += 4;
    }
    if (taste.tone >= 65 && (genresLower.includes('crime') || genresLower.includes('thriller') || genresLower.includes('horror'))) {
      score += 4;
    } else if (taste.tone <= 35 && (genresLower.includes('comedy') || genresLower.includes('animation') || genresLower.includes('romance'))) {
      score += 4;
    }
    if (taste.animeAffinity >= 65 && (movie.mediaType === 'anime' || movie.mediaSubtype === 'donghua')) {
      score += 6;
    }

    if (mood.preferAnimation && (movie.mediaType === 'anime' || movie.mediaSubtype === 'donghua' || genresLower.includes('animation'))) {
      score += 12;
    }
    if (mood.maxYear && movie.releaseYear <= mood.maxYear) {
      score += 8;
      reasons.push(`${movie.releaseYear} classic`);
    }

    const hay = `${movie.title} ${genresLower.join(' ')} ${movie.overview || ''} ${movie.originalLanguage || ''}`.toLowerCase();
    const termHits = terms.filter((t) => hay.includes(t));
    if (termHits.length > 0) {
      score += Math.min(14, termHits.length * 5);
    }

    if (watchlistIds.has(movie.id)) {
      score += 3;
      reasons.push('Already on your Watchlist');
    }

    // Penalize zero-match mood items slightly if we have better candidates
    if (moodHits.length === 0 && !moodBoostSet.size) {
      score -= 2;
    }

    if (reasons.length === 0) {
      reasons.push(
        boostSet.size > 0
          ? `Aligned with your Taste Profile (${movie.rating.toFixed(1)}★)`
          : `Top-rated ${movie.genres?.[0] || 'Cinema'} pick (${movie.rating.toFixed(1)}★)`
      );
    }

    scored.push({
      movie,
      matchScore: Math.max(70, Math.min(99, Math.round(score))),
      fitReason: reasons.slice(0, 2).join(' · '),
    });
  }

  scored.sort((a, b) => b.matchScore - a.matchScore || (b.movie.rating || 0) - (a.movie.rating || 0));
  return { mood, picks: scored.slice(0, limit) };
}
