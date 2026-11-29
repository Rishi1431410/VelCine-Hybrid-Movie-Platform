import {
  AvailabilityStatus,
  IPlaybackProvider,
  PlaybackRequest,
  PlaybackResponse,
  ProviderMetadata,
} from '../types';

export class MovieBoxRustAdapter implements IPlaybackProvider {
  public metadata: ProviderMetadata;

  constructor(overrides?: Partial<ProviderMetadata>) {
    this.metadata = {
      id: 'moviebox-rust',
      name: 'MovieBox-TUI Native Rust Engine',
      priority: 2,
      enabled: true,
      isDefault: false,
      supportedMediaTypes: ['movie', 'tv', 'anime'],
      supportedIdTypes: ['moviebox', 'imdb', 'tmdb'],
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
      config: {
        apiBaseUrl: '/api/catalog/resolve-play',
      },
      ...overrides,
    };
  }

  async resolvePlayback(request: PlaybackRequest): Promise<PlaybackResponse | null> {
    if (!this.metadata.enabled) return null;

    const endpoint = this.metadata.config.apiBaseUrl || '/api/catalog/resolve-play';
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: request.canonicalItem.title,
          year: request.canonicalItem.releaseYear,
          season: request.season ?? 1,
          episode: request.episode ?? 1,
          preferredDub: request.preferredDub,
          imdbId: request.canonicalItem.externalIds.imdb,
          mediaType: request.canonicalItem.mediaType,
        }),
      });

      if (!resp.ok) return null;
      const data = await resp.json();
      if (!data?.streamUrl) return null;

      const format = data.streamUrl.includes('.mpd')
        ? 'dash'
        : data.streamUrl.includes('.mp4')
          ? 'mp4'
          : 'hls';

      return {
        providerId: this.metadata.id,
        providerName: this.metadata.name,
        playbackMethod: format === 'dash' ? 'dash' : format === 'mp4' ? 'direct' : 'hls',
        url: data.streamUrl,
        format,
        headersProxied: true, // Rust :8787 HTTP 206 proxy strips problematic upstream headers (e.g. DASH Referer)
        audioTracks: (data.availableDubs || []).map((d: any, idx: number) => ({
          id: d.id || `dub_${idx}`,
          language: d.language || 'en',
          label: d.label || d.language || 'Original',
          isDefault: idx === 0,
        })),
        subtitles: (data.subtitles || []).map((s: any, idx: number) => ({
          id: `sub_${idx}`,
          language: s.language || 'en',
          label: s.label || s.language || 'English',
          url: s.url,
          format: s.format === 'srt' ? 'srt' : 'vtt',
        })),
        qualities: (data.availableQualities || []).map((q: any) => ({
          quality: q.quality || '1080p',
          resolution: q.resolution || '1080p',
          url: q.url || data.streamUrl,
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
    try {
      const resp = await fetch('/api/engine/health');
      const latencyMs = Date.now() - start;
      return {
        status: resp.ok ? 'online' : 'degraded',
        latencyMs,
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
