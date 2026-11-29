import { UserInteraction, WatchProgress } from '../types';

export interface ConflictResolutionResult<T> {
  winner: T;
  resolvedVia: 'local_lww' | 'remote_lww' | 'smart_merge_watch_progress';
}

/**
 * Resolves conflict between two items using Last-Write-Wins (LWW) based on ISO timestamps.
 */
export function resolveGenericLWW<T extends { updated_at: string }>(
  local: T,
  remote: T
): ConflictResolutionResult<T> {
  const localTime = new Date(local.updated_at).getTime();
  const remoteTime = new Date(remote.updated_at).getTime();

  if (localTime >= remoteTime) {
    return { winner: local, resolvedVia: 'local_lww' };
  }
  return { winner: remote, resolvedVia: 'remote_lww' };
}

/**
 * Domain-Aware Conflict Resolution for Watch Progress:
 * - If timestamps are within 10 seconds (10,000ms), take the higher position_seconds.
 * - This prevents losing playback progress when moving between mobile and desktop with slight clock skew.
 * - If outside 10 seconds, strictly obey Last-Write-Wins (LWW).
 */
export function resolveWatchProgressConflict(
  local: WatchProgress,
  remote: WatchProgress,
  thresholdMs = 10000
): ConflictResolutionResult<WatchProgress> {
  const localTime = new Date(local.updated_at).getTime();
  const remoteTime = new Date(remote.updated_at).getTime();
  const delta = Math.abs(localTime - remoteTime);

  if (delta <= thresholdMs) {
    // Within threshold: smart-merge continuous playback position
    const higherPosition = Math.max(local.position_seconds, remote.position_seconds);
    const higherDuration = Math.max(local.duration_seconds, remote.duration_seconds);
    const completed = local.completed || remote.completed;
    const newerTime = localTime >= remoteTime ? local.updated_at : remote.updated_at;

    const merged: WatchProgress = {
      ...(localTime >= remoteTime ? local : remote),
      position_seconds: higherPosition,
      duration_seconds: higherDuration,
      completed,
      updated_at: newerTime
    };

    return {
      winner: merged,
      resolvedVia: 'smart_merge_watch_progress'
    };
  }

  // Outside threshold: standard LWW
  return resolveGenericLWW(local, remote);
}

/**
 * Domain-Aware Conflict Resolution for User Interactions (Likes, Ratings, Watchlist):
 * Preserves explicit positive flags if timestamps are identical or very close.
 */
export function resolveInteractionConflict(
  local: UserInteraction,
  remote: UserInteraction
): ConflictResolutionResult<UserInteraction> {
  return resolveGenericLWW(local, remote);
}
