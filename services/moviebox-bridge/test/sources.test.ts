import { describe, it, expect } from 'vitest';
import { LegalSourceClient } from '../src/catalog/sources/source-client';
import { AniListSourceClient } from '../src/catalog/sources/anilist';
import { JikanSourceClient } from '../src/catalog/sources/jikan';
import { TvMazeSourceClient } from '../src/catalog/sources/tvmaze';
import { IptvSourceClient, parseXmltvEpg } from '../src/catalog/sources/iptv';

describe('Task C Step 1 — Legal Sources, Token Bucket, Circuit Breaker & Validation', () => {
  it('deduplicates in-flight requests and opens circuit breaker after 5 consecutive failures', async () => {
    const client = new LegalSourceClient({
      jikan: { maxRetries: 0, circuitFailureThreshold: 5, circuitOpenDurationMs: 60_000 },
    });

    const origFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response('Server Error', { status: 500 });
    }) as typeof fetch;

    try {
      // Two concurrent calls share 1 in-flight fetch (counts as 1 failure)
      await Promise.all([
        client.requestJson('jikan', 'https://api.jikan.moe/v4/anime/1'),
        client.requestJson('jikan', 'https://api.jikan.moe/v4/anime/1'),
      ]);
      expect(calls).toBe(1);

      for (let i = 2; i <= 5; i++) {
        await client.requestJson('jikan', `https://api.jikan.moe/v4/anime/${i}`);
      }
      expect(calls).toBe(5);

      const telemetryOpen = client.getAllSourceTelemetry().find((t) => t.source === 'jikan')!;
      expect(telemetryOpen.circuitState).toBe('OPEN');
      expect(telemetryOpen.consecutiveFailures).toBe(5);

      // Subsequent request while OPEN does not hit network
      const blocked = await client.requestJson('jikan', 'https://api.jikan.moe/v4/anime/99');
      expect(blocked).toBeNull();
      expect(calls).toBe(5);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('AniListSourceClient splits JP Anime vs CN Donghua and extracts YouTube trailer + externalLinks', async () => {
    const sc = new LegalSourceClient();
    const anilist = new AniListSourceClient(sc);

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || '{}'));
      const isSchedule = String(body.query || '').includes('airingSchedules');
      if (isSchedule) {
        return new Response(
          JSON.stringify({
            data: {
              Page: {
                airingSchedules: [
                  {
                    id: 101,
                    airingAt: 1795650000,
                    episode: 12,
                    media: {
                      id: 9001,
                      idMal: 5001,
                      countryOfOrigin: 'CN',
                      title: { english: 'The Guardian of Daxia', romaji: 'Daxia Shouhuzhe' },
                      genres: ['Action', 'Fantasy'],
                      coverImage: { extraLarge: 'https://s4.anilist.co/daxia.jpg' },
                      bannerImage: 'https://s4.anilist.co/daxia-bg.jpg',
                      trailer: { id: 'abc123yt', site: 'youtube' },
                      externalLinks: [{ site: 'Bilibili', url: 'https://bilibili.com/daxia', type: 'STREAMING' }],
                    },
                  },
                  {
                    id: 102,
                    airingAt: 1795653600,
                    episode: 4,
                    media: {
                      id: 9002,
                      countryOfOrigin: 'JP',
                      title: { english: 'Solo Leveling', romaji: 'Ore dake Level Up' },
                      genres: ['Action'],
                      coverImage: { extraLarge: 'https://s4.anilist.co/sl.jpg' },
                      trailer: { id: 'vimeo99', site: 'vimeo' },
                    },
                  },
                ],
              },
            },
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          data: {
            Page: {
              media: [
                {
                  id: 9001,
                  idMal: 5001,
                  countryOfOrigin: 'CN',
                  title: { english: 'The Guardian of Daxia', romaji: 'Daxia Shouhuzhe' },
                  genres: ['Action'],
                  coverImage: { extraLarge: 'https://s4.anilist.co/daxia.jpg' },
                  trailer: { id: 'abc123yt', site: 'youtube' },
                  externalLinks: [{ site: 'Bilibili', url: 'https://bilibili.com/daxia', type: 'STREAMING' }],
                },
              ],
            },
          },
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    try {
      const donghuaList = await anilist.fetchCatalog({ countryOfOrigin: 'CN' });
      expect(donghuaList).toHaveLength(1);
      expect(donghuaList[0].mediaSubtype).toBe('donghua');
      expect(donghuaList[0].trailerYoutubeId).toBe('abc123yt');
      expect(donghuaList[0].officialWatchLinks[0].provider).toBe('Bilibili');

      const sched = await anilist.fetchAiringSchedule(7);
      expect(sched.donghua).toHaveLength(1);
      expect(sched.anime).toHaveLength(1);
      // Non-youtube trailer is ignored safely
      expect(sched.anime[0].media.trailerYoutubeId).toBeUndefined();
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('JikanSourceClient is enabled by default and respects runtime toggle', async () => {
    const sc = new LegalSourceClient();
    const jikan = new JikanSourceClient(sc);
    expect(jikan.isEnabled()).toBe(true);

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          data: {
            mal_id: 52991,
            title: 'Sousou no Frieren',
            title_english: 'Frieren: Beyond Journey\'s End',
            score: 9.3,
            synopsis: 'Elven mage journey.',
            trailer: { youtube_id: 'frierenYT1' },
          },
        }),
        { status: 200 }
      )) as typeof fetch;

    try {
      const hit = await jikan.fetchByMalId(52991);
      expect(hit?.malId).toBe(52991);
      expect(hit?.trailerYoutubeId).toBe('frierenYT1');

      jikan.setEnabled(false);
      expect(jikan.isEnabled()).toBe(false);
      const disabledHit = await jikan.fetchByMalId(52991);
      expect(disabledHit).toBeNull();
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('TvMazeSourceClient parses schedules, updates, and IMDb lookups', async () => {
    const sc = new LegalSourceClient();
    const tvmaze = new TvMazeSourceClient(sc);

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const u = String(input);
      if (u.includes('/updates/shows')) {
        return new Response(JSON.stringify({ '82': 1795580000, '169': 1795590000 }), { status: 200 });
      }
      return new Response(
        JSON.stringify([
          {
            id: 777,
            name: 'Winterfell',
            season: 1,
            number: 1,
            airdate: '2026-11-25',
            airstamp: '2026-11-25T20:00:00+00:00',
            show: { id: 82, name: 'Game of Thrones', externals: { imdb: 'tt0944947' } },
          },
        ]),
        { status: 200 }
      );
    }) as typeof fetch;

    try {
      const sched = await tvmaze.fetchSchedule('US', '2026-11-25');
      expect(sched).toHaveLength(1);
      expect(sched[0].imdbId).toBe('tt0944947');

      const updates = await tvmaze.fetchUpdatedShows('day');
      expect(updates['82']).toBe(1795580000);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('IptvSourceClient excludes blocklisted, closed, and xxx/NSFW channels and parses XMLTV EPG', async () => {
    const sc = new LegalSourceClient();
    const iptv = new IptvSourceClient(sc);

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const u = String(input);
      if (u.endsWith('channels.json')) {
        return new Response(
          JSON.stringify([
            { id: 'DDIndia.in', name: 'DD India', country: 'IN', categories: ['news'], is_nsfw: false },
            { id: 'BlockedCh.in', name: 'Blocked', country: 'IN', categories: ['general'], is_nsfw: false },
            { id: 'ClosedCh.in', name: 'Closed', country: 'IN', categories: ['general'], closed: '2024-01-01', is_nsfw: false },
            { id: 'NsfwCh.in', name: 'Adult XXX', country: 'IN', categories: ['xxx'], is_nsfw: true },
          ]),
          { status: 200 }
        );
      }
      if (u.endsWith('streams.json')) {
        return new Response(
          JSON.stringify([
            { channel: 'DDIndia.in', url: 'https://cdn.example.in/ddindia.m3u8', quality: '1080p' },
            { channel: 'BlockedCh.in', url: 'https://cdn.example.in/blocked.m3u8' },
            { channel: 'ClosedCh.in', url: 'https://cdn.example.in/closed.m3u8' },
            { channel: 'NsfwCh.in', url: 'https://cdn.example.in/nsfw.m3u8' },
          ]),
          { status: 200 }
        );
      }
      if (u.endsWith('feeds.json')) {
        return new Response(JSON.stringify([{ channel: 'DDIndia.in', id: 'main', languages: ['hin', 'eng'] }]), { status: 200 });
      }
      if (u.endsWith('logos.json')) {
        return new Response(JSON.stringify([{ channel: 'DDIndia.in', url: 'https://logo.example.in/dd.png' }]), { status: 200 });
      }
      if (u.endsWith('guides.json')) {
        return new Response(JSON.stringify([{ channel: 'DDIndia.in', site: 'example.com' }]), { status: 200 });
      }
      if (u.endsWith('blocklist.json')) {
        return new Response(JSON.stringify([{ channel: 'BlockedCh.in', reason: 'dmca' }]), { status: 200 });
      }
      return new Response('[]', { status: 200 });
    }) as typeof fetch;

    try {
      const clean = await iptv.fetchCleanChannels();
      expect(clean).toHaveLength(1);
      expect(clean[0].channelId).toBe('DDIndia.in');
      expect(clean[0].country).toBe('IN');
      expect(clean[0].languages).toEqual(['hin', 'eng']);
      expect(clean[0].logoUrl).toBe('https://logo.example.in/dd.png');

      const emptyEpg = await iptv.fetchEpgPrograms('');
      expect(emptyEpg).toEqual([]);

      const programs = parseXmltvEpg(
        `<tv><programme start="20261125120000 +0000" stop="20261125130000 +0000" channel="DDIndia.in"><title>Prime News</title><desc>Live bulletin</desc></programme></tv>`
      );
      expect(programs).toHaveLength(1);
      expect(programs[0].channelId).toBe('DDIndia.in');
      expect(programs[0].title).toBe('Prime News');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
