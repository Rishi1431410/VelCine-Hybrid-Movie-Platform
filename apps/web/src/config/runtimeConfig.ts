import { Capacitor } from '@capacitor/core';

const STORAGE_KEY_SERVER_ORIGIN = 'velcine_server_origin';
const STORAGE_KEY_STANDALONE_MODE = 'velcine_standalone_mode';

function readEnv(key: string): string {
  try {
    return String(((import.meta as any).env?.[key] as string | undefined) || '').trim();
  } catch {
    return '';
  }
}

/** Returns true if running inside a native mobile/TV runtime (Android / iOS). */
export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/** Returns optional build-time default bridge origin (`VITE_DEFAULT_BRIDGE_URL` or `VITE_API_ORIGIN`). */
export function getBuildBridgeOrigin(): string {
  const origin = readEnv('VITE_DEFAULT_BRIDGE_URL') || readEnv('VITE_API_ORIGIN');
  return origin ? origin.replace(/\/+$/, '') : '';
}

/**
 * Gets the configured backend origin for the application.
 * On web without saved bridge: returns empty string (relative /api/... paths work).
 * On native Android/TV: returns saved user origin or build-time default bridge URL (or '' for Standalone Mode).
 */
export function getServerOrigin(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_SERVER_ORIGIN);
    if (saved && saved.trim()) {
      return saved.trim().replace(/\/+$/, '');
    }
  } catch {
    // localStorage may be restricted or unavailable
  }

  if (!isNativeApp()) {
    return '';
  }

  const buildOrigin = getBuildBridgeOrigin();
  if (buildOrigin) {
    return buildOrigin;
  }

  return '';
}

/**
 * Returns true if operating in zero-server Standalone Mode (either explicitly toggled, offline,
 * built with VITE_STANDALONE_DEFAULT=true, or running inside a standalone APK with no bridge URL set).
 */
export function isStandaloneMode(): boolean {
  if (typeof navigator !== 'undefined' && typeof (navigator as any).onLine === 'boolean' && !(navigator as any).onLine) {
    return true;
  }
  try {
    const explicitFlag = localStorage.getItem(STORAGE_KEY_STANDALONE_MODE);
    if (explicitFlag === 'true') return true;
    if (explicitFlag === 'false') {
      return isNativeApp() ? !getServerOrigin() : false;
    }
    const savedOrigin = localStorage.getItem(STORAGE_KEY_SERVER_ORIGIN);
    if (savedOrigin && savedOrigin.trim()) {
      return false;
    }
  } catch {
    // Ignore storage read errors
  }

  if (readEnv('VITE_STANDALONE_DEFAULT') === 'true') {
    return true;
  }

  if (isNativeApp()) {
    return !getServerOrigin();
  }

  return false;
}

/** Toggles or sets standalone offline-first mode. */
export function setStandaloneMode(enabled: boolean): void {
  try {
    if (enabled) {
      localStorage.setItem(STORAGE_KEY_STANDALONE_MODE, 'true');
    } else {
      localStorage.setItem(STORAGE_KEY_STANDALONE_MODE, 'false');
    }
  } catch {
    // Ignore
  }
}

/** Saves a new backend server origin (from Connect Website card, TV Settings, or QR pairing) & switches out of Standalone Mode. */
export function setServerOrigin(origin: string): void {
  const clean = origin.trim().replace(/\/+$/, '');
  try {
    if (clean) {
      localStorage.setItem(STORAGE_KEY_SERVER_ORIGIN, clean);
      localStorage.setItem(STORAGE_KEY_STANDALONE_MODE, 'false');
    } else {
      localStorage.removeItem(STORAGE_KEY_SERVER_ORIGIN);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getCustomBridgeOrigin(): string {
  try {
    return localStorage.getItem(STORAGE_KEY_SERVER_ORIGIN) || '';
  } catch {
    return '';
  }
}

export function setCustomBridgeOrigin(origin: string): void {
  setServerOrigin(origin);
}

/**
 * Pings /api/health with a 3.5s timeout and returns real round-trip latency.
 */
export async function testServerConnection(targetUrl?: string): Promise<{
  ok: boolean;
  latencyMs: number;
  status?: number;
  error?: string;
  data?: any;
}> {
  const base = (targetUrl !== undefined ? targetUrl.trim().replace(/\/+$/, '') : getServerOrigin()) || '';
  const healthUrl = base ? `${base}/api/health` : '/api/health';

  const start = performance.now();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(healthUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    const latencyMs = Math.round(performance.now() - start);

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      return { ok: true, latencyMs, status: res.status, data };
    }
    return {
      ok: false,
      latencyMs,
      status: res.status,
      error: `Server responded with HTTP ${res.status}`,
    };
  } catch (err: any) {
    clearTimeout(timeoutId);
    const latencyMs = Math.round(performance.now() - start);
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      latencyMs,
      error: isTimeout ? 'Connection timed out (3.5s)' : err?.message || 'Unreachable server',
    };
  }
}

/**
 * Future Website Auto-Discovery: if VITE_CLOUD_DISCOVERY_URL is baked in (e.g. a static JSON endpoint on GitHub/CDN),
 * probes it once on startup and automatically pairs the APK with the deployed website once live.
 */
export async function discoverCloudBridgeOrigin(): Promise<{ connected: boolean; origin?: string; otaManifestUrl?: string }> {
  const discoveryUrl = readEnv('VITE_CLOUD_DISCOVERY_URL');
  if (!discoveryUrl || getCustomBridgeOrigin()) {
    return { connected: Boolean(getCustomBridgeOrigin()), origin: getCustomBridgeOrigin() || undefined };
  }

  try {
    const res = await fetch(discoveryUrl, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return { connected: false };
    const cfg = await res.json().catch(() => null);
    const candidateOrigin = typeof cfg?.apiOrigin === 'string' ? cfg.apiOrigin.trim().replace(/\/+$/, '') : '';
    if (!candidateOrigin) return { connected: false };
    const health = await testServerConnection(candidateOrigin);
    if (health.ok) {
      setServerOrigin(candidateOrigin);
      return {
        connected: true,
        origin: candidateOrigin,
        otaManifestUrl: typeof cfg?.otaManifestUrl === 'string' ? cfg.otaManifestUrl : undefined,
      };
    }
  } catch {
    // Non-fatal in standalone/offline mode
  }
  return { connected: false };
}

export function resetServerOrigin(): void {
  try {
    localStorage.removeItem(STORAGE_KEY_SERVER_ORIGIN);
    localStorage.removeItem(STORAGE_KEY_STANDALONE_MODE);
  } catch {
    // Ignore
  }
}

/** Resolves full API URL: on web returns relative path; on native prefixes saved/build origin if set. */
export function getApiBaseUrl(path = ''): string {
  const origin = getServerOrigin();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (!origin) {
    return path;
  }
  return `${origin}${normalizedPath}`;
}

/** Resolves full WebSocket URL (ws:// or wss://) for Watch Party. */
export function getWsBaseUrl(path = ''): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  if (!isNativeApp()) {
    if (typeof window !== 'undefined') {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${window.location.host}${normalizedPath}`;
    }
    return `ws://127.0.0.1:8080${normalizedPath}`;
  }

  const origin = getServerOrigin();
  if (origin) {
    try {
      const url = new URL(origin);
      const wsProto = url.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${url.host}${normalizedPath}`;
    } catch {
      // Fallback
    }
  }

  return `ws://127.0.0.1:8080${normalizedPath}`;
}
