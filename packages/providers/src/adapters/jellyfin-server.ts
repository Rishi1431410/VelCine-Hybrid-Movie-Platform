import {
  AvailabilityStatus,
  IPlaybackProvider,
  PlaybackRequest,
  PlaybackResponse,
  ProviderMetadata,
} from '../types';

/**
 * Optional Self-Hosted Jellyfin REST JSON Adapter (Zero C# / GPLv2 code bundled)
 */
export class JellyfinServerAdapter implements IPlaybackProvider {
  public metadata: ProviderMetadata;

  constructor(overrides?: Partial<ProviderMetadata>) {
    this.metadata = {
      id: 'jellyfin-server',
      name: 'Personal Jellyfin Server',
      priority: 5,
      enabled: false, // Disabled until user configures server URL + API Key in Settings/Admin
      isDefault: false,
      supportedMediaTypes: ['movie', 'tv', 'anime'],
      supportedIdTypes: ['jellyfin', 'imdb', 'tmdb'],
      playbackMethod: 'hls',
      authMethod: 'api_key',
      availabilityStatus: 'offline',
      capabilities: {
        supports4k: true,
        supportsMultiAudio: true,
        supportsWatchPartySync: true,
        supportsDownloads: true,
        supportsProgressPostMessage: false,
        supportsThemeColor: false,
      },
      config: {
        apiBaseUrl: '',
        apiKey: '',
      },
      ...overrides,
    };
  }

  async resolvePlayback(request: PlaybackRequest): Promise<PlaybackResponse | null> {
    if (!this.metadata.enabled) return null;
    const serverUrl = (this.metadata.config.apiBaseUrl || '').replace(/\/+$/, '');
    const apiKey = this.metadata.config.apiKey || '';
    const itemId = request.canonicalItem.externalIds.jellyfin;
    if (!serverUrl || !apiKey || !itemId) return null;

    const hlsUrl = `${serverUrl}/Videos/${encodeURIComponent(itemId)}/master.m3u8?api_key=${encodeURIComponent(apiKey)}`;

    return {
      providerId: this.metadata.id,
      providerName: this.metadata.name,
      playbackMethod: 'hls',
      url: hlsUrl,
      format: 'hls',
      headersProxied: false,
      audioTracks: [{ id: 'jf_default', language: 'en', label: 'Jellyfin Original', isDefault: true }],
      subtitles: [],
      qualities: [
        {
          quality: 'Original Direct',
          resolution: '2160p',
          url: hlsUrl,
          format: 'hls',
        },
      ],
      capabilities: this.metadata.capabilities,
    };
  }

  async healthCheck(): Promise<{ status: AvailabilityStatus; latencyMs: number; error?: string }> {
    const serverUrl = (this.metadata.config.apiBaseUrl || '').replace(/\/+$/, '');
    const apiKey = this.metadata.config.apiKey || '';
    if (!serverUrl || !apiKey) {
      return { status: 'offline', latencyMs: 0, error: 'Jellyfin URL or API Key not configured' };
    }

    const start = Date.now();
    try {
      const resp = await fetch(`${serverUrl}/System/Info`, {
        headers: { 'X-Emby-Token': apiKey },
      });
      return {
        status: resp.ok ? 'online' : 'degraded',
        latencyMs: Date.now() - start,
      };
    } catch (err: unknown) {
      return {
        status: 'offline',
        latencyMs: Date.now() - start,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
