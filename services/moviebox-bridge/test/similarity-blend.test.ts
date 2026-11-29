import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { rankStrictSimilarTitles, computeBlendedMatches } from '../src/catalog/similarity-blend';
import { CatalogMediaItem, CatalogService } from '../src/catalog/catalog-service';
import { createMovieBoxBridgeApp } from '../src/server';
import { PlatformStore } from '../src/store/platform-store';

function makeItem(overrides: Partial<CatalogMediaItem>): CatalogMediaItem {
  return {
    id: 'id_default',
    title: 'Sample Title',
    overview: 'A gripping drama.',
    posterUrl: 'https://image.tmdb.org/t/p/w500/poster.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/w1280/backdrop.jpg',
    rating: 7.5,
    releaseYear: 2024,
    genres: ['Action', 'Drama'],
    quality: '1080p',
    mediaType: 'movie',
    originalLanguage: 'hi',
    originCountry: 'IN',
    ...overrides,
  };
}

describe('Strict Similar Titles & ML Blend Engine', () => {
  const pratap = makeItem({
    id: 'tmdb_1808244',
    tmdb_id: 1808244,
    title: 'Pratap',
    genres: ['Action', 'Crime', 'Drama'],
    overview: 'A tough police officer hunts down a syndicate in Mumbai.',
    originalLanguage: 'hi',
    originCountry: 'IN',
    releaseYear: 2025,
  });

  const hindiCrimeAction = makeItem({
    id: 'tmdb_9001',
    tmdb_id: 9001,
    title: 'Singham Again',
    genres: ['Action', 'Crime'],
    overview: 'A fearless officer leads a task force against a cartel in Mumbai.',
    originalLanguage: 'hi',
    originCountry: 'IN',
    releaseYear: 2024,
  });

  const unrelatedFamilyComedy = makeItem({
    id: 'tmdb_9002',
    tmdb_id: 9002,
    title: 'Bethlehem Kudumba Unit',
    genres: ['Comedy', 'Family'],
    overview: 'Lighthearted holiday misadventures in a small town.',
    originalLanguage: 'ml',
    originCountry: 'IN',
    releaseYear: 2026,
  });

  const wrongMediaTypeTv = makeItem({
    id: 'tmdb_9003',
    tmdb_id: 9003,
    title: 'Crime Precinct Series',
    mediaType: 'tv',
    genres: ['Action', 'Crime', 'Drama'],
    originalLanguage: 'hi',
    originCountry: 'IN',
  });

  const hollywoodSciFi = makeItem({
    id: 'tmdb_157336',
    tmdb_id: 157336,
    title: 'Interstellar',
    genres: ['Sci-Fi', 'Adventure', 'Drama'],
    overview: 'Explorers travel through a wormhole in space and time dilation.',
    originalLanguage: 'en',
    originCountry: 'US',
    releaseYear: 2014,
  });

  const darkSeries = makeItem({
    id: 'tmdb_70523',
    tmdb_id: 70523,
    title: 'Dark',
    mediaType: 'tv',
    genres: ['Sci-Fi', 'Mystery', 'Drama'],
    overview: 'Time travel conspiracy across wormhole caves and generations.',
    originalLanguage: 'de',
    originCountry: 'DE',
    releaseYear: 2017,
  });

  const arrivalSciFi = makeItem({
    id: 'tmdb_329865',
    tmdb_id: 329865,
    title: 'Arrival',
    mediaType: 'movie',
    genres: ['Sci-Fi', 'Drama', 'Mystery'],
    overview: 'Time perception and nonlinear space communication unlock a temporal mystery.',
    originalLanguage: 'en',
    originCountry: 'US',
    releaseYear: 2016,
  });

  it('rankStrictSimilarTitles enforces same mediaType, mandatory genre overlap, language boost, and excludes self/unrelated items', () => {
    const pool = [pratap, unrelatedFamilyComedy, wrongMediaTypeTv, hindiCrimeAction, arrivalSciFi];
    const results = rankStrictSimilarTitles(pratap, pool, [], 12);

    const titles = results.map((r) => r.title);
    expect(titles).not.toContain('Pratap');
    expect(titles).not.toContain('Bethlehem Kudumba Unit');
    expect(titles).not.toContain('Crime Precinct Series');
    expect(titles[0]).toBe('Singham Again');
    expect(results[0].matchScore).toBeGreaterThan(results[results.length - 1]?.matchScore || 0);
  });

  it('computeBlendedMatches excludes both inputs and elevates titles bridging BOTH Pick A and Pick B', () => {
    const results = computeBlendedMatches({
      firstItem: hollywoodSciFi,
      secondItem: darkSeries,
      firstRecs: [arrivalSciFi],
      secondRecs: [arrivalSciFi],
      pool: [hollywoodSciFi, darkSeries, arrivalSciFi, hindiCrimeAction, unrelatedFamilyComedy],
    });

    const ids = results.map((r) => r.id);
    expect(ids).not.toContain(hollywoodSciFi.id);
    expect(ids).not.toContain(darkSeries.id);
    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results[0].title).toBe('Arrival');
    expect(results[0].blendReason).toContain('Sci-Fi');
    expect(results[0].pickAShare + results[0].pickBShare).toBe(100);
  });

  it('serves GET /api/catalog/similar/:mediaType/:id and POST /api/ml/blend cleanly via Express routes', async () => {
    const fakeSyncManager: any = {
      ensureReadyPool: async () => [
        pratap,
        hindiCrimeAction,
        unrelatedFamilyComedy,
        wrongMediaTypeTv,
        hollywoodSciFi,
        darkSeries,
        arrivalSciFi,
      ],
      getCachedPool: () => [],
      setRuntimeHooks: () => {},
    };
    const catalog = new CatalogService(fakeSyncManager);
    (catalog as any).indexItems([
      pratap,
      hindiCrimeAction,
      unrelatedFamilyComedy,
      wrongMediaTypeTv,
      hollywoodSciFi,
      darkSeries,
      arrivalSciFi,
    ]);
    const app = createMovieBoxBridgeApp(
      undefined,
      undefined,
      undefined,
      catalog,
      undefined,
      undefined,
      new PlatformStore({ inMemoryOnly: true })
    );

    const simRes = await request(app).get('/api/catalog/similar/movie/tmdb_1808244');
    expect(simRes.status).toBe(200);
    expect(simRes.body.items.length).toBeGreaterThanOrEqual(1);
    const simTitles = simRes.body.items.map((x: any) => x.title);
    expect(simTitles).toContain('Singham Again');
    expect(simTitles).not.toContain('Bethlehem Kudumba Unit');
    expect(simTitles).not.toContain('Pratap');

    const badBlend = await request(app).post('/api/ml/blend').send({ firstId: 'tmdb_157336' });
    expect(badBlend.status).toBe(400);

    const blendRes = await request(app)
      .post('/api/ml/blend')
      .send({ firstId: 'tmdb_157336', secondId: 'tmdb_70523' });
    expect(blendRes.status).toBe(200);
    expect(blendRes.body.found).toBe(true);
    expect(blendRes.body.results.length).toBeGreaterThanOrEqual(1);
    expect(blendRes.body.results[0].title).toBe('Arrival');
    expect(blendRes.body.results.map((r: any) => r.id)).not.toContain('tmdb_157336');
    expect(blendRes.body.results.map((r: any) => r.id)).not.toContain('tmdb_70523');
  }, 15_000);

  it('prevents Romance/Musical leaks on Action blends and includes Anime/Donghua in mixed blends', () => {
    const johnWick = makeItem({
      id: 'tmdb_245891',
      tmdb_id: 245891,
      title: 'John Wick',
      mediaType: 'movie',
      genres: ['Action', 'Crime', 'Thriller'],
      overview: 'An ex-hitman hunts assassins across a shadowy underworld.',
      originalLanguage: 'en',
      originCountry: 'US',
      rating: 7.9,
    });

    const soloLeveling = makeItem({
      id: 'anilist_151807',
      anilist_id: 151807,
      title: 'Solo Leveling',
      mediaType: 'anime',
      mediaSubtype: 'anime',
      genres: ['Anime', 'Action', 'Adventure', 'Fantasy'],
      overview: 'A weak hunter awakens dungeon leveling powers against monsters and assassins.',
      originalLanguage: 'ja',
      originCountry: 'JP',
      rating: 8.6,
    });

    const romanticMusical = makeItem({
      id: 'tmdb_77701',
      tmdb_id: 77701,
      title: 'La La Sunset Romance',
      mediaType: 'movie',
      genres: ['Romance', 'Musical'],
      overview: 'A heartfelt dance and jazz romance in Paris.',
      originalLanguage: 'en',
      originCountry: 'US',
      rating: 8.4,
    });

    const actionDonghua = makeItem({
      id: 'anilist_109001',
      anilist_id: 109001,
      title: 'Fog Hill of Five Elements',
      mediaType: 'anime',
      mediaSubtype: 'donghua',
      genres: ['Donghua', 'Action', 'Fantasy', 'Martial Arts'],
      overview: 'Fierce elemental martial arts warriors battle demonic beasts.',
      originalLanguage: 'zh',
      originCountry: 'CN',
      rating: 8.8,
    });

    const actionMovie = makeItem({
      id: 'tmdb_77702',
      tmdb_id: 77702,
      title: 'The Raid Redemption',
      mediaType: 'movie',
      genres: ['Action', 'Thriller', 'Crime'],
      overview: 'Tactical martial arts action raid inside a crime syndicate tower.',
      originalLanguage: 'id',
      originCountry: 'ID',
      rating: 8.1,
    });

    const mixedResults = computeBlendedMatches({
      firstItem: johnWick,
      secondItem: soloLeveling,
      firstRecs: [actionMovie],
      secondRecs: [actionDonghua],
      pool: [johnWick, soloLeveling, romanticMusical, actionDonghua, actionMovie],
      mediaTypeFilter: 'all',
    });

    const titles = mixedResults.map((r) => r.title);
    expect(titles).not.toContain('La La Sunset Romance');
    expect(titles).not.toContain('John Wick');
    expect(titles).not.toContain('Solo Leveling');
    expect(titles).toContain('Fog Hill of Five Elements');
    expect(titles).toContain('The Raid Redemption');
    expect(mixedResults[0].blendReason).toContain('Shared:');
    expect(mixedResults[0].blendReason).toContain('% Blend');

    // Pure Action + Action must never return Romance/Musical
    const actionOnly = computeBlendedMatches({
      firstItem: johnWick,
      secondItem: hindiCrimeAction,
      firstRecs: [],
      secondRecs: [],
      pool: [johnWick, hindiCrimeAction, romanticMusical, unrelatedFamilyComedy, actionMovie],
    });
    expect(actionOnly.map((r) => r.title)).not.toContain('La La Sunset Romance');
    expect(actionOnly.map((r) => r.title)).not.toContain('Bethlehem Kudumba Unit');
    expect(actionOnly.map((r) => r.title)).toContain('The Raid Redemption');
  });
});
