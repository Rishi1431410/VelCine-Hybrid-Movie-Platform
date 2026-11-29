export interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  mute: () => void;
  unMute: () => void;
  destroy: () => void;
  getIframe?: () => HTMLIFrameElement;
}

export interface YTGlobalNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string;
      host?: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onError?: (event: { data: number; target: YTPlayerInstance }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

let ytApiPromise: Promise<YTGlobalNamespace | null> | null = null;

/**
 * Shared singleton loader for the official YouTube IFrame Player API.
 * Safe in SSR / jsdom test environments and chains cleanly onto existing scripts.
 */
export function loadYouTubeIframeApi(timeoutMs = 5000): Promise<YTGlobalNamespace | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  const isVitest = typeof import.meta !== 'undefined' && Boolean((import.meta as any)?.env?.VITEST);
  if (isVitest) {
    return Promise.resolve(null);
  }

  const w = window as unknown as { YT?: YTGlobalNamespace; onYouTubeIframeAPIReady?: () => void };
  if (w.YT?.Player) {
    return Promise.resolve(w.YT);
  }

  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTGlobalNamespace | null>((resolve) => {
    let settled = false;
    const finish = (yt: YTGlobalNamespace | null) => {
      if (settled) return;
      settled = true;
      resolve(yt);
    };

    const timer = window.setTimeout(() => {
      finish(w.YT?.Player ? w.YT : null);
    }, timeoutMs);

    const prevCallback = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      try {
        prevCallback?.();
      } catch {
        // Ignore chained handler errors
      }
      window.clearTimeout(timer);
      finish(w.YT?.Player ? w.YT : null);
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src*="youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => {
        window.clearTimeout(timer);
        finish(null);
      };
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}
