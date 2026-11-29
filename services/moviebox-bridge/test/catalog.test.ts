import { describe, it, expect, vi } from 'vitest';
import { CatalogService } from '../src/catalog/catalog-service';
import { TitleToStreamResolver } from '../src/catalog/stream-resolver';

describe('CatalogService', () => {
  it('instantiates and provides discover and home rails structure', async () => {
    const service = new CatalogService();
    expect(service).toBeDefined();

    // Mock fetch to test transformation logic
    const mockMetas = [
      {
        id: 'tt1368337',
        name: 'The Odyssey',
        description: 'Odysseus faces a dangerous voyage back to Ithaca',
        year: '2026',
        imdbRating: '8.4',
        poster: 'https://images.metahub.space/poster/small/tt1368337/img',
        background: 'https://images.metahub.space/background/medium/tt1368337/img',
        genres: ['Action', 'Adventure', 'Drama'],
        type: 'movie',
      },
      {
        id: 'tt26581740',
        name: 'Weapons',
        description: 'Children mysteriously vanish',
        year: '2025',
        imdbRating: '7.4',
        poster: 'https://images.metahub.space/poster/small/tt26581740/img',
        background: 'https://images.metahub.space/background/medium/tt26581740/img',
        genres: ['Horror', 'Mystery'],
        type: 'movie',
      }
    ];

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({ metas: mockMetas }),
    } as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ metas: [] }),
    } as any);

    const rails = await service.getHomeRails();
    expect(rails.heroSpotlight.length).toBeGreaterThan(0);
    expect(rails.heroSpotlight[0].title).toBe('The Odyssey');
    expect(rails.heroSpotlight[0].rating).toBe(8.4);
    expect(rails.heroSpotlight[0].releaseYear).toBe(2026);
    expect(rails.heroSpotlight[0].posterUrl).toContain('tt1368337');
    expect(rails.top10.length).toBeGreaterThan(0);
  });
});

describe('TitleToStreamResolver', () => {
  it('resolves best stream candidate from media engine response', async () => {
    const resolver = new TitleToStreamResolver();
    expect(resolver).toBeDefined();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url: any) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/engine/search')) {
        return {
          ok: true,
          json: async () => ({
            results: [
              {
                id: '633',
                provider: 'dramachi',
                title: 'Interstellar 2014',
                year: '2014',
                media_type: 'movie'
              }
            ]
          })
        } as any;
      }
      if (urlStr.includes('/api/engine/details')) {
        return {
          ok: true,
          json: async () => ({
            dubs: [{ id: '633', language: 'Original', label: 'Original' }]
          })
        } as any;
      }
      if (urlStr.includes('/api/engine/streams')) {
        return {
          ok: true,
          json: async () => ({
            streams: [
              {
                quality: '1080p',
                resolution: '1080p',
                codec: 'mp4',
                url: '/api/engine/proxy/stream?url=https%3A%2F%2Fcdn.example.com%2Fvideo.mp4',
                direct_url: 'https://cdn.example.com/video.mp4'
              }
            ],
            subtitles: []
          })
        } as any;
      }
      return { ok: false } as any;
    });

    const bundle = await resolver.resolvePlay('Interstellar', 2014, 1, 1);
    expect(bundle).not.toBeNull();
    expect(bundle?.title).toBe('Interstellar 2014');
    expect(bundle?.provider).toBe('dramachi');
    expect(bundle?.streamUrl).toContain('/api/engine/proxy/stream');
  });
});
