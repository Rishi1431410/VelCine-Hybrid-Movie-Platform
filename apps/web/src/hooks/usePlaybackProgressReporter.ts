import { useCallback, useRef } from 'react';
import { IVelCineLocalStore } from '@velcine/db';

export interface PlaybackProgressPayload {
  userId: string;
  mediaItemId: string;
  season?: number;
  episode?: number;
  currentTime: number;
  duration: number;
  completed?: boolean;
  audioLang?: string;
  subtitleLang?: string;
}

/**
 * Unified Playback Progress Reporter Hook
 * Reports progress from both CinemaEmbedPlayer (postMessage) and ArtPlayerEngine (video:timeupdate)
 * keyed strictly by composite (userId, mediaItemId, season ?? 0, episode ?? 0).
 */
export function usePlaybackProgressReporter(
  localStore?: IVelCineLocalStore | null,
  onSynced?: (payload: PlaybackProgressPayload) => void
) {
  const lastSavedAtRef = useRef<number>(0);

  const reportProgress = useCallback(
    async (payload: PlaybackProgressPayload, forceImmediate = false) => {
      const safeSeason = typeof payload.season === 'number' && payload.season >= 0 ? Math.floor(payload.season) : 0;
      const safeEpisode = typeof payload.episode === 'number' && payload.episode >= 0 ? Math.floor(payload.episode) : 0;
      const safeTime = Number.isFinite(payload.currentTime) && payload.currentTime >= 0 ? payload.currentTime : 0;
      const safeDuration = Number.isFinite(payload.duration) && payload.duration >= 0 ? payload.duration : 0;
      const isCompleted = Boolean(
        payload.completed || (safeDuration > 0 && safeTime / safeDuration >= 0.92)
      );

      const now = Date.now();
      if (!forceImmediate && !isCompleted && now - lastSavedAtRef.current < 4000) {
        return;
      }
      lastSavedAtRef.current = now;

      const normalized: PlaybackProgressPayload = {
        ...payload,
        season: safeSeason,
        episode: safeEpisode,
        currentTime: safeTime,
        duration: safeDuration,
        completed: isCompleted,
      };

      if (localStore) {
        try {
          await localStore.watchProgress.saveProgress({
            user_id: payload.userId,
            catalog_item_id: payload.mediaItemId,
            season_num: safeSeason,
            episode_num: safeEpisode,
            position_seconds: safeTime,
            duration_seconds: safeDuration,
            completed: isCompleted,
            audio_lang: payload.audioLang || 'en',
            subtitle_lang: payload.subtitleLang || 'none',
            created_at: new Date().toISOString(),
            deleted_at: null,
          });
        } catch {
          // Non-fatal in guest/offline fallback modes
        }
      }

      if (onSynced) {
        onSynced(normalized);
      }
    },
    [localStore, onSynced]
  );

  return { reportProgress };
}
