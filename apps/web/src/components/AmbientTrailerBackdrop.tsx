import { useEffect, useLayoutEffect, useId, useRef, useState } from 'react';
import { loadYouTubeIframeApi, YTPlayerInstance } from '../utils/youtubeApi';

const useSafeLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export type TrailerPlaybackState = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error';

interface AmbientTrailerBackdropProps {
  trailerYoutubeId?: string | null;
  backdropUrl?: string | null;
  isPlaying: boolean;
  isMuted: boolean;
  isPrimaryHero?: boolean;
  replaySignal?: number;
  className?: string;
  onAvailabilityChange?: (available: boolean) => void;
  onStateChange?: (state: TrailerPlaybackState) => void;
}

const YOUTUBE_NOCOOKIE_HOST = 'https://www.youtube-nocookie.com';
const YT_ENDED = 0;
const YT_PLAYING = 1;
const YT_PAUSED = 2;

/** Global singleton coordinator: Only ONE active YouTube ambient trailer iframe may exist across the whole app */
let globalActiveAmbientId: string | null = null;
const ambientListeners = new Set<(activeId: string | null) => void>();

function claimAmbientSlot(id: string): boolean {
  if (globalActiveAmbientId === id) return true;
  if (!globalActiveAmbientId) {
    globalActiveAmbientId = id;
    ambientListeners.forEach((fn) => fn(globalActiveAmbientId));
    return true;
  }
  return false;
}

function releaseAmbientSlot(id: string) {
  if (globalActiveAmbientId === id) {
    globalActiveAmbientId = null;
    ambientListeners.forEach((fn) => fn(null));
  }
}

/**
 * Custom VelCine Cinema Frame for Ambient Trailers:
 * - Mounts YT.Player cleanly onto a fresh empty <div> ref via https://www.youtube-nocookie.com.
 * - Guards every YT.Player method (playVideo, pauseVideo, mute, unMute, seekTo, destroy)
 *   behind playerReadyRef.current === true inside try/catch to eliminate DOMWindow postMessage errors.
 * - Hides the raw iframe in an overflow-hidden scale-[1.18] frame until YT_PLAYING (1),
 *   then cross-fades backdrop -> full-clarity trailer with zero center pause overlay.
 */
export function AmbientTrailerBackdrop({
  trailerYoutubeId,
  backdropUrl,
  isPlaying,
  isMuted,
  isPrimaryHero = false,
  replaySignal = 0,
  className = '',
  onAvailabilityChange,
  onStateChange,
}: AmbientTrailerBackdropProps) {
  const instanceId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const playerMountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const playerReadyRef = useRef<boolean>(false);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdogTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pauseRestoreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [mountDelayElapsed, setMountDelayElapsed] = useState(false);
  const [hasSlot, setHasSlot] = useState(false);
  const [trailerState, setTrailerState] = useState<TrailerPlaybackState>('idle');
  const [inView, setInView] = useState(true);
  const [imgRetried, setImgRetried] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const inViewRef = useRef(inView);
  inViewRef.current = inView;
  const trailerStateRef = useRef(trailerState);
  trailerStateRef.current = trailerState;
  const onAvailabilityRef = useRef(onAvailabilityChange);
  onAvailabilityRef.current = onAvailabilityChange;
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;

  const updateTrailerState = (next: TrailerPlaybackState) => {
    setTrailerState(next);
    trailerStateRef.current = next;
    onStateChangeRef.current?.(next);
  };

  // On small mobile viewports / mobile UA, keep crisp backdrop photos without heavy embed iframes
  const isMobileScreen =
    typeof window !== 'undefined' &&
    (window.innerWidth < 768 ||
      /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent));

  const cleanYoutubeId =
    !isMobileScreen &&
    trailerYoutubeId &&
    /^[a-zA-Z0-9_-]{6,20}$/.test(trailerYoutubeId.trim())
      ? trailerYoutubeId.trim()
      : null;

  useEffect(() => {
    setImgRetried(false);
    setImgFailed(false);
  }, [backdropUrl]);

  useEffect(() => {
    setMountDelayElapsed(false);
    const nextState: TrailerPlaybackState = cleanYoutubeId ? 'loading' : 'idle';
    updateTrailerState(nextState);
    onAvailabilityRef.current?.(Boolean(cleanYoutubeId));
  }, [cleanYoutubeId]);

  // Coordinate single active trailer iframe across the entire application
  useEffect(() => {
    if (!isPlaying || !inView || !cleanYoutubeId || trailerState === 'error') {
      releaseAmbientSlot(instanceId);
      setHasSlot(false);
      return;
    }
    const acquired = claimAmbientSlot(instanceId);
    setHasSlot(acquired);

    const onSlotChange = (activeId: string | null) => {
      if (activeId === instanceId) {
        setHasSlot(true);
      } else if (!activeId) {
        if (isPlayingRef.current && inViewRef.current && cleanYoutubeId && trailerStateRef.current !== 'error') {
          setHasSlot(claimAmbientSlot(instanceId));
        } else {
          setHasSlot(false);
        }
      } else {
        setHasSlot(false);
      }
    };
    ambientListeners.add(onSlotChange);
    return () => {
      ambientListeners.delete(onSlotChange);
      releaseAmbientSlot(instanceId);
    };
  }, [instanceId, isPlaying, inView, cleanYoutubeId, trailerState]);

  useEffect(() => {
    if (!cleanYoutubeId || !isPlaying || mountDelayElapsed || !hasSlot) return;
    const timer = setTimeout(() => setMountDelayElapsed(true), isPrimaryHero ? 260 : 320);
    return () => clearTimeout(timer);
  }, [cleanYoutubeId, isPlaying, mountDelayElapsed, isPrimaryHero, hasSlot]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInView(entry.isIntersecting);
      },
      { threshold: 0.15 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Mount YouTube IFrame Player API onto a fresh empty <div> ref (never over a pre-existing iframe)
  useSafeLayoutEffect(() => {
    const mountRoot = playerMountRef.current;
    if (!cleanYoutubeId || !mountDelayElapsed || trailerState === 'error' || !mountRoot || !hasSlot) {
      if (!hasSlot && playerRef.current) {
        const prevPlayer = playerRef.current;
        const wasReady = playerReadyRef.current;
        playerRef.current = null;
        playerReadyRef.current = false;
        if (wasReady) {
          try {
            prevPlayer.mute();
            prevPlayer.pauseVideo();
          } catch {
            // Non-fatal guard
          }
        }
        try {
          prevPlayer.destroy();
        } catch {
          // Non-fatal teardown guard
        }
        if (mountRoot) mountRoot.innerHTML = '';
        if (trailerStateRef.current === 'playing') {
          updateTrailerState('paused');
        }
      }
      return;
    }

    let cancelled = false;

    const clearTimers = () => {
      if (settleTimerRef.current) {
        clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      if (watchdogTimerRef.current) {
        clearTimeout(watchdogTimerRef.current);
        watchdogTimerRef.current = null;
      }
      if (pauseTimerRef.current) {
        clearTimeout(pauseTimerRef.current);
        pauseTimerRef.current = null;
      }
      if (pauseRestoreTimerRef.current) {
        clearTimeout(pauseRestoreTimerRef.current);
        pauseRestoreTimerRef.current = null;
      }
    };

    const cleanupPlayer = () => {
      clearTimers();
      const p = playerRef.current;
      const wasReady = playerReadyRef.current;
      playerRef.current = null;
      playerReadyRef.current = false;
      if (p) {
        if (wasReady) {
          try {
            p.mute();
            p.pauseVideo();
          } catch {
            // Non-fatal teardown guard
          }
        }
        try {
          p.destroy();
        } catch {
          // Non-fatal teardown guard
        }
      }
      if (mountRoot) {
        mountRoot.innerHTML = '';
      }
    };

    const failOut = () => {
      if (cancelled) return;
      cleanupPlayer();
      updateTrailerState('error');
      onAvailabilityRef.current?.(false);
    };

    // 4-second readiness watchdog for blocked/unavailable trailers
    watchdogTimerRef.current = setTimeout(() => {
      if (trailerStateRef.current !== 'playing' && trailerStateRef.current !== 'ended' && !cancelled) {
        failOut();
      }
    }, 4000);

    void loadYouTubeIframeApi(3200).then((YT) => {
      if (cancelled || !YT?.Player || !playerMountRef.current) {
        if (!cancelled && !YT?.Player) failOut();
        return;
      }

      const freshContainer = document.createElement('div');
      freshContainer.className = 'w-full h-full pointer-events-none';
      playerMountRef.current.innerHTML = '';
      playerMountRef.current.appendChild(freshContainer);

      const clientOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      const clientHref = typeof window !== 'undefined' ? window.location.href : '';

      const player = new YT.Player(freshContainer, {
        host: YOUTUBE_NOCOOKIE_HOST,
        videoId: cleanYoutubeId,
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1,
          mute: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          ...(clientOrigin ? { origin: clientOrigin, widget_referrer: clientHref } : {}),
        },
        events: {
          onReady: (evt) => {
            if (cancelled) return;
            playerReadyRef.current = true;
            try {
              const iframeEl = evt.target.getIframe?.();
              if (iframeEl) {
                iframeEl.removeAttribute('loading');
                iframeEl.setAttribute('data-testid', 'ambient-trailer-iframe');
                iframeEl.setAttribute('title', 'VelCine Cinema Trailer');
                iframeEl.className = 'w-full h-full pointer-events-none border-0';
              }
              if (isMutedRef.current) evt.target.mute();
              else evt.target.unMute();
              if (isPlayingRef.current && inViewRef.current) {
                evt.target.playVideo();
              }
            } catch {
              failOut();
            }
          },
          onStateChange: (evt) => {
            if (cancelled) return;
            if (evt.data === YT_ENDED) {
              clearTimers();
              updateTrailerState('ended');
              return;
            }
            if (evt.data === YT_PLAYING && isPlayingRef.current && inViewRef.current) {
              if (watchdogTimerRef.current) {
                clearTimeout(watchdogTimerRef.current);
                watchdogTimerRef.current = null;
              }
              if (pauseRestoreTimerRef.current) {
                clearTimeout(pauseRestoreTimerRef.current);
                pauseRestoreTimerRef.current = null;
              }
              if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
              settleTimerRef.current = setTimeout(() => {
                if (!cancelled && isPlayingRef.current && inViewRef.current) {
                  updateTrailerState('playing');
                  onAvailabilityRef.current?.(true);
                }
              }, 200);
              return;
            }
            if (evt.data === YT_PAUSED) {
              if (settleTimerRef.current) {
                clearTimeout(settleTimerRef.current);
                settleTimerRef.current = null;
              }
              if (!isPlayingRef.current || !inViewRef.current) {
                updateTrailerState('paused');
              } else {
                // External pause >1s cleanly restores crisp backdrop photo
                if (pauseRestoreTimerRef.current) clearTimeout(pauseRestoreTimerRef.current);
                pauseRestoreTimerRef.current = setTimeout(() => {
                  if (!cancelled && trailerStateRef.current !== 'ended') {
                    updateTrailerState('paused');
                  }
                }, 1050);
              }
            }
          },
          onError: () => {
            failOut();
          },
        },
      });

      playerRef.current = player;
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', cleanupPlayer);
    }

    return () => {
      cancelled = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', cleanupPlayer);
      }
      cleanupPlayer();
    };
  }, [cleanYoutubeId, mountDelayElapsed, hasSlot]);

  // Synchronize Play / Pause safely after onReady without ever revealing YouTube center pause chrome
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !playerReadyRef.current || trailerStateRef.current === 'error') return;

    if (pauseTimerRef.current) {
      clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }

    if (isPlaying && inView) {
      try {
        player.playVideo();
      } catch {
        // Non-fatal
      }
    } else {
      if (settleTimerRef.current) {
        clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      if (trailerStateRef.current === 'playing' || trailerStateRef.current === 'loading') {
        updateTrailerState('paused');
      }
      pauseTimerRef.current = setTimeout(() => {
        if (!playerReadyRef.current) return;
        try {
          player.pauseVideo();
        } catch {
          // Non-fatal
        }
      }, 250);
    }
  }, [isPlaying, inView]);

  // Synchronize Mute / Unmute safely behind playerReadyRef.current
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !playerReadyRef.current || trailerStateRef.current === 'error') return;
    try {
      if (isMuted) player.mute();
      else player.unMute();
    } catch {
      // Non-fatal
    }
  }, [isMuted]);

  // Trigger Replay cleanly when requested by parent control pill
  useEffect(() => {
    if (!replaySignal) return;
    const player = playerRef.current;
    if (!player || !playerReadyRef.current) return;
    try {
      updateTrailerState('loading');
      player.seekTo(0, true);
      player.playVideo();
    } catch {
      // Non-fatal
    }
  }, [replaySignal]);

  const embedUnavailable = !cleanYoutubeId || trailerState === 'error';
  const showVideoLayer = Boolean(
    cleanYoutubeId &&
      mountDelayElapsed &&
      trailerState === 'playing' &&
      isPlaying &&
      inView &&
      !embedUnavailable
  );

  return (
    <div
      ref={containerRef}
      data-testid="ambient-trailer-backdrop"
      data-trailer-active={showVideoLayer ? 'true' : 'false'}
      data-trailer-available={embedUnavailable ? 'false' : 'true'}
      data-trailer-state={trailerState}
      className={`absolute inset-0 overflow-hidden bg-[var(--bg-canvas,#08090C)] ${className}`}
    >
      {/* Preview Backdrop Image: opacity-100 when idle/loading/paused/ended/error, completely faded out (opacity-0) while playing */}
      {backdropUrl && !imgFailed ? (
        <img
          src={imgRetried ? `${backdropUrl}${backdropUrl.includes('?') ? '&' : '?'}r=1` : backdropUrl}
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          onError={() => {
            if (!imgRetried) setImgRetried(true);
            else setImgFailed(true);
          }}
          className={`absolute inset-0 w-full h-full object-cover scale-105 transition-opacity duration-700 ${
            showVideoLayer ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        />
      ) : (
        <div
          className={`absolute inset-0 scale-105 transition-opacity duration-700 ${
            showVideoLayer ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
          style={{
            background: 'radial-gradient(ellipse at 40% 30%, #1A1325 0%, #08090C 100%)',
          }}
        />
      )}

      {/* Custom VelCine Cinema Frame: overflow-hidden + gentle scale-[1.18] crops YouTube chrome & watermark */}
      {cleanYoutubeId && mountDelayElapsed && !embedUnavailable && (
        <div
          data-testid="ambient-trailer-video-layer"
          className={`absolute inset-0 overflow-hidden pointer-events-none transition-opacity duration-700 ${
            showVideoLayer ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <div
            ref={playerMountRef}
            className="w-full h-full scale-[1.18] pointer-events-none"
          />
        </div>
      )}

      {/* Subtle Edge-Only Legibility Vignettes (never dims or ghost-overlays center video) */}
      <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[var(--bg-canvas,#08090C)] via-[var(--bg-canvas,#08090C)]/55 to-transparent pointer-events-none" />
      <div className="absolute inset-y-0 left-0 w-full lg:w-2/3 bg-gradient-to-r from-[var(--bg-canvas,#08090C)]/85 via-[var(--bg-canvas,#08090C)]/35 to-transparent pointer-events-none" />
    </div>
  );
}
