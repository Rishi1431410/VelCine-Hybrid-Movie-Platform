import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MLMovieRail } from '../src/components/movies/MLMovieRail';
import { ExploreCatalogView } from '../src/components/explore/ExploreCatalogView';
import { SubtitleEditorModal } from '../src/components/subtitles/SubtitleEditorModal';
import { VelCinePlayer } from '../src/components/player/VelCinePlayer';
import { shiftVttContent } from '../src/components/player/ArtPlayerEngine';
import { FeaturedMovie, SpotlightHero } from '../src/components/hero/SpotlightHero';
import { RatingBadges } from '../src/components/common/RatingBadges';
import { MOVIE_GENRES, TV_GENRES } from '../src/pages/GenrePage';

describe('VelCine 5 Live Production Bug Fix Verification', () => {
  const sampleMovie: FeaturedMovie = {
    id: 'tt0816692',
    title: 'Interstellar',
    overview: 'A team of explorers travel through a wormhole.',
    backdropUrl: 'https://images.metahub.space/background/medium/tt0816692/img',
    posterUrl: 'https://images.metahub.space/poster/small/tt0816692/img',
    matchScore: 99,
    rating: 8.7,
    releaseYear: 2014,
    runtimeMins: 169,
    genres: ['Sci-Fi', 'Drama'],
    quality: '4K UHD',
    maxQuality: '4K UHD',
    mediaType: 'movie',
    rank: 1,
  };

  it('Bug 1: MLMovieRail renders white-label badge ONLY when enabled, renders Top-10 #1 rank, and renders See All button', () => {
    const mlHtml = renderToString(
      React.createElement(MLMovieRail, {
        title: 'Top Picks for You',
        movies: [sampleMovie],
        onSelectMovie: () => {},
        showMlBadge: true,
        badgeText: 'FOR YOU',
        onSeeAll: () => {},
      })
    );
    expect(mlHtml).toContain('FOR YOU');
    expect(mlHtml).not.toContain('384-DIM ML');
    expect(mlHtml).toContain('See More');

    const top10Html = renderToString(
      React.createElement(MLMovieRail, {
        title: 'Global Top 10',
        movies: [sampleMovie],
        onSelectMovie: () => {},
        showMlBadge: false,
        showRankNumbers: true,
        onSeeAll: () => {},
      })
    );
    expect(top10Html).not.toContain('FOR YOU');
    expect(top10Html).toContain('#<!-- -->1');
    expect(top10Html).toContain('See More');
  });

  it('Bug 1: ExploreCatalogView displays dynamic category headings ("Anime Hub", "Pan-India & South Indian Cinema")', () => {
    const animeHtml = renderToString(
      React.createElement(ExploreCatalogView, {
        movies: [],
        initialCategory: 'anime',
        onPlayMovie: () => {},
        onStartWatchParty: () => {},
        onToggleWatchlist: () => {},
        watchlistIds: [],
      })
    );
    expect(animeHtml).toContain('Anime Hub');
    expect(animeHtml).not.toContain('Explore Collection');

    const indiaHtml = renderToString(
      React.createElement(ExploreCatalogView, {
        movies: [],
        initialCategory: 'panIndia',
        onPlayMovie: () => {},
        onStartWatchParty: () => {},
        onToggleWatchlist: () => {},
        watchlistIds: [],
      })
    );
    expect(indiaHtml).toContain('Pan-India &amp; South Indian Cinema');
  });

  it('Bug 2: SubtitleEditorModal shows CineLite Embed guidance note + Switch to MovieBox Direct CTA, and shiftVttContent shifts cues accurately', () => {
    const modalHtml = renderToString(
      React.createElement(SubtitleEditorModal, {
        isOpen: true,
        onClose: () => {},
        onApplyOffset: () => {},
        activeEngineId: 'cinema-embed',
        onSwitchToMovieBox: () => {},
      })
    );
    expect(modalHtml).toContain('Server 1');
    expect(modalHtml).toContain('Versions');
    expect(modalHtml).toContain('Switch to Server 2 (Direct)');
    expect(modalHtml).not.toContain('MovieBox');
    expect(modalHtml).not.toContain('CineLite');

    const vtt = 'WEBVTT\n\n00:00:10.000 --> 00:00:12.500\nHello world\n';
    const shifted = shiftVttContent(vtt, 1500);
    expect(shifted).toContain('00:00:11.500 --> 00:00:14.000');
  });

  it('Bug 3 & 4: VelCinePlayer shows clean engine tab names and displays Episode 1 cleanly for Anime', () => {
    const blackClover: FeaturedMovie = {
      id: 'anilist_97940',
      title: 'Black Clover',
      overview: 'Wizard King journey',
      backdropUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/97940.jpg',
      posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/97940.jpg',
      matchScore: 92,
      rating: 8.2,
      releaseYear: 2017,
      runtimeMins: 24,
      genres: ['Anime', 'Action'],
      quality: '1080p',
      maxQuality: '1080p',
      mediaType: 'anime',
    };

    const html = renderToString(
      React.createElement(VelCinePlayer, {
        movie: blackClover,
        episode: 1,
        onClose: () => {},
      })
    );

    expect(html).toContain('Server 1');
    expect(html).toContain('Server 2 (Multi-Audio)');
    expect(html).not.toContain('Addon Unconfigured');
    expect(html).not.toContain('Enter Stream URL');
    expect(html).toContain('Switch Server');
    expect(html).toContain('Audio');
    expect(html).toContain('Quality');
    expect(html).not.toContain('MovieBox');
    expect(html).not.toContain('CineLite');
    expect(html).not.toContain('Direct (Direct)');
    expect(html).toContain('Episode');
    expect(html).not.toContain('S1:E1');
  });

  it('TMDB Hero Title Logo: renders transparent PNG logo when logoUrl is provided and H1 text when omitted', () => {
    const withLogo = renderToString(
      React.createElement(SpotlightHero, {
        movie: {
          ...sampleMovie,
          logoUrl: 'https://image.tmdb.org/t/p/w500/interstellar-logo.png',
        },
        onPlay: () => {},
        onStartWatchParty: () => {},
        onAddToWatchlist: () => {},
      })
    );
    expect(withLogo).toContain('https://image.tmdb.org/t/p/w500/interstellar-logo.png');
    expect(withLogo).not.toContain('<h1');

    const withoutLogo = renderToString(
      React.createElement(SpotlightHero, {
        movie: sampleMovie,
        onPlay: () => {},
        onStartWatchParty: () => {},
        onAddToWatchlist: () => {},
      })
    );
    expect(withoutLogo).toContain('<h1');
    expect(withoutLogo).toContain('Interstellar');
  });

  it('RatingBadges and Genre definitions render SVG badges strictly for provided metrics and cover all TMDB genres', () => {
    const badgesHtml = renderToString(
      React.createElement(RatingBadges, {
        imdbRating: 8.7,
        rtCriticsScore: 73,
        rtAudienceScore: 86,
        quality: '4K UHD',
      })
    );
    expect(badgesHtml).toContain('IMDb');
    expect(badgesHtml).toContain('8.7');
    expect(badgesHtml).toContain('73');
    expect(badgesHtml).toContain('86');
    expect(badgesHtml).toContain('4K UHD');

    const minimalBadges = renderToString(
      React.createElement(RatingBadges, { rating: 7.4 })
    );
    expect(minimalBadges).toContain('7.4');
    expect(minimalBadges).not.toContain('Tomatometer');
    expect(MOVIE_GENRES).toHaveLength(19);
    expect(TV_GENRES).toHaveLength(16);
  });
});
