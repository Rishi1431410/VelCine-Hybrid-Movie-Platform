import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { parseDeepLinkUrl, parseServerPairingString } from '../src/native/nativeAppBridge';
import {
  getServerOrigin,
  getApiBaseUrl,
  getWsBaseUrl,
  setServerOrigin,
  resetServerOrigin,
} from '../src/config/runtimeConfig';
import { otaUpdater, compareSemver, CLIENT_NATIVE_VERSION } from '../src/native/otaUpdater';
import { hapticLight, hapticMedium, hapticHeavy, hapticSuccess, hapticWarning, hapticError, hapticSelection } from '../src/native/haptics';
import { setDeviceBrightness, getDeviceBrightness, enableKeepAwake, disableKeepAwake } from '../src/native/mediaExperience';
import { shareContent } from '../src/native/nativeActions';

describe('VelCine Native Bridge & Runtime Configuration Suite', () => {
  const memoryStorage = new Map<string, string>();

  beforeEach(() => {
    memoryStorage.clear();
    // Polyfill localStorage in Node test runner
    if (typeof globalThis.localStorage === 'undefined') {
      (globalThis as any).localStorage = {
        getItem: (k: string) => memoryStorage.get(k) || null,
        setItem: (k: string, v: string) => memoryStorage.set(k, String(v)),
        removeItem: (k: string) => memoryStorage.delete(k),
        clear: () => memoryStorage.clear(),
      };
    }
    resetServerOrigin();
  });

  afterEach(() => {
    resetServerOrigin();
  });

  describe('Deep Link URL Parsing', () => {
    it('parses custom scheme velcine:// URLs into relative SPA paths', () => {
      expect(parseDeepLinkUrl('velcine://movie/157336-interstellar')).toBe('/movie/157336-interstellar');
      expect(parseDeepLinkUrl('velcine://party/ROOM123')).toBe('/party/ROOM123');
      expect(parseDeepLinkUrl('velcine://live')).toBe('/live');
      expect(parseDeepLinkUrl('velcine://watch/tv/1399/1/1')).toBe('/watch/tv/1399/1/1');
    });

    it('parses universal https://velcine.app URLs into relative SPA paths', () => {
      expect(parseDeepLinkUrl('https://velcine.app/movie/157336')).toBe('/movie/157336');
      expect(parseDeepLinkUrl('https://velcine.app/tv/94605?season=1&episode=2')).toBe('/tv/94605?season=1&episode=2');
      expect(parseDeepLinkUrl('https://velcine.app/party/WXYZ')).toBe('/party/WXYZ');
    });

    it('handles malformed or unsupported protocols gracefully', () => {
      expect(parseDeepLinkUrl('invalid-string')).toBeNull();
      expect(parseDeepLinkUrl('ftp://example.com/file')).toBeNull();
    });
  });

  describe('Server Pairing String & QR Code Parsing', () => {
    it('parses JSON QR code payloads correctly', () => {
      const jsonPayload = JSON.stringify({
        velcine: true,
        origin: 'http://192.168.1.100:8080',
        deviceName: 'Home Studio Server',
      });
      const parsed = parseServerPairingString(jsonPayload);
      expect(parsed.valid).toBe(true);
      expect(parsed.origin).toBe('http://192.168.1.100:8080');
    });

    it('parses raw Cloudflare Tunnel or IP URLs correctly', () => {
      const urlPayload = 'https://velcine-test.trycloudflare.com';
      const parsed = parseServerPairingString(urlPayload);
      expect(parsed.valid).toBe(true);
      expect(parsed.origin).toBe('https://velcine-test.trycloudflare.com');
    });

    it('rejects empty or invalid inputs', () => {
      expect(parseServerPairingString('').valid).toBe(false);
      expect(parseServerPairingString('   ').valid).toBe(false);
    });
  });

  describe('Runtime Configuration & Origin Resolution', () => {
    it('resolves relative URLs on standard web browser environment', () => {
      expect(getServerOrigin()).toBe('');
      expect(getApiBaseUrl('/api/health')).toBe('/api/health');
      expect(getWsBaseUrl('/ws/party/ABC')).toContain('/ws/party/ABC');
    });

    it('allows explicitly setting server origin', () => {
      setServerOrigin('http://10.0.2.2:8080');
      const saved = localStorage.getItem('velcine_server_origin');
      expect(saved).toBe('http://10.0.2.2:8080');
    });
  });

  describe('OTA Updater & Semver Comparison Suite', () => {
    it('compares semantic versions accurately', () => {
      expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
      expect(compareSemver('1.1.0', '1.0.0')).toBeGreaterThan(0);
      expect(compareSemver('1.0.0', '1.1.0')).toBeLessThan(0);
      expect(compareSemver('0.2.0', '0.1.0')).toBeGreaterThan(0);
      expect(compareSemver('v1.0.1', '1.0.0')).toBeGreaterThan(0);
      expect(compareSemver('1.0.0-beta.1', '1.0.0')).toBe(0);
    });

    it('manages OTA channels and detects native binary upgrade requirement', () => {
      expect(otaUpdater.getNativeVersion()).toBe(CLIENT_NATIVE_VERSION);
      expect(otaUpdater.isNativeUpdateRequired('0.0.9')).toBe(false);
      expect(otaUpdater.isNativeUpdateRequired('0.1.0')).toBe(false);
      expect(otaUpdater.isNativeUpdateRequired('0.2.0')).toBe(true);

      otaUpdater.setChannel('beta');
      expect(otaUpdater.getChannel()).toBe('beta');
      expect(localStorage.getItem('velcine_ota_channel')).toBe('beta');

      otaUpdater.setChannel('stable');
      expect(otaUpdater.getChannel()).toBe('stable');
    });
  });

  describe('Hardware & Native Cinema Superpowers Fallback Suite', () => {
    it('executes haptic calls safely in web environment without errors', async () => {
      await expect(hapticLight()).resolves.not.toThrow();
      await expect(hapticMedium()).resolves.not.toThrow();
      await expect(hapticHeavy()).resolves.not.toThrow();
      await expect(hapticSuccess()).resolves.not.toThrow();
      await expect(hapticWarning()).resolves.not.toThrow();
      await expect(hapticError()).resolves.not.toThrow();
      await expect(hapticSelection()).resolves.not.toThrow();
    });

    it('manages brightness values with clamping and returns valid float', async () => {
      const cur = await getDeviceBrightness();
      expect(typeof cur).toBe('number');
      expect(cur).toBeGreaterThanOrEqual(0);
      expect(cur).toBeLessThanOrEqual(1);

      await expect(setDeviceBrightness(0.85)).resolves.not.toThrow();
      await expect(setDeviceBrightness(-0.5)).resolves.not.toThrow(); // clamped to min
      await expect(setDeviceBrightness(2.5)).resolves.not.toThrow();  // clamped to max
    });

    it('enables and disables KeepAwake safely on web without throwing', async () => {
      await expect(enableKeepAwake()).resolves.not.toThrow();
      await expect(disableKeepAwake()).resolves.not.toThrow();
    });

    it('handles native share fallback to clipboard/web-share gracefully', async () => {
      const result = await shareContent({
        title: 'Interstellar',
        text: 'Watch Interstellar on VelCine',
        url: 'https://velcine.app/movie/157336',
      });
      expect(result).toHaveProperty('success');
      expect(result).toHaveProperty('method');
    });
  });
});
