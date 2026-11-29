import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export interface OtaRelease {
  version: string;
  channel: 'stable' | 'beta';
  bundleFilename: string;
  sha256: string;
  sizeBytes: number;
  releaseNotes: string;
  mandatory: boolean;
  rolloutMode?: 'silent' | 'prompt' | 'mandatory';
  minNativeVersion?: string;
  publishedAt: string;
}

export interface OtaManifestResponse {
  updateAvailable: boolean;
  version?: string;
  channel?: 'stable' | 'beta';
  url?: string;
  sha256?: string;
  sizeBytes?: number;
  releaseNotes?: string;
  mandatory?: boolean;
  rolloutMode?: 'silent' | 'prompt' | 'mandatory';
  minNativeVersion?: string;
  publishedAt?: string;
  currentServerVersion?: string;
}

/**
 * Compares two semantic version strings (e.g. "1.1.0" vs "1.0.0").
 * Returns > 0 if v1 > v2, < 0 if v1 < v2, and 0 if equal.
 */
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

export class OtaService {
  private cacheDir: string;
  private bundlesDir: string;
  private manifestFile: string;
  private rolloutMode: 'silent' | 'prompt' | 'mandatory' = 'prompt';
  private minNativeVersion: string = '0.1.0';
  private releases: {
    stable: OtaRelease[];
    beta: OtaRelease[];
  };

  constructor(baseDir?: string) {
    const root = baseDir || process.cwd();
    this.cacheDir = path.resolve(root, '.cache');
    this.bundlesDir = path.resolve(root, 'dist-ota');
    this.manifestFile = path.resolve(this.cacheDir, 'ota-releases.json');

    this.ensureDirs();
    this.releases = this.loadReleases();
  }

  private ensureDirs(): void {
    try {
      if (!fs.existsSync(this.cacheDir)) {
        fs.mkdirSync(this.cacheDir, { recursive: true });
      }
      if (!fs.existsSync(this.bundlesDir)) {
        fs.mkdirSync(this.bundlesDir, { recursive: true });
      }
    } catch {
      // Ignore directory creation errors
    }
  }

  private loadReleases(): { stable: OtaRelease[]; beta: OtaRelease[] } {
    try {
      if (fs.existsSync(this.manifestFile)) {
        const raw = fs.readFileSync(this.manifestFile, 'utf8');
        const parsed = JSON.parse(raw);
        return {
          stable: Array.isArray(parsed.stable) ? parsed.stable : [],
          beta: Array.isArray(parsed.beta) ? parsed.beta : [],
        };
      }
    } catch {
      // Fallback
    }

    // Default initial seed
    return {
      stable: [
        {
          version: '1.0.0',
          channel: 'stable',
          bundleFilename: 'velcine-web-1.0.0.zip',
          sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
          sizeBytes: 1048576,
          releaseNotes: 'Initial production cinema release with offline sync & Watch Party',
          mandatory: false,
          publishedAt: '2026-11-26T00:00:00.000Z',
        },
      ],
      beta: [
        {
          version: '1.0.1-beta.1',
          channel: 'beta',
          bundleFilename: 'velcine-web-1.0.1-beta.1.zip',
          sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
          sizeBytes: 1048576,
          releaseNotes: 'Experimental native picture-in-picture & faster audio switching',
          mandatory: false,
          publishedAt: '2026-11-26T01:00:00.000Z',
        },
      ],
    };
  }

  private saveReleases(): void {
    try {
      this.ensureDirs();
      fs.writeFileSync(this.manifestFile, JSON.stringify(this.releases, null, 2), 'utf8');
    } catch {
      // Ignore write errors
    }
  }

  /**
   * Evaluates update availability for a client device.
   */
  public getManifest(channel: 'stable' | 'beta', currentVersion?: string, host = ''): OtaManifestResponse {
    const list = this.releases[channel] || this.releases.stable;
    if (list.length === 0) {
      return { updateAvailable: false };
    }

    // Latest published release in this channel
    const latest = list[list.length - 1];
    const effectiveRolloutMode = latest.mandatory ? 'mandatory' : (latest.rolloutMode || this.rolloutMode);
    const effectiveMinNative = latest.minNativeVersion || this.minNativeVersion;

    if (!currentVersion) {
      return {
        updateAvailable: true,
        version: latest.version,
        channel: latest.channel,
        url: `${host}/api/ota/bundles/${latest.bundleFilename}`,
        sha256: latest.sha256,
        sizeBytes: latest.sizeBytes,
        releaseNotes: latest.releaseNotes,
        mandatory: latest.mandatory || effectiveRolloutMode === 'mandatory',
        rolloutMode: effectiveRolloutMode,
        minNativeVersion: effectiveMinNative,
        publishedAt: latest.publishedAt,
        currentServerVersion: latest.version,
      };
    }

    const isNewer = compareSemver(latest.version, currentVersion) > 0;

    return {
      updateAvailable: isNewer,
      version: latest.version,
      channel: latest.channel,
      url: isNewer ? `${host}/api/ota/bundles/${latest.bundleFilename}` : undefined,
      sha256: isNewer ? latest.sha256 : undefined,
      sizeBytes: isNewer ? latest.sizeBytes : undefined,
      releaseNotes: latest.releaseNotes,
      mandatory: latest.mandatory || effectiveRolloutMode === 'mandatory',
      rolloutMode: effectiveRolloutMode,
      minNativeVersion: effectiveMinNative,
      publishedAt: latest.publishedAt,
      currentServerVersion: latest.version,
    };
  }

  /**
   * Publishes or updates a release bundle on the specified channel.
   */
  public publishRelease(release: Omit<OtaRelease, 'publishedAt'> & { publishedAt?: string }): OtaRelease {
    const full: OtaRelease = {
      ...release,
      publishedAt: release.publishedAt || new Date().toISOString(),
    };

    const targetChannel = full.channel === 'beta' ? 'beta' : 'stable';
    this.releases[targetChannel].push(full);
    this.saveReleases();
    return full;
  }

  /**
   * Rolls back the active version in a channel to the preceding release.
   */
  public rollbackChannel(channel: 'stable' | 'beta'): { rolledBackTo?: OtaRelease; success: boolean } {
    const list = this.releases[channel];
    if (list.length <= 1) {
      return { success: false };
    }

    list.pop(); // Remove current latest
    const rolledBackTo = list[list.length - 1];
    this.saveReleases();
    return { success: true, rolledBackTo };
  }

  /**
   * Returns all channels and their release history (for Admin UI).
   */
  public getAdminOverview(): {
    stableLatest?: OtaRelease;
    betaLatest?: OtaRelease;
    history: { stable: OtaRelease[]; beta: OtaRelease[] };
    rolloutMode: 'silent' | 'prompt' | 'mandatory';
    minNativeVersion: string;
  } {
    return {
      stableLatest: this.releases.stable[this.releases.stable.length - 1],
      betaLatest: this.releases.beta[this.releases.beta.length - 1],
      history: { ...this.releases },
      rolloutMode: this.rolloutMode,
      minNativeVersion: this.minNativeVersion,
    };
  }

  public setRolloutSettings(settings: {
    rolloutMode?: 'silent' | 'prompt' | 'mandatory';
    minNativeVersion?: string;
  }): { rolloutMode: 'silent' | 'prompt' | 'mandatory'; minNativeVersion: string } {
    if (settings.rolloutMode) {
      this.rolloutMode = settings.rolloutMode;
    }
    if (settings.minNativeVersion) {
      this.minNativeVersion = settings.minNativeVersion;
    }
    return {
      rolloutMode: this.rolloutMode,
      minNativeVersion: this.minNativeVersion,
    };
  }

  /**
   * Safely resolves bundle file path while strictly guarding against path traversal attacks.
   */
  public getBundleFilePath(filename: string): { safePath?: string; valid: boolean; error?: string } {
    // 1. Strict filename character sanitization (letters, numbers, dot, dash, underscore only)
    if (!/^[a-zA-Z0-9_.-]+$/.test(filename)) {
      return { valid: false, error: 'Invalid characters in bundle filename' };
    }

    // 2. Reject path separators and parent directory references
    if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      return { valid: false, error: 'Path traversal is prohibited' };
    }

    // 3. Must be a .zip archive
    if (!filename.toLowerCase().endsWith('.zip')) {
      return { valid: false, error: 'Only .zip bundles are permitted' };
    }

    const resolved = path.resolve(this.bundlesDir, filename);

    // 4. Ensure resolved path is strictly inside bundles directory
    if (!resolved.startsWith(this.bundlesDir)) {
      return { valid: false, error: 'Resolved path is outside bundles directory' };
    }

    return { safePath: resolved, valid: true };
  }

  /**
   * Computes SHA-256 for a given local file.
   */
  public static computeFileSha256(filePath: string): string {
    const content = fs.readFileSync(filePath);
    return crypto.createHash('sha256').update(content).digest('hex');
  }
}
