import { describe, it, expect, afterEach } from 'vitest';
import { computeCountdownDays, computeHighlightScore } from '../src/catalog/highlight-scorer';
import { composeUniqueDonghuaHub, composeUniquePageRails, RailCandidateItem } from '../src/catalog/page-rail-composer';
import { CatalogSyncManager } from '../src/catalog/catalog-sync-manager';

function makeCandidate(overrides: Partial<RailCandidateItem> & { id: string; title: string }): RailCandidateItem {
  return {
    overview: 'Sample synopsis',
    posterUrl: `https://image.tmdb.org/t/p/w500/${overrides.id}.jpg`,
    backdropUrl: `https://image.tmdb.org/t/p/w1280/${overrides.id}_bg.jpg`,
    rating: 7.9,
    releaseYear: 2026,
    releaseDate: '2026-11-18',
    genres: ['Action', 'Sci-Fi'],
    quality: '4K UHD',
    maxQuality: '4K UHD',
    mediaType: 'movie',
    originalLanguage: 'en',
    originCountry: 'US',
    externalIds: { tmdb: overrides.id.replace(/\D/g, '') || '1' },
    popularityScore: 120,
    ...overrides,
  };
}

describe('Task C Step 3 — Highlights Engine, Velocity, Airing Week & Delta Schedulers', () => {
  const managers: CatalogSyncManager[] = [];

  afterEach(() => {
    for (const m of managers) m.stopSchedulers();
    managers.length = 0;
  });

  it('computes weighted heat formula (0.35/0.20/0.15/0.15/0.15) with eventBoost=1 for <48h episode or <14d release', () => {
    const nowMs = Date.parse('2026-11-25T12:00:00Z');
    const freshHot = computeHighlightScore({
      id: 'hot_1',
      releaseDate: '2026-11-20',
      trendingRankIndex: 0,
      totalTrending: 20,
      popularityScore: 260,
      previousPopularity: 120,
      ownViews: 50,
      maxOwnViews: 50,
      nowMs,
    });

    const olderFlat = computeHighlightScore({
      id: 'flat_2',
      releaseDate: '2023-01-10',
      trendingRankIndex: 18,
      totalTrending: 20,
      popularityScore: 40,
      previousPopularity: 40,
      ownViews: 0,
      maxOwnViews: 50,
      nowMs,
    });

    expect(freshHot.eventBoost).toBe(1);
    expect(olderFlat.eventBoost).toBe(0);
    expect(freshHot.trendingRank).toBe(1);
    expect(freshHot.ownViews).toBeCloseTo(1, 3);
    expect(freshHot.heat).toBeGreaterThan(0.85);
    expect(freshHot.heat).toBeGreaterThan(olderFlat.heat);

    const airingEp = computeHighlightScore({
      id: 'ep_recent',
      releaseDate: '2024-04-01',
      lastEpisodeAirDate: '2026-11-24T16:00:00Z',
      popularityScore: 100,
      nowMs,
    });
    expect(airingEp.eventBoost).toBe(1);

    expect(computeCountdownDays('2026-11-30T00:00:00Z', nowMs)).toBe(5);
  });

  it('composes highlights, airingThisWeek, thisYear, and countdown upcoming with 0 repeats + Donghua hub', () => {
    const todayIso = '2026-11-25';
    const pool: RailCandidateItem[] = [];
    for (let i = 1; i <= 75; i++) {
      pool.push(
        makeCandidate({
          id: `tmdb_${2000 + i}`,
          title: `Highlight Film ${i}`,
          releaseYear: i <= 60 ? 2026 : 2024,
          releaseDate: i <= 60 ? '2026-11-12' : '2024-06-01',
          heatScore: (100 - i) / 100,
          bucketTags: ['latest', 'trending'],
          externalIds: { tmdb: String(2000 + i) },
        })
      );
    }
    for (let i = 1; i <= 14; i++) {
      pool.push(
        makeCandidate({
          id: `anilist_${8000 + i}`,
          anilist_id: 8000 + i,
          title: `Guardian of Daxia ${i}`,
          mediaType: 'anime',
          mediaSubtype: 'donghua',
          originCountry: 'CN',
          originalLanguage: 'zh',
          genres: ['Donghua', 'Action'],
          nextEpisodeAirDate: '2026-11-27T12:00:00Z',
          bucketTags: ['donghua', 'airing_this_week'],
          trailerYoutubeId: i <= 3 ? `ytDonghua${i}` : undefined,
          externalIds: { anilist: String(8000 + i) },
        })
      );
      pool.push(
        makeCandidate({
          id: `tmdb_airing_tv_${i}`,
          title: `Weekly Airing Series ${i}`,
          mediaType: 'tv',
          genres: ['Drama'],
          nextEpisodeAirDate: '2026-11-28T18:00:00Z',
          bucketTags: ['tv', 'airing_this_week'],
          heatScore: 0.45,
          externalIds: { tmdb: String(92000 + i) },
        })
      );
    }
    pool.push(
      makeCandidate({
        id: 'tmdb_upcoming_1',
        title: 'Future Sci-Fi Odyssey',
        releaseYear: 2027,
        releaseDate: '2027-01-10',
        isUpcoming: true,
        externalIds: { tmdb: '999901' },
      })
    );

    const home = composeUniquePageRails({ pool, todayIso });
    expect(home.highlights.length).toBeGreaterThan(0);
    expect(home.airingThisWeek.length).toBeGreaterThan(0);
    expect(home.thisYear.length).toBeGreaterThan(0);
    expect(home.upcoming).toHaveLength(1);
    expect((home.upcoming[0] as any).countdownDays).toBeGreaterThan(30);

    const seen = new Set<string>();
    for (const rail of [
      home.heroSpotlight,
      home.latestReleases,
      home.highlights,
      home.trending,
      home.top10,
      home.airingThisWeek,
      home.thisYear,
      home.donghua,
      home.upcoming,
    ]) {
      for (const item of rail) {
        expect(seen.has(item.id)).toBe(false);
        seen.add(item.id);
      }
    }

    const donghuaHub = composeUniqueDonghuaHub(pool, todayIso);
    expect(donghuaHub.heroSpotlight.length).toBeGreaterThanOrEqual(3);
    expect(donghuaHub.heroSpotlight[0].trailerYoutubeId).toMatch(/^ytDonghua/);
    expect(donghuaHub.airingSchedule.length).toBeGreaterThan(0);
    expect(donghuaHub.popular.every((d) => d.mediaSubtype === 'donghua')).toBe(true);
  });

  it('runDeltaChangeCheck intersects TMDB/TVMaze updates strictly with tracked IDs and triggers cache invalidation', async () => {
    const invalidated: string[][] = [];
    const manager = new CatalogSyncManager({
      fetchTmdb: async (endpoint: string) => {
        if (endpoint === '/trending/all/day') {
          return {
            results: [
              {
                id: 550,
                media_type: 'movie',
                title: 'Fight Club',
                poster_path: '/fc.jpg',
                backdrop_path: '/fc_bg.jpg',
                release_date: '1999-10-15',
                vote_average: 8.4,
                popularity: 180,
                genre_ids: [18],
              },
            ],
          };
        }
        if (endpoint === '/movie/changes') {
          return { results: [{ id: 550 }, { id: 999999 }] };
        }
        return { results: [] };
      },
      fetchEngineLatest: async () => [],
      fetchEnginePopular: async () => [],
      fetchAniList: async () => [],
    });
    managers.push(manager);

    manager.setRuntimeHooks({
      onCacheInvalidate: (ids) => {
        if (ids) invalidated.push(ids);
      },
      getOwnViewsByMediaId: () => ({ tmdb_550: 42 }),
    });

    await manager.runTrendingRefresh();
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({}), { status: 200 })) as typeof fetch;
    try {
      const delta = await manager.runDeltaChangeCheck();
      expect(delta.invalidatedIds.length).toBe(1);
      expect(invalidated.length).toBe(1);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
