// VelCine Shared Database & Sync Types

export type MediaType = 'movie' | 'series' | 'tv' | 'anime';
export type ExternalIdSource = 'tmdb' | 'imdb' | 'anilist' | 'moviebox' | 'jellyfin';
export type AIProvider = 'gemini' | 'openai' | 'groq' | 'openrouter';
export type WatchPartyStatus = 'waiting' | 'playing' | 'paused' | 'ended';
export type WatchPartyRole = 'host' | 'cohost' | 'viewer';
export type MessageType = 'chat' | 'reaction' | 'sync_ai' | 'system';
export type DownloadStatus = 'pending' | 'downloading' | 'completed' | 'failed' | 'expired';

export interface MediaExternalId {
  id: string;
  media_item_id: string;
  source: ExternalIdSource;
  external_id: string;
  created_at: string;
}

export interface CatalogItem {
  id: string;
  external_id: string;
  media_type: MediaType;
  title: string;
  original_title?: string | null;
  overview: string | null;
  genres: string[];
  release_year: number | null;
  poster_url: string | null;
  backdrop_url: string | null;
  runtime_mins: number | null;
  languages: string[];
  rating_avg: number;
  max_quality?: string | null;
  canonical_key?: string | null;
  external_ids?: Partial<Record<ExternalIdSource, string>>;
  embedding?: number[] | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface Profile {
  id: string;
  username: string | null;
  avatar_url: string | null;
  preferred_languages: string[];
  taste_embedding?: number[] | null;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface UserInteraction {
  id: string;
  user_id: string;
  catalog_item_id: string;
  rating: number | null; // 1-5
  liked: boolean;
  in_watchlist: boolean;
  watch_count: number;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface WatchProgress {
  id: string;
  user_id: string;
  catalog_item_id: string;
  season_num: number;
  episode_num: number;
  position_seconds: number;
  duration_seconds: number;
  completed: boolean;
  audio_lang: string;
  subtitle_lang: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface WatchParty {
  id: string;
  host_user_id: string;
  room_code: string;
  catalog_item_id: string;
  status: WatchPartyStatus;
  playback_position_sec: number;
  playback_rate: number;
  last_sync_at: string;
  is_private: boolean;
  max_participants: number;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface WatchPartyMember {
  id: string;
  party_id: string;
  user_id: string;
  role: WatchPartyRole;
  joined_at: string;
  is_muted: boolean;
  updated_at: string;
}

export interface WatchPartyMessage {
  id: string;
  party_id: string;
  user_id: string;
  message_type: MessageType;
  content: string;
  media_timestamp_sec?: number | null;
  created_at: string;
}

export interface SyncAISession {
  id: string;
  user_id: string;
  title: string;
  model_provider: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface SyncAIMessage {
  id: string;
  session_id: string;
  user_id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  tool_calls?: Record<string, unknown> | null;
  created_at: string;
}

export interface OfflineDownloadMeta {
  id: string;
  user_id: string;
  catalog_item_id: string;
  season_num: number;
  episode_num: number;
  local_path: string;
  quality: string;
  file_size_bytes: number;
  sha256_hash?: string | null;
  subtitles_meta?: Record<string, unknown>[] | null;
  download_status: DownloadStatus;
  downloaded_at?: string | null;
  expires_at?: string | null;
  created_at: string;
  updated_at: string;
}

export type SyncOperation = 'insert' | 'update' | 'delete';
export type SyncOutboxStatus = 'pending' | 'syncing' | 'failed' | 'dead_letter' | 'synced';

export interface SyncOutboxRecord {
  id: string;
  table_name: 'user_interactions' | 'watch_progress' | 'profiles';
  record_id: string;
  operation: SyncOperation;
  payload: Record<string, unknown>;
  client_updated_at: string;
  retry_count: number;
  status: SyncOutboxStatus;
  error_message?: string | null;
}

export interface EncryptedVaultEntry {
  provider: AIProvider;
  iv: string;
  ciphertext: string;
  updated_at: string;
  biometric_required?: boolean;
}

export type AuthMethod = 'google' | 'email' | 'guest';

export interface AuthUser {
  id: string;
  email: string | null;
  username: string | null;
  avatar_url: string | null;
  is_guest: boolean;
  created_at: string;
}

export interface AuthSession {
  access_token: string;
  refresh_token: string | null;
  expires_at: number;
  user: AuthUser;
}

export interface AuthState {
  user: AuthUser | null;
  session: AuthSession | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  isGuest: boolean;
}

export interface IBiometricAuthAdapter {
  isAvailable(): Promise<boolean>;
  authenticate(reason?: string): Promise<{ success: boolean; error?: string }>;
}
