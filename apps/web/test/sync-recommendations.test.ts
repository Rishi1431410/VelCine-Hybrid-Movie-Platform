import { describe, it, expect } from 'vitest';
import type { FeaturedMovie } from '../src/components/hero/SpotlightHero';
import { detectMoodAndSentiment, rankCatalogForSyncAI } from '../src/utils/syncMoodEngine';
import {
  buildHistoryQuickPairs,
  pickBestComplementaryPair,
  pickClosestCompareAlternative,
  scoreRecommendationsForTitle,
} from '../src/utils/recommendationEngine';
import { DEFAULT_TASTE_SETTINGS } from '../src/utils/tasteProfile';

const SAMPLE_CATALOG: FeaturedMovie[] = [
  {
    id: 'tmdb_157336',
    title: 'Interstellar',
    overview: 'Explorers travel through a wormhole in space.',
    backdropUrl: 'https://image.tmdb.org/t/p/w1280/interstellar.jpg',
    posterUrl: 'https://image.tmdb.org/t/p/w500/interstellar.jpg',
    matchScore: 95,
    rating: 8.7,
    releaseYear: 2014,
    runtimeMins: 169,
    genres: ['Sci-Fi', 'Adventure', 'Drama'],
    quality: '4K UHD',
    mediaType: 'movie',
    externalIds: { tmdb: '157336' },
  },
  {
    id: 'tmdb_20453',
    title: '3 Idiots',
    overview: 'Two friends search for their long lost companion.',
    backdropUrl: 'https://image.tmdb.org/t/p/w1280/3idiots.jpg',
    posterUrl: 'https://image.tmdb.org/t/p/w500/3idiots.jpg',
    matchScore: 94,
    rating: 8.4,
    releaseYear: 2009,
    runtimeMins: 170,
    genres: ['Comedy', 'Drama'],
    quality: '1080p',
    mediaType: 'movie',
    externalIds: { tmdb: '20453' },
  },
  {
    id: 'tmdb_horror_1',
    title: 'Midnight Conjuring',
    overview: 'Terrifying haunting in a remote house.',
    backdropUrl: 'https://image.tmdb.org/t/p/w1280/horror.jpg',
    posterUrl: 'https://image.tmdb.org/t/p/w500/horror.jpg',
    matchScore: 84,
    rating: 7.4,
    releaseYear: 2021,
    runtimeMins: 112,
    genres: ['Horror', 'Thriller'],
    quality: '1080p',
    mediaType: 'movie',
    externalIds: { tmdb: '999001' },
  },
  {
    id: 'tmdb_27205',
    title: 'Inception',
    overview: 'Dream-sharing corporate espionage.',
    backdropUrl: 'https://image.tmdb.org/t/p/w1280/inception.jpg',
    posterUrl: 'https://image.tmdb.org/t/p/w500/inception.jpg',
    matchScore: 96,
    rating: 8.8,
    releaseYear: 2010,
    runtimeMins: 148,
    genres: ['Action', 'Sci-Fi', 'Thriller'],
    quality: '4K UHD',
    mediaType: 'movie',
    externalIds: { tmdb: '27205' },
  },
  {
    id: 'anilist_151807',
    title: 'Solo Leveling',
    overview: 'A weak hunter rises through dungeon gates.',
    backdropUrl: 'https://s4.anilist.co/solo.jpg',
    posterUrl: 'https://s4.anilist.co/solo.jpg',
    matchScore: 94,
    rating: 8.5,
    releaseYear: 2024,
    runtimeMins: 24,
    genres: ['Action', 'Fantasy', 'Anime'],
    quality: '1080p',
    mediaType: 'anime',
    externalIds: { anilist: '151807' },
  },
];

describe('Sync AI Mood/Sentiment & Unified Recommendation Engine', () => {
  it('detects mood, sentiment, and pacing accurately from user prompts', () => {
    const tired = detectMoodAndSentiment('Had a super long tiring day, feeling stressed and need comfort');
    expect(tired.moodLabel).toBe('Unwind & Comfort');
    expect(tired.pacing).toBe('Relaxed');
    expect(tired.avoidGenres).toContain('Horror');

    const hype = detectMoodAndSentiment('I am bored, give me an adrenaline rush action film');
    expect(hype.moodLabel).toBe('Adrenaline Rush');
    expect(hype.pacing).toBe('High-Octane');

    const deep = detectMoodAndSentiment('Curious for a mind-bending sci-fi twist');
    expect(deep.moodLabel).toBe('Mind-Bending & Cerebral');

    const classic = detectMoodAndSentiment('Feeling nostalgic for a 90s classic throwback');
    expect(classic.moodLabel).toBe('Nostalgic Classics');
    expect(classic.maxYear).toBe(2012);
  });

  it('strictly filters out excluded genres and completed titles while explaining fitReason', () => {
    const taste = {
      ...DEFAULT_TASTE_SETTINGS,
      boostGenres: ['Sci-Fi'],
      excludeGenres: ['Horror'],
    };

    const { mood, picks } = rankCatalogForSyncAI(SAMPLE_CATALOG, 'Need something deep or scary tonight', {
      tasteProfile: taste,
      completedIds: new Set(['tmdb_27205']),
      limit: 5,
    });

    expect(mood.moodLabel).toBe('Mind-Bending & Cerebral');
    expect(picks.some((p) => p.movie.id === 'tmdb_horror_1')).toBe(false);
    expect(picks.some((p) => p.movie.id === 'tmdb_27205')).toBe(false);
    expect(picks[0].movie.id).toBe('tmdb_157336');
    expect(picks[0].fitReason.length).toBeGreaterThan(5);
  });

  it('computes Auto-Blend partner, Auto-Compare alternative, and dynamic Watch History pairs', () => {
    const taste = {
      ...DEFAULT_TASTE_SETTINGS,
      excludeGenres: ['Horror'],
    };

    const recs = scoreRecommendationsForTitle(SAMPLE_CATALOG[0], SAMPLE_CATALOG, { tasteProfile: taste });
    expect(recs.some((r) => r.movie.id === 'tmdb_horror_1')).toBe(false);
    expect(recs[0].movie.id).toBe('tmdb_27205');

    const blendPartner = pickBestComplementaryPair(SAMPLE_CATALOG[0], SAMPLE_CATALOG, taste);
    expect(blendPartner).not.toBeNull();
    expect(blendPartner!.id).not.toBe('tmdb_157336');

    const compareAlt = pickClosestCompareAlternative(SAMPLE_CATALOG[0], SAMPLE_CATALOG, taste);
    expect(compareAlt?.id).toBe('tmdb_27205');

    const historyPairs = buildHistoryQuickPairs([SAMPLE_CATALOG[0], SAMPLE_CATALOG[1]], SAMPLE_CATALOG, taste);
    expect(historyPairs.length).toBeGreaterThan(0);
    expect(historyPairs[0].pickA.id).toBe('tmdb_157336');
    expect(historyPairs[0].pickB.id).not.toBe('tmdb_157336');
  });
});
