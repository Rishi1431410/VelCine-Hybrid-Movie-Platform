import { describe, it, expect } from 'vitest';
import {
  CinemaEmbedAdapter,
  CrosswalkNormalizer,
  MultiEngineRegistry,
  StremioHttpAddonAdapter,
  deduplicateDisplayItems,
  parseCinemaEmbedMessage,
  sendCinemaEmbedPostMessage,
  CanonicalMediaItem,
  IPlaybackProvider,
} from '../src';

describe('Part 1 & 2 — Crosswalk & Deduplication Tests', () => {
  it('merges MovieBox, TMDB, AniList, and Stremio records into 1 canonical UUID with external IDs', () => {
    const crosswalk = new CrosswalkNormalizer();

    const merged = crosswalk.deduplicateBatch([
      {
        source: 'tmdb',
        externalId: '157336',
        mediaType: 'movie',
        title: 'Interstellar',
        releaseYear: 2014,
        posterUrl: 'https://image.tmdb.org/t/p/w500/interstellar.jpg',
        maxQuality: '1080p',
      },
      {
        source: 'imdb',
        externalId: 'tt0816692',
        mediaType: 'movie',
        title: 'Interstellar',
        releaseYear: 2014,
        backdropUrl: 'https://images.metahub.space/background/medium/tt0816692/img',
        maxQuality: '4K UHD',
      },
      {
        source: 'moviebox',
        externalId: 'mb_9981',
        mediaType: 'movie',
        title: 'Interstellar',
        releaseYear: 2014,
        ratingAvg: 8.7,
      },
    ]);

    expect(merged).toHaveLength(1);
    const canonical = merged[0];
    expect(canonical.externalIds.tmdb).toBe('157336');
    expect(canonical.externalIds.imdb).toBe('tt0816692');
    expect(canonical.externalIds.moviebox).toBe('mb_9981');
    expect(canonical.maxQuality).toBe('4K UHD');
    expect(canonical.posterUrl).toContain('interstellar.jpg');
    expect(canonical.backdropUrl).toContain('tt0816692');
  });

  it('deduplicates repeated display cards across Watchlist and Explore lists', () => {
    const items = [
      { id: 'tt6611324', title: 'The Bodyguard', releaseYear: 2026, mediaType: 'movie' },
      { id: 'mb_bodyguard', title: 'The Bodyguard', releaseYear: 2026, mediaType: 'movie' },
      { id: 'tt33764258', title: 'The Odyssey', releaseYear: 2026, mediaType: 'movie' },
      { id: 'tt33764258', title: 'The Odyssey', releaseYear: 2026, mediaType: 'movie' },
    ];

    const deduped = deduplicateDisplayItems(items);
    expect(deduped).toHaveLength(2);
    expect(deduped.map((i) => i.title)).toEqual(['The Bodyguard', 'The Odyssey']);
  });
});

describe('Part 2 — Provider Compatibility & Failover Tests', () => {
  const sampleAnime: CanonicalMediaItem = {
    id: 'uuid-black-clover',
    mediaType: 'anime',
    title: 'Black Clover',
    releaseYear: 2017,
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bc.jpg',
    backdropUrl: null,
    overview: 'Asta and Yuno strive to become Wizard King.',
    genres: ['Anime', 'Action'],
    ratingAvg: 8.2,
    maxQuality: '1080p',
    canonicalKey: 'anime::black-clover::2017',
    externalIds: { anilist: '97940', imdb: 'tt7441658' },
  };

  it('filters incompatible Stremio TV/Movie addon for anime and filters out iframe engines in Watch Party mode', () => {
    const registry = new MultiEngineRegistry();

    const animeEngines = registry.getCompatibleProviders('anime', false).map((p) => p.metadata.id);
    expect(animeEngines).toContain('cinema-embed');
    expect(animeEngines).toContain('moviebox-rust');
    expect(animeEngines).not.toContain('stremio-addon'); // stremio-addon defaults to movie + tv only

    const watchPartyEngines = registry
      .getCompatibleProviders('movie', true)
      .map((p) => p.metadata.id);
    expect(watchPartyEngines).not.toContain('cinema-embed'); // supportsWatchPartySync: false
    expect(watchPartyEngines).toContain('moviebox-rust');
    expect(watchPartyEngines).toContain('stremio-addon');
    expect(watchPartyEngines).toContain('direct-hls-dash');
  });

  it('resolves each configured TMDB embed for movies and the requested episode', async () => {
    const registry = new MultiEngineRegistry();
    const definitions = [
      ['nxsha', 'nxsha.space', '/embed/movie/19', '/embed/tv/42/2/3'],
      ['bingr', 'bingr.st', '/watch/movie/19', '/watch/tv/42/2/3'],
      ['vidfast', 'player.vidfast.vc', '/movie/19', '/tv/42/2/3'],
      ['zxcstream', 'zxcstream.cc', '/player/movie/19', '/player/tv/42/2/3'],
      ['0vidads', '0vidads.top', '/embed/movie/19', '/embed/tv/42/2/3'],
      ['tgvid', 'tgvidx.lovable.app', '/embed/movie/19', '/embed/tv/42/2/3'],
      ['rive', 'www.rivestream.app', '/embed?type=movie&id=19', '/embed?type=tv&id=42&season=2&episode=3'],
      ['rive-torrent', 'www.rivestream.app', '/embed/torrent?type=movie&id=19', '/embed/torrent?type=tv&id=42&season=2&episode=3'],
    ];
    for (const [id, host, movie, episode] of definitions) {
      const provider = registry.getProvider(id)!;
      expect(provider.metadata.enabled).toBe(['nxsha', 'tgvid'].includes(id));
      registry.toggleProvider(id, true);
      for (const mediaType of ['movie', 'tv'] as const) {
        const canonicalItem = { ...sampleAnime, mediaType, externalIds: { tmdb_movie: '19', tmdb_tv: '42' } };
        const result = await provider.resolvePlayback({ canonicalItem, season: 2, episode: 3 });
        const url = new URL(result!.url);
        expect(url.origin).toBe('https://' + host);
        const path = id.startsWith('rive') ? url.pathname + url.search : url.pathname;
        expect(path).toBe(mediaType === 'movie' ? movie : episode);
        expect(url.searchParams.has('color')).toBe(false);
        expect(await provider.resolvePlayback({ canonicalItem: { ...canonicalItem, externalIds: {} } })).toBeNull();
      }
      expect(await provider.resolvePlayback({ canonicalItem: sampleAnime })).toBeNull();
    }
  });

  it('fails over cleanly when primary provider throws or returns null', async () => {
    const registry = new MultiEngineRegistry(false);

    const failingProvider: IPlaybackProvider = {
      metadata: {
        id: 'failing-primary',
        name: 'Failing Primary',
        priority: 1,
        enabled: true,
        isDefault: true,
        supportedMediaTypes: ['anime'],
        supportedIdTypes: ['anilist'],
        playbackMethod: 'hls',
        authMethod: 'none',
        availabilityStatus: 'online',
        capabilities: {
          supports4k: true,
          supportsMultiAudio: false,
          supportsWatchPartySync: true,
          supportsDownloads: false,
          supportsProgressPostMessage: false,
          supportsThemeColor: false,
        },
        config: {},
      },
      resolvePlayback: async () => {
        throw new Error('Upstream 503 Timeout');
      },
      healthCheck: async () => ({ status: 'offline', latencyMs: 500, error: 'Timeout' }),
    };

    registry.register(failingProvider);
    registry.register(new CinemaEmbedAdapter({ isDefault: false, priority: 2 }));

    const result = await registry.resolveWithFailover({
      canonicalItem: sampleAnime,
      season: 1,
      episode: 5,
    });

    expect(result.failoverOccurred).toBe(true);
    expect(result.attemptedProviders).toEqual(['failing-primary', 'cinema-embed']);
    expect(result.response?.providerId).toBe('cinema-embed');
    expect(result.response?.url).toContain('/anime/97940/5');
    expect(registry.getFailureLogs()).toHaveLength(1);
  });
});

describe('Part 2 & 3 — Cinema Embed URL Builder & Strict postMessage Security Tests', () => {
  const adapter = new CinemaEmbedAdapter();

  it('builds exact URLs for movie, tv, and anime with customization params', () => {
    const movieUrl = adapter.buildUrl({
      canonicalItem: {
        id: 'u1',
        mediaType: 'movie',
        title: 'Inception',
        releaseYear: 2010,
        posterUrl: null,
        backdropUrl: null,
        overview: '',
        genres: ['Sci-Fi'],
        ratingAvg: 8.8,
        maxQuality: '4K UHD',
        canonicalKey: 'movie::inception::2010',
        externalIds: { tmdb: '27205' },
      },
      colorHex: 'velvet',
      suggestionUi: false,
      startSec: 125,
      quality: '4K',
    });

    expect(movieUrl).toContain('https://embed.cinelite.st/movie/27205?');
    expect(movieUrl).toContain('color=E11D48');
    expect(movieUrl).toContain('suggestionui=false');
    expect(movieUrl).toContain('t=125');
    expect(movieUrl).toContain('quality=4K');

    const tvUrl = adapter.buildUrl({
      canonicalItem: {
        id: 'u2',
        mediaType: 'tv',
        title: 'Dexter: Resurrection',
        releaseYear: 2025,
        posterUrl: null,
        backdropUrl: null,
        overview: '',
        genres: ['Crime'],
        ratingAvg: 8.4,
        maxQuality: '4K UHD',
        canonicalKey: 'tv::dexter-resurrection::2025',
        externalIds: { tmdb: '259909' },
      },
      season: 1,
      episode: 3,
      reset: true,
    });
    expect(tvUrl).toContain('https://embed.cinelite.st/tv/259909/1/3?');
    expect(tvUrl).toContain('reset=true');

    const animeUrl = adapter.buildUrl({
      canonicalItem: {
        id: 'u3',
        mediaType: 'anime',
        title: 'Black Clover',
        releaseYear: 2017,
        posterUrl: null,
        backdropUrl: null,
        overview: '',
        genres: ['Anime'],
        ratingAvg: 8.2,
        maxQuality: '1080p',
        canonicalKey: 'anime::black-clover::2017',
        externalIds: { anilist: '97940' },
      },
      episode: 170,
    });
    expect(animeUrl).toContain('https://embed.cinelite.st/anime/97940/170?');

    // Strict canonical ID guard: never substitute an IMDb ID or synthetic UUID into {tmdbId}
    const invalidImdbOnly = adapter.buildUrl({
      canonicalItem: {
        id: 'tt12735488',
        mediaType: 'movie',
        title: 'Kalki 2898 AD',
        releaseYear: 2024,
        posterUrl: null,
        backdropUrl: null,
        overview: '',
        genres: ['Sci-Fi'],
        ratingAvg: 7.1,
        maxQuality: '4K UHD',
        canonicalKey: 'movie::kalki-2898-ad::2024',
        externalIds: { imdb: 'tt12735488' },
      },
    });
    expect(invalidImdbOnly).toBeNull();
  });

  it('rejects postMessage from untrusted origins, mismatched sources, and invalid NaN/negative bounds', () => {
    const iframeWindow = { marker: 'trusted-iframe' };
    const otherWindow = { marker: 'attacker-iframe' };

    // Bad origin rejected
    expect(
      parseCinemaEmbedMessage(
        'https://evil.example.com',
        'https://embed.cinelite.st',
        iframeWindow,
        iframeWindow,
        { type: 'CINELITE_PLAYBACK_PROGRESS', currentTime: 100, duration: 1000 }
      )
    ).toBeNull();

    // Bad source window rejected
    expect(
      parseCinemaEmbedMessage(
        'https://embed.cinelite.st',
        'https://embed.cinelite.st',
        otherWindow,
        iframeWindow,
        { type: 'CINELITE_PLAYBACK_PROGRESS', currentTime: 100, duration: 1000 }
      )
    ).toBeNull();

    // NaN / Negative values rejected by Zod bounds
    expect(
      parseCinemaEmbedMessage(
        'https://embed.cinelite.st',
        'https://embed.cinelite.st',
        iframeWindow,
        iframeWindow,
        { type: 'CINELITE_PLAYBACK_PROGRESS', currentTime: Number.NaN, duration: 1000 }
      )
    ).toBeNull();

    expect(
      parseCinemaEmbedMessage(
        'https://embed.cinelite.st',
        'https://embed.cinelite.st',
        iframeWindow,
        iframeWindow,
        { type: 'CINELITE_PLAYBACK_PROGRESS', currentTime: -5, duration: 1000 }
      )
    ).toBeNull();

    // Valid trusted message passes
    const valid = parseCinemaEmbedMessage(
      'https://embed.cinelite.st',
      'https://embed.cinelite.st',
      iframeWindow,
      iframeWindow,
      { type: 'CINELITE_PLAYBACK_PROGRESS', currentTime: 420, duration: 3600, completed: false }
    );
    expect(valid).toEqual({
      type: 'CINELITE_PLAYBACK_PROGRESS',
      currentTime: 420,
      duration: 3600,
      completed: false,
    });
  });

  it('forbids wildcard "*" targetOrigin on outbound postMessage calls', () => {
    const calls: Array<{ payload: unknown; origin: string }> = [];
    const mockWin = {
      postMessage: (payload: unknown, origin: string) => {
        calls.push({ payload, origin });
      },
    };

    expect(() =>
      sendCinemaEmbedPostMessage(mockWin, '*', {
        type: 'CINELITE_SYNC_FEBBOX_TOKEN',
        token: 'secret_token',
      })
    ).toThrow(/Wildcard "\*" targetOrigin is strictly forbidden/);

    const sent = sendCinemaEmbedPostMessage(mockWin, 'https://embed.cinelite.st', {
      type: 'CINELITE_SYNC_SETTINGS',
      settings: { autoplay: true },
    });
    expect(sent).toBe(true);
    expect(calls[0].origin).toBe('https://embed.cinelite.st');
  });

  it('inspects Stremio manifest resources and avoids /stream requests for metadata-only addons like Cinemeta', async () => {
    const adapter = new StremioHttpAddonAdapter({
      config: { manifestUrl: 'https://v3-cinemeta.strem.io/manifest.json' },
    });
    const requestedUrls: string[] = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.endsWith('/manifest.json')) {
        return new Response(
          JSON.stringify({ id: 'com.linvo.cinemeta', resources: ['catalog', 'meta'] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('Not Found', { status: 404 });
    }) as typeof fetch;

    try {
      const result = await adapter.resolvePlayback({
        canonicalItem: {
          id: 'tt0816692',
          mediaType: 'movie',
          title: 'Interstellar',
          releaseYear: 2014,
          posterUrl: null,
          backdropUrl: null,
          overview: '',
          genres: ['Sci-Fi'],
          ratingAvg: 8.7,
          maxQuality: '4K UHD',
          canonicalKey: 'movie::interstellar::2014',
          externalIds: { imdb: 'tt0816692' },
        },
      });
      expect(result).toBeNull();
      expect(requestedUrls).toEqual(['https://v3-cinemeta.strem.io/manifest.json']);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

describe('Task C Step 1 — Extended Crosswalk Sources, Trailers & Strict Donghua Rules', () => {
  it('merges mal, kitsu, tvmaze, iptv_channel, trailerYoutubeId, and deduplicated officialWatchLinks', () => {
    const crosswalk = new CrosswalkNormalizer();
    const merged = crosswalk.deduplicateBatch([
      {
        source: 'anilist',
        externalId: 'anilist_11061',
        mediaType: 'anime',
        mediaSubtype: 'donghua',
        originCountry: 'CN',
        originalLanguage: 'zh',
        title: 'Battle Through the Heavens',
        releaseYear: 2017,
        posterUrl: 'https://s4.anilist.co/file/btth.jpg',
        trailerYoutubeId: 'dQw4w9WgXcQ',
        officialWatchLinks: [
          { provider: 'Tencent Video', url: 'https://v.qq.com/btth', type: 'stream' },
        ],
      },
      {
        source: 'mal',
        externalId: 'mal_36491',
        mediaType: 'anime',
        originCountry: 'CN',
        title: 'Battle Through the Heavens',
        releaseYear: 2017,
        extraExternalIds: { kitsu: 'kitsu_12881', tvmaze: 'tvmaze_44210' },
        officialWatchLinks: [
          { provider: 'Tencent Video', url: 'https://v.qq.com/btth', type: 'stream' },
          { provider: 'YouTube Official', url: 'https://youtube.com/btth', type: 'stream' },
        ],
      },
      {
        source: 'iptv_channel',
        externalId: 'DDIndia.in',
        mediaType: 'tv',
        title: 'DD India',
        releaseYear: 2026,
      },
    ]);

    expect(merged).toHaveLength(2);
    const btth = merged[0];
    expect(btth.externalIds.anilist).toBe('11061');
    expect(btth.externalIds.mal).toBe('36491');
    expect(btth.externalIds.kitsu).toBe('12881');
    expect(btth.externalIds.tvmaze).toBe('44210');
    expect(btth.mediaSubtype).toBe('donghua');
    expect(btth.trailerYoutubeId).toBe('dQw4w9WgXcQ');
    expect(btth.officialWatchLinks).toHaveLength(2);
    expect(merged[1].externalIds.iptv_channel).toBe('DDIndia.in');
  });
});
