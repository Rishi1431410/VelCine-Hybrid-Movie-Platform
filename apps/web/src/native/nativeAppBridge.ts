import { isNativeApp, setServerOrigin } from '../config/runtimeConfig';

export interface DeepLinkParsedRoute {
  path: string;
  params: Record<string, string>;
}

/**
 * Parses incoming deep links (velcine:// or https://velcine.app/...) into SPA routes.
 */
export function parseDeepLinkUrl(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl);

    // Custom scheme: velcine://party/ABC123 -> /party/ABC123
    if (url.protocol === 'velcine:') {
      const host = url.host || '';
      const pathname = url.pathname || '';
      const fullPath = `/${host}${pathname}`.replace(/\/+/g, '/');
      return fullPath || '/';
    }

    // Universal web link: https://velcine.app/movie/157336 -> /movie/157336
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return `${url.pathname}${url.search}${url.hash}`;
    }

    return null;
  } catch {
    // Attempt scheme-less path parsing
    if (rawUrl.startsWith('velcine://')) {
      const stripped = rawUrl.slice(10).replace(/^\/*/, '/');
      return stripped || '/';
    }
    return null;
  }
}

/**
 * Parses a QR pairing payload or connection code string into a server origin URL.
 */
export function parseServerPairingString(payload: string): { valid: boolean; origin?: string; error?: string } {
  const clean = payload.trim();
  if (!clean) {
    return { valid: false, error: 'Empty pairing string' };
  }

  // 1. JSON QR code format: { "velcine": true, "origin": "https://..." }
  if (clean.startsWith('{') && clean.endsWith('}')) {
    try {
      const parsed = JSON.parse(clean);
      if (parsed.origin && typeof parsed.origin === 'string') {
        const url = new URL(parsed.origin);
        return { valid: true, origin: url.origin };
      }
    } catch {
      // Not JSON
    }
  }

  // 2. Raw URL format (e.g. from cloudflared tunnel, tailscale, LAN IP)
  try {
    const url = new URL(clean.startsWith('http') ? clean : `https://${clean}`);
    return { valid: true, origin: url.origin };
  } catch {
    return { valid: false, error: 'Invalid URL format in pairing string' };
  }
}

class NativeAppBridgeManager {
  private lastBackPressTime = 0;
  private backButtonListeners: Array<() => boolean> = []; // returns true if handled

  /**
   * Registers a back-button handler (e.g. for closing open modals or Sync drawer).
   * Return true from callback to mark the event as handled.
   */
  public registerBackHandler(handler: () => boolean): () => void {
    this.backButtonListeners.unshift(handler);
    return () => {
      const idx = this.backButtonListeners.indexOf(handler);
      if (idx !== -1) {
        this.backButtonListeners.splice(idx, 1);
      }
    };
  }

  /**
   * Initializes native bridge listeners: hardware back button, deep links, status bar.
   */
  public async init(onNavigate: (path: string) => void, showToast?: (msg: string) => void): Promise<void> {
    if (!isNativeApp()) {
      return;
    }

    try {
      const { App } = await import('@capacitor/app');

      // 1. Hardware Back Button Handling
      App.addListener('backButton', async () => {
        // A. Check custom registered handlers (modals, drawers, search)
        for (const handler of this.backButtonListeners) {
          try {
            if (handler()) {
              return;
            }
          } catch {
            // Ignore handler error
          }
        }

        // B. Check fullscreen
        if (document.fullscreenElement) {
          try {
            await document.exitFullscreen();
            return;
          } catch {}
        }

        // C. Check SPA current path
        const currentPath = window.location.pathname;
        if (currentPath !== '/' && currentPath !== '') {
          window.history.back();
          return;
        }

        // D. On root Home page: double back press to exit app
        const now = Date.now();
        if (now - this.lastBackPressTime < 2000) {
          await App.exitApp();
        } else {
          this.lastBackPressTime = now;
          if (showToast) {
            showToast('Press back again to exit VelCine');
          }
        }
      });

      // 2. Universal & Custom Deep Link Handling
      App.addListener('appUrlOpen', (data) => {
        const targetPath = parseDeepLinkUrl(data.url);
        if (targetPath) {
          console.log('[NativeBridge] Deep link routed to:', targetPath);
          window.history.pushState(null, '', targetPath);
          window.dispatchEvent(new PopStateEvent('popstate'));
          onNavigate(targetPath);
        }
      });
    } catch (err) {
      console.warn('[NativeBridge] Failed to register native listeners:', err);
    }
  }

  /**
   * Connects to a server via QR or URL and saves to runtime configuration.
   */
  public pairServer(pairingString: string): { success: boolean; origin?: string; error?: string } {
    const res = parseServerPairingString(pairingString);
    if (res.valid && res.origin) {
      setServerOrigin(res.origin);
      return { success: true, origin: res.origin };
    }
    return { success: false, error: res.error || 'Invalid pairing code' };
  }
}

export const nativeAppBridge = new NativeAppBridgeManager();
