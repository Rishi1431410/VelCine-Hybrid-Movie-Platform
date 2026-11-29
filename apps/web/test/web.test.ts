import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { TubelightNavbar } from '../src/components/navbar/TubelightNavbar';
import { FeaturedMovie } from '../src/components/hero/SpotlightHero';
import { HeroRotator } from '../src/components/hero/HeroRotator';
import { MovieDetailModal } from '../src/components/modals/MovieDetailModal';
import { UserVaultModal } from '../src/components/modals/UserVaultModal';
import { TasteTunerModal } from '../src/components/modals/TasteTunerModal';
import { KeyboardShortcutsModal } from '../src/components/modals/KeyboardShortcutsModal';
import { ToastNotifications } from '../src/components/common/ToastNotifications';
import { TheIntroDBOverlay } from '../src/components/player/TheIntroDBOverlay';
import { InPlayerEpisodeDrawer } from '../src/components/player/InPlayerEpisodeDrawer';
import { LiveSubtitleCustomizer } from '../src/components/player/LiveSubtitleCustomizer';
import { ExploreCatalogView } from '../src/components/explore/ExploreCatalogView';
import { AmbientTrailerBackdrop } from '../src/components/AmbientTrailerBackdrop';
import { OfficialWatchStrip } from '../src/components/details/OfficialWatchStrip';
import { LiveTvPage } from '../src/pages/LiveTvPage';
import { DonghuaPage } from '../src/pages/DonghuaPage';
import { MLMovieRail } from '../src/components/movies/MLMovieRail';
import { MovieMapPage } from '../src/pages/MovieMapPage';
import { BlendPage } from '../src/pages/BlendPage';
import { PersonalLibraryView } from '../src/components/library/PersonalLibraryView';
import { EpisodeNavigator } from '../src/components/episodes/EpisodeNavigator';
import { BlendFusionOverlay } from '../src/components/blend/BlendFusionOverlay';
import {
  LiveFilterPopover,
  formatCountryOptionLabel,
  formatLanguageOptionLabel,
} from '../src/components/live/LiveFilterPopover';
import { ArtPlayerEngine } from '../src/components/player/ArtPlayerEngine';

describe('VelCine Complete Cinema Web UI Component Architecture', () => {
  const sampleMovie: FeaturedMovie = {
    id: 'm1',
    title: 'Interstellar',
    subtitle: 'Mankind was born on Earth.',
    overview: 'A team of explorers travel through a wormhole.',
    backdropUrl: 'https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86',
    posterUrl: 'https://images.unsplash.com/photo-1534447677768-be436bb09401',
    matchScore: 98,
    rating: 8.7,
    releaseYear: 2014,
    runtimeMins: 169,
    genres: ['Sci-Fi', 'Drama'],
    quality: '4K UHD',
  };

  it('renders TubelightNavbar with single-line navigation IA including Movies, TV, Anime, Sync AI', () => {
    const html = renderToString(
      React.createElement(TubelightNavbar, {
        activeTab: 'home',
        onTabChange: () => {},
        onOpenPairing: () => {},
        isAdmin: true,
      })
    );

    expect(html).toContain('Vel');
    expect(html).toContain('Cine');
    expect(html).toContain('Home');
    expect(html).toContain('Movies');
    expect(html).toContain('TV');
    expect(html).toContain('Anime');
    expect(html).toContain('Live TV');
    expect(html).toContain('Watch Party');
    expect(html).toContain('Library');
    expect(html).toContain('Sync AI');
    expect(html).not.toContain('nav-tab-donghua');
    expect(html).not.toContain('nav-tab-collections');
    expect(html).not.toContain('Streaming Services Online');
    expect(html).not.toContain('Admin &amp; Engine Registry');
  });

  it('renders HeroRotator with editorial typography, rating, and Watch Now CTA', () => {
    const html = renderToString(
      React.createElement(HeroRotator, {
        movies: [sampleMovie],
        onPlay: () => {},
        onStartWatchParty: () => {},
        onAddToWatchlist: () => {},
        watchlistIds: ['m1'],
      })
    );

    expect(html).toContain('Interstellar');
    expect(html).toContain('8.7');
    expect(html).toContain('4K UHD');
    expect(html).toContain('Watch Now');
    expect(html).toContain('Watch Party');
  });

  it('renders MovieDetailModal with theatrical specs, audio dubs, stream quality options, and More Like This', () => {
    const html = renderToString(
      React.createElement(MovieDetailModal, {
        movie: sampleMovie,
        isOpen: true,
        onClose: () => {},
        onPlayMovie: () => {},
        onStartWatchParty: () => {},
        onToggleWatchlist: () => {},
        inWatchlist: true,
        similarMovies: [sampleMovie],
      })
    );

    expect(html).toContain('Interstellar');
    expect(html).toContain('Stream Resolution Options');
    expect(html).toContain('Adaptive HD/4K Streaming');
    expect(html).toContain('Dolby Atmos');
    expect(html).toContain('More Like This');
  });

  it('renders UserVaultModal with Zero-Friction Guest mode and encrypted BYOK key manager', () => {
    const html = renderToString(
      React.createElement(UserVaultModal, {
        isOpen: true,
        onClose: () => {},
        onSaveKey: () => {},
      })
    );

    expect(html).toContain('User Account &amp; Encrypted BYOK Vault');
    expect(html).toContain('gemini');
    expect(html).toContain('groq');
    expect(html).toContain('API Key');
    expect(html).toContain('Zero-Friction Guest Mode');
    expect(html).toContain('Biometric Gate');
  });

  it('renders TasteTunerModal with persisted preference sliders, genre boost/exclude chips, and recompute action', () => {
    const html = renderToString(
      React.createElement(TasteTunerModal, {
        isOpen: true,
        onClose: () => {},
        onApplyTuning: () => {},
      })
    );

    expect(html).toContain('Taste Profile Tuner');
    expect(html).toContain('Pacing');
    expect(html).toContain('Slow-Burn');
    expect(html).toContain('High-Octane');
    expect(html).toContain('Favorite Genre Boosts');
    expect(html).toContain('Exclude Genres');
    expect(html).toContain('Save &amp; Recompute Matches');
    expect(html).toContain('Reset to Auto');
  });

  it('renders KeyboardShortcutsModal with cinema hotkeys cheat sheet', () => {
    const html = renderToString(
      React.createElement(KeyboardShortcutsModal, {
        isOpen: true,
        onClose: () => {},
      })
    );

    expect(html).toContain('Cinema Keyboard Shortcuts');
    expect(html).toContain('Space / K');
    expect(html).toContain('Ctrl + Shift + R');
    expect(html).toContain('100dvh');
  });

  it('renders ToastNotifications with success and streaming alert pills', () => {
    const html = renderToString(
      React.createElement(ToastNotifications, {
        toasts: [
          { id: '1', title: 'Watchlist Saved', description: '0ms local latency', type: 'success' },
        ],
        onDismiss: () => {},
      })
    );

    expect(html).toContain('Watchlist Saved');
    expect(html).toContain('0ms local latency');
  });

  it('renders TheIntroDBOverlay with floating Skip Intro button', () => {
    const html = renderToString(
      React.createElement(TheIntroDBOverlay, {
        currentSec: 35,
        segments: [{ type: 'intro', start_sec: 10, end_sec: 80 }],
        onSeek: () => {},
      })
    );

    expect(html).toContain('Skip Intro');
  });

  it('renders InPlayerEpisodeDrawer with thumbnail previews and watched toggles', () => {
    const html = renderToString(
      React.createElement(InPlayerEpisodeDrawer, {
        isOpen: true,
        onClose: () => {},
        seriesTitle: 'Interstellar',
        episodes: [
          {
            id: 'ep1',
            seasonNumber: 1,
            episodeNumber: 1,
            title: 'Wormhole Transit',
            overview: 'Searching for habitable worlds.',
            runtimeMins: 58,
            thumbnailUrl: sampleMovie.backdropUrl,
            isWatched: true,
          },
        ],
        activeEpisodeId: 'ep1',
        onSelectEpisode: () => {},
        onToggleWatched: () => {},
      })
    );

    expect(html).toContain('Episode Selection');
    expect(html).toContain('Wormhole Transit');
    expect(html).toContain('Interstellar');
  });

  it('renders LiveSubtitleCustomizer with font size and color controls', () => {
    const html = renderToString(
      React.createElement(LiveSubtitleCustomizer, {
        isOpen: true,
        onClose: () => {},
        settings: { fontSize: 'md', color: 'yellow', bgOpacity: 0.5, offsetMs: 150 },
        onChangeSettings: () => {},
      })
    );

    expect(html).toContain('Subtitle Customizer');
    expect(html).toContain('Timing Offset');
    expect(html).toContain('+150');
    expect(html).toContain('ms');
  });

  it('renders ExploreCatalogView with categories, platforms, and surprise me trigger', () => {
    const html = renderToString(
      React.createElement(ExploreCatalogView, {
        movies: [sampleMovie],
        onPlayMovie: () => {},
        onStartWatchParty: () => {},
        onToggleWatchlist: () => {},
        watchlistIds: ['m1'],
      })
    );

    expect(html).toContain('Explore Collection');
    expect(html).toContain('Surprise Me');
    expect(html).toContain('TV Series');
    expect(html).toContain('Netflix');
  });

  it('renders AmbientTrailerBackdrop with static backdrop fallback before settle timer', () => {
    const html = renderToString(
      React.createElement(AmbientTrailerBackdrop, {
        trailerYoutubeId: 'zSWdZVtXT7E',
        backdropUrl: sampleMovie.backdropUrl,
        isPlaying: true,
        isMuted: true,
      })
    );

    expect(html).toContain(sampleMovie.backdropUrl);
    expect(html).toContain('data-trailer-active="false"');
    expect(html).not.toContain('youtube-nocookie.com');
  });

  it('renders PersonalLibraryView with Collections tab inside Library', () => {
    const html = renderToString(
      React.createElement(PersonalLibraryView, {
        watchlistMovies: [sampleMovie],
        onPlayMovie: () => {},
        onRemoveFromWatchlist: () => {},
      })
    );
    expect(html).toContain('Collections');
    expect(html).toContain('library-tab-collections');
  });

  it('renders MovieMapPage and BlendPage shells cleanly', () => {
    const mapHtml = renderToString(
      React.createElement(MovieMapPage, {
        initialMovie: sampleMovie,
        availableCatalog: [sampleMovie],
        onPlayMovie: () => {},
        onSelectMovieDetail: () => {},
      })
    );
    expect(mapHtml).toContain('Movie Map');
    expect(mapHtml).toContain('Interstellar');
    expect(mapHtml).toContain('In the middle');

    const blendHtml = renderToString(
      React.createElement(BlendPage, {
        initialFirstPick: sampleMovie,
        availableCatalog: [sampleMovie, { ...sampleMovie, id: 'm2', title: 'Arrival' }],
        onPlayMovie: () => {},
        onSelectMovie: () => {},
        onToggleWatchlist: () => {},
        onStartWatchParty: () => {},
        onOpenMovieMap: () => {},
      })
    );
    expect(blendHtml).toContain('Find what sits between two titles');
    expect(blendHtml).toContain('Blend Them');
    expect(blendHtml).toContain('Interstellar + Dark');
  });

  it('renders OfficialWatchStrip with region badge, official provider links, and full trailer button', () => {
    const html = renderToString(
      React.createElement(OfficialWatchStrip, {
        movie: {
          ...sampleMovie,
          trailerYoutubeId: 'zSWdZVtXT7E',
          officialWatchLinks: [
            { provider: 'Netflix IN', url: 'https://www.themoviedb.org/movie/157336/watch?locale=IN', type: 'stream', region: 'IN' },
            { provider: 'JustWatch IN', url: 'https://www.justwatch.com/in', type: 'info', region: 'IN' },
          ],
        },
        onOpenFullTrailer: () => {},
      })
    );

    expect(html).toContain('Official Platforms');
    expect(html).toContain('Netflix IN');
    expect(html).toContain('JustWatch IN');
    expect(html).toContain('TMDB &amp; JustWatch');
    expect(html).toContain('Watch Full Trailer');
  });

  it('renders MLMovieRail upcoming cards with countdown days badge', () => {
    const html = renderToString(
      React.createElement(MLMovieRail, {
        title: 'Upcoming & Coming Soon',
        movies: [
          {
            ...sampleMovie,
            isUpcoming: true,
            countdownDays: 12,
          },
        ],
        onSelectMovie: () => {},
      })
    );

    expect(html).toContain('COMING SOON');
    expect(html).toContain('In 12d');
  });

  it('renders LiveTvPage and DonghuaPage shells cleanly without unconfigured EPG strip', () => {
    const liveHtml = renderToString(React.createElement(LiveTvPage));
    expect(liveHtml).toContain('VelCine Live TV');
    expect(liveHtml).toContain('live-country-filter');
    expect(liveHtml).toContain('live-language-filter');
    expect(liveHtml).toContain('All Spotlight');
    expect(liveHtml).toContain('India');
    expect(liveHtml).not.toContain('Program Guide (XMLTV)');

    const donghuaHtml = renderToString(
      React.createElement(DonghuaPage, {
        watchlistIds: [],
        onPlay: () => {},
        onStartWatchParty: () => {},
        onAddToWatchlist: () => {},
        onSelectMovie: () => {},
      })
    );
    expect(donghuaHtml).toContain('data-testid="donghua-page"');
  });

  it('renders EpisodeNavigator with 50-episode range chunk tabs and compact grid at 1,100+ episodes', () => {
    const eps = Array.from({ length: 1120 }, (_, i) => ({
      id: `op_${i + 1}`,
      seasonNumber: 1,
      episodeNumber: i + 1,
      title: `Adventure Episode ${i + 1}`,
      overview: 'Grand Line voyage continues.',
      isWatched: i < 3,
      progressPercent: i === 3 ? 45 : 0,
    }));

    const html = renderToString(
      React.createElement(EpisodeNavigator, {
        episodes: eps,
        isAnime: true,
        activeEpisodeNumber: 4,
        activeSeasonNumber: 1,
        onSelectEpisode: () => {},
      })
    );

    expect(html).toContain('episode-chunk-tabs');
    expect(html).toContain('1–50');
    expect(html).toContain('51–100');
    expect(html).toContain('1101–1120');
    expect(html).toContain('episode-compact-grid');
    expect(html).toContain('Resume Ep 4');
    expect(html).toContain('Jump to Ep # or search title...');
  });

  it('renders BlendFusionOverlay with pick titles and Click to skip CTA', () => {
    const html = renderToString(
      React.createElement(BlendFusionOverlay, {
        isOpen: true,
        pickA: sampleMovie,
        pickB: { ...sampleMovie, id: 'm2', title: 'Dark' },
        isApiDone: false,
        onCompleteOrSkip: () => {},
      })
    );
    expect(html).toContain('blend-fusion-overlay');
    expect(html).toContain('Interstellar');
    expect(html).toContain('Dark');
    expect(html).toContain('Click to skip');
  });

  it('renders MovieMapPage with Pause Motion control and hover status bar', () => {
    const html = renderToString(
      React.createElement(MovieMapPage, {
        initialMovie: sampleMovie,
        availableCatalog: [sampleMovie],
        onPlayMovie: () => {},
        onSelectMovieDetail: () => {},
      })
    );
    expect(html).toContain('Pause Motion');
    expect(html).toContain('map-hover-status');
  });

  it('renders LiveFilterPopover with spotlight labels and hides VOD controls on Live TV ArtPlayerEngine', () => {
    expect(formatCountryOptionLabel('IN')).toBe('India (IN)');
    expect(formatLanguageOptionLabel('hin')).toBe('Hindi');

    const popHtml = renderToString(
      React.createElement(LiveFilterPopover, {
        label: 'Language',
        value: 'hin',
        options: [
          { value: '', label: 'All Languages', spotlight: true },
          { value: 'hin', label: 'Hindi', spotlight: true },
        ],
        onChange: () => {},
        testId: 'live-language-filter',
      })
    );
    expect(popHtml).toContain('live-language-filter');
    expect(popHtml).toContain('Hindi');

    const livePlayerHtml = renderToString(
      React.createElement(ArtPlayerEngine, {
        canonicalItem: {
          id: 'live_dd',
          mediaType: 'tv',
          title: 'DD News',
          releaseYear: 2026,
          posterUrl: null,
          backdropUrl: null,
          overview: 'Live',
          genres: ['News'],
          ratingAvg: 8,
          maxQuality: 'HD',
          canonicalKey: 'live::DDNews.in',
          externalIds: {},
        },
        streamUrl: '/api/live/manifest-proxy?streamId=live_dd',
        isLive: true,
      })
    );
    expect(livePlayerHtml).not.toContain('No external VTT found');
    expect(livePlayerHtml).not.toContain('Auto-Skip');

    const vodPlayerHtml = renderToString(
      React.createElement(ArtPlayerEngine, {
        canonicalItem: {
          id: 'mov_1',
          mediaType: 'movie',
          title: 'Interstellar',
          releaseYear: 2014,
          posterUrl: null,
          backdropUrl: null,
          overview: 'Sci-Fi',
          genres: ['Sci-Fi'],
          ratingAvg: 8.7,
          maxQuality: '4K UHD',
          canonicalKey: 'tmdb::movie::157336',
          externalIds: {},
        },
        streamUrl: 'https://cdn.example.com/movie.m3u8',
        isLive: false,
      })
    );
    expect(vodPlayerHtml).toContain('No external VTT found');
  });
});
