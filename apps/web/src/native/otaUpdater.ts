import {
  discoverCloudBridgeOrigin,
  getApiBaseUrl,
  getServerOrigin,
  isNativeApp,
  isStandaloneMode,
} from '../config/runtimeConfig';

export const CLIENT_NATIVE_VERSION = '0.1.0';

export interface OtaUpdateInfo {
  version: string;
  channel: 'stable' | 'beta';
  url: string;
  sha256?: string;
  sizeBytes?: number;
  releaseNotes?: string;
  mandatory?: boolean;
  rolloutMode?: 'silent' | 'prompt' | 'mandatory';
  minNativeVersion?: string;
}

export type OtaUpdateReadyCallback = (
  info: OtaUpdateInfo,
  applyNow: () => Promise<void>
) => void;

export type NativeUpdateAvailableCallback = (
  minNativeVersion: string,
  downloadApkUrl: string
) => void;

export type MandatoryUpdateCallback = (
  info: OtaUpdateInfo,
  applyNow: () => Promise<void>
) => void;

export function compareSemver(v1: string, v2: string): number {
  const parse = (v: string) =>
    v
      .replace(/^[^\d]*/, '')
      .split(/[-+]/)[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);

  const [maj1 = 0, min1 = 0, pat1 = 0] = parse(v1);
  const [maj2 = 0, min2 = 0, pat2 = 0] = parse(v2);

  if (maj1 !== maj2) return maj1 - maj2;
  if (min1 !== min2) return min1 - min2;
  return pat1 - pat2;
}

class OtaUpdaterManager {
  private currentVersion = '1.0.0';
  private channel: 'stable' | 'beta' = 'stable';
  private updatePendingBundle: any = null;
  private isChecking = false;
  private isDownloading = false;
  private onReadyCallback: OtaUpdateReadyCallback | null = null;
  private onNativeUpdateCallback: NativeUpdateAvailableCallback | null = null;
  private onMandatoryUpdateCallback: MandatoryUpdateCallback | null = null;

  constructor() {
    try {
      const savedChannel = localStorage.getItem('velcine_ota_channel');
      if (savedChannel === 'beta' || savedChannel === 'stable') {
        this.channel = savedChannel;
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }

  /**
   * Initializes OTA updater lifecycle, notifies app ready, and dispatches device heartbeat.
   */
  public async init(
    onReady?: OtaUpdateReadyCallback,
    onNativeUpdate?: NativeUpdateAvailableCallback,
    onMandatory?: MandatoryUpdateCallback
  ): Promise<void> {
    if (onReady) this.onReadyCallback = onReady;
    if (onNativeUpdate) this.onNativeUpdateCallback = onNativeUpdate;
    if (onMandatory) this.onMandatoryUpdateCallback = onMandatory;

    // Send anonymous device telemetry when connected to a Website/Bridge (quietly skip in standalone zero-server mode)
    if (!isStandaloneMode() || Boolean(getServerOrigin())) {
      this.sendDeviceHeartbeat();
    }

    if (!isNativeApp()) {
      return;
    }

    try {
      const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
      // Crucial: notify that app booted successfully to prevent 10s auto-rollback
      await CapacitorUpdater.notifyAppReady();

      const current = await CapacitorUpdater.current();
      if (current?.bundle?.version) {
        this.currentVersion = current.bundle.version;
      }
    } catch (err) {
      console.warn('[OTA] Failed to notify app ready or read bundle:', err);
    }

    // Attempt future Cloud Discovery auto-connect if VITE_CLOUD_DISCOVERY_URL is configured
    const disc = await discoverCloudBridgeOrigin();
    if (disc.connected) {
      this.sendDeviceHeartbeat();
    }

    // Check on startup (only pings if connected server or static OTA manifest exists)
    void this.checkForUpdates();

    // Check when returning to foreground
    try {
      const { App } = await import('@capacitor/app');
      App.addListener('appStateChange', (state) => {
        if (state.isActive) {
          void this.checkForUpdates();
        }
      });
    } catch {
      // Ignore
    }
  }

  public getChannel(): 'stable' | 'beta' {
    return this.channel;
  }

  public setChannel(newChannel: 'stable' | 'beta'): void {
    this.channel = newChannel;
    try {
      localStorage.setItem('velcine_ota_channel', newChannel);
    } catch {
      // Ignore
    }
    void this.checkForUpdates();
  }

  public getCurrentVersion(): string {
    return this.currentVersion;
  }

  public getNativeVersion(): string {
    return CLIENT_NATIVE_VERSION;
  }

  public isNativeUpdateRequired(minVersion?: string): boolean {
    if (!minVersion) return false;
    return compareSemver(CLIENT_NATIVE_VERSION, minVersion) < 0;
  }

  /**
   * Sends anonymous device heartbeat to backend platform store for fleet telemetry.
   */
  public sendDeviceHeartbeat(): void {
    try {
      let deviceId = '';
      try {
        deviceId = localStorage.getItem('velcine_device_id') || '';
        if (!deviceId) {
          deviceId = 'dev_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now().toString(36);
          localStorage.setItem('velcine_device_id', deviceId);
        }
      } catch {
        deviceId = 'dev_ephemeral';
      }

      const endpoint = getApiBaseUrl('/api/analytics/device-heartbeat');
      void fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId,
          platform: isNativeApp() ? 'android' : 'web',
          nativeVersion: CLIENT_NATIVE_VERSION,
          otaBundleVersion: this.currentVersion,
          channel: this.channel,
          osVersion: typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown',
        }),
      }).catch(() => {});
    } catch {
      // Ignore network errors
    }
  }

  /**
   * Queries primary backend OTA service, with fallback to static remote manifest URL if configured.
   */
  public async fetchManifest(): Promise<any | null> {
    const serverOrigin = getServerOrigin();
    const staticManifestUrl = (import.meta as any).env?.VITE_OTA_MANIFEST_URL;

    // Quietly skip when APK runs standalone without any website/bridge URL or static manifest
    if (isNativeApp() && !serverOrigin && !staticManifestUrl) {
      return null;
    }

    const candidates = [
      getApiBaseUrl(`/api/ota/manifest?channel=${this.channel}&currentVersion=${encodeURIComponent(this.currentVersion)}`),
      getApiBaseUrl(`/api/ota/check?channel=${this.channel}&currentVersion=${encodeURIComponent(this.currentVersion)}`),
    ];

    for (const url of candidates) {
      try {
        const res = await fetch(url, {
          headers: { Accept: 'application/json' },
        });
        if (res.ok) {
          return await res.json();
        }
      } catch {
        // Silent in standalone offline-first APK runtime
      }
    }

    // Remote static manifest fallback
    if (staticManifestUrl) {
      try {
        const res = await fetch(staticManifestUrl, {
          headers: { Accept: 'application/json' },
        });
        if (res.ok) {
          return await res.json();
        }
      } catch (err) {
        console.warn('[OTA] Static remote manifest query failed:', err);
      }
    }

    return null;
  }

  /**
   * Checks for updates, verifies minNativeVersion, and applies appropriate rollout behavior.
   */
  public async checkForUpdates(): Promise<OtaUpdateInfo | null> {
    if (!isNativeApp() || this.isChecking || this.isDownloading) {
      return null;
    }

    this.isChecking = true;
    try {
      const data = await this.fetchManifest();
      if (!data) return null;

      // 1. Check if native APK update is required first
      if (data.minNativeVersion && this.isNativeUpdateRequired(data.minNativeVersion)) {
        const apkUrl = getApiBaseUrl('/api/ota/apk/latest');
        if (this.onNativeUpdateCallback) {
          this.onNativeUpdateCallback(data.minNativeVersion, apkUrl);
        }
      }

      // 2. Check if web OTA bundle update is available
      if (data.updateAvailable && data.url && data.version) {
        const rolloutMode = data.mandatory
          ? 'mandatory'
          : data.rolloutMode || (data.channel === 'beta' ? 'prompt' : 'prompt');

        const updateInfo: OtaUpdateInfo = {
          version: data.version,
          channel: data.channel || this.channel,
          url: data.url,
          sha256: data.sha256,
          sizeBytes: data.sizeBytes,
          releaseNotes: data.releaseNotes,
          mandatory: Boolean(data.mandatory),
          rolloutMode,
          minNativeVersion: data.minNativeVersion,
        };

        // Download bundle and execute rollout strategy
        void this.handleRollout(updateInfo);
        return updateInfo;
      }

      return null;
    } catch (err) {
      console.warn('[OTA] Check failed:', err);
      return null;
    } finally {
      this.isChecking = false;
    }
  }

  /**
   * Executes download and applies silent, prompt, or mandatory rollout.
   */
  private async handleRollout(info: OtaUpdateInfo): Promise<void> {
    if (this.isDownloading) return;
    this.isDownloading = true;

    try {
      const { CapacitorUpdater } = await import('@capgo/capacitor-updater');

      const bundle = await CapacitorUpdater.download({
        url: info.url,
        version: info.version,
        checksum: info.sha256,
      });

      this.updatePendingBundle = bundle;

      const applyNow = async () => {
        if (!this.updatePendingBundle) return;
        await CapacitorUpdater.set(this.updatePendingBundle);
        await CapacitorUpdater.reload();
      };

      if (info.rolloutMode === 'silent') {
        // Silent rollout: stage for next cold start without interrupting user session
        await CapacitorUpdater.next(this.updatePendingBundle);
        console.log(`[OTA] Silent update v${info.version} staged for next restart.`);
      } else if (info.rolloutMode === 'mandatory') {
        // Mandatory rollout: trigger modal or reload immediately
        if (this.onMandatoryUpdateCallback) {
          this.onMandatoryUpdateCallback(info, applyNow);
        } else {
          await applyNow();
        }
      } else {
        // Prompt rollout: notify UI to display banner/toast with action button
        if (this.onReadyCallback) {
          this.onReadyCallback(info, applyNow);
        }
      }
    } catch (err) {
      console.error('[OTA] Bundle download / rollout failed:', err);
    } finally {
      this.isDownloading = false;
    }
  }
}

export const otaUpdater = new OtaUpdaterManager();
