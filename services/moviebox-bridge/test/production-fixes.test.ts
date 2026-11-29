import { describe, it, expect, afterEach, vi } from 'vitest';
import request from 'supertest';
import { createMovieBoxBridgeApp } from '../src/server';
import { SubtitleAggregator } from '../src/subtitles/aggregator';
import { getTmdbAuthConfig } from '../src/config/env';
import { CatalogService } from '../src/catalog/catalog-service';

describe('Live Production Fixes — Subtitle VTT Converter & CORS Proxy', () => {
  it('converts BOM + CRLF SRT and ASS Dialogue tags into valid WebVTT', () => {
    const rawSrt = '\uFEFF1\r\n00:01:23,450 --> 00:01:25,100\r\n{\\an8}Look up in the sky!\r\n';
    const vtt = SubtitleAggregator.srtToVtt(rawSrt);

    expect(vtt.startsWith('WEBVTT')).toBe(true);
    expect(vtt).toContain('00:01:23.450 --> 00:01:25.100');
    expect(vtt).not.toContain('{\\an8}');
    expect(vtt).toContain('Look up in the sky!');

    const rawAss =
      '[Script Info]\nTitle: Anime\n[Events]\nDialogue: 0,0:00:05.12,0:00:08.50,Default,,0,0,0,,{\\pos(100,200)}Asta screams\\NHellfire!';
    const assVtt = SubtitleAggregator.srtToVtt(rawAss);
    expect(assVtt).toContain('WEBVTT');
    expect(assVtt).toContain('00:00:05.120 --> 00:00:08.500');
    expect(assVtt).not.toContain('\\pos');
    expect(assVtt).toContain('Asta screams\nHellfire!');
  });

  it('serves GET /api/proxy/subtitle with HTTP 200, text/vtt, CORS *, and WEBVTT output', async () => {
    const app = createMovieBoxBridgeApp();
    const sampleSrt = '1\n00:00:01,500 --> 00:00:04,250\nWelcome to VelCine!\n';
    const resp = await request(app).get('/api/proxy/subtitle').query({ raw: sampleSrt });

    expect(resp.status).toBe(200);
    expect(resp.headers['content-type']).toContain('text/vtt');
    expect(resp.headers['access-control-allow-origin']).toBe('*');
    expect(resp.text).toContain('WEBVTT');
    expect(resp.text).toContain('00:00:01.500 --> 00:00:04.250');
    expect(resp.text).toContain('Welcome to VelCine!');
  });
});

describe('TMDB v3 / v4 Env Detection & Metadata Integration', () => {
  const originalEnvKey = process.env.TMDB_API_KEY;

  afterEach(() => {
    if (originalEnvKey === undefined) {
      delete process.env.TMDB_API_KEY;
    } else {
      process.env.TMDB_API_KEY = originalEnvKey;
    }
    vi.restoreAllMocks();
  });

  it('auto-detects TMDB v3 API key vs TMDB v4 Bearer JWT and reports /api/catalog/status safely', async () => {
    delete process.env.TMDB_API_KEY;
    expect(getTmdbAuthConfig()).toBeNull();

    process.env.TMDB_API_KEY = 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6';
    expect(getTmdbAuthConfig()).toEqual({ mode: 'api_key', token: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6' });

    const app = createMovieBoxBridgeApp();
    const statusResp = await request(app).get('/api/catalog/status');
    expect(statusResp.status).toBe(200);
    expect(statusResp.body.tmdbConfigured).toBe(true);
    expect(JSON.stringify(statusResp.body)).not.toContain('a1b2c3d4e5f6');

    process.env.TMDB_API_KEY = 'eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiIxMjM0NSIsInN1YiI6IjY3ODkwIn0.signatureplaceholdervalue';
    expect(getTmdbAuthConfig()?.mode).toBe('bearer');
  });

  it('enriches tmdb_ items with transparent PNG logo, cast, director, and trailer in getDetails()', async () => {
    process.env.TMDB_API_KEY = 'test-v3-tmdb-key-123456';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          id: 157336,
          title: 'Interstellar',
          overview: 'Mankind was born on Earth. It was never meant to die here.',
          poster_path: '/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
          backdrop_path: '/xJHokMbljvjADYdit5fK5VQsXEG.jpg',
          release_date: '2014-11-05',
          vote_average: 8.4,
          runtime: 169,
          original_language: 'en',
          genres: [{ id: 878, name: 'Sci-Fi' }],
          external_ids: { imdb_id: 'tt0816692' },
          images: { logos: [{ iso_639_1: 'en', file_path: '/interstellar-logo.png' }] },
          videos: { results: [{ site: 'YouTube', type: 'Trailer', key: 'zSWdZVtXT7E' }] },
          credits: {
            cast: [{ name: 'Matthew McConaughey' }],
            crew: [{ job: 'Director', name: 'Christopher Nolan' }],
          },
        }),
      }))
    );

    const catalog = new CatalogService();
    const details = await catalog.getDetails('movie', 'tmdb_157336');
    expect(details).not.toBeNull();
    expect(details?.id).toBe('tt0816692');
    expect(details?.tmdb_id).toBe(157336);
    expect(details?.logoUrl).toBe('https://image.tmdb.org/t/p/w500/interstellar-logo.png');
    expect(details?.trailerYoutubeId).toBe('zSWdZVtXT7E');
    expect(details?.cast).toContain('Matthew McConaughey');
    expect(details?.director).toContain('Christopher Nolan');
  });
});
