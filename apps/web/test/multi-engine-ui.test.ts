import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { createVelCineLocalStore } from '@velcine/db';
import { PosterFallback } from '../src/components/common/SafeImage';
import { MediaDetailPage } from '../src/components/details/MediaDetailPage';
import { AdminControlModal } from '../src/components/admin/AdminControlModal';
import { SyncChatDrawer } from '../src/components/sync/SyncChatDrawer';
import { ExploreCatalogView } from '../src/components/explore/ExploreCatalogView';
import { FeaturedMovie } from '../src/components/hero/SpotlightHero';

describe('VelCine Multi-Engine UI & Bug-Fix Regression Tests', () => {
  it('PosterFallback contains zero double-rendered badge overlays or "Cinema Archive" text', () => {
    const html = renderToString(
      React.createElement(PosterFallback, {
        title: 'The Bodyguard',
      })
    );

    expect(html).toContain('The Bodyguard');
    expect(html).toContain('BO');
    expect(html).not.toContain('MATCH');
    expect(html).not.toContain('4K UHD');
    expect(html).not.toContain('Cinema Archive');
  });

  it('ExploreCatalogView renders dynamic quality CTA ("Watch (1080p)") instead of hardcoded "Watch (4K)" and deduplicates cards', () => {
    const rocky1080: FeaturedMovie = {
      id: 'tt0075148',
      title: 'Rocky',
      overview: 'A small-time Philadelphia boxer gets a supremely rare chance to fight the world heavyweight champion.',
      backdropUrl: 'https://images.metahub.space/background/medium/tt0075148/img',
      posterUrl: 'https://images.metahub.space/poster/small/tt0075148/img',
      matchScore: 95,
      rating: 8.1,
      releaseYear: 1976,
      runtimeMins: 120,
      genres: ['Drama', 'Sport'],
      quality: '1080p',
      maxQuality: '1080p',
      mediaType: 'movie',
    };

    const duplicateRocky: FeaturedMovie = {
      ...rocky1080,
      id: 'tmdb_1366',
    };

    const html = renderToString(
      React.createElement(ExploreCatalogView, {
        movies: [rocky1080, duplicateRocky],
        onPlayMovie: () => {},
        onStartWatchParty: () => {},
        onToggleWatchlist: () => {},
        watchlistIds: [],
      })
    );

    expect(html).toContain('Watch (1080p)');
    expect(html).not.toContain('Watch (4K)');
    // Verify deduplication: "Rocky" appears only once in the card grid title headings
    const headingMatches = html.match(/>Rocky<\/h3>/g) || [];
    expect(headingMatches.length).toBe(1);
  });

  it('MediaDetailPage renders Episode Grid for Anime (Episode 1) and Season Selector for TV Series (S1:E1)', () => {
    const blackClover: FeaturedMovie = {
      id: 'anilist_97940',
      title: 'Black Clover',
      overview: 'Asta and Yuno strive to become the Wizard King.',
      backdropUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/97940.jpg',
      posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/97940.jpg',
      matchScore: 93,
      rating: 8.2,
      releaseYear: 2017,
      runtimeMins: 24,
      genres: ['Anime', 'Action', 'Fantasy'],
      quality: '1080p',
      maxQuality: '1080p',
      mediaType: 'anime',
      seasonsCount: 1,
    };

    const animeHtml = renderToString(
      React.createElement(MediaDetailPage, {
        movie: blackClover,
        inWatchlist: false,
        onBack: () => {},
        onPlayMovie: () => {},
        onStartWatchParty: () => {},
        onToggleWatchlist: () => {},
        onSelectSimilar: () => {},
      })
    );

    expect(animeHtml).toContain('Black Clover');
    expect(animeHtml).toContain('Episodes');
    expect(animeHtml).toContain('Watch Episode 1 (1080p)');
    expect(animeHtml).not.toContain('S1:E1');

    const tvSeries: FeaturedMovie = {
      id: 'tt33043892',
      title: 'Dexter: Resurrection',
      overview: 'Dexter Morgan returns.',
      backdropUrl: 'https://images.metahub.space/background/medium/tt33043892/img',
      posterUrl: 'https://images.metahub.space/poster/small/tt33043892/img',
      matchScore: 95,
      rating: 8.4,
      releaseYear: 2025,
      runtimeMins: 52,
      genres: ['Crime', 'Drama'],
      quality: '4K UHD',
      maxQuality: '4K UHD',
      mediaType: 'tv',
      seasonsCount: 1,
    };

    const tvHtml = renderToString(
      React.createElement(MediaDetailPage, {
        movie: tvSeries,
        inWatchlist: false,
        onBack: () => {},
        onPlayMovie: () => {},
        onStartWatchParty: () => {},
        onToggleWatchlist: () => {},
        onSelectSimilar: () => {},
      })
    );
    expect(tvHtml).toContain('Seasons &amp; Episodes');
    expect(tvHtml).toContain('Season 1');
    expect(tvHtml).toContain('Watch S1:E1 (4K UHD)');
  });

  it('AdminControlModal rejects non-admin roles and shows zero hardcoded fake Watch Parties', () => {
    const deniedHtml = renderToString(
      React.createElement(AdminControlModal, {
        isOpen: true,
        onClose: () => {},
        userRole: 'member',
      })
    );
    expect(deniedHtml).toContain('Admin Access Required');

    const adminHtml = renderToString(
      React.createElement(AdminControlModal, {
        isOpen: true,
        onClose: () => {},
        userRole: 'admin',
      })
    );
    expect(adminHtml).toContain('Admin Operations &amp; Provider Registry');
    expect(adminHtml).not.toContain('Alex R.');
    expect(adminHtml).not.toContain('Sarah M.');
    expect(adminHtml).not.toContain('M9K2L1');
  });

  it('SyncChatDrawer renders single-line header, suggestion cards grid, and BYOK status indicator', () => {
    const html = renderToString(
      React.createElement(SyncChatDrawer, {
        isOpen: true,
        onClose: () => {},
        hasByokKey: false,
      })
    );

    expect(html).toContain('sync-drawer-header');
    expect(html).toContain('grid-cols-2');
    expect(html).toContain('Mind-Bending Sci-Fi');
    expect(html).toContain('Key Needed');
  });

  it('composite (season, episode) watchProgress prevents Episode 2 from overwriting Episode 1', async () => {
    const store = createVelCineLocalStore({ type: 'in-memory-sqlite' });
    await store.init();

    await store.watchProgress.saveProgress({
      user_id: 'usr_1',
      catalog_item_id: 'anilist_97940',
      season_num: 1,
      episode_num: 1,
      position_seconds: 1320,
      duration_seconds: 1440,
      completed: true,
      audio_lang: 'ja',
      subtitle_lang: 'en',
      created_at: new Date().toISOString(),
      deleted_at: null,
    });

    await store.watchProgress.saveProgress({
      user_id: 'usr_1',
      catalog_item_id: 'anilist_97940',
      season_num: 1,
      episode_num: 2,
      position_seconds: 410,
      duration_seconds: 1440,
      completed: false,
      audio_lang: 'ja',
      subtitle_lang: 'en',
      created_at: new Date().toISOString(),
      deleted_at: null,
    });

    const ep1 = await store.watchProgress.getProgress('usr_1', 'anilist_97940', 1, 1);
    const ep2 = await store.watchProgress.getProgress('usr_1', 'anilist_97940', 1, 2);

    expect(ep1?.position_seconds).toBe(1320);
    expect(ep1?.completed).toBe(true);
    expect(ep2?.position_seconds).toBe(410);
    expect(ep2?.completed).toBe(false);
  });
});
