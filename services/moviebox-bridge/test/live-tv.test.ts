import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { probeLiveStream } from '../src/catalog/live-health-probe';
import { LiveTvService, rewriteManifestUrisToOrigin } from '../src/catalog/live-service';
import { IptvSourceClient, parseM3uPlaylist, extractM3uTvgUrls, isAnimeLinearChannel } from '../src/catalog/sources/iptv';
import { AniListSourceClient } from '../src/catalog/sources/anilist';
import { TvMazeSourceClient } from '../src/catalog/sources/tvmaze';
import { LegalSourceClient } from '../src/catalog/sources/source-client';
import { createMovieBoxBridgeApp } from '../src/server';
import { ProviderRegistry } from '../src/providers/registry';
import { StreamRelayProxy } from '../src/proxy/stream-relay';
import { TheIntroDBService } from '../src/introdb/theintrodb';
import { CatalogService } from '../src/catalog/catalog-service';
import { TitleToStreamResolver } from '../src/catalog/stream-resolver';
import { MultiEngineRegistry } from '@velcine/providers';
import { PlatformStore } from '../src/store/platform-store';

describe('Task C Step 2 — Live TV Health Probe, Option 1B/2A, Manifest Allowlist Proxy & Admin Routes', () => {
  it('flags insecure HTTP or non-CORS streams browserCompatible: false and marks dead after 3 failures', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('good-cors')) {
        return new Response('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1200000\nchunk.m3u8', {
          status: 200,
          headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/vnd.apple.mpegurl' },
        });
      }
      if (url.includes('no-cors')) {
        return new Response('#EXTM3U\n#EXTINF:10,\nseg0.ts', { status: 200 });
      }
      return new Response('Upstream error', { status: 503 });
    }) as typeof fetch;

    try {
      const good = await probeLiveStream('s1', 'https://cdn.example.in/good-cors.m3u8', 0, 2000);
      expect(good.status).toBe('healthy');
      expect(good.browserCompatible).toBe(true);

      const noCors = await probeLiveStream('s2', 'https://cdn.example.in/no-cors.m3u8', 0, 2000);
      expect(noCors.status).toBe('healthy');
      expect(noCors.browserCompatible).toBe(false);

      const httpOnly = await probeLiveStream('s3', 'http://cdn.example.in/good-cors.m3u8', 0, 2000);
      expect(httpOnly.browserCompatible).toBe(false);

      const degraded = await probeLiveStream('s4', 'https://cdn.example.in/fail.m3u8', 1, 2000);
      expect(degraded.status).toBe('degraded');
      expect(degraded.consecutiveFailures).toBe(2);

      const dead = await probeLiveStream('s4', 'https://cdn.example.in/fail.m3u8', 2, 2000);
      expect(dead.status).toBe('dead');
      expect(dead.consecutiveFailures).toBe(3);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('shows all active channels including blocked ones with Best on Android App badge (Option 1B), hides EPG when unset (Option 2A), and protects manifest-proxy against SSRF', async () => {
    const fakeIptv = {
      async fetchCleanChannels() {
        return [
          {
            channelId: 'DDNews.in',
            streamId: 'iptv_DDNews.in',
            name: 'DD News',
            country: 'IN',
            languages: ['hin'],
            categories: ['news'],
            logoUrl: 'https://logo.in/ddnews.png',
            website: null,
            streamUrl: 'https://cdn.example.in/ddnews/master.m3u8',
            backupStreamUrls: ['https://backup.example.in/ddnews/alt.m3u8'],
            quality: '1080p',
            referrer: null,
            userAgent: null,
            hasGuide: false,
          },
          {
            channelId: 'LegacyHttp.in',
            streamId: 'iptv_LegacyHttp.in',
            name: 'Legacy Regional',
            country: 'IN',
            languages: ['abk', 'tam'],
            categories: ['entertainment'],
            logoUrl: null,
            website: null,
            streamUrl: 'http://cdn.example.in/legacy/index.m3u8',
            quality: '720p',
            referrer: null,
            userAgent: null,
            hasGuide: false,
          },
          {
            channelId: 'AbkhazTest.za',
            streamId: 'iptv_AbkhazTest.za',
            name: 'South Africa Test',
            country: 'ZA',
            languages: ['abk', 'eng'],
            categories: ['general'],
            logoUrl: null,
            website: null,
            streamUrl: 'https://cdn.example.za/test/index.m3u8',
            quality: '720p',
            referrer: null,
            userAgent: null,
            hasGuide: false,
          },
        ];
      },
      async fetchEpgPrograms(url?: string | null) {
        if (!url) return [];
        return [
          {
            channelId: 'DDNews.in',
            title: 'Evening News Hour',
            description: 'Live broadcast',
            startIso: '2026-11-25T12:00:00Z',
            stopIso: '2026-11-25T13:00:00Z',
          },
        ];
      },
    } as unknown as IptvSourceClient;

    const liveService = new LiveTvService({
      iptvClient: fakeIptv,
      probeBatchFn: async (targets) =>
        targets.map((t) => ({
          streamId: t.streamId,
          status: t.streamUrl.startsWith('https://') ? 'healthy' : 'degraded',
          browserCompatible: t.streamUrl.startsWith('https://'),
          consecutiveFailures: t.streamUrl.startsWith('https://') ? 0 : 1,
          latencyMs: 42,
          checkedAt: new Date().toISOString(),
          error: null,
        })),
    });

    const store = new PlatformStore({ inMemoryOnly: true });
    const adminSignup = store.signupUser({
      email: 'admin-live@velcine.local',
      password: 'StrongLiveAdmin!99',
      role: 'admin',
    });
    const userSignup = store.signupUser({
      email: 'user-live@velcine.local',
      password: 'StrongUserPass!99',
      role: 'user',
    });

    const app = createMovieBoxBridgeApp(
      new ProviderRegistry(),
      new StreamRelayProxy(),
      new TheIntroDBService(),
      new CatalogService(),
      new TitleToStreamResolver(),
      new MultiEngineRegistry(),
      store,
      liveService
    );

    const listRes = await request(app).get('/api/live/channels?country=IN');
    expect(listRes.status).toBe(200);
    expect(listRes.body.channels).toHaveLength(2);
    // Spotlight facets place IN before ZA and hin/eng/tam before abk
    expect(listRes.body.facets.countries[0]).toBe('IN');
    expect(listRes.body.facets.countries.indexOf('IN')).toBeLessThan(listRes.body.facets.countries.indexOf('ZA'));
    expect(listRes.body.facets.languages[0]).toBe('hin');
    expect(listRes.body.facets.languages.indexOf('eng')).toBeLessThan(listRes.body.facets.languages.indexOf('abk'));
    expect(listRes.body.facets.languages.indexOf('tam')).toBeLessThan(listRes.body.facets.languages.indexOf('abk'));

    const httpsOnlyRes = await request(app).get('/api/live/channels?country=IN&httpsOnly=true');
    expect(httpsOnlyRes.status).toBe(200);
    expect(httpsOnlyRes.body.channels).toHaveLength(1);
    expect(httpsOnlyRes.body.channels[0].channelId).toBe('DDNews.in');
    expect(httpsOnlyRes.body.channels[0].backupStreams).toEqual(['https://backup.example.in/ddnews/alt.m3u8']);
    expect(httpsOnlyRes.body.channels[0].backupManifestUrls).toHaveLength(1);
    const httpsCh = listRes.body.channels.find((c: any) => c.channelId === 'DDNews.in');
    const httpCh = listRes.body.channels.find((c: any) => c.channelId === 'LegacyHttp.in');
    expect(httpsCh.browserCompatible).toBe(true);
    expect(httpsCh.androidBadge).toBeNull();
    expect(httpsCh.supportsWatchPartySync).toBe(false);
    // Option 1B: browser-blocked stream remains visible with "Best on Android App"
    expect(httpCh.browserCompatible).toBe(false);
    expect(httpCh.bestOnAndroidApp).toBe(true);
    expect(httpCh.androidBadge).toBe('Best on Android App');

    // Option 2A: unset EPG returns configured: false, empty array
    const epgEmpty = await request(app).get('/api/live/epg');
    expect(epgEmpty.status).toBe(200);
    expect(epgEmpty.body.configured).toBe(false);
    expect(epgEmpty.body.programs).toEqual([]);

    // SSRF allowlist rejects unknown streamId
    const ssrfBlock = await request(app).get('/api/live/manifest-proxy?streamId=http://169.254.169.254/latest');
    expect(ssrfBlock.status).toBe(404);

    // Known streamId rewrites manifest URIs to upstream broadcaster origin (never re-hosts segments)
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response('#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="key.bin"\n720p/stream.m3u8', {
        status: 200,
      })) as typeof fetch;
    try {
      const proxyRes = await request(app).get(httpsCh.playbackManifestUrl);
      expect(proxyRes.status).toBe(200);
      expect(proxyRes.text).toContain('URI="https://cdn.example.in/ddnews/key.bin"');
      expect(proxyRes.text).toContain('https://cdn.example.in/ddnews/720p/stream.m3u8');

      const backupProxyRes = await request(app).get(httpsCh.backupManifestUrls[0]);
      expect(backupProxyRes.status).toBe(200);
      expect(backupProxyRes.text).toContain('https://backup.example.in/ddnews/720p/stream.m3u8');
    } finally {
      globalThis.fetch = origFetch;
    }

    // RBAC on admin live/sources routes
    const unauth = await request(app).post('/api/admin/live/refresh').send({});
    expect(unauth.status).toBe(401);
    const nonAdmin = await request(app)
      .get('/api/admin/sources/status')
      .set('Authorization', `Bearer ${userSignup.token}`);
    expect(nonAdmin.status).toBe(403);

    const adminSources = await request(app)
      .get('/api/admin/sources/status')
      .set('Authorization', `Bearer ${adminSignup.token}`);
    expect(adminSources.status).toBe(200);
    expect(adminSources.body.jikanEnabled).toBe(true);
    expect(Array.isArray(adminSources.body.sources)).toBe(true);

    // Direct helper test for manifest rewriting
    const rewritten = rewriteManifestUrisToOrigin('#EXTM3U\nseg0.ts', 'https://tv.in/live/index.m3u8');
    expect(rewritten).toContain('https://tv.in/live/seg0.ts');
  });

  it('parses M3U playlists cleanly and filters NSFW entries', () => {
    const sample = `#EXTM3U x-tvg-url="https://epg.example.org/guide.xml"
#EXTINF:-1 tvg-id="SonyWah.in" tvg-country="IN" tvg-language="hin" group-title="Movies",Sony Wah
https://live.example.in/sonywah/index.m3u8
#EXTINF:-1 tvg-id="ABEMAAnime.jp" tvg-country="JP" tvg-language="jpn" group-title="Animation",ABEMA Anime 1
https://live.example.jp/abema/index.m3u8
#EXTINF:-1 tvg-id="Adult.xx" group-title="XXX",Blocked Feed
https://live.example.com/nsfw.m3u8
`;
    const parsed = parseM3uPlaylist(sample);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].name).toBe('Sony Wah');
    expect(parsed[0].country).toBe('IN');
    expect(parsed[0].categories).toEqual(['movies']);
    expect(parsed[1].name).toBe('ABEMA Anime 1');
    expect(parsed[1].categories).toContain('anime');
    expect(extractM3uTvgUrls(sample)).toEqual(['https://epg.example.org/guide.xml']);
    expect(isAnimeLinearChannel('Animax Asia', ['entertainment'])).toBe(true);
    expect(isAnimeLinearChannel('BBC News', ['news'])).toBe(false);
  });

  it('supports AniList year-sliced CN/JP catalog + search and keyless TVmaze On-Now schedule', async () => {
    const mockClient = new LegalSourceClient();
    const aniClient = new AniListSourceClient(mockClient);
    const tvmazeClient = new TvMazeSourceClient(mockClient);

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('graphql.anilist.co')) {
        return new Response(
          JSON.stringify({
            data: {
              Page: {
                media: [
                  {
                    id: 113415,
                    idMal: 41005,
                    title: { english: 'Fog Hill of Five Elements', romaji: 'Wu Shan Wu Xing', native: '雾山五行' },
                    description: 'Classic Chinese wuxia animation.',
                    seasonYear: 2020,
                    duration: 28,
                    genres: ['Action', 'Fantasy'],
                    averageScore: 84,
                    popularity: 50000,
                    episodes: 3,
                    countryOfOrigin: 'CN',
                    format: 'ONA',
                    status: 'FINISHED',
                    coverImage: { extraLarge: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx113415.jpg' },
                    bannerImage: null,
                    trailer: null,
                    externalLinks: [],
                    nextAiringEpisode: null,
                  },
                ],
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('api.tvmaze.com')) {
        return new Response(
          JSON.stringify([
            {
              id: 901,
              name: 'Pilot Episode',
              season: 1,
              number: 1,
              airdate: new Date().toISOString().slice(0, 10),
              airstamp: new Date().toISOString(),
              show: { id: 169, name: 'Breaking Bad', externals: { imdb: 'tt0903747' } },
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('Not found', { status: 404 });
    }) as typeof fetch;

    try {
      const donghuaHits = await aniClient.fetchCatalogByYearRange({
        countryOfOrigin: 'CN',
        startYear: 1960,
        endYear: 2023,
        sort: ['START_DATE'],
      });
      expect(donghuaHits).toHaveLength(1);
      expect(donghuaHits[0].mediaSubtype).toBe('donghua');
      expect(donghuaHits[0].originCountry).toBe('CN');
      expect(donghuaHits[0].originalLanguage).toBe('zh');

      const fogHits = await aniClient.searchCatalog('Fog Hill', 'CN');
      expect(fogHits[0].title).toContain('Fog Hill');

      const onNow = await tvmazeClient.fetchOnNow('US', 10);
      expect(onNow).toHaveLength(1);
      expect(onNow[0].showName).toBe('Breaking Bad');
      expect(onNow[0].imdbId).toBe('tt0903747');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
