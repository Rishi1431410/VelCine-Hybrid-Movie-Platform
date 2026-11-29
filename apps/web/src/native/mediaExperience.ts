import { KeepAwake } from '@capacitor-community/keep-awake';
import { ScreenBrightness } from '@capacitor-community/screen-brightness';
import { isNativeApp } from '../config/runtimeConfig';

let isAwake = false;

/**
 * Keeps screen awake during active video playback.
 */
export async function enableKeepAwake(): Promise<void> {
  if (isAwake) return;
  try {
    if (isNativeApp()) {
      await KeepAwake.keepAwake();
      isAwake = true;
    } else if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      // Modern Web Wake Lock API fallback
      const wakeLock = await (navigator as any).wakeLock.request('screen');
      isAwake = true;
      wakeLock.addEventListener('release', () => {
        isAwake = false;
      });
    }
  } catch {
    // Graceful fallback
  }
}

/**
 * Allows screen to sleep when playback stops or player unmounts.
 */
export async function disableKeepAwake(): Promise<void> {
  if (!isAwake) return;
  try {
    if (isNativeApp()) {
      await KeepAwake.allowSleep();
    }
  } catch {
    // Ignore
  } finally {
    isAwake = false;
  }
}

export interface MediaSessionMeta {
  title: string;
  artist?: string;
  album?: string;
  posterUrl?: string;
}

export interface MediaSessionHandlers {
  onPlay?: () => void;
  onPause?: () => void;
  onSeekBackward?: (offsetSec?: number) => void;
  onSeekForward?: (offsetSec?: number) => void;
}

/**
 * Configures the Web MediaSession API (lock screen & earbud controls).
 */
export function setupMediaSession(meta: MediaSessionMeta, handlers?: MediaSessionHandlers): () => void {
  if (typeof window === 'undefined' || !('mediaSession' in navigator)) {
    return () => {};
  }

  try {
    const artworkList: MediaImage[] = [];
    if (meta.posterUrl) {
      artworkList.push({
        src: meta.posterUrl,
        sizes: '512x512',
        type: 'image/jpeg',
      });
    }

    navigator.mediaSession.metadata = new MediaMetadata({
      title: meta.title,
      artist: meta.artist || 'VelCine Cinema',
      album: meta.album || 'VelCine',
      artwork: artworkList,
    });

    if (handlers?.onPlay) {
      navigator.mediaSession.setActionHandler('play', () => handlers.onPlay?.());
    }
    if (handlers?.onPause) {
      navigator.mediaSession.setActionHandler('pause', () => handlers.onPause?.());
    }
    if (handlers?.onSeekBackward) {
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        handlers.onSeekBackward?.(details.seekOffset || 10);
      });
    }
    if (handlers?.onSeekForward) {
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        handlers.onSeekForward?.(details.seekOffset || 10);
      });
    }
  } catch (err) {
    console.warn('[MediaSession] Setup error:', err);
  }

  return () => {
    try {
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.setActionHandler('play', null);
        navigator.mediaSession.setActionHandler('pause', null);
        navigator.mediaSession.setActionHandler('seekbackward', null);
        navigator.mediaSession.setActionHandler('seekforward', null);
      }
    } catch {
      // Ignore
    }
  };
}

/**
 * Updates MediaSession playback state ('playing' | 'paused' | 'none').
 */
export function updateMediaSessionState(state: 'playing' | 'paused' | 'none'): void {
  if (typeof window === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.playbackState = state;
  } catch {
    // Ignore
  }
}

/**
 * Sets native screen brightness (0.05 to 1.0).
 */
export async function setDeviceBrightness(brightness: number): Promise<void> {
  const clamped = Math.max(0.05, Math.min(1.0, brightness));
  try {
    if (isNativeApp()) {
      await ScreenBrightness.setBrightness({ brightness: clamped });
    }
  } catch {
    // Graceful no-op
  }
}

/**
 * Retrieves current device brightness (0.05 to 1.0).
 */
export async function getDeviceBrightness(): Promise<number> {
  try {
    if (isNativeApp()) {
      const res = await ScreenBrightness.getBrightness();
      if (res && typeof res.brightness === 'number' && res.brightness >= 0) {
        return Math.max(0.05, Math.min(1.0, res.brightness));
      }
    }
  } catch {
    // Ignore
  }
  return 0.7; // Sensible default
}
