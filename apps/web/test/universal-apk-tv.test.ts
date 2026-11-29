// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach } from 'vitest';
import { findBestSpatialTarget } from '../src/tv/TvSpatialNavProvider';
import { parseStandaloneM3u, StandaloneNativeEngine } from '../src/services/standaloneNativeEngine';
import { isStandaloneMode, setStandaloneMode, setServerOrigin, resetServerOrigin } from '../src/config/runtimeConfig';

function mockBoxElement(left: number, top: number, width = 160, height = 220): HTMLElement {
  const el = document.createElement('button');
  el.getBoundingClientRect = () =>
    ({
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      x: left,
      y: top,
      toJSON: () => ({}),
    }) as DOMRect;
  return el;
}

describe('Universal Phone + Tablet + Android TV + Standalone APK Suite', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetServerOrigin();
  });

  it('AndroidManifest.xml supports Phone, Tablet, and Android TV without portrait locks', () => {
    const manifestPath = path.resolve(process.cwd(), 'android/app/src/main/AndroidManifest.xml');
    const xml = fs.readFileSync(manifestPath, 'utf8');

    expect(xml).toContain('android.intent.category.LAUNCHER');
    expect(xml).toContain('android.intent.category.LEANBACK_LAUNCHER');
    expect(xml).toMatch(/android\.software\.leanback[^>]*android:required="false"/);
    expect(xml).toMatch(/android\.hardware\.touchscreen[^>]*android:required="false"/);
    expect(xml).toContain('android:banner="@drawable/tv_banner"');
    expect(xml).toContain('android:usesCleartextTraffic="true"');
    expect(xml).not.toContain('screenOrientation="portrait"');

    const bannerPath = path.resolve(process.cwd(), 'android/app/src/main/res/drawable-xhdpi/tv_banner.png');
    expect(fs.existsSync(bannerPath)).toBe(true);
    const pngBytes = fs.readFileSync(bannerPath);
    // PNG magic signature check
    expect(pngBytes.subarray(0, 4).toString('hex')).toBe('89504e47');
  });

  it('TvSpatialNavProvider findBestSpatialTarget moves focus accurately across 2D rail coordinates', () => {
    const row1Card1 = mockBoxElement(100, 100);
    const row1Card2 = mockBoxElement(300, 100);
    const row2Card1 = mockBoxElement(100, 380);
    const row2Card2 = mockBoxElement(300, 380);
    const all = [row1Card1, row1Card2, row2Card1, row2Card2];

    expect(findBestSpatialTarget(row1Card1, all, 'ArrowRight')).toBe(row1Card2);
    expect(findBestSpatialTarget(row1Card2, all, 'ArrowLeft')).toBe(row1Card1);
    expect(findBestSpatialTarget(row1Card1, all, 'ArrowDown')).toBe(row2Card1);
    expect(findBestSpatialTarget(row2Card2, all, 'ArrowUp')).toBe(row1Card2);
  });

  it('StandaloneNativeEngine parses M3U playlists with Anime channel tagging & fetches keyless AniList Donghua/Anime', async () => {
    const sampleM3u = `#EXTM3U
#EXTINF:-1 tvg-id="ABEMAAnime.jp" tvg-country="JP" tvg-language="jpn" group-title="Animation",ABEMA Anime 1
http://cdn.example.jp/abema/master.m3u8
#EXTINF:-1 tvg-id="Adult.xx" group-title="NSFW",Blocked Channel
https://cdn.example.com/blocked.m3u8
`;
    const parsed = parseStandaloneM3u(sampleM3u);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].name).toBe('ABEMA Anime 1');
    expect(parsed[0].categories).toContain('anime');
    expect(parsed[0].playbackManifestUrl).toBe('http://cdn.example.jp/abema/master.m3u8');

    setStandaloneMode(true);
    expect(isStandaloneMode()).toBe(true);
    setServerOrigin('https://velcine.app');
    expect(isStandaloneMode()).toBe(false);

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (url: RequestInfo | URL) => {
      if (String(url).includes('graphql.anilist.co')) {
        return new Response(
          JSON.stringify({
            data: {
              Page: {
                media: [
                  {
                    id: 113415,
                    title: { english: 'Fog Hill of Five Elements', romaji: 'Wu Shan Wu Xing' },
                    description: 'Elemental action Donghua.',
                    seasonYear: 2020,
                    duration: 28,
                    genres: ['Action', 'Fantasy'],
                    averageScore: 84,
                    countryOfOrigin: 'CN',
                    coverImage: { extraLarge: 'https://s4.anilist.co/fog.jpg' },
                    bannerImage: null,
                    trailer: null,
                  },
                ],
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    try {
      const donghua = await StandaloneNativeEngine.fetchAniListDirect({ countryOfOrigin: 'CN', perPage: 10 });
      expect(donghua).toHaveLength(1);
      expect(donghua[0].mediaSubtype).toBe('donghua');
      expect(donghua[0].originCountry).toBe('CN');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
