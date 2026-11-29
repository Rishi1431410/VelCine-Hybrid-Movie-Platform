-- VelCine Schema Migration: Canonical Media Crosswalk & Multi-Engine Provider Registry
-- Migration: 20261125000000_canonical_media_and_providers.sql

-- 1. Canonical Media Items (Deduplicated Identity Core)
CREATE TABLE IF NOT EXISTS public.media_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'tv', 'anime')),
  title TEXT NOT NULL,
  original_title TEXT,
  release_year INT CHECK (release_year >= 1888 AND release_year <= 2100),
  poster_url TEXT,
  backdrop_url TEXT,
  overview TEXT,
  genres TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  rating_avg NUMERIC(3, 1) NOT NULL DEFAULT 0.0 CHECK (rating_avg >= 0.0 AND rating_avg <= 10.0),
  max_quality TEXT NOT NULL DEFAULT '1080p',
  canonical_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  deleted_at TIMESTAMPTZ
);

CREATE TRIGGER trg_media_items_updated_at
BEFORE UPDATE ON public.media_items
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_media_items_type_year ON public.media_items(media_type, release_year);
CREATE INDEX IF NOT EXISTS idx_media_items_canonical ON public.media_items(canonical_key);

-- 2. Media External IDs Crosswalk (TMDB, IMDb, AniList, MovieBox, Jellyfin -> Canonical UUID)
CREATE TABLE IF NOT EXISTS public.media_external_ids (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  media_item_id UUID NOT NULL REFERENCES public.media_items(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('tmdb', 'imdb', 'anilist', 'moviebox', 'jellyfin')),
  external_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT uq_media_external_source_id UNIQUE (source, external_id)
);

CREATE INDEX IF NOT EXISTS idx_media_external_item ON public.media_external_ids(media_item_id);

-- 3. Playback Providers Registry (Admin-Editable Multi-Engine Routing)
CREATE TABLE IF NOT EXISTS public.playback_providers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  priority INT NOT NULL DEFAULT 10,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  supported_media_types TEXT[] NOT NULL DEFAULT ARRAY['movie', 'tv', 'anime']::TEXT[],
  supported_id_types TEXT[] NOT NULL DEFAULT ARRAY['tmdb', 'imdb']::TEXT[],
  playback_method TEXT NOT NULL CHECK (playback_method IN ('iframe', 'hls', 'dash', 'direct')),
  auth_method TEXT NOT NULL DEFAULT 'none',
  origin_url TEXT,
  templates_json JSONB NOT NULL DEFAULT '{}'::JSONB,
  capabilities_json JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TRIGGER trg_playback_providers_updated_at
BEFORE UPDATE ON public.playback_providers
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4. Provider Health Telemetry & Failure Logs
CREATE TABLE IF NOT EXISTS public.provider_health (
  provider_id TEXT PRIMARY KEY REFERENCES public.playback_providers(id) ON DELETE CASCADE,
  availability_status TEXT NOT NULL CHECK (availability_status IN ('online', 'degraded', 'offline')) DEFAULT 'online',
  avg_latency_ms INT NOT NULL DEFAULT 0,
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  failure_count INT NOT NULL DEFAULT 0,
  last_error TEXT
);

-- 5. Enforce composite unique index for watch_progress covering NULL season/episode cases
CREATE UNIQUE INDEX IF NOT EXISTS idx_watch_progress_composite_ep
ON public.watch_progress (user_id, catalog_item_id, COALESCE(season_num, 0), COALESCE(episode_num, 0));
