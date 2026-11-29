import { describe, it, expect, beforeEach, vi } from 'vitest';
import { VELCINE_THEMES, ThemeId } from '../src/context/ThemeContext';
import {
  STORAGE_KEY_GUIDE_COMPLETED,
  replayWelcomeTour,
} from '../src/components/onboarding/WelcomeGuideTour';
import {
  isStandaloneMode,
  setStandaloneMode,
  getServerOrigin,
  setServerOrigin,
  getCustomBridgeOrigin,
  setCustomBridgeOrigin,
  testServerConnection,
} from '../src/config/runtimeConfig';

// Mock localStorage for Node test runner
class LocalStorageMock {
  private store: Record<string, string> = {};
  getItem(key: string) {
    return this.store[key] ?? null;
  }
  setItem(key: string, value: string) {
    this.store[key] = String(value);
  }
  removeItem(key: string) {
    delete this.store[key];
  }
  clear() {
    this.store = {};
  }
}

if (!globalThis.localStorage) {
  globalThis.localStorage = new LocalStorageMock() as any;
}

if (!globalThis.window) {
  (globalThis as any).window = {
    dispatchEvent: () => true,
    location: { origin: 'http://localhost:5173', pathname: '/' },
  };
}

if (!globalThis.CustomEvent) {
  (globalThis as any).CustomEvent = class CustomEvent {
    type: string;
    constructor(type: string) {
      this.type = type;
    }
  };
}

describe('Theme System (5 Curated Cinema Themes)', () => {
  it('provides all 5 defined cinema themes with distinct colors and valid properties', () => {
    expect(VELCINE_THEMES).toHaveLength(5);
    const themeIds = VELCINE_THEMES.map((t) => t.id);
    expect(themeIds).toEqual([
      'velcine-default',
      'rivo-noir',
      'cyber-neon',
      'horizon-light',
      'forest-lounge',
    ]);

    for (const theme of VELCINE_THEMES) {
      expect(theme.name).toBeTruthy();
      expect(theme.tagline).toBeTruthy();
      expect(theme.colors.bg).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(theme.colors.surface).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(theme.colors.accent).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(theme.colors.text).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });

  it('correctly distinguishes dark vs light themes', () => {
    const horizonLight = VELCINE_THEMES.find((t) => t.id === 'horizon-light');
    expect(horizonLight?.isDark).toBe(false);

    const defaultTheme = VELCINE_THEMES.find((t) => t.id === 'velcine-default');
    expect(defaultTheme?.isDark).toBe(true);
  });
});

describe('Onboarding Guide Tour', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('uses the standardized localStorage key for completion persistence', () => {
    expect(STORAGE_KEY_GUIDE_COMPLETED).toBe('velcine_guide_completed_v1');
  });

  it('replayWelcomeTour clears completion key and dispatches velcine:start-tour event', () => {
    localStorage.setItem(STORAGE_KEY_GUIDE_COMPLETED, 'true');
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');

    replayWelcomeTour();

    expect(localStorage.getItem(STORAGE_KEY_GUIDE_COMPLETED)).toBeNull();
    expect(dispatchSpy).toHaveBeenCalled();
    const event = dispatchSpy.mock.calls[0][0];
    expect(event.type).toBe('velcine:start-tour');

    dispatchSpy.mockRestore();
  });
});

describe('Standalone Mode & Bridge Connection Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('manages standalone mode flag cleanly in localStorage', () => {
    expect(isStandaloneMode()).toBe(false);

    setStandaloneMode(true);
    expect(isStandaloneMode()).toBe(true);

    setStandaloneMode(false);
    expect(isStandaloneMode()).toBe(false);
  });

  it('saves and retrieves custom bridge origins', () => {
    expect(getCustomBridgeOrigin()).toBe('');

    setCustomBridgeOrigin('https://cinema.my-server.lan:8080/');
    expect(getCustomBridgeOrigin()).toBe('https://cinema.my-server.lan:8080');

    setServerOrigin('');
    expect(getCustomBridgeOrigin()).toBe('');
  });

  it('testServerConnection measures round-trip latency on successful health response', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'ok', uptimeSeconds: 120 }),
    } as any);

    const result = await testServerConnection('http://127.0.0.1:8080');
    expect(result.ok).toBe(true);
    expect(result.status).toBe(200);
    expect(typeof result.latencyMs).toBe('number');
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    expect(result.data?.status).toBe('ok');
  });

  it('testServerConnection handles unreachable/network failure gracefully without throwing', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('Failed to fetch'));

    const result = await testServerConnection('http://invalid-unreachable-host:9999');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('Failed to fetch');
    expect(typeof result.latencyMs).toBe('number');
  });
});
