import React, { useCallback, useEffect, useRef } from 'react';
import { isAndroidTv, syncTvDocumentAttribute } from './tvMode';
import { nativeAppBridge } from '../native/nativeAppBridge';

export type SpatialDirection = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  '[role="button"]:not([aria-disabled="true"])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[data-tv-focusable="true"]',
].join(',');

export function isElementFocusableOnTv(el: HTMLElement): boolean {
  if (!el || el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return false;
  if (typeof window !== 'undefined' && window.getComputedStyle) {
    const st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity || '1') === 0) {
      return false;
    }
  }
  return true;
}

/**
 * Pure 2D spatial geometry navigation scorer for TV D-pad focus movement.
 * Favors primary-axis alignment with moderate orthogonal penalty.
 */
export function findBestSpatialTarget(
  current: HTMLElement | null,
  candidates: HTMLElement[],
  direction: SpatialDirection
): HTMLElement | null {
  if (candidates.length === 0) return null;
  if (!current || !candidates.includes(current)) {
    return candidates[0];
  }

  const cur = current.getBoundingClientRect();
  const cx = cur.left + cur.width / 2;
  const cy = cur.top + cur.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const el of candidates) {
    if (el === current) continue;
    const r = el.getBoundingClientRect();
    const tx = r.left + r.width / 2;
    const ty = r.top + r.height / 2;
    const dx = tx - cx;
    const dy = ty - cy;

    let primaryDelta = 0;
    let secondaryDelta = 0;

    if (direction === 'ArrowRight') {
      if (dx <= 4) continue;
      primaryDelta = dx;
      secondaryDelta = Math.abs(dy);
    } else if (direction === 'ArrowLeft') {
      if (dx >= -4) continue;
      primaryDelta = -dx;
      secondaryDelta = Math.abs(dy);
    } else if (direction === 'ArrowDown') {
      if (dy <= 4) continue;
      primaryDelta = dy;
      secondaryDelta = Math.abs(dx);
    } else if (direction === 'ArrowUp') {
      if (dy >= -4) continue;
      primaryDelta = -dy;
      secondaryDelta = Math.abs(dx);
    }

    // Weight perpendicular drift heavier for crisp rail-row and column locking
    const score = primaryDelta + secondaryDelta * 2.4;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  return best;
}

interface TvSpatialNavProviderProps {
  enabled?: boolean;
  onShowToast?: (title: string, description?: string) => void;
  onExitPlayerOrRoute?: () => boolean;
  children: React.ReactNode;
}

export function TvSpatialNavProvider({
  enabled,
  onShowToast,
  onExitPlayerOrRoute,
  children,
}: TvSpatialNavProviderProps) {
  const isTv = enabled !== undefined ? enabled : syncTvDocumentAttribute();
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const railMemoryRef = useRef<Map<HTMLElement, HTMLElement>>(new Map());
  const lastHomeBackPressRef = useRef<number>(0);

  const getActiveModalRoot = useCallback((): HTMLElement | null => {
    if (typeof document === 'undefined') return null;
    const modals = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-testid="mobile-player-sheet"], [data-testid="explore-mobile-filter-sheet"], [data-testid="tv-settings-modal"], [role="dialog"]'
      )
    ).filter(isElementFocusableOnTv);
    return modals.length > 0 ? modals[modals.length - 1] : null;
  }, []);

  const getVisibleCandidates = useCallback((): HTMLElement[] => {
    if (typeof document === 'undefined') return [];
    const scope = getActiveModalRoot() || document.body;
    const all = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
    return all.filter(isElementFocusableOnTv);
  }, [getActiveModalRoot]);

  const applyTvFocus = useCallback((target: HTMLElement | null) => {
    if (!target) return;
    if (lastFocusedRef.current && lastFocusedRef.current !== target) {
      lastFocusedRef.current.removeAttribute('data-tv-focused');
    }
    target.setAttribute('data-tv-focused', 'true');
    lastFocusedRef.current = target;

    const railContainer = target.closest('[data-tv-rail="true"]') as HTMLElement | null;
    if (railContainer) {
      railMemoryRef.current.set(railContainer, target);
    }

    try {
      target.focus({ preventScroll: true });
      if (typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
      }
    } catch {
      // Non-fatal in headless DOM
    }
  }, []);

  const handleBackAction = useCallback((): boolean => {
    if (typeof document === 'undefined') return false;
    const active = document.activeElement as HTMLElement | null;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
      active.blur();
      window.VelCineNativeBridge?.setImeInputActive?.(false);
      return true;
    }

    // Close open modal / sheet / sidebar
    const modalRoot = getActiveModalRoot();
    if (modalRoot) {
      const closeBtn = modalRoot.querySelector<HTMLElement>(
        '[aria-label*="Close" i], [data-testid*="close"]'
      );
      if (closeBtn) {
        closeBtn.click();
        return true;
      }
    }

    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
      return true;
    }

    if (onExitPlayerOrRoute?.()) {
      return true;
    }

    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.history.back();
      return true;
    }

    const now = Date.now();
    if (now - lastHomeBackPressRef.current < 2200) {
      return false;
    }
    lastHomeBackPressRef.current = now;
    onShowToast?.('Press Back again to exit', 'On Home screen');
    return true;
  }, [getActiveModalRoot, onExitPlayerOrRoute, onShowToast]);

  const handleRemoteKey = useCallback(
    (keyName: string): boolean => {
      if (!isTv && !isAndroidTv()) return false;

      // Track text input editing
      const active = document.activeElement as HTMLElement | null;
      const isTextInput = Boolean(active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA'));

      // Media playback keys while watching video (Vod or Live TV)
      const videoEl = document.querySelector('video') as HTMLVideoElement | null;
      const playerOpen = Boolean(
        document.querySelector('[data-testid="watch-player-root"], [data-testid="live-inline-player-stage"]')
      );

      if (keyName === 'Back' || keyName === 'Escape') {
        return handleBackAction();
      }

      if (keyName === 'MediaPlayPause' && videoEl) {
        if (videoEl.paused) void videoEl.play().catch(() => {});
        else videoEl.pause();
        return true;
      }
      if (keyName === 'MediaPlay' && videoEl) {
        void videoEl.play().catch(() => {});
        return true;
      }
      if (keyName === 'MediaPause' && videoEl) {
        videoEl.pause();
        return true;
      }
      if (keyName === 'MediaFastForward' && videoEl) {
        videoEl.currentTime = Math.min(videoEl.duration || 999999, videoEl.currentTime + 15);
        return true;
      }
      if (keyName === 'MediaRewind' && videoEl) {
        videoEl.currentTime = Math.max(0, videoEl.currentTime - 15);
        return true;
      }
      if (keyName === 'MediaStop' && playerOpen) {
        return handleBackAction();
      }

      if (keyName === 'Enter') {
        if (active && active !== document.body) {
          active.click();
          return true;
        }
        if (videoEl && playerOpen) {
          if (videoEl.paused) void videoEl.play().catch(() => {});
          else videoEl.pause();
          return true;
        }
      }

      if (keyName === 'ArrowUp' || keyName === 'ArrowDown' || keyName === 'ArrowLeft' || keyName === 'ArrowRight') {
        // Inside VOD/Live Player stage without button strip focused: seek or switch channels cleanly
        if (
          playerOpen &&
          videoEl &&
          active &&
          !active.closest('[data-testid="watch-player-header"]') &&
          !active.closest('[data-testid="mobile-player-sheet"]') &&
          (keyName === 'ArrowLeft' || keyName === 'ArrowRight')
        ) {
          const isLivePlayer = Boolean(document.querySelector('[data-testid="live-inline-player-stage"]'));
          if (isLivePlayer) {
            window.dispatchEvent(
              new CustomEvent('velcine-tv-channel-step', { detail: { delta: keyName === 'ArrowRight' ? 1 : -1 } })
            );
          } else {
            videoEl.currentTime = Math.max(
              0,
              Math.min(videoEl.duration || 999999, videoEl.currentTime + (keyName === 'ArrowRight' ? 10 : -10))
            );
          }
          return true;
        }

        if (isTextInput && (keyName === 'ArrowLeft' || keyName === 'ArrowRight')) {
          return false;
        }

        const candidates = getVisibleCandidates();
        const origin = active && candidates.includes(active) ? active : lastFocusedRef.current;
        let next = findBestSpatialTarget(origin, candidates, keyName);

        // Restore previous focused card in rail when entering a rail vertically
        if (next && (keyName === 'ArrowUp' || keyName === 'ArrowDown')) {
          const destRail = next.closest('[data-tv-rail="true"]') as HTMLElement | null;
          const origRail = origin?.closest('[data-tv-rail="true"]') as HTMLElement | null;
          if (destRail && destRail !== origRail) {
            const remembered = railMemoryRef.current.get(destRail);
            if (remembered && candidates.includes(remembered)) {
              next = remembered;
            }
          }
        }

        if (next) {
          applyTvFocus(next);
          return true;
        }
      }

      return false;
    },
    [applyTvFocus, getVisibleCandidates, handleBackAction, isTv]
  );

  useEffect(() => {
    syncTvDocumentAttribute();
    if (!isTv && !isAndroidTv()) return;

    // Track active text inputs so Android IME lets user type normally on TV
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      const editing = Boolean(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA'));
      window.VelCineNativeBridge?.setImeInputActive?.(editing);
      if (target && isElementFocusableOnTv(target)) {
        target.setAttribute('data-tv-focused', 'true');
        if (lastFocusedRef.current && lastFocusedRef.current !== target) {
          lastFocusedRef.current.removeAttribute('data-tv-focused');
        }
        lastFocusedRef.current = target;
      }
    };

    const ensureInitialFocus = () => {
      const active = document.activeElement as HTMLElement | null;
      const activeValid = active && active !== document.body && document.contains(active) && isElementFocusableOnTv(active);
      if (!activeValid) {
        const candidates = getVisibleCandidates();
        const heroPrimary = candidates.find((el) => el.closest('[data-testid="section-hero"]')) || candidates[0];
        if (heroPrimary) applyTvFocus(heroPrimary);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const keyName =
        e.key === 'Escape' ? 'Back' : e.key === ' ' && (e.target as HTMLElement)?.tagName !== 'INPUT' ? 'Enter' : e.key;
      const handled = handleRemoteKey(keyName);
      if (handled) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.__velcineTvKeyHandler = handleRemoteKey;
    const unregisterBack = nativeAppBridge.registerBackHandler(handleBackAction);
    document.addEventListener('focusin', onFocusIn);
    window.addEventListener('keydown', onKeyDown);

    // Re-anchor initial focus seamlessly across initial boot & async catalog hydration
    const t1 = setTimeout(ensureInitialFocus, 150);
    const t2 = setTimeout(ensureInitialFocus, 550);
    const t3 = setTimeout(ensureInitialFocus, 1100);
    const observer =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            if (!lastFocusedRef.current || !document.contains(lastFocusedRef.current) || document.activeElement === document.body) {
              ensureInitialFocus();
            }
          })
        : null;
    observer?.observe(document.body, { childList: true, subtree: true });

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      observer?.disconnect();
      unregisterBack();
      delete window.__velcineTvKeyHandler;
      document.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [applyTvFocus, getVisibleCandidates, handleBackAction, handleRemoteKey, isTv]);

  return <>{children}</>;
}
