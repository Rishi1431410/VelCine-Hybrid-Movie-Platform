import { z } from 'zod';

export type CanonicalMediaType = 'movie' | 'tv' | 'anime';
export type MediaSubtype = 'movie' | 'tv' | 'anime' | 'donghua';
export type ExternalIdSource =
  | 'tmdb_movie'
  | 'tmdb_tv'
  | 'tmdb'
  | 'imdb'
  | 'anilist'
  | 'mal'
  | 'kitsu'
  | 'tvmaze'
  | 'iptv_channel'
  | 'moviebox'
  | 'jellyfin';
export type PlaybackMethod = 'iframe' | 'hls' | 'dash' | 'direct';

export interface OfficialWatchLink {
  provider: string;
  url: string;
  type?: 'stream' | 'rent' | 'buy' | 'free' | 'info' | 'official';
  region?: string;
  logoUrl?: string | null;
}
export type ProviderAuthMethod = 'none' | 'api_key' | 'token' | 'febbox_cookie';
export type AvailabilityStatus = 'online' | 'degraded' | 'offline';

export interface ProviderCapabilities {
  supports4k: boolean;
  supportsMultiAudio: boolean;
  supportsWatchPartySync: boolean;
  supportsDownloads: boolean;
  supportsProgressPostMessage: boolean;
  supportsThemeColor: boolean;
}

export interface ProviderTemplateConfig {
  originUrl?: string;
  movieTemplate?: string;
  tvTemplate?: string;
  animeTemplate?: string;
  manifestUrl?: string;
  apiBaseUrl?: string;
  apiKey?: string;
}

export interface ProviderMetadata {
  id: string;
  name: string;
  priority: number;
  enabled: boolean;
  isDefault: boolean;
  supportedMediaTypes: CanonicalMediaType[];
  supportedIdTypes: ExternalIdSource[];
  playbackMethod: PlaybackMethod;
  authMethod: ProviderAuthMethod;
  availabilityStatus: AvailabilityStatus;
  capabilities: ProviderCapabilities;
  config: ProviderTemplateConfig;
}

export interface ProviderHealthRecord {
  providerId: string;
  availabilityStatus: AvailabilityStatus;
  avgLatencyMs: number;
  lastCheckedAt: string;
  failureCount: number;
  lastError?: string | null;
}

export interface CanonicalMediaItem {
  id: string; // Internal UUID
  mediaType: CanonicalMediaType;
  title: string;
  originalTitle?: string;
  releaseYear: number;
  posterUrl: string | null;
  backdropUrl: string | null;
  overview: string;
  genres: string[];
  ratingAvg: number;
  maxQuality: string;
  canonicalKey: string;
  externalIds: Partial<Record<ExternalIdSource, string>>;
  runtimeMins?: number;
  matchScore?: number;
  seasonsCount?: number;
  originCountry?: string;
  originalLanguage?: string;
  mediaSubtype?: MediaSubtype;
  dominantColor?: string | null;
  trailerYoutubeId?: string | null;
  officialWatchLinks?: OfficialWatchLink[];
  nextEpisodeAirDate?: string;
}

export interface NormalizedAudioTrack {
  id: string;
  language: string;
  label: string;
  isDefault: boolean;
  streamUrl?: string;
}

export interface NormalizedSubtitleTrack {
  id: string;
  language: string;
  label: string;
  url: string;
  format: 'vtt' | 'srt' | 'ass';
}

export interface NormalizedQualityOption {
  quality: string;
  resolution: string;
  url: string;
  format: 'hls' | 'dash' | 'mp4' | 'iframe';
}

export interface PlaybackRequest {
  canonicalItem: CanonicalMediaItem;
  season?: number;
  episode?: number;
  startSec?: number;
  preferredDub?: string;
  quality?: string;
  colorHex?: string;
  suggestionUi?: boolean;
  reset?: boolean;
  directStreamUrl?: string;
}

export interface PlaybackResponse {
  providerId: string;
  providerName: string;
  playbackMethod: PlaybackMethod;
  url: string;
  format: 'iframe' | 'hls' | 'dash' | 'mp4';
  headersProxied: boolean;
  audioTracks: NormalizedAudioTrack[];
  subtitles: NormalizedSubtitleTrack[];
  qualities: NormalizedQualityOption[];
  capabilities: ProviderCapabilities;
}

export interface IPlaybackProvider {
  metadata: ProviderMetadata;
  resolvePlayback(request: PlaybackRequest): Promise<PlaybackResponse | null>;
  healthCheck(): Promise<{ status: AvailabilityStatus; latencyMs: number; error?: string }>;
}

// Strict Zod schemas for Cinema Embed bidirectional postMessage validation
export const CineLitePlaybackProgressSchema = z.object({
  type: z.literal('CINELITE_PLAYBACK_PROGRESS'),
  currentTime: z.number().finite().min(0).max(86400),
  duration: z.number().finite().min(0).max(86400),
  completed: z.boolean().optional(),
  season: z.number().int().min(0).max(1000).optional(),
  episode: z.number().int().min(0).max(10000).optional(),
});

export const CineLiteExitPlayerSchema = z.object({
  type: z.literal('CINELITE_EXIT_PLAYER'),
});

export type CineLiteInboundEvent =
  | z.infer<typeof CineLitePlaybackProgressSchema>
  | z.infer<typeof CineLiteExitPlayerSchema>;
