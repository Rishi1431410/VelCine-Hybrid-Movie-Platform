// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  computePersonalizedMatchScore,
  DEFAULT_TASTE_SETTINGS,
  deriveTasteMetricsFromRecords,
  loadTasteProfileSettings,
  resetTasteProfileSettings,
  saveTasteProfileSettings,
} from './tasteProfile';

describe('Taste Profile Metrics & Personalized Match Scoring', () => {
  beforeEach(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('returns explicit starter state with zero inflated scores when history is empty', () => {
    const metrics = deriveTasteMetricsFromRecords({
      interactions: [],
      watchProgress: [],
      catalogItems: [],
      settings: DEFAULT_TASTE_SETTINGS,
    });

    expect(metrics.hasActivity).toBe(false);
    expect(metrics.watchedCount).toBe(0);
    expect(metrics.completedCount).toBe(0);
    expect(metrics.watchlistCount).toBe(0);
    expect(metrics.statusLabel).toContain('Default Starter Profile');
    expect(metrics.pacingScore).toBe(50);
    expect(metrics.toneScore).toBe(50);
  });

  it('derives real genre shares and completion counts from tracked interactions & progress', () => {
    const now = new Date().toISOString();
    const metrics = deriveTasteMetricsFromRecords({
      interactions: [
        {
          id: 'i1',
          user_id: 'u1',
          catalog_item_id: 'm1',
          liked: true,
          in_watchlist: true,
          watch_count: 1,
          rating: 5,
          created_at: now,
          updated_at: now,
        },
        {
          id: 'i2',
          user_id: 'u1',
          catalog_item_id: 'm2',
          liked: false,
          in_watchlist: false,
          watch_count: 1,
          rating: null,
          created_at: now,
          updated_at: now,
        },
      ],
      watchProgress: [
        {
          id: 'w1',
          user_id: 'u1',
          catalog_item_id: 'm1',
          season_num: 0,
          episode_num: 0,
          position_seconds: 5400,
          duration_seconds: 6000,
          completed: true,
          audio_lang: 'en',
          subtitle_lang: 'en',
          created_at: now,
          updated_at: now,
        },
        {
          id: 'w2',
          user_id: 'u1',
          catalog_item_id: 'm2',
          season_num: 1,
          episode_num: 12,
          position_seconds: 1400,
          duration_seconds: 1440,
          completed: true,
          audio_lang: 'ja',
          subtitle_lang: 'en',
          created_at: now,
          updated_at: now,
        },
      ],
      catalogItems: [
        { id: 'm1', genres: ['Sci-Fi', 'Thriller'], mediaType: 'movie' },
        { id: 'm2', genres: ['Anime', 'Action', 'Fantasy'], mediaType: 'anime' },
      ],
      settings: DEFAULT_TASTE_SETTINGS,
    });

    expect(metrics.hasActivity).toBe(true);
    expect(metrics.watchlistCount).toBe(1);
    expect(metrics.watchedCount).toBe(2);
    expect(metrics.completedCount).toBe(2);
    expect(metrics.ratedCount).toBe(1);
    expect(metrics.topGenres.length).toBeGreaterThan(0);
  });

  it('recomputes match scores based on boosted and excluded genres and persists settings', () => {
    const saved = saveTasteProfileSettings({
      pacing: 85,
      tone: 80,
      depth: 75,
      animeAffinity: 90,
      boostGenres: ['Sci-Fi', 'Anime'],
      excludeGenres: ['Romance'],
    });
    expect(saved.boostGenres).toEqual(['Sci-Fi', 'Anime']);
    expect(loadTasteProfileSettings().excludeGenres).toEqual(['Romance']);

    const scifiAnime = computePersonalizedMatchScore(
      { genres: ['Anime', 'Sci-Fi', 'Action'], rating: 8.2, matchScore: 80, mediaType: 'anime' },
      saved
    );
    const excludedRomance = computePersonalizedMatchScore(
      { genres: ['Romance', 'Drama'], rating: 8.2, matchScore: 80, mediaType: 'movie' },
      saved
    );
    expect(scifiAnime).toBeGreaterThan(excludedRomance);

    const reset = resetTasteProfileSettings();
    expect(reset.pacing).toBe(50);
    expect(loadTasteProfileSettings().boostGenres).toEqual([]);
  });
});
