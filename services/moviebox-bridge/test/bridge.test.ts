import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createMovieBoxBridgeApp } from '../src/server';
import { ProviderRegistry } from '../src/providers/registry';
import { StreamRelayProxy } from '../src/proxy/stream-relay';
import { SubtitleAggregator } from '../src/subtitles/aggregator';
import { LRUCache } from '../src/cache/lru-cache';

describe('MovieBox-TUI Media Bridge Service', () => {
  let app: ReturnType<typeof createMovieBoxBridgeApp>;
  let registry: ProviderRegistry;
  let proxy: StreamRelayProxy;

  beforeEach(() => {
    registry = new ProviderRegistry();
    proxy = new StreamRelayProxy();
    app = createMovieBoxBridgeApp(registry, proxy);
  });

  it('GET /api/health returns service status and registered providers', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('healthy');
    expect(res.body.service).toBe('moviebox-bridge');
    expect(Array.isArray(res.body.providers)).toBe(true);
    expect(res.body.providers.length).toBeGreaterThanOrEqual(3);
  });

  it('GET /api/cache/stats reports 64MB LRU cache utilization (Suggestion 3)', async () => {
    const res = await request(app).get('/api/cache/stats');
    expect(res.status).toBe(200);
    expect(res.body.maxSizeMb).toBe(64);
    expect(res.body.entryCount).toBe(0);
    expect(res.body.hitCount).toBe(0);
    expect(res.body.missCount).toBe(0);
  });

  it('GET /api/providers/search searches across MovieBox, Stremio, and Open Fallback', async () => {
    // Search query required check
    const badRes = await request(app).get('/api/providers/search');
    expect(badRes.status).toBe(400);

    // Search for "Tears of Steel"
    const res = await request(app).get('/api/providers/search?q=Tears of Steel');
    expect(res.status).toBe(200);
    expect(res.body.count).toBeGreaterThanOrEqual(1);

    const first = res.body.results[0];
    expect(first.title).toContain('Tears of Steel');
    expect(first.media_type).toBe('movie');
    expect(first.provider).toBeDefined();
  });

  it('GET /api/providers/details/:id retrieves metadata for valid ID', async () => {
    const notFoundRes = await request(app).get('/api/providers/details/unknown_9999');
    expect(notFoundRes.status).toBe(404);

    const res = await request(app).get('/api/providers/details/open_tears_of_steel_4k');
    expect(res.status).toBe(200);
    expect(res.body.title).toContain('Tears of Steel');
    expect(res.body.release_year).toBe(2012);
  });

  it('GET /api/providers/streams/:id returns proxied streams and aggregated subtitles', async () => {
    const res = await request(app).get('/api/providers/streams/open_sintel_1080p');
    expect(res.status).toBe(200);
    expect(res.body.streams.length).toBeGreaterThanOrEqual(2);

    // Verify HLS/DASH streams are rewritten to /api/proxy/manifest
    const hlsStream = res.body.streams.find((s: { type: string }) => s.type === 'hls');
    expect(hlsStream).toBeDefined();
    expect(hlsStream.url).toContain('/api/proxy/manifest?url=');

    // Verify subtitles are present and normalized
    expect(Array.isArray(res.body.subtitles)).toBe(true);
    expect(res.body.subtitles.length).toBeGreaterThanOrEqual(1);
    expect(res.body.subtitles[0].format).toBe('vtt');
  });

  it('GET /api/proxy/manifest handles missing url parameter', async () => {
    const res = await request(app).get('/api/proxy/manifest');
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Missing target url');
  });

  it('POST /api/downloads/start queues resumable download jobs', async () => {
    const badRes = await request(app).post('/api/downloads/start').send({});
    expect(badRes.status).toBe(400);

    const res = await request(app)
      .post('/api/downloads/start')
      .send({ id: 'open_sintel_1080p', quality: '1080p' });

    expect(res.status).toBe(202);
    expect(res.body.job_id).toMatch(/^dl_job_/);
    expect(res.body.title).toContain('Sintel');
    expect(res.body.selected_quality).toBe('1080p');
    expect(res.body.status).toBe('queued');
  });

  describe('SubtitleAggregator', () => {
    it('converts SRT timestamps and text into WebVTT cues cleanly', () => {
      const srt = `1
00:01:20,000 --> 00:01:23,500
Look up in the sky!
It's a bird!

2
00:01:24,000 --> 00:01:26,000
It's a plane!`;

      const vtt = SubtitleAggregator.convertSrtToVtt(srt);
      expect(vtt).toContain('WEBVTT');
      expect(vtt).toContain('00:01:20.000 --> 00:01:23.500');
      expect(vtt).toContain('Look up in the sky!');
      expect(vtt).toContain('00:01:24.000 --> 00:01:26.000');
    });

    it('aggregates and normalizes subtitle language labels', () => {
      const tracks = [
        { language: 'en', label: 'English', format: 'vtt' as const, url: 'http://sub/en.vtt' },
        { language: 'es', label: 'Spanish', format: 'srt' as const, url: 'http://sub/es.srt' }
      ];

      const aggregated = SubtitleAggregator.aggregateTracks(tracks);
      expect(aggregated.length).toBe(2);
      expect(aggregated[0].is_default).toBe(true);
      expect(aggregated[1].is_default).toBe(false);
      expect(aggregated[1].format).toBe('vtt'); // Auto-normalized to VTT
    });
  });

  describe('LRUCache (64MB Cache Engine)', () => {
    it('evicts oldest entries when capacity limit is reached', () => {
      // 1MB test cache
      const cache = new LRUCache(1);
      // Construct a chunk that is 600KB
      const chunkA = Buffer.alloc(600 * 1024, 'a');
      const chunkB = Buffer.alloc(600 * 1024, 'b');

      cache.set('chunkA', chunkA, 'video/mp4');
      expect(cache.get('chunkA')).not.toBeNull();

      // Setting chunkB exceeds 1MB total, chunkA must be evicted
      cache.set('chunkB', chunkB, 'video/mp4');
      expect(cache.get('chunkA')).toBeNull();
      expect(cache.get('chunkB')).not.toBeNull();
    });

    it('tracks hits and misses accurately in stats', () => {
      const cache = new LRUCache(64);
      cache.set('test_key', Buffer.from('hello velcine'), 'text/plain');

      expect(cache.get('test_key')?.data.toString()).toBe('hello velcine');
      expect(cache.get('missing_key')).toBeNull();

      const stats = cache.getStats();
      expect(stats.hitCount).toBe(1);
      expect(stats.missCount).toBe(1);
      expect(stats.entryCount).toBe(1);
      expect(stats.maxSizeMb).toBe(64);
    });
  });
});
