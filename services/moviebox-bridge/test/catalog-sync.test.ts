import { describe, it, expect, vi, afterEach } from 'vitest';
import { CrosswalkNormalizer } from '@velcine/providers';
import {
  composeUniquePageRails,
  composeUniqueMoviesHub,
  composeUniqueTvHub,
  composeUniqueAnimeHub,
  isReleasedByDate,
  RailCandidateItem,
} from '../src/catalog/page-rail-composer';
import { CatalogSyncManager } from '../src/catalog/catalog-sync-manager';
import { TitleToStreamResolver, evaluateCandidateMatch } from '../src/catalog/stream-resolver';
import { CatalogService } from '../src/catalog/catalog-service';

function makeCandidate(overrides: Partial<RailCandidateItem> & { id: string; title: string }): RailCandidateItem {
  return {
    overview: 'Test synopsis',
    posterUrl: `https://image.tmdb.org/t/p/w500/${overrides.id}.jpg`,
    backdropUrl: `https://image.tmdb.org/t/p/w1280/${overrides.id}_bg.jpg`,
    rating: 7.8,
    releaseYear: 2025,
    releaseDate: '2025-05-01',
    genres: ['Action', 'Sci-Fi'],
    quality: '4K UHD',
    maxQuality: '4K UHD',
    mediaType: 'movie',
    originalLanguage: 'en',
    originCountry: 'US',
    externalIds: { tmdb: overrides.id.replace('tmdb_', '') },
    popularityScore: 80,
    ...overrides,
  };
}

describe('Part 1 & 2 — PageRailComposer & CatalogSyncManager', () => {
  it('composeUniquePageRails guarantees ZERO duplicate IDs or titles across ALL rails on Home', () => {
    const todayIso = '2026-11-25';
    const pool: RailCandidateItem[] = [];

    for (let i = 1; i <= 80; i++) {
      pool.push(
        makeCandidate({
          id: `tmdb_${1000 + i}`,
          title: `Feature Film ${i}`,
          releaseYear: i <= 25 ? 2026 : i <= 55 ? 2024 : 2008,
          releaseDate: i <= 25 ? '2026-10-10' : i <= 55 ? '2024-06-15' : '2008-07-18',
          hasDirectStream: i <= 15,
          bucketTags: i <= 25 ? ['latest', 'trending'] : i <= 55 ? ['trending', 'hollywood'] : ['classic'],
          popularityScore: 200 - i,
        })
      );
    }

    // Add duplicate external / case-variant entries to verify cross-rail exclusion
    pool.push(
      makeCandidate({
        id: 'dup_hero_variant',
        title: 'Feature Film 1',
        bucketTags: ['trending', 'hollywood', 'classic'],
        externalIds: { tmdb: '1001' },
      })
    );

    for (let i = 1; i <= 20; i++) {
      pool.push(
        makeCandidate({
          id: `tmdb_in_${i}`,
          title: `Pan India Hit ${i}`,
          originalLanguage: i % 2 === 0 ? 'hi' : 'te',
          originCountry: 'IN',
          releaseYear: 2025,
          releaseDate: '2025-03-01',
          externalIds: { tmdb: String(5000 + i) },
        })
      );
      pool.push(
        makeCandidate({
          id: `anilist_${7000 + i}`,
          anilist_id: 7000 + i,
          title: `Anime Series ${i}`,
          mediaType: 'anime',
          originalLanguage: 'ja',
          originCountry: 'JP',
          genres: ['Anime', 'Action'],
          externalIds: { anilist: String(7000 + i) },
        })
      );
      pool.push(
        makeCandidate({
          id: `tmdb_tv_${i}`,
          title: `Drama Series ${i}`,
          mediaType: 'tv',
          genres: ['Drama'],
          externalIds: { tmdb: String(9000 + i) },
        })
      );
    }

    const composed = composeUniquePageRails({ pool, todayIso });

    const allRails = [
      composed.heroSpotlight,
      composed.latestReleases,
      composed.trending,
      composed.top10,
      composed.hybridMatches,
      composed.hollywood,
      composed.panIndia,
      composed.anime,
      composed.classics,
      composed.kdrama,
      composed.genres.scifi,
      composed.upcoming,
    ];

    const globalSeenTitles = new Set<string>();
    const globalSeenIds = new Set<string>();

    for (const rail of allRails) {
      for (const item of rail) {
        const key = item.title.toLowerCase();
        expect(globalSeenTitles.has(key), `Title "${item.title}" repeated across rails`).toBe(false);
        expect(globalSeenIds.has(item.id), `ID "${item.id}" repeated across rails`).toBe(false);
        globalSeenTitles.add(key);
        globalSeenIds.add(item.id);
      }
    }

    expect(composed.heroSpotlight.length).toBe(5);
    expect(composed.latestReleases.length).toBe(14);
    expect(composed.trending.length).toBe(14);
    expect(composed.top10.length).toBe(10);
    expect(composed.classics.length).toBeGreaterThan(0);

    // Same uniqueness check on section hubs
    const moviesHub = composeUniqueMoviesHub(pool, todayIso);
    const moviesTitles = [
      ...moviesHub.heroSpotlight,
      ...moviesHub.nowPlaying,
      ...moviesHub.popular,
      ...moviesHub.topRated,
      ...moviesHub.bollywood,
      ...moviesHub.southIndian,
      ...moviesHub.hollywood,
    ].map((m) => m.title.toLowerCase());
    expect(new Set(moviesTitles).size).toBe(moviesTitles.length);

    const tvHub = composeUniqueTvHub(pool, todayIso);
    const tvTitles = [...tvHub.heroSpotlight, ...tvHub.airingToday, ...tvHub.popular, ...tvHub.topRated].map((m) =>
      m.title.toLowerCase()
    );
    expect(new Set(tvTitles).size).toBe(tvTitles.length);

    const animeHub = composeUniqueAnimeHub(pool);
    const animeTitles = [...animeHub.heroSpotlight, ...animeHub.trending, ...animeHub.popular].map((m) =>
      m.title.toLowerCase()
    );
    expect(new Set(animeTitles).size).toBe(animeTitles.length);
  });

  it('enforces Release Date Gate keeping future titles out of Latest/Hollywood and isolated in Upcoming', () => {
    const todayIso = '2026-11-25';
    const released = makeCandidate({
      id: 'tmdb_200',
      title: 'Released Hit 2026',
      releaseYear: 2026,
      releaseDate: '2026-11-01',
    });
    const unreleased = makeCandidate({
      id: 'tmdb_999',
      title: 'Avengers: Doomsday',
      releaseYear: 2026,
      releaseDate: '2026-12-18',
    });

    expect(isReleasedByDate(released, todayIso)).toBe(true);
    expect(isReleasedByDate(unreleased, todayIso)).toBe(false);

    const composed = composeUniquePageRails({ pool: [released, unreleased], todayIso });
    expect(composed.latestReleases.some((m) => m.title === 'Avengers: Doomsday')).toBe(false);
    expect(composed.hollywood.some((m) => m.title === 'Avengers: Doomsday')).toBe(false);
    expect(composed.upcoming.some((m) => m.title === 'Avengers: Doomsday')).toBe(true);
    expect(composed.upcoming[0]?.maxQuality).toBe('COMING SOON');
  });

  it('CatalogSyncManager merges MovieBox + TMDB + AniList without duplicates and preserves hasDirectStream', async () => {
    const manager = new CatalogSyncManager({
      fetchEngineLatest: async (page) =>
        page === 1
          ? [
            {
              id: 'mb_100',
              provider: 'moviebox',
              title: 'Interstellar [Hindi]',
              year: '2014',
              media_type: 'movie',
              poster_url: 'https://pbcdn.aoneroom.com/inter.jpg',
            },
          ]
          : [],
      fetchEnginePopular: async () => [],
      fetchTmdb: async (endpoint) => {
        if (endpoint.includes('/tv')) {
          return { results: [] };
        }
        if (endpoint === '/search/movie') {
          return {
            results: [
              {
                id: 157336,
                title: 'Interstellar',
                release_date: '2014-11-05',
                vote_average: 8.5,
                popularity: 95,
                poster_path: '/inter.jpg',
                backdrop_path: '/inter_bg.jpg',
                genre_ids: [878, 18],
                original_language: 'en',
              },
            ],
          };
        }
        return {
          results: [
            {
              id: 157336,
              title: 'Interstellar',
              release_date: '2014-11-05',
              vote_average: 8.5,
              popularity: 95,
              poster_path: '/inter.jpg',
              backdrop_path: '/inter_bg.jpg',
              genre_ids: [878, 18],
              original_language: 'en',
            },
            {
              id: 27205,
              title: 'Inception',
              release_date: '2010-07-15',
              vote_average: 8.4,
              popularity: 88,
              poster_path: '/inc.jpg',
              backdrop_path: '/inc_bg.jpg',
              genre_ids: [28, 878],
              original_language: 'en',
            },
          ],
        };
      },
      fetchAniList: async () => [
        {
          id: 21,
          title: { english: 'One Piece' },
          seasonYear: 1999,
          averageScore: 88,
          genres: ['Action', 'Adventure'],
          coverImage: { extraLarge: 'https://s4.anilist.co/onepiece.jpg' },
        },
      ],
    });

    const status = await manager.forceSync({
      force: true,
      sources: ['moviebox', 'tmdb', 'anilist'],
      pages: 1,
    });

    expect(status.running).toBe(false);
    expect(status.counts.total).toBe(3); // Interstellar merged (not duplicated), Inception, One Piece
    expect(status.counts.movieboxVerified).toBe(1);
    const pool = manager.getPoolSnapshot();
    const inter = pool.find((m) => m.title === 'Interstellar');
    expect(inter?.hasDirectStream).toBe(true);
    expect(inter?.externalIds?.tmdb).toBe('157336');
    expect(inter?.externalIds?.moviebox).toBe('moviebox:mb_100');
  });

  it('4-Pillar Donghua Pipeline: harvests countryOfOrigin="CN", separates Donghua from JP Anime, and avoids Movie/TV TMDB ID collisions', async () => {
    const crosswalk = new CrosswalkNormalizer();
    const movie = crosswalk.ingest({
      source: 'tmdb',
      externalId: '9999',
      mediaType: 'movie',
      title: 'Collision Movie',
      releaseYear: 2024,
    });
    const series = crosswalk.ingest({
      source: 'tmdb',
      externalId: '9999',
      mediaType: 'tv',
      title: 'Collision Series',
      releaseYear: 2024,
    });
    expect(movie.id).not.toBe(series.id);
    expect(movie.externalIds.tmdb_movie).toBe('9999');
    expect(series.externalIds.tmdb_tv).toBe('9999');
    expect(crosswalk.findByExternalId('tmdb', '9999', 'movie')?.title).toBe('Collision Movie');
    expect(crosswalk.findByExternalId('tmdb', '9999', 'tv')?.title).toBe('Collision Series');

    const manager = new CatalogSyncManager({
      fetchEngineLatest: async () => [],
      fetchEnginePopular: async () => [],
      fetchTmdb: async () => ({ results: [] }),
      fetchAniList: async ({ countryOfOrigin }: any) =>
        countryOfOrigin === 'CN'
          ? [
            {
              id: 101,
              title: { english: 'Battle Through the Heavens' },
              seasonYear: 2025,
              averageScore: 86,
              countryOfOrigin: 'CN',
              genres: ['Action', 'Fantasy'],
              coverImage: { extraLarge: 'https://s4.anilist.co/btth.jpg' },
            },
          ]
          : [
            {
              id: 21,
              title: { english: 'One Piece' },
              seasonYear: 1999,
              averageScore: 88,
              countryOfOrigin: 'JP',
              genres: ['Action', 'Adventure'],
              coverImage: { extraLarge: 'https://s4.anilist.co/onepiece.jpg' },
            },
          ],
    });

    const st = await manager.forceSync({ force: true, sources: ['anilist'], pages: 1 });
    expect(st.counts.donghua).toBe(1);
    expect(st.counts.anime).toBe(1);

    const composed = composeUniquePageRails({ pool: manager.getPoolSnapshot(), todayIso: '2026-11-25' });
    expect(composed.donghua.map((d) => d.title)).toContain('Battle Through the Heavens');
    expect(composed.anime.map((a) => a.title)).not.toContain('Battle Through the Heavens');
  });

  it('Strict Stream Resolver Scoring & TMDB Auto-Repair reject wrong movies and repair poisoned IDs', async () => {
    const mismatchEval = evaluateCandidateMatch(
      { id: '1', title: 'Interstellar Racing King', year: '2026', media_type: 'movie', provider: 'moviebox' },
      'Interstellar',
      2014,
      'movie'
    );
    expect(mismatchEval.accepted).toBe(false);

    const goodEval = evaluateCandidateMatch(
      { id: '2', title: 'Interstellar', year: '2014', media_type: 'movie', provider: 'moviebox' },
      'Interstellar',
      2014,
      'movie'
    );
    expect(goodEval.accepted).toBe(true);
    expect(goodEval.score).toBeGreaterThanOrEqual(0.95);

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/engine/search')) {
          return {
            ok: true,
            json: async () => ({
              results: [{ id: 'wrong_1', title: 'Interstellar Racing King', year: '2026', media_type: 'movie', provider: 'moviebox' }],
            }),
          } as Response;
        }
        if (url.includes('/movie/11111')) {
          return {
            ok: true,
            json: async () => ({ id: 11111, title: 'Completely Unrelated Film', release_date: '2022-01-01', external_ids: {} }),
          } as Response;
        }
        if (url.includes('/search/movie')) {
          return {
            ok: true,
            json: async () => ({ results: [{ id: 603, title: 'The Matrix', release_date: '1999-03-31' }] }),
          } as Response;
        }
        if (url.includes('/movie/603')) {
          return {
            ok: true,
            json: async () => ({ id: 603, title: 'The Matrix', release_date: '1999-03-31', external_ids: { imdb_id: 'tt0133093' } }),
          } as Response;
        }
        return { ok: false, json: async () => ({}) } as Response;
      })
    );

    const resolver = new TitleToStreamResolver();
    const res = await resolver.resolvePlay('Interstellar', 2014, 1, 1, undefined, undefined, 'movie');
    expect(res?.matched).toBe(false);
    expect(res?.reason).toContain('No verified title match');

    process.env.TMDB_API_KEY = 'test_key_for_repair_verification_only';
    const service = new CatalogService();
    const verified = await service.verifyPlaybackIds('tmdb_11111', 'movie', 'The Matrix', 1999);
    expect(verified.repaired).toBe(true);
    expect(verified.tmdbId).toBe('603');
    expect(verified.titleMatched).toBe(true);
    vi.unstubAllGlobals();
  });

  it('Multi-Audio Resolver strips language tags, rejects near-homophones like Your Fault, and queries originalTitle (Culpa Nuestra)', async () => {
    const hindiEval = evaluateCandidateMatch(
      { id: '1', title: 'Our Fault [Hindi]', year: '2025', media_type: 'movie', provider: 'moviebox' },
      'Our Fault',
      2025,
      'movie'
    );
    expect(hindiEval.accepted).toBe(true);
    expect(hindiEval.titleSimilarity).toBe(1);

    const wrongSibling = evaluateCandidateMatch(
      { id: '2', title: 'Your Fault', year: '2025', media_type: 'movie', provider: 'moviebox' },
      'Our Fault',
      2025,
      'movie'
    );
    expect(wrongSibling.accepted).toBe(false);

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/engine/search') && url.includes('Culpa%20Nuestra')) {
          return {
            ok: true,
            json: async () => ({
              results: [{ id: '256173', title: 'Culpa Nuestra', year: '2025', media_type: 'movie', provider: 'moviebox' }],
            }),
          } as Response;
        }
        if (url.includes('/api/engine/search')) {
          return { ok: true, json: async () => ({ results: [] }) } as Response;
        }
        if (url.includes('/api/engine/details/moviebox/256173')) {
          return {
            ok: true,
            json: async () => ({
              dubs: [
                { id: '256173', language: 'Original Audio', label: 'Original Audio' },
                { id: '651952', language: 'English dub', label: 'English dub' },
                { id: '676519', language: 'Hindi dub', label: 'Hindi dub' },
              ],
            }),
          } as Response;
        }
        if (url.includes('/api/engine/streams/moviebox/651952')) {
          return {
            ok: true,
            json: async () => ({
              streams: [{ url: '/api/engine/proxy/stream?url=https%3A%2F%2Fcdn.example.com%2Feng.mp4', direct_url: 'https://cdn.example.com/eng.mp4', quality: '1080p' }],
              subtitles: [],
            }),
          } as Response;
        }
        return { ok: false, json: async () => ({}) } as Response;
      })
    );

    const resolver = new TitleToStreamResolver();
    const res = await resolver.resolvePlay(
      'Our Fault',
      2025,
      1,
      1,
      undefined,
      undefined,
      'movie',
      undefined,
      'Culpa Nuestra'
    );
    expect(res?.matched).toBe(true);
    expect(res?.providerMediaId).toBe('651952');
    expect(res?.availableDubs.map((d) => d.label)).toEqual(['Original Audio', 'English', 'Hindi']);
    vi.unstubAllGlobals();
  });
});
