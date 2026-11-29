-- VelCine RLS Policies & RPC Functions
-- Migration: 20261124000001_rls_and_rpc.sql

-- ============================================================================
-- 1. ROW LEVEL SECURITY (RLS) ACTIVATION
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watch_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watch_parties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watch_party_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.watch_party_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_ai_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offline_downloads_meta ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 2. RLS POLICIES
-- ============================================================================

-- PROFILES
CREATE POLICY "Profiles are viewable by authenticated users"
ON public.profiles FOR SELECT
TO authenticated
USING (deleted_at IS NULL);

CREATE POLICY "Users can insert their own profile"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update their own profile"
ON public.profiles FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- CATALOG ITEMS
CREATE POLICY "Catalog items are publicly readable"
ON public.catalog_items FOR SELECT
TO anon, authenticated
USING (deleted_at IS NULL);

-- USER INTERACTIONS
CREATE POLICY "Users can select own interactions"
ON public.user_interactions FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own interactions"
ON public.user_interactions FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own interactions"
ON public.user_interactions FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own interactions"
ON public.user_interactions FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

-- WATCH PROGRESS
CREATE POLICY "Users can select own watch progress"
ON public.watch_progress FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own watch progress"
ON public.watch_progress FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own watch progress"
ON public.watch_progress FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own watch progress"
ON public.watch_progress FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

-- WATCH PARTIES
CREATE POLICY "Watch parties are viewable by participants or if public"
ON public.watch_parties FOR SELECT
TO authenticated
USING (
  deleted_at IS NULL AND (
    is_private = FALSE
    OR host_user_id = auth.uid()
    OR id IN (
      SELECT party_id FROM public.watch_party_members
      WHERE user_id = auth.uid()
    )
  )
);

CREATE POLICY "Users can create watch parties"
ON public.watch_parties FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = host_user_id);

CREATE POLICY "Hosts can update their watch party"
ON public.watch_parties FOR UPDATE
TO authenticated
USING (auth.uid() = host_user_id)
WITH CHECK (auth.uid() = host_user_id);

-- WATCH PARTY MEMBERS
CREATE POLICY "Members can view other members in same party"
ON public.watch_party_members FOR SELECT
TO authenticated
USING (
  party_id IN (
    SELECT id FROM public.watch_parties
    WHERE is_private = FALSE OR host_user_id = auth.uid()
  )
  OR party_id IN (
    SELECT party_id FROM public.watch_party_members
    WHERE user_id = auth.uid()
  )
);

CREATE POLICY "Users can join watch parties"
ON public.watch_party_members FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can leave or update their member status"
ON public.watch_party_members FOR UPDATE
TO authenticated
USING (
  auth.uid() = user_id
  OR party_id IN (SELECT id FROM public.watch_parties WHERE host_user_id = auth.uid())
);

CREATE POLICY "Users can leave or host can remove members"
ON public.watch_party_members FOR DELETE
TO authenticated
USING (
  auth.uid() = user_id
  OR party_id IN (SELECT id FROM public.watch_parties WHERE host_user_id = auth.uid())
);

-- WATCH PARTY MESSAGES
CREATE POLICY "Party members can view messages"
ON public.watch_party_messages FOR SELECT
TO authenticated
USING (
  party_id IN (
    SELECT party_id FROM public.watch_party_members
    WHERE user_id = auth.uid()
  )
);

CREATE POLICY "Party members can send messages"
ON public.watch_party_messages FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND party_id IN (
    SELECT party_id FROM public.watch_party_members
    WHERE user_id = auth.uid()
  )
);

-- SYNC AI SESSIONS
CREATE POLICY "Users manage their own AI sessions"
ON public.sync_ai_sessions FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- SYNC AI MESSAGES
CREATE POLICY "Users manage their own AI messages"
ON public.sync_ai_messages FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- OFFLINE DOWNLOADS META
CREATE POLICY "Users manage their own downloads metadata"
ON public.offline_downloads_meta FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);


-- ============================================================================
-- 3. POSTGRES RPC FUNCTIONS
-- ============================================================================

-- Fast semantic movie search using pgvector cosine distance (<=>)
CREATE OR REPLACE FUNCTION public.match_movies_by_embedding(
  query_embedding vector(384),
  match_threshold float DEFAULT 0.0,
  match_count int DEFAULT 10
)
RETURNS TABLE (
  id uuid,
  external_id text,
  media_type text,
  title text,
  overview text,
  genres text[],
  release_year int,
  poster_url text,
  backdrop_url text,
  runtime_mins int,
  rating_avg numeric,
  similarity float
)
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
  RETURN QUERY
  SELECT
    c.id,
    c.external_id,
    c.media_type,
    c.title,
    c.overview,
    c.genres,
    c.release_year,
    c.poster_url,
    c.backdrop_url,
    c.runtime_mins,
    c.rating_avg,
    (1 - (c.embedding <=> query_embedding))::float AS similarity
  FROM public.catalog_items c
  WHERE c.deleted_at IS NULL
    AND c.embedding IS NOT NULL
    AND (1 - (c.embedding <=> query_embedding)) >= match_threshold
  ORDER BY c.embedding <=> query_embedding ASC
  LIMIT match_count;
END;
$$;

-- Pull incremental deltas since client timestamp
CREATE OR REPLACE FUNCTION public.pull_changes_since(
  last_pulled_at timestamptz DEFAULT '1970-01-01 00:00:00+00'::timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_user_id uuid := auth.uid();
  result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'timestamp', clock_timestamp(),
    'catalog_items', (
      SELECT COALESCE(jsonb_agg(to_jsonb(c)), '[]'::jsonb)
      FROM public.catalog_items c
      WHERE c.updated_at > last_pulled_at
    ),
    'user_interactions', (
      SELECT COALESCE(jsonb_agg(to_jsonb(i)), '[]'::jsonb)
      FROM public.user_interactions i
      WHERE (current_user_id IS NOT NULL AND i.user_id = current_user_id)
        AND i.updated_at > last_pulled_at
    ),
    'watch_progress', (
      SELECT COALESCE(jsonb_agg(to_jsonb(w)), '[]'::jsonb)
      FROM public.watch_progress w
      WHERE (current_user_id IS NOT NULL AND w.user_id = current_user_id)
        AND w.updated_at > last_pulled_at
    ),
    'profiles', (
      SELECT COALESCE(jsonb_agg(to_jsonb(p)), '[]'::jsonb)
      FROM public.profiles p
      WHERE (current_user_id IS NOT NULL AND p.id = current_user_id)
        AND p.updated_at > last_pulled_at
    )
  ) INTO result;

  RETURN result;
END;
$$;
