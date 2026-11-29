// Smart Failover Engine & TheIntroDB Vitest Test Suite

import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createMovieBoxBridgeApp } from '../src/server';
import { TheIntroDBService } from '../src/introdb/theintrodb';
import { SmartFailoverEngine } from '../src/providers/failover-engine';
import { ProviderRegistry } from '../src/providers/registry';

describe('Smart Failover Engine ("Server Guardian" - meowtv & LandeMon)', () => {
  const registry = new ProviderRegistry();
  const failover = new SmartFailoverEngine(registry);

  it('resolves best available stream with latency and source label', async () => {
    const result = await failover.resolveBestStream('mb_inception_2010');
    expect(result.selectedStream).toBeDefined();
    expect(result.selectedProvider).toBe('moviebox');
    expect(result.sourceLabel).toContain('MOVIEBOX');
    expect(result.allSources.length).toBeGreaterThan(0);
    expect(result.totalProbeLatencyMs).toBeGreaterThanOrEqual(0);
  });

  it('falls over gracefully when primary source fails', async () => {
    const result = await failover.resolveBestStream('unknown_nonexistent_movie');
    expect(result.selectedStream).toBeDefined();
    expect(result.failoverOccurred).toBe(true);
    expect(result.sourceLabel).toContain('FALLBACK');
  });
});

describe('TheIntroDB Service (TheIntroDB API Integration)', () => {
  const introDb = new TheIntroDBService();

  it('returns intro and credits segments for catalog movie', async () => {
    const data = await introDb.getSegments('m1');
    expect(data.tmdb_id).toBe('m1');
    expect(data.segments.length).toBeGreaterThan(0);
    expect(data.segments.some(s => s.type === 'intro')).toBe(true);
    expect(data.segments.some(s => s.type === 'credits')).toBe(true);
  });
});

describe('MovieBox Bridge REST Endpoints for Failover & IntroDB', () => {
  const app = createMovieBoxBridgeApp();

  it('GET /api/introdb/:tmdbId returns timestamps', async () => {
    const res = await request(app).get('/api/introdb/m2');
    expect(res.status).toBe(200);
    expect(res.body.tmdb_id).toBe('m2');
    expect(Array.isArray(res.body.segments)).toBe(true);
  });

  it('GET /api/streams/:id/failover returns probed sources', async () => {
    const res = await request(app).get('/api/streams/mb_inception_2010/failover');
    expect(res.status).toBe(200);
    expect(res.body.selectedStream).toBeDefined();
    expect(res.body.sourceLabel).toBeDefined();
    expect(Array.isArray(res.body.allSources)).toBe(true);
  });
});
