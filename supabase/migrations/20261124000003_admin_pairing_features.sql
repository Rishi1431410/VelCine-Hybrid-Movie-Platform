-- VelCine Migration: Admin RBAC, Feature Flags, and Cross-Device QR/Code Pairing
-- Migration: 20261124000003_admin_pairing_features.sql

-- ============================================================================
-- 1. PROFILES ROLE & ADMIN HELPER
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'role'
  ) THEN
    ALTER TABLE public.profiles
    ADD COLUMN role TEXT NOT NULL CHECK (role IN ('user', 'moderator', 'admin')) DEFAULT 'user';
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- 2. FEATURE FLAGS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.feature_flags (
  flag_key TEXT PRIMARY KEY,
  enabled_for_free BOOLEAN NOT NULL DEFAULT TRUE,
  enabled_for_premium BOOLEAN NOT NULL DEFAULT TRUE,
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  description TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Feature flags are readable by authenticated and anon"
ON public.feature_flags FOR SELECT
TO anon, authenticated
USING (TRUE);

CREATE POLICY "Only admins can modify feature flags"
ON public.feature_flags FOR ALL
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- Seed standard feature flags
INSERT INTO public.feature_flags (flag_key, enabled_for_free, enabled_for_premium, config_json, description)
VALUES
  ('allow_4k_streams', FALSE, TRUE, '{"max_bitrate_mbps": 25}'::jsonb, 'Gating 4K UHD resolutions to premium tier'),
  ('offline_slots', FALSE, TRUE, '{"max_downloads": 10}'::jsonb, 'Offline video download storage slots'),
  ('max_room_size', TRUE, TRUE, '{"free_limit": 6, "premium_limit": 20}'::jsonb, 'Watch party concurrent participant limit'),
  ('provider_moviebox_enabled', TRUE, TRUE, '{"priority": 1}'::jsonb, 'Enable MovieBox provider'),
  ('provider_stremio_enabled', TRUE, TRUE, '{"priority": 2}'::jsonb, 'Enable Community Stremio Cinemeta addons'),
  ('provider_fallback_enabled', TRUE, TRUE, '{"priority": 3}'::jsonb, 'Enable legal OpenMovies fallback streams')
ON CONFLICT (flag_key) DO UPDATE SET
  description = EXCLUDED.description,
  updated_at = clock_timestamp();

-- ============================================================================
-- 3. DEVICE PAIRING SESSIONS (QR Scan & 6-Char Code Login)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.device_pairing_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pairing_code VARCHAR(12) NOT NULL UNIQUE,
  secret_token TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'authorized', 'consumed', 'expired')) DEFAULT 'pending',
  auth_payload JSONB,
  device_info JSONB DEFAULT '{}'::jsonb,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (clock_timestamp() + interval '5 minutes'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_device_pairing_code ON public.device_pairing_sessions(pairing_code);
CREATE INDEX IF NOT EXISTS idx_device_pairing_status ON public.device_pairing_sessions(status);

ALTER TABLE public.device_pairing_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can create or view their pairing session"
ON public.device_pairing_sessions FOR SELECT
TO anon, authenticated
USING (expires_at > clock_timestamp());

-- ============================================================================
-- 4. PAIRING RPC FUNCTIONS
-- ============================================================================

-- Step 1: Desktop/TV creates pairing session (generates QR or 6-char code)
CREATE OR REPLACE FUNCTION public.create_device_pairing(
  p_pairing_code text,
  p_secret_token text,
  p_device_info jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session record;
BEGIN
  INSERT INTO public.device_pairing_sessions (
    pairing_code,
    secret_token,
    device_info,
    status,
    expires_at,
    created_at,
    updated_at
  )
  VALUES (
    upper(p_pairing_code),
    p_secret_token,
    p_device_info,
    'pending',
    clock_timestamp() + interval '5 minutes',
    clock_timestamp(),
    clock_timestamp()
  )
  RETURNING id, pairing_code, expires_at INTO v_session;

  RETURN jsonb_build_object(
    'success', TRUE,
    'session_id', v_session.id,
    'pairing_code', v_session.pairing_code,
    'expires_at', v_session.expires_at
  );
END;
$$;

-- Step 2: Logged-in Mobile scans QR or types 6-character code to authorize desktop
CREATE OR REPLACE FUNCTION public.authorize_device_pairing(
  p_pairing_code text,
  p_auth_payload jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_session record;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to authorize pairing session';
  END IF;

  SELECT * INTO v_session
  FROM public.device_pairing_sessions
  WHERE pairing_code = upper(p_pairing_code)
    AND status = 'pending'
    AND expires_at > clock_timestamp()
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'error', 'Invalid or expired pairing code'
    );
  END IF;

  UPDATE public.device_pairing_sessions
  SET
    user_id = v_user_id,
    auth_payload = p_auth_payload,
    status = 'authorized',
    updated_at = clock_timestamp()
  WHERE id = v_session.id;

  RETURN jsonb_build_object(
    'success', TRUE,
    'message', 'Device successfully authorized'
  );
END;
$$;

-- Step 3: Desktop claims authorized tokens with its secret token
CREATE OR REPLACE FUNCTION public.claim_device_pairing(
  p_pairing_code text,
  p_secret_token text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session record;
  v_payload jsonb;
BEGIN
  SELECT * INTO v_session
  FROM public.device_pairing_sessions
  WHERE pairing_code = upper(p_pairing_code)
    AND secret_token = p_secret_token
    AND expires_at > clock_timestamp()
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'error', 'Invalid pairing code or secret token'
    );
  END IF;

  IF v_session.status != 'authorized' THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'status', v_session.status,
      'error', 'Session not yet authorized by mobile device'
    );
  END IF;

  v_payload := v_session.auth_payload;

  UPDATE public.device_pairing_sessions
  SET
    status = 'consumed',
    auth_payload = NULL, -- Wipe payload immediately upon consumption for zero-leakage
    updated_at = clock_timestamp()
  WHERE id = v_session.id;

  RETURN jsonb_build_object(
    'success', TRUE,
    'user_id', v_session.user_id,
    'auth_payload', v_payload
  );
END;
$$;
