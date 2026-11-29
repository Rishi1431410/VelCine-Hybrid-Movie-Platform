-- VelCine Schema Migration: Hybrid Relational & Vector Schema
-- Migration: 20261124000000_init_hybrid_schema.sql

-- 1. Enable Required Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

-- 2. Generic Trigger for updated_at timestamps
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = clock_timestamp();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 3. Profiles Table (Extends auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE,
  avatar_url TEXT,
  preferred_languages TEXT[] DEFAULT ARRAY['en']::TEXT[],
  taste_embedding vector(384),
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  deleted_at TIMESTAMPTZ
);

CREATE TRIGGER trg_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4. Catalog Items (Movies & Series Metadata with 384-dim Embeddings)
CREATE TABLE IF NOT EXISTS public.catalog_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id TEXT NOT NULL UNIQUE,
  media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'series')),
  title TEXT NOT NULL,
  overview TEXT,
  genres TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  release_year INT CHECK (release_year >= 1888 AND release_year <= 2100),
  poster_url TEXT,
  backdrop_url TEXT,
  runtime_mins INT CHECK (runtime_mins >= 0),
  languages TEXT[] NOT NULL DEFAULT ARRAY['en']::TEXT[],
  rating_avg NUMERIC(3, 1) NOT NULL DEFAULT 0.0 CHECK (rating_avg >= 0.0 AND rating_avg <= 10.0),
  embedding vector(384),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  deleted_at TIMESTAMPTZ
);

CREATE TRIGGER trg_catalog_items_updated_at
BEFORE UPDATE ON public.catalog_items
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- HNSW Vector Index for fast cosine similarity nearest-neighbor lookup
CREATE INDEX IF NOT EXISTS idx_catalog_items_embedding_hnsw
ON public.catalog_items
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

CREATE INDEX IF NOT EXISTS idx_catalog_items_external_id ON public.catalog_items(external_id);
CREATE INDEX IF NOT EXISTS idx_catalog_items_media_type ON public.catalog_items(media_type);
CREATE INDEX IF NOT EXISTS idx_catalog_items_updated_at ON public.catalog_items(updated_at);

-- 5. User Interactions (Ratings, Likes, Watchlist status)
CREATE TABLE IF NOT EXISTS public.user_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  catalog_item_id UUID NOT NULL REFERENCES public.catalog_items(id) ON DELETE CASCADE,
  rating SMALLINT CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
  liked BOOLEAN NOT NULL DEFAULT FALSE,
  in_watchlist BOOLEAN NOT NULL DEFAULT FALSE,
  watch_count INT NOT NULL DEFAULT 0 CHECK (watch_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT uq_user_interactions_user_item UNIQUE (user_id, catalog_item_id)
);

CREATE TRIGGER trg_user_interactions_updated_at
BEFORE UPDATE ON public.user_interactions
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_user_interactions_user_id ON public.user_interactions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_interactions_updated_at ON public.user_interactions(updated_at);

-- 6. Watch Progress (Resume position with multi-audio/subtitle track history)
CREATE TABLE IF NOT EXISTS public.watch_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  catalog_item_id UUID NOT NULL REFERENCES public.catalog_items(id) ON DELETE CASCADE,
  season_num INT NOT NULL DEFAULT 1 CHECK (season_num >= 0),
  episode_num INT NOT NULL DEFAULT 1 CHECK (episode_num >= 0),
  position_seconds NUMERIC(10, 2) NOT NULL DEFAULT 0.0 CHECK (position_seconds >= 0.0),
  duration_seconds NUMERIC(10, 2) NOT NULL DEFAULT 0.0 CHECK (duration_seconds >= 0.0),
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  audio_lang TEXT NOT NULL DEFAULT 'en',
  subtitle_lang TEXT NOT NULL DEFAULT 'none',
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT uq_watch_progress_user_item_episode UNIQUE (user_id, catalog_item_id, season_num, episode_num)
);

CREATE TRIGGER trg_watch_progress_updated_at
BEFORE UPDATE ON public.watch_progress
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_watch_progress_user_id ON public.watch_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_watch_progress_updated_at ON public.watch_progress(updated_at);

-- 7. Watch Parties (Lobbies for synchronous co-watching)
CREATE TABLE IF NOT EXISTS public.watch_parties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  room_code VARCHAR(6) NOT NULL UNIQUE,
  catalog_item_id UUID NOT NULL REFERENCES public.catalog_items(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('waiting', 'playing', 'paused', 'ended')) DEFAULT 'waiting',
  playback_position_sec NUMERIC(10, 2) NOT NULL DEFAULT 0.0 CHECK (playback_position_sec >= 0.0),
  playback_rate NUMERIC(4, 2) NOT NULL DEFAULT 1.00 CHECK (playback_rate >= 0.25 AND playback_rate <= 4.0),
  last_sync_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  is_private BOOLEAN NOT NULL DEFAULT TRUE,
  max_participants INT NOT NULL DEFAULT 6 CHECK (max_participants >= 2 AND max_participants <= 20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  deleted_at TIMESTAMPTZ
);

CREATE TRIGGER trg_watch_parties_updated_at
BEFORE UPDATE ON public.watch_parties
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_watch_parties_room_code ON public.watch_parties(room_code);

-- 8. Watch Party Members
CREATE TABLE IF NOT EXISTS public.watch_party_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id UUID NOT NULL REFERENCES public.watch_parties(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('host', 'cohost', 'viewer')) DEFAULT 'viewer',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  is_muted BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT uq_party_members_party_user UNIQUE (party_id, user_id)
);

CREATE TRIGGER trg_watch_party_members_updated_at
BEFORE UPDATE ON public.watch_party_members
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_watch_party_members_party ON public.watch_party_members(party_id);
CREATE INDEX IF NOT EXISTS idx_watch_party_members_user ON public.watch_party_members(user_id);

-- 9. Watch Party Messages (Chat, reactions, audio events)
CREATE TABLE IF NOT EXISTS public.watch_party_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id UUID NOT NULL REFERENCES public.watch_parties(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message_type TEXT NOT NULL CHECK (message_type IN ('chat', 'reaction', 'sync_ai', 'system')) DEFAULT 'chat',
  content TEXT NOT NULL,
  media_timestamp_sec NUMERIC(10, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_watch_party_messages_party ON public.watch_party_messages(party_id);
CREATE INDEX IF NOT EXISTS idx_watch_party_messages_created_at ON public.watch_party_messages(created_at);

-- 10. Sync AI Sessions & Messages (BYOK AI Concierge chat history)
CREATE TABLE IF NOT EXISTS public.sync_ai_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'New Conversation',
  model_provider TEXT NOT NULL DEFAULT 'gemini',
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  deleted_at TIMESTAMPTZ
);

CREATE TRIGGER trg_sync_ai_sessions_updated_at
BEFORE UPDATE ON public.sync_ai_sessions
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_sync_ai_sessions_user ON public.sync_ai_sessions(user_id);

CREATE TABLE IF NOT EXISTS public.sync_ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.sync_ai_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
  content TEXT NOT NULL,
  tool_calls JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_sync_ai_messages_session ON public.sync_ai_messages(session_id);

-- 11. Offline Downloads Metadata (Schema reference for local store)
-- Note: Offline files and paths are stored strictly on local device storage.
CREATE TABLE IF NOT EXISTS public.offline_downloads_meta (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  catalog_item_id UUID NOT NULL REFERENCES public.catalog_items(id) ON DELETE CASCADE,
  season_num INT DEFAULT 1,
  episode_num INT DEFAULT 1,
  local_path TEXT NOT NULL,
  quality TEXT NOT NULL DEFAULT '1080p',
  file_size_bytes BIGINT NOT NULL DEFAULT 0,
  subtitles_meta JSONB DEFAULT '[]'::jsonb,
  download_status TEXT NOT NULL CHECK (download_status IN ('pending', 'downloading', 'completed', 'failed', 'expired')) DEFAULT 'pending',
  downloaded_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TRIGGER trg_offline_downloads_meta_updated_at
BEFORE UPDATE ON public.offline_downloads_meta
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
