import { describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import {
  deduplicateQualityLabels,
  deduplicateSubtitles,
  resolveAudioTrackAvailability,
} from '../src/utils/playbackPrefs';
import { CodexPetSprite } from '../src/components/CodexPetSprite';
import {
  DEFAULT_CODEX_PET_ID,
  DEFAULT_CODEX_PET_SIZE,
  clampCodexPetSize,
  loadActiveCodexPetId,
  loadCodexPetSize,
  saveActiveCodexPetId,
  saveCodexPetSize,
} from '../src/utils/codexPets';
import { SyncChatDrawer } from '../src/components/sync/SyncChatDrawer';
import { SyncCompanionPet, loadSyncPetEnabled, saveSyncPetEnabled } from '../src/components/sync/SyncCompanionPet';
import { MediaDetailPage } from '../src/components/details/MediaDetailPage';
import { ThemeProvider } from '../src/context/ThemeContext';
import { BrandProvider } from '../src/context/BrandContext';
import { TubelightNavbar } from '../src/components/navbar/TubelightNavbar';
import { AmbientColorProvider } from '../src/context/AmbientColorContext';
import { FeaturedMovie } from '../src/components/hero/SpotlightHero';

const SAMPLE_MOVIE: FeaturedMovie = {
  id: 'tmdb_157336',
  title: 'Interstellar',
  overview: 'A team of explorers travel through a wormhole in space.',
  posterUrl: 'https://image.tmdb.org/t/p/w500/test.jpg',
  backdropUrl: 'https://image.tmdb.org/t/p/w1280/test_bg.jpg',
  matchScore: 96,
  rating: 8.7,
  releaseYear: 2014,
  runtimeMins: 169,
  genres: ['Sci-Fi', 'Adventure'],
  quality: '1080p',
  maxQuality: '4K UHD',
  mediaType: 'movie',
  externalIds: { tmdb: '157336', imdb: 'tt0816692' },
};

describe('Playback Prefs & Dedup Helpers', () => {
  it('deduplicates repetitive ENG (OpenSubtitles) and case-variant 480p quality entries', () => {
    const subs = deduplicateSubtitles([
      { id: '1', language: 'en', label: 'ENG (OpenSubtitles)', url: '/api/sub?1', format: 'vtt' },
      { id: '2', language: 'eng', label: 'ENG (OpenSubtitles)', url: '/api/sub?2', format: 'vtt' },
      { id: '3', language: 'hi', label: 'Hindi', url: '/api/sub?3', format: 'vtt' },
    ]);
    expect(subs.map((s) => s.label)).toEqual(['ENG (OpenSubtitles)', 'Hindi']);

    const quals = deduplicateQualityLabels(['Auto', '4K UHD', '4k', '1080P', '1080p', '480p', '480P']);
    expect(quals).toEqual(['Auto', '4K UHD', '1080p', '480p']);
  });

  it('flags missing requested dub honestly instead of faking active Hindi audio', () => {
    const resOnlyEng = resolveAudioTrackAvailability(
      [{ id: 'orig', language: 'original', label: 'Original Audio', isDefault: true }],
      'hi'
    );
    expect(resOnlyEng.missingRequestedDub).toBe(true);
    expect(resOnlyEng.requestedLabel).toBe('Hindi');
    expect(resOnlyEng.activeTrack?.label).toBe('Original Audio');

    const resWithHindi = resolveAudioTrackAvailability(
      [
        { id: 'en_1', language: 'en', label: 'English', isDefault: true },
        { id: 'hi_1', language: 'hi', label: 'Hindi (Dub)', isDefault: false },
      ],
      'Hindi'
    );
    expect(resWithHindi.missingRequestedDub).toBe(false);
    expect(resWithHindi.matchedTrack?.id).toBe('hi_1');
  });
});

describe('MediaDetailPage Audio & Quality Immediate Launch Options', () => {
  it('renders interactive Audio & Quality buttons with instant-play affordances', () => {
    const html = renderToString(
      React.createElement(
        AmbientColorProvider,
        null,
        React.createElement(MediaDetailPage, {
          movie: SAMPLE_MOVIE,
          inWatchlist: false,
          onBack: () => {},
          onPlayMovie: () => {},
          onStartWatchParty: () => {},
          onToggleWatchlist: () => {},
          onSelectSimilar: () => {},
        })
      )
    );
    expect(html).toContain('detail-audio-tracks-grid');
    expect(html).toContain('detail-quality-grid');
    expect(html).toContain('Hindi');
    expect(html).toContain('Click Quality to Watch');
  });
});

describe('3-Screen Robot Sync AI & Roaming Companion Pet', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
  });

  it('renders CodexPetSprite (eva-coder) & Welcome/Hub/Chat views with frosted-glass theme', () => {
    const mascotHtml = renderToString(
      React.createElement(CodexPetSprite, {
        petId: 'eva-coder',
        size: 'lg',
        state: 'sleep',
        speechBubble: 'Ready to match tonight!',
      })
    );
    expect(mascotHtml).toContain('codex-pet-sprite');
    expect(mascotHtml).toContain('data-pet-id="eva-coder"');
    expect(mascotHtml).toContain('/codex-pets/eva-coder/spritesheet.webp');
    expect(mascotHtml).toContain('Ready to match tonight!');
    expect(mascotHtml).toContain('Zzz');

    for (const s of ['idle', 'walk', 'talking', 'thinking', 'happy', 'sleep'] as const) {
      const sHtml = renderToString(React.createElement(CodexPetSprite, { petId: 'eva-coder', size: 'xs', state: s }));
      expect(sHtml).toContain('EVA Coder Codex Pet');
    }

    expect(DEFAULT_CODEX_PET_ID).toBe('eva-coder');
    expect(loadActiveCodexPetId()).toBe('eva-coder');
    expect(DEFAULT_CODEX_PET_SIZE).toBe(96);
    expect(clampCodexPetSize(20)).toBe(48);
    expect(clampCodexPetSize(260)).toBe(200);
    expect(clampCodexPetSize(137)).toBe(136);
    expect(loadCodexPetSize()).toBe(96);
    void saveActiveCodexPetId;
    void saveCodexPetSize;

    const sizedHtml = renderToString(
      React.createElement(CodexPetSprite, { petId: 'eva-coder', customSizePx: 140, state: 'idle' })
    );
    expect(sizedHtml).toContain('width:140px');
    expect(sizedHtml).toContain('height:152px');

    const hubHtml = renderToString(
      React.createElement(SyncChatDrawer, {
        isOpen: true,
        onClose: () => {},
        initialView: 'hub',
        activeContextTitle: 'Interstellar',
      })
    );
    expect(hubHtml).toContain('sync-stage-switcher');
    expect(hubHtml).toContain('backdrop-blur-2xl');
    expect(hubHtml).toContain('How can I assist you today?');
    expect(hubHtml).toContain('New chat');

    const chatHtml = renderToString(
      React.createElement(SyncChatDrawer, {
        isOpen: true,
        onClose: () => {},
        initialView: 'chat',
        activeContextTitle: 'Interstellar',
      })
    );
    expect(chatHtml).toContain('sync-stage-chat');
    expect(chatHtml).toContain('eva-coder');
    expect(chatHtml).toContain('Interstellar');
  });

  it('renders SyncCompanionPet when enabled and hides cleanly when player/sync active', () => {
    const activeHtml = renderToString(
      React.createElement(SyncCompanionPet, {
        enabled: true,
        isPlayerActive: false,
        isSyncOpen: false,
        activeMovieTitle: 'Interstellar',
        onReviewCurrent: () => {},
        onVoiceAsk: () => {},
        onOpenFullSync: () => {},
        onHidePet: () => {},
      })
    );
    expect(activeHtml).toContain('sync-companion-pet');
    expect(activeHtml).toContain('sync-pet-trigger');

    const hiddenDuringPlayerHtml = renderToString(
      React.createElement(SyncCompanionPet, {
        enabled: true,
        isPlayerActive: true,
        onReviewCurrent: () => {},
        onVoiceAsk: () => {},
        onOpenFullSync: () => {},
        onHidePet: () => {},
      })
    );
    expect(hiddenDuringPlayerHtml).toBe('');

    const store = new Map<string, string>();
    const prevWindow = (globalThis as any).window;
    const prevStorage = (globalThis as any).localStorage;
    (globalThis as any).window = {};
    (globalThis as any).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    };
    try {
      saveSyncPetEnabled(true);
      expect(loadSyncPetEnabled()).toBe(true);
      saveSyncPetEnabled(false);
      expect(loadSyncPetEnabled()).toBe(false);
    } finally {
      (globalThis as any).window = prevWindow;
      (globalThis as any).localStorage = prevStorage;
    }
  });

  it('renders Navbar VC dropdown prop for Sync AI Pet toggle', () => {
    const navHtml = renderToString(
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(
          BrandProvider,
          null,
          React.createElement(TubelightNavbar, {
            activeTab: 'home',
            onTabChange: () => {},
            onOpenPairing: () => {},
            syncPetEnabled: true,
            onToggleSyncPet: () => {},
          })
        )
      )
    );
    expect(navHtml).toContain('VC');
  });
});
