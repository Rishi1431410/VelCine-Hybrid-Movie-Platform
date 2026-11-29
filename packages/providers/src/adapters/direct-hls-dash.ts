import {
  AvailabilityStatus,
  IPlaybackProvider,
  PlaybackRequest,
  PlaybackResponse,
  ProviderMetadata,
} from '../types';

export class DirectHlsDashAdapter implements IPlaybackProvider {
  public metadata: ProviderMetadata;

  constructor(overrides?: Partial<ProviderMetadata>) {
    this.metadata = {
      id: 'direct-hls-dash',
      name: 'Direct HLS / DASH Adaptive Stream',
      priority: 4,
      enabled: true,
      isDefault: false,
      supportedMediaTypes: ['movie', 'tv', 'anime'],
      supportedIdTypes: ['tmdb', 'imdb', 'moviebox'],
      playbackMethod: 'hls',
      authMethod: 'none',
      availabilityStatus: 'online',
      capabilities: {
        supports4k: true,
        supportsMultiAudio: true,
        supportsWatchPartySync: true,
        supportsDownloads: true,
        supportsProgressPostMessage: false,
        supportsThemeColor: false,
      },
      config: {},
      ...overrides,
    };
  }

  async resolvePlayback(request: PlaybackRequest): Promise<PlaybackResponse | null> {
    if (!this.metadata.enabled) return null;
    const url = request.directStreamUrl;
    if (!url || !url.startsWith('http')) return null;

    const format = url.includes('.mpd') ? 'dash' : url.includes('.mp4') ? 'mp4' : 'hls';
    const playbackMethod = format === 'dash' ? 'dash' : format === 'mp4' ? 'direct' : 'hls';

    return {
      providerId: this.metadata.id,
      providerName: this.metadata.name,
      playbackMethod,
      url,
      format,
      headersProxied: false,
      audioTracks: [{ id: 'orig', language: 'en', label: 'Original Audio', isDefault: true }],
      subtitles: [],
      qualities: [
        {
          quality: request.canonicalItem.maxQuality || '1080p',
          resolution: request.canonicalItem.maxQuality === '4K UHD' ? '2160p' : '1080p',
          url,
          format,
        },
      ],
      capabilities: this.metadata.capabilities,
    };
  }

  async healthCheck(): Promise<{ status: AvailabilityStatus; latencyMs: number }> {
    return { status: 'online', latencyMs: 1 };
  }
}
