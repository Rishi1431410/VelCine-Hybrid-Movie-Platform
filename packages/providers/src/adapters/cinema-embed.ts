import {
  AvailabilityStatus,
  CineLiteExitPlayerSchema,
  CineLiteInboundEvent,
  CineLitePlaybackProgressSchema,
  IPlaybackProvider,
  PlaybackRequest,
  PlaybackResponse,
  ProviderMetadata,
} from '../types';

export const CINELITE_COLOR_PRESETS: Record<string, string> = {
  velvet: 'E11D48',
  amber: 'F59E0B',
  emerald: '10B981',
  cyan: '06B6D4',
  white: 'F4F1EA',
};

export interface CinemaEmbedOutboundSettings {
  type: 'CINELITE_SYNC_SETTINGS';
  settings: {
    autoplay?: boolean;
    themeColor?: string;
    subtitleSize?: 'sm' | 'md' | 'lg';
    subtitleColor?: string;
    autoSkipIntro?: boolean;
    preferredQuality?: string;
    preferredAudio?: string;
  };
}

export interface CinemaEmbedOutboundToken {
  type: 'CINELITE_SYNC_FEBBOX_TOKEN';
  token: string;
}

export class CinemaEmbedAdapter implements IPlaybackProvider {
  public metadata: ProviderMetadata;

  constructor(overrides?: Partial<ProviderMetadata>) {
    this.metadata = {
      id: 'cinema-embed',
      name: 'CineLite Instant 4K Embed',
      priority: 1,
      enabled: true,
      isDefault: true,
      supportedMediaTypes: ['movie', 'tv', 'anime'],
      supportedIdTypes: ['tmdb', 'imdb', 'anilist'],
      playbackMethod: 'iframe',
      authMethod: 'febbox_cookie',
      availabilityStatus: 'online',
      capabilities: {
        supports4k: true,
        supportsMultiAudio: true,
        supportsWatchPartySync: false, // Iframe embeds cannot expose frame-accurate WebRTC host sync
        supportsDownloads: false,
        supportsProgressPostMessage: true,
        supportsThemeColor: true,
      },
      config: {
        originUrl: 'https://embed.cinelite.st',
        movieTemplate: '/movie/{tmdbId}',
        tvTemplate: '/tv/{tmdbId}/{season}/{episode}',
        animeTemplate: '/anime/{anilistId}/{episode}',
      },
      ...overrides,
    };
  }

  buildUrl(request: PlaybackRequest): string | null {
    const { canonicalItem, season = 1, episode = 1, startSec, quality, colorHex, suggestionUi, reset } = request;
    const origin = (this.metadata.config.originUrl || 'https://embed.cinelite.st').replace(/\/+$/, '');
    const ext = canonicalItem.externalIds;

    let path = '';
    if (canonicalItem.mediaType === 'anime') {
      const cleanAniId = (ext.anilist || (canonicalItem.id.startsWith('anilist_') ? canonicalItem.id.replace('anilist_', '') : '')).trim();
      if (!/^\d+$/.test(cleanAniId)) return null;
      const tvTmdb = (ext.tmdb_tv || ext.tmdb || '').trim().replace(/^tmdb_(tv_)?/, '');
      const tpl = this.metadata.config.animeTemplate || '/anime/{anilistId}/{episode}';
      path = tpl
        .replace('{anilistId}', encodeURIComponent(cleanAniId))
        .replace('{tmdbId}', encodeURIComponent(/^\d+$/.test(tvTmdb) ? tvTmdb : cleanAniId))
        .replace('{episode}', String(episode));
    } else if (canonicalItem.mediaType === 'tv') {
      const verifiedTmdb = (ext.tmdb_tv || ext.tmdb || '').trim().replace(/^tmdb_(tv_)?/, '');
      const tpl = this.metadata.config.tvTemplate || '/tv/{tmdbId}/{season}/{episode}';
      if (tpl.includes('{tmdbId}') && !/^\d+$/.test(verifiedTmdb)) {
        return null;
      }
      path = tpl
        .replace('{tmdbId}', encodeURIComponent(verifiedTmdb))
        .replace('{imdbId}', encodeURIComponent(ext.imdb || ''))
        .replace('{season}', String(season))
        .replace('{episode}', String(episode));
    } else {
      const verifiedTmdb = (ext.tmdb_movie || ext.tmdb || '').trim().replace(/^tmdb_(movie_)?/, '');
      const tpl = this.metadata.config.movieTemplate || '/movie/{tmdbId}';
      if (tpl.includes('{tmdbId}') && !/^\d+$/.test(verifiedTmdb)) {
        return null;
      }
      path = tpl
        .replace('{tmdbId}', encodeURIComponent(verifiedTmdb))
        .replace('{imdbId}', encodeURIComponent(ext.imdb || ''));
    }

    const embedUrl = origin + (path.startsWith('/') ? path : '/' + path);
    if (this.metadata.id !== 'cinema-embed') return embedUrl;

    const params = new URLSearchParams();
    const resolvedColor = colorHex
      ? CINELITE_COLOR_PRESETS[colorHex.toLowerCase()] || colorHex.replace(/^#/, '')
      : 'E11D48';
    params.set('color', resolvedColor);

    if (typeof suggestionUi === 'boolean') {
      params.set('suggestionui', suggestionUi ? 'true' : 'false');
    }
    if (typeof startSec === 'number' && startSec > 0) {
      params.set('t', String(Math.floor(startSec)));
    }
    if (reset) {
      params.set('reset', 'true');
    }
    if (quality) {
      params.set('quality', quality);
    }

    return embedUrl + (embedUrl.includes('?') ? '&' : '?') + params.toString();
  }

  async resolvePlayback(request: PlaybackRequest): Promise<PlaybackResponse | null> {
    if (!this.metadata.enabled) return null;
    if (!this.metadata.supportedMediaTypes.includes(request.canonicalItem.mediaType)) return null;

    const url = this.buildUrl(request);
    if (!url) return null;

    return {
      providerId: this.metadata.id,
      providerName: this.metadata.name,
      playbackMethod: 'iframe',
      url,
      format: 'iframe',
      headersProxied: false,
      audioTracks: [],
      subtitles: [],
      qualities: this.metadata.id !== 'cinema-embed' ? [] : [
        {
          quality: request.canonicalItem.maxQuality || '4K UHD',
          resolution: '2160p',
          url,
          format: 'iframe',
        },
      ],
      capabilities: this.metadata.capabilities,
    };
  }

  async healthCheck(): Promise<{ status: AvailabilityStatus; latencyMs: number; error?: string }> {
    const start = Date.now();
    try {
      const origin = this.metadata.config.originUrl || 'https://embed.cinelite.st';
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const resp = await fetch(origin, { method: 'HEAD', signal: controller.signal });
      clearTimeout(timeout);
      const latencyMs = Date.now() - start;
      return {
        status: resp.ok ? 'online' : 'degraded',
        latencyMs,
      };
    } catch (err: unknown) {
      return {
        status: 'degraded',
        latencyMs: Date.now() - start,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}

/**
 * Strictly validates inbound Cinema Embed postMessage events against origin, source window, and Zod bounds.
 */
export function parseCinemaEmbedMessage(
  eventOrigin: string,
  allowedOrigin: string,
  eventSource: unknown,
  expectedWindow: unknown,
  rawData: unknown
): CineLiteInboundEvent | null {
  const normalizedAllowed = allowedOrigin.replace(/\/+$/, '');
  const normalizedIncoming = eventOrigin.replace(/\/+$/, '');

  if (!normalizedAllowed || normalizedIncoming !== normalizedAllowed) {
    return null;
  }

  if (expectedWindow && eventSource !== expectedWindow) {
    return null;
  }

  if (!rawData || typeof rawData !== 'object') {
    return null;
  }

  const progressParsed = CineLitePlaybackProgressSchema.safeParse(rawData);
  if (progressParsed.success) {
    return progressParsed.data;
  }

  const exitParsed = CineLiteExitPlayerSchema.safeParse(rawData);
  if (exitParsed.success) {
    return exitParsed.data;
  }

  return null;
}

/**
 * Sends outbound settings or local-vault tokens strictly to the configured allowedOrigin (NEVER '*')
 */
export function sendCinemaEmbedPostMessage(
  targetWindow: { postMessage: (message: unknown, targetOrigin: string) => void } | null | undefined,
  allowedOrigin: string,
  payload: CinemaEmbedOutboundSettings | CinemaEmbedOutboundToken
): boolean {
  if (!targetWindow || typeof targetWindow.postMessage !== 'function') return false;
  const cleanOrigin = allowedOrigin.trim().replace(/\/+$/, '');
  if (!cleanOrigin || cleanOrigin === '*') {
    throw new Error('Security violation: Wildcard "*" targetOrigin is strictly forbidden for CinemaEmbed postMessage');
  }
  targetWindow.postMessage(payload, cleanOrigin);
  return true;
}
