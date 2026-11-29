-- VelCine Migration: Live TV Channels, Streams, Health Probe, EPG & Highlights Velocity
-- Migration: 20261126000000_live_tv_and_highlights.sql

-- 1. Live TV Channels & Streams (iptv-org blocklist & NSFW filtered)
CREATE TABLE IF NOT EXISTS public.live_channels (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'IN',
  languages TEXT[] NOT NULL DEFAULT ARRAY['eng']::TEXT[],
  categories TEXT[] NOT NULL DEFAULT ARRAY['general']::TEXT[],
  logo_url TEXT,
  website TEXT,
  is_nsfw BOOLEAN NOT NULL DEFAULT FALSE,
  is_closed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_live_channels_country ON public.live_channels(country);

CREATE TABLE IF NOT EXISTS public.live_streams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id TEXT NOT NULL REFERENCES public.live_channels(id) ON DELETE CASCADE,
  stream_url TEXT NOT NULL,
  quality TEXT,
  referrer TEXT,
  user_agent TEXT,
  browser_compatible BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(channel_id, stream_url)
);

CREATE INDEX IF NOT EXISTS idx_live_streams_channel ON public.live_streams(channel_id);

CREATE TABLE IF NOT EXISTS public.channel_health (
  stream_id UUID PRIMARY KEY REFERENCES public.live_streams(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('unknown', 'healthy', 'degraded', 'dead')) DEFAULT 'unknown',
  browser_compatible BOOLEAN NOT NULL DEFAULT TRUE,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  last_latency_ms INTEGER,
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  last_error TEXT
);

CREATE TABLE IF NOT EXISTS public.epg_programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  start_time TIMESTAMPTZ NOT NULL,
  stop_time TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_epg_programs_channel_start ON public.epg_programs(channel_id, start_time);

-- 2. Popularity Velocity & Highlights Scorer Columns on media_items
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'media_items'
  ) THEN
    ALTER TABLE public.media_items ADD COLUMN IF NOT EXISTS previous_popularity NUMERIC DEFAULT 0;
    ALTER TABLE public.media_items ADD COLUMN IF NOT EXISTS popularity_velocity NUMERIC DEFAULT 0;
    ALTER TABLE public.media_items ADD COLUMN IF NOT EXISTS highlight_heat_score NUMERIC DEFAULT 0;
    ALTER TABLE public.media_items ADD COLUMN IF NOT EXISTS trailer_youtube_id TEXT;
    ALTER TABLE public.media_items ADD COLUMN IF NOT EXISTS official_watch_links JSONB DEFAULT '[]'::jsonb;
  END IF;
END $$;

-- 3. Strict Row-Level Security
ALTER TABLE public.live_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_streams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_health ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.epg_programs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Live channels readable publicly" ON public.live_channels;
CREATE POLICY "Live channels readable publicly"
  ON public.live_channels FOR SELECT TO anon, authenticated USING (is_nsfw = FALSE AND is_closed = FALSE);

DROP POLICY IF EXISTS "Live streams readable publicly" ON public.live_streams;
CREATE POLICY "Live streams readable publicly"
  ON public.live_streams FOR SELECT TO anon, authenticated USING (TRUE);

DROP POLICY IF EXISTS "Channel health readable publicly" ON public.channel_health;
CREATE POLICY "Channel health readable publicly"
  ON public.channel_health FOR SELECT TO anon, authenticated USING (TRUE);

DROP POLICY IF EXISTS "EPG programs readable publicly" ON public.epg_programs;
CREATE POLICY "EPG programs readable publicly"
  ON public.epg_programs FOR SELECT TO anon, authenticated USING (TRUE);
