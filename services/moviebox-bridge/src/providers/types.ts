export type MediaStreamType = 'hls' | 'dash' | 'mp4';

export interface StreamResolution {
  quality: '4K' | '1080p' | '720p' | '480p';
  url: string;
  type: MediaStreamType;
  bitrate_kbps?: number;
  fps?: number;
}

export interface AudioTrack {
  id: string;
  language: string;
  label: string;
  is_default: boolean;
}

export interface SubtitleTrack {
  id: string;
  language: string;
  label: string;
  format: 'vtt' | 'srt' | 'ass';
  url: string;
  is_default?: boolean;
}

export interface StreamBundle {
  media_id: string;
  title: string;
  provider: string;
  streams: StreamResolution[];
  audio_tracks: AudioTrack[];
  subtitles: SubtitleTrack[];
}

export interface ProviderSearchResult {
  id: string;
  provider: string;
  title: string;
  media_type: 'movie' | 'series';
  release_year: number;
  poster_url: string | null;
  overview: string | null;
  rating: number;
}

export interface ProviderMediaDetails extends ProviderSearchResult {
  genres: string[];
  runtime_mins: number;
  backdrop_url: string | null;
  seasons_count?: number;
  episodes_count?: number;
}

export interface IMediaProvider {
  readonly name: string;
  readonly priority: number;
  search(query: string, mediaType?: 'movie' | 'series'): Promise<ProviderSearchResult[]>;
  getDetails(id: string): Promise<ProviderMediaDetails | null>;
  getStreams(id: string, season?: number, episode?: number): Promise<StreamBundle | null>;
}
