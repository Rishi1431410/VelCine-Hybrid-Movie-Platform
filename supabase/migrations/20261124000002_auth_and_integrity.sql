-- VelCine Migration: Auth Auto-Profile Trigger, Guest Account Linking & Download Integrity
-- Migration: 20261124000002_auth_and_integrity.sql

-- 1. Add SHA-256 integrity hash column to offline_downloads_meta if not already present
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'offline_downloads_meta'
      AND column_name = 'sha256_hash'
  ) THEN
    ALTER TABLE public.offline_downloads_meta ADD COLUMN sha256_hash TEXT;
  END IF;
END $$;

-- 2. Trigger function to automatically create profile on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    username,
    avatar_url,
    preferred_languages,
    onboarding_completed,
    created_at,
    updated_at
  )
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(COALESCE(NEW.email, 'user_' || substr(NEW.id::text, 1, 8)), '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'avatar_url', ''),
    ARRAY['en']::TEXT[],
    FALSE,
    clock_timestamp(),
    clock_timestamp()
  )
  ON CONFLICT (id) DO UPDATE SET
    username = COALESCE(public.profiles.username, EXCLUDED.username),
    avatar_url = COALESCE(public.profiles.avatar_url, EXCLUDED.avatar_url),
    updated_at = clock_timestamp();

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Safe trigger attachment
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. RPC Function to migrate guest history & watchlist to an authenticated account
CREATE OR REPLACE FUNCTION public.link_guest_data(
  guest_user_id uuid,
  target_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  interactions_updated int := 0;
  progress_updated int := 0;
BEGIN
  -- Security check: caller must match target_user_id if authenticated
  IF auth.uid() IS NOT NULL AND auth.uid() != target_user_id THEN
    RAISE EXCEPTION 'Unauthorized: authenticated caller does not match target user ID';
  END IF;

  -- Transfer interactions (only where target user does not already have a record for that item)
  WITH transferred_interactions AS (
    UPDATE public.user_interactions
    SET user_id = target_user_id, updated_at = clock_timestamp()
    WHERE user_id = guest_user_id
      AND catalog_item_id NOT IN (
        SELECT catalog_item_id FROM public.user_interactions WHERE user_id = target_user_id
      )
    RETURNING id
  )
  SELECT count(*) INTO interactions_updated FROM transferred_interactions;

  -- Remove duplicate leftover guest interactions
  DELETE FROM public.user_interactions WHERE user_id = guest_user_id;

  -- Transfer watch progress (only where target user does not already have progress for that episode)
  WITH transferred_prog AS (
    UPDATE public.watch_progress
    SET user_id = target_user_id, updated_at = clock_timestamp()
    WHERE user_id = guest_user_id
      AND (catalog_item_id, season_num, episode_num) NOT IN (
        SELECT catalog_item_id, season_num, episode_num FROM public.watch_progress WHERE user_id = target_user_id
      )
    RETURNING id
  )
  SELECT count(*) INTO progress_updated FROM transferred_prog;

  -- Remove duplicate leftover guest progress
  DELETE FROM public.watch_progress WHERE user_id = guest_user_id;

  RETURN jsonb_build_object(
    'success', true,
    'interactions_linked', interactions_updated,
    'progress_linked', progress_updated
  );
END;
$$;
