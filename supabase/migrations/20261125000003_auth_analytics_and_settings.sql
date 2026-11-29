-- VelCine Migration: Auth Users, Roles, First-Party Analytics, Live Site Settings, Content Reports & Audit Logs
-- Migration: 20261125000003_auth_analytics_and_settings.sql

-- 1. Application Users & Explicit RBAC Roles
CREATE TABLE IF NOT EXISTS public.app_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  username TEXT,
  avatar_url TEXT,
  password_hash TEXT NOT NULL,
  disabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  last_login_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id UUID PRIMARY KEY REFERENCES public.app_users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'moderator', 'admin')) DEFAULT 'user',
  assigned_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_app_users_email ON public.app_users(email);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON public.user_roles(role);

-- 2. First-Party Traffic & Playback Telemetry
CREATE TABLE IF NOT EXISTS public.analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL CHECK (event_type IN ('page_view', 'play_start', 'search', 'server_switch', 'signup')),
  path TEXT NOT NULL,
  media_item_id TEXT,
  user_id UUID,
  session_id TEXT NOT NULL,
  meta_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_type_created ON public.analytics_events(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_session ON public.analytics_events(session_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_media ON public.analytics_events(media_item_id) WHERE media_item_id IS NOT NULL;

-- 3. Persistent Live Site Settings
CREATE TABLE IF NOT EXISTS public.site_settings (
  key TEXT PRIMARY KEY,
  value_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

INSERT INTO public.site_settings (key, value_json, updated_by)
VALUES (
  'global_config',
  '{
    "announcementEnabled": false,
    "announcementText": "",
    "maintenanceMode": false,
    "allowGuestBrowsing": true,
    "defaultQuality": "1080p",
    "defaultAudioLanguage": "en",
    "featureFlags": {
      "watchParty": true,
      "syncAi": true,
      "downloads": true
    }
  }'::jsonb,
  'system'
)
ON CONFLICT (key) DO NOTHING;

-- 4. DMCA Takedowns & User Bug / Broken Stream Reports
CREATE TABLE IF NOT EXISTS public.content_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_type TEXT NOT NULL CHECK (report_type IN ('dmca', 'bug', 'broken_stream', 'contact')),
  email TEXT NOT NULL,
  subject TEXT NOT NULL,
  details TEXT NOT NULL,
  media_item_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('open', 'reviewed', 'resolved')) DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_content_reports_status_created ON public.content_reports(status, created_at DESC);

-- 5. Admin Audit Trail
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- RLS Policies (Service role / strict admin enforcement)
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Site settings readable publicly" ON public.site_settings FOR SELECT TO anon, authenticated USING (TRUE);
CREATE POLICY "Reports can be submitted publicly" ON public.content_reports FOR INSERT TO anon, authenticated WITH CHECK (TRUE);
CREATE POLICY "Analytics events can be tracked publicly" ON public.analytics_events FOR INSERT TO anon, authenticated WITH CHECK (TRUE);
