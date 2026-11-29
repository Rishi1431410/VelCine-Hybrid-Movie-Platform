# VelCine — Fix Console Errors + Strict Test Gate + Full Movies/TV/Anime/Donghua Catalog Pages + API Key Audit

## Module 1: Eliminate Console Errors & Strict Test Gate
1. **Fix YouTube postMessage Origin & Multiplexing Errors:**
   - In `apps/web/src/components/AmbientTrailerBackdrop.tsx`:
     - Implement an active global trailer singleton coordinator (`activeAmbientBackdropId`) ensuring only ONE ambient YouTube iframe is mounted and playing across the entire application at any given time.
     - Properly encode origin and referrer parameters:
       `origin: encodeURIComponent(window.location.origin)`
       `widget_referrer: encodeURIComponent(window.location.href)`
     - Guard `contentWindow.postMessage` calls to execute strictly after iframe `onLoad` fires, wrapped with try/catch.
     - In `apps/web/src/components/details/MediaDetailPage.tsx`:
       - Pause/suppress the ambient background trailer whenever the full-screen trailer modal (`isFullTrailerOpen`) is active so two YouTube players never compete.
       - Ensure the modal iframe sets `origin=${encodeURIComponent(window.location.origin)}`.
2. **Fix /api/auth/me & /api/auth/login Noise:**
   - Verify that `/api/auth/me` always returns HTTP 200 with `{ authenticated: false, user: null }` for guests, never 401.
   - Audit `AdminLoginPage.tsx` and `AuthPage.tsx` to verify `/api/auth/login` is never called on mount or auto-refresh.
3. **Harden `pnpm test:hunter`:**
   - Update `apps/web/e2e/zero-tolerance-audit.spec.ts`:
     - Attach `page.on('console', msg => ...)` and fail if any `console.error`, unhandled rejection, cross-origin `postMessage` failure, or unexpected `401`/`500` response occurs on `/`, `/movies`, `/tv`, `/anime`, `/admin/login`, and `/watch/*`.

## Module 2: Full-Depth Movies, TV Series & Anime Pages
1. **Full Movies Page (`/movies`) & TV Series Page (`/tv`):**
   - Provide a dedicated Page Hero Spotlight with Play, Watch Party, Watchlist, and Details actions.
   - Expand to at least 5 distinct rich rows per page:
     1. Popular Now / Trending
     2. Latest Releases / Newly Added (with "New Drop" badges)
     3. Upcoming & Coming Soon (with release dates)
     4. Top Rated / Critically Acclaimed (with rank numbers)
     5. Interactive Genre Filter Bar + Dedicated Genre Showcase Rails (Action, Sci-Fi, Thriller, Comedy, Drama, Horror, Romance, Fantasy, Adventure, Mystery) with pagination and "Load More" capabilities.
2. **Anime & Donghua Hub (`/anime`):**
   - Mix Japanese Anime and Chinese Donghua across main rails (Popular Now, Latest Episodes / Airing, Upcoming Season, Top Rated, Genre Showcases) with explicit `ANIME` vs `DONGHUA` badges.
   - Top filter tabs: `All` | `Anime` | `Donghua`.
   - Dedicated prominent Donghua Showcase hub section directly on `/anime` (and route alias `/donghua` or `/anime?tab=donghua`) showcasing Trending Donghua, Cultivation & Xianxia Classics, Latest Chinese Releases, and Upcoming Donghua.

## Module 3: Multi-API Donghua Engine & Mandatory API Key Audit
1. **Multi-Source Donghua Aggregator:**
   - Extend `services/moviebox-bridge/src/catalog/sources/`:
     - AniList GraphQL: Chinese animation query (`countryOfOrigin: "CN"`).
     - Bangumi API v0: Token-bucket rate-limited client (`https://api.bgm.tv/v0/search/subjects` & `/v0/subjects`), setting `User-Agent: VelCine/1.0` and optional Bearer token `BANGUMI_ACCESS_TOKEN`.
     - Jikan v4 (MyAnimeList): Enrichment for MAL scores and trailers.
     - TMDB REST: Donghua query (`with_origin_country=CN&with_genres=16` + keyword `315535`).
     - Normalizer: Deduplicate across APIs by canonical title/year/ID crosswalk.
2. **API Keys Health Endpoint & Admin UI Card:**
   - Backend: Add `GET /api/admin/config/api-keys` (RBAC `requireAdmin`) returning only boolean flags (`configured`, `required`, `getKeyUrl`, `description`), never leaking secrets.
   - Admin UI: Add "API Keys & External Service Health" card in `/admin` under Providers & Live TV.
   - Terminal & Response: Audit `.env` and output explicit status for every key and where to obtain missing ones.

## Module 4: Verification & Memory Update
1. Run automated test gates:
   - `pnpm test:static`
   - `pnpm test:api`
   - `pnpm -r test`
   - `pnpm --filter @velcine/web build`
   - `Set-Location apps/web; npx cap sync android`
   - `pnpm test:hunter`
2. Update persistent memory:
   - `memory/STATE.md` (keep strictly < 3 KB)
   - `memory/PROJECT_STATE.md`
   - `memory/ARCHITECTURE_MAP.md`
   - `memory/SESSION_LOG.md`
