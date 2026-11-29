-- VelCine Schema Migration: Release Date Gate & Provider Sync Freshness Fields
-- Migration: 20261125000001_catalog_sync_release_fields.sql

ALTER TABLE public.media_items
  ADD COLUMN IF NOT EXISTS release_date DATE,
  ADD COLUMN IF NOT EXISTS has_direct_stream BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS provider_synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS bucket_tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE INDEX IF NOT EXISTS idx_media_items_release_date ON public.media_items(release_date DESC);
CREATE INDEX IF NOT EXISTS idx_media_items_direct_stream ON public.media_items(has_direct_stream, provider_synced_at DESC);
