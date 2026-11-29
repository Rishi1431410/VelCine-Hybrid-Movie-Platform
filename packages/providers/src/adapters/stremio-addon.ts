import {
  AvailabilityStatus,
  IPlaybackProvider,
  PlaybackRequest,
  PlaybackResponse,
  ProviderMetadata,
} from '../types';

/**
 * Clean HTTP JSON client inspired by Stremio/stremio-addon-sdk
 * Zero GPLv2 stremio-web / WASM dependency.
 */
export class StremioHttpAddonAdapter implements IPlaybackProvider {
  public metadata: ProviderMetadata;
  private manifestCache: { url: string; resources: string[]; expiresAt: number } | null = null;

  constructor(overrides?: Partial<ProviderMetadata>) {
    this.metadata = {
      id: 'stremio-addon',
      name: 'Stremio HTTP Addon Protocol',
      priority: 3,
      enabled: true,
      isDefault: false,
      supportedMediaTypes: ['movie', 'tv'],
      supportedIdTypes: ['imdb'],
      playbackMethod: 'hls',
      authMethod: 'none',
      availabilityStatus: 'online',
      capabilities: {
        supports4k: true,
        supportsMultiAudio: false,
        supportsWatchPartySync: true,
        supportsDownloads: true,
        supportsProgressPostMessage: false,
        supportsThemeColor: false,
      },
      config: {
        manifestUrl: 'https://v3-cinemeta.strem.io/manifest.json',
      },
      ...overrides,
    };
  }

  private getAddonBaseUrl(): string {
    const manifestUrl = this.metadata.config.manifestUrl || '';
    return manifestUrl.replace(/\/manifest\.json$/i, '').replace(/\/+$/, '');
  }

  private parseManifestResources(manifest: any): string[] {
    const raw = Array.isArray(manifest?.resources) ? manifest.resources : [];
    const names = new Set<string>();
    for (const entry of raw) {
      if (typeof entry === 'string') {
        names.add(entry.toLowerCase());
      } else if (entry && typeof entry.name === 'string') {
        names.add(entry.name.toLowerCase());
      }
    }
    return Array.from(names);
  }

  async fetchManifest(): Promise<any | null> {
    const manifestUrl = this.metadata.config.manifestUrl;
    if (!manifestUrl) return null;
    try {
      const resp = await fetch(manifestUrl);
      if (!resp.ok) return null;
      const json = await resp.json();
      this.manifestCache = {
        url: manifestUrl,
        resources: this.parseManifestResources(json),
        expiresAt: Date.now() + 10 * 60 * 1000,
      };
      return json;
    } catch {
      return null;
    }
  }

  private async getDeclaredResources(): Promise<string[]> {
    const manifestUrl = this.metadata.config.manifestUrl || '';
    if (!manifestUrl) return [];
    if (
      this.manifestCache &&
      this.manifestCache.url === manifestUrl &&
      this.manifestCache.expiresAt > Date.now()
    ) {
      return this.manifestCache.resources;
    }
    const manifest = await this.fetchManifest();
    return manifest ? this.parseManifestResources(manifest) : [];
  }

  async isStreamCapable(): Promise<boolean> {
    const resources = await this.getDeclaredResources();
    return resources.includes('stream');
  }

  async resolvePlayback(request: PlaybackRequest): Promise<PlaybackResponse | null> {
    if (!this.metadata.enabled) return null;
    const imdbId = request.canonicalItem.externalIds.imdb;
    const baseUrl = this.getAddonBaseUrl();
    if (!imdbId || !baseUrl) return null;

    // Inspect manifest.json resources BEFORE requesting /stream/ or /subtitles/ (stops metadata-only 404 spam)
    const resources = await this.getDeclaredResources();
    const supportsStream = resources.includes('stream');
    if (!supportsStream) {
      return null;
    }
    const supportsSubtitles = resources.includes('subtitles');

    const stremioType = request.canonicalItem.mediaType === 'movie' ? 'movie' : 'series';
    const resourceId =
      stremioType === 'movie'
        ? imdbId
        : `${imdbId}:${request.season ?? 1}:${request.episode ?? 1}`;

    try {
      const [streamResp, subResp] = await Promise.all([
        fetch(`${baseUrl}/stream/${stremioType}/${encodeURIComponent(resourceId)}.json`),
        supportsSubtitles
          ? fetch(`${baseUrl}/subtitles/${stremioType}/${encodeURIComponent(resourceId)}.json`).catch(() => null)
          : Promise.resolve(null),
      ]);

      if (!streamResp.ok) return null;
      const streamData = await streamResp.json();
      const rawStreams: any[] = streamData?.streams || [];
      const playable = rawStreams.filter((s) => typeof s.url === 'string' && s.url.startsWith('http'));
      if (playable.length === 0) return null;

      const primaryUrl = playable[0].url as string;
      const format = primaryUrl.includes('.mpd')
        ? 'dash'
        : primaryUrl.includes('.mp4')
          ? 'mp4'
          : 'hls';

      let subtitles: PlaybackResponse['subtitles'] = [];
      if (subResp && subResp.ok) {
        const subJson = await subResp.json();
        subtitles = (subJson?.subtitles || []).map((sub: any, i: number) => ({
          id: sub.id || `stremio_sub_${i}`,
          language: sub.lang || 'en',
          label: sub.lang || 'English',
          url: sub.url,
          format: String(sub.url || '').endsWith('.srt') ? 'srt' : 'vtt',
        }));
      }

      return {
        providerId: this.metadata.id,
        providerName: this.metadata.name,
        playbackMethod: format === 'dash' ? 'dash' : format === 'mp4' ? 'direct' : 'hls',
        url: primaryUrl,
        format,
        headersProxied: false,
        audioTracks: [{ id: 'default', language: 'en', label: 'Addon Default Audio', isDefault: true }],
        subtitles,
        qualities: playable.map((s: any, idx: number) => ({
          quality: s.name || s.title || `Stream ${idx + 1}`,
          resolution: String(s.title || '').includes('2160') || String(s.title || '').includes('4K') ? '2160p' : '1080p',
          url: s.url,
          format,
        })),
        capabilities: this.metadata.capabilities,
      };
    } catch {
      return null;
    }
  }

  async healthCheck(): Promise<{ status: AvailabilityStatus; latencyMs: number; error?: string }> {
    const start = Date.now();
    const manifest = await this.fetchManifest();
    const latencyMs = Date.now() - start;
    return {
      status: manifest ? 'online' : 'offline',
      latencyMs,
      error: manifest ? undefined : 'Failed to fetch Stremio manifest.json',
    };
  }
}
