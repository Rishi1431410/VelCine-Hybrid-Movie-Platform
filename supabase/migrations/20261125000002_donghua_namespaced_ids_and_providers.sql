-- VelCine Schema Migration: Donghua Format Metadata & Namespace-Separated External IDs
-- Migration: 20261125000002_donghua_namespaced_ids_and_providers.sql

-- 1. First-class Donghua & Origin metadata on canonical media_items
ALTER TABLE public.media_items
  ADD COLUMN IF NOT EXISTS origin_country TEXT,
  ADD COLUMN IF NOT EXISTS original_language TEXT,
  ADD COLUMN IF NOT EXISTS media_subtype TEXT CHECK (media_subtype IN ('movie', 'tv', 'anime', 'donghua'));

CREATE INDEX IF NOT EXISTS idx_media_items_subtype_origin
  ON public.media_items(media_subtype, origin_country);

-- 2. Namespace-separated TMDB IDs ('tmdb_movie' vs 'tmdb_tv') so movie/TV IDs never collide
ALTER TABLE public.media_external_ids
  DROP CONSTRAINT IF EXISTS media_external_ids_source_check;

ALTER TABLE public.media_external_ids
  ADD CONSTRAINT media_external_ids_source_check
  CHECK (source IN ('tmdb_movie', 'tmdb_tv', 'tmdb', 'imdb', 'anilist', 'moviebox', 'jellyfin'));
