# VelCine Session Log

## 2026-11-24
- 16:26:00: Initialized workspace and reviewed Blueprint PDF.
- 16:27:30: Created `plan.md` detailing Part 1 execution steps.
- 16:28:00: Created persistent memory files (`STATE.md`, `PROGRESS.md`, `LESSONS_LEARNED.md`, `SUGGESTIONS.md`, `ARCHITECTURE_MAP.md`, `DECISIONS_ADR.md`, `KNOWN_ISSUES.md`).
- 16:29:00: Created Supabase PostgreSQL 16 migrations (`20261124000000_init_hybrid_schema.sql`, `20261124000001_rls_and_rpc.sql`).
- 16:31:30: Generated deterministic `supabase/seed.sql` with 20 real movies/series with 384-dimensional normalized vector embeddings.
- 16:33:00: Built `packages/db` with `IVelCineLocalStore`, `WebDexieAdapter`, `AndroidSQLiteAdapter`, `InMemorySQLiteDriver`, `SyncManager`, and `SecureKeyVault`.
- 16:36:00: Authored comprehensive test suite (Contract, Sync, Vault, SQL Validation).
- 16:44:30: Executed Vitest test suite: 26/26 tests passed across 4 test suites.
- 16:45:00: Verified strict TypeScript compilation and production build of `@velcine/web`.
- 16:45:30: Completed Part 1.
- 17:17:00: Began PART 2 + Suggestions (1, 3, 4).
- 17:18:00: Authored migration `20261124000002_auth_and_integrity.sql` (`handle_new_user` trigger, `link_guest_data` RPC, `sha256_hash` column).
- 17:19:00: Implemented `DownloadIntegrityVerifier` (SHA-256 chunking & validation).
- 17:20:00: Integrated Biometric challenge gate (`IBiometricAuthAdapter`) into `SecureKeyVault`.
- 17:20:30: Implemented `compactOutbox` differential delta compaction in `SyncManager`.
- 17:21:00: Implemented `AuthManager` (Google OAuth, Email/Password, Guest mode, 0ms session caching, local & cloud data migration).
- 17:22:30: Authored new test suites (`outbox-compaction.test.ts`, `integrity.test.ts`, `biometric-vault.test.ts`, `auth.test.ts`).
- 17:24:15: Executed full test suite: 41/41 tests passed across 8 test suites.
- 17:24:30: Verified strict TypeScript compilation and production build of `@velcine/web`.
- 17:25:00: Completed Part 2 and updated all persistent memory files.
- 17:56:00: Began PART 3 + Suggestions (1, 2, 3) + Device Pairing (QR & 6-Char Code) + Admin Panel.
- 17:57:00: Authored migration `20261124000003_admin_pairing_features.sql` (`profiles.role`, `feature_flags`, `device_pairing_sessions`, `create_device_pairing`, `authorize_device_pairing`, `claim_device_pairing`, `is_admin`).
- 17:58:00: Implemented `VelCineBroadcastSync` in `packages/db/src/sync/broadcast-channel.ts`.
- 17:59:00: Implemented `VaultBundleExporter` in `packages/db/src/vault/vault-bundle.ts`.
- 18:00:00: Implemented `DevicePairingManager` in `packages/db/src/auth/device-pairing.ts`.
- 18:01:00: Implemented `AdminManager` in `packages/db/src/admin/admin-manager.ts`.
- 18:02:00: Created `services/moviebox-bridge/` with `StreamRelayProxy`, `StreamLRUCache` (64MB), `ProviderRegistry`, `SubtitleAggregator`, and Express REST API.
- 18:03:00: Authored 5 new Vitest test suites (`broadcast-sync.test.ts`, `vault-bundle.test.ts`, `device-pairing.test.ts`, `admin.test.ts`, `bridge.test.ts`).
- 18:04:30: Executed test suites: 69/69 tests passed across 13 test suites.
- 18:05:00: Verified monorepo strict typecheck (`pnpm -r typecheck`) and web production build (`@velcine/web build`).
- 18:05:30: Completed Part 3 and updated all persistent memory files.
- 18:07:00: Began PART 4 + Suggestions (1, 2, 3) + Subtitle Editor + MovieBox-TUI Deep Forensics.
- 18:08:30: Authored `docs/MOVIEBOX_TUI_FORENSICS.md` documenting deep teardown of `mesamirh/MovieBox-TUI` and ecosystem analysis (`Flixtube`, `Stremio`, `Popcorn Time`, `ani-cli`, `movie-web`, `miru`, `streamlink`).
- 18:09:45: Implemented `SubtitleEditor` (`services/moviebox-bridge/src/subtitles/subtitle-editor.ts`) with millisecond time-shifting, regex search/replace, cue splitting/merging, WebVTT/SRT export, and REST endpoints.
- 18:10:45: Implemented `ClientVectorDistanceCache` (`packages/db/src/ml/vector-cache.ts`) and `GroupConsensusEngine` (`packages/db/src/ml/group-consensus.ts`).
- 18:11:30: Scaffolded `services/ml-api` with Python FastAPI, NumPy, and Pydantic.
- 18:12:30: Built 3-stage hybrid recommender (ContentTower, CollaborativeTower, HybridRecommender with dynamic alpha/beta weighting and MMR diversity re-ranking).
- 18:13:00: Implemented Watch-Party Group Consensus Recommender (`0.6 * Avg + 0.4 * Min`) and Live ML Evaluation Metrics (`MLMetricsService`).
- 18:14:20: Executed Pytest suite: 7/7 tests passed.
- 18:15:30: Executed entire test suite: 87/87 tests passed (80 Vitest + 7 Pytest).
- 18:15:45: Verified strict typechecks across all 3 workspaces and production web build.
- 18:16:00: Completed Part 4 and updated all persistent memory files.
- 18:23:00: Began PART 5 + Suggestions (1, 2, 3) + Cinema UI Design System.
- 18:24:00: Query 21st MCP server for Tubelight Navbar (id: 1432) and Minimalist Spotlight Hero (id: 45143).
- 18:25:30: Installed Tailwind CSS v4, `@tailwindcss/vite`, `artplayer`, `hls.js`, `lucide-react`, and `clsx` into `apps/web`.
- 18:26:30: Authored `theme.css` with dark cinema tokens (`#08090C`, `#12151C`, `#E11D48`, `#F59E0B`, `#F4F1EA`) and Google Fonts.
- 18:27:00: Built `TubelightNavbar`, `SpotlightHero`, `CustomCinemaPlayer`, `SubtitleEditorModal`, `WatchPartyTheater`, `MLMovieRail`, `DevicePairingModal`, `AdminControlModal`.
- 18:31:00: Completed Part 5 with 94/94 tests passing.
- 18:50:00: Began PART 6 + Suggestions (1, 2, 3) — "Sync" BYOK AI Concierge & Hands-Free Voice Agent.
- 18:51:30: Authored plan.md detailing provider client, tool registry, offline intent router, and UI components.
- 18:52:15: Built `packages/db/src/sync-ai/offline-intent-router.ts` (0ms client-side intent parsing for playback, subtitles, volume, speed, search, library).
- 18:53:00: Built `packages/db/src/sync-ai/tool-registry.ts` with 6 JWT-scoped tools (`search_catalog`, `recommend_by_mood`, `web_search_cinema`, `create_watch_party`, `control_player`, `manage_library`).
- 18:53:20: Built `packages/db/src/sync-ai/provider-client.ts` with unified BYOK client for Gemini, OpenAI, Groq, and OpenRouter.
- 18:53:50: Authored `packages/db/test/sync-ai.test.ts` (22 comprehensive tests).
- 18:55:30: Built `apps/web/src/components/sync/SyncVoiceOrb.tsx` (pulsating amber orb `#F59E0B`, frequency simulation, 4 visual states).
- 18:56:00: Built `apps/web/src/components/sync/SyncToolDryRunInspector.tsx` (developer trace inspector, JSON viewer, single-click re-run).
- 18:56:30: Built `apps/web/src/components/sync/SyncChatDrawer.tsx` (conversational UI, quick mood chips, Airplane mode toggle, speech synthesis).
- 18:57:10: Integrated Sync Voice Orb and Chat Drawer into `apps/web/src/App.tsx`.
- 18:58:00: Authored `apps/web/test/sync-ui.test.ts` (8 component tests).
- 19:00:50: Executed full test verification: 124/124 tests passing across 19 test suites (117 Vitest + 7 Pytest).
- 19:01:05: Verified monorepo strict typecheck (`pnpm -r typecheck`) and web production build (`@velcine/web build`).
- 19:02:15: Completed Part 6 and updated all persistent memory files.
- 19:33:00: Built `ExploreCatalogView.tsx` with live search, genre filter pills, quality switcher (4K/1080p), sort dropdown, and cinema card grid.
- 19:33:30: Built `WatchPartyLobbyView.tsx` with 6-char room code joiner, host party creator, live rooms list, and WebRTC P2P relay mesh telemetry.
- 19:34:00: Built `PersonalLibraryView.tsx` with watchlist, continue watching progress bars, and offline downloads with SHA-256 verification badges.
- 19:34:30: Wired all dynamic views into `App.tsx` for seamless tab switching across Home, Explore, Watch Party, Watchlist, Admin, and Sync AI.
- 19:34:45: Authored 3 new view tests in `apps/web/test/web.test.ts` (18/18 web tests passing).
- 19:35:05: Verified monorepo strict typecheck and production web build.
- 19:35:15: Launched Vite dev server live on `http://localhost:5173/` (HTTP 200 OK verified).
- 20:00:00: Added 5 Benchmark Directives from open-source references (`mesamirh/MovieBox-TUI`, `meowtv`, `LandeMon`, `p-stream`, `TheIntroDB`).
- 20:01:00: Implemented `TheIntroDBService` and `SmartFailoverEngine` (4s timeout auto-probe) in `services/moviebox-bridge`.
- 20:02:30: Created `HeroRotator`, `TheIntroDBOverlay`, `InPlayerEpisodeDrawer`, `LiveSubtitleCustomizer`, `MovieDetailModal`, `UserVaultModal`, `TasteTunerModal`, `KeyboardShortcutsModal`, and `ToastNotifications`.
- 20:03:00: Upgraded `CustomCinemaPlayer` with double-tap ±10s seek gesture zones and 100dvh mobile lock.
- 20:03:30: Upgraded `ExploreCatalogView` with Category tabs (Movies, TV, Anime, K-Drama), Streaming Platform hubs (Netflix, Prime, Disney+, Apple TV+), and `Ctrl+Shift+R` random picker.
- 20:04:00: Resolved TypeScript TS6133 unused identifiers in apps/web.
- 20:04:30: Full test suite verified: 133/133 tests passed (126 Vitest across 19 suites + 7 Pytest).
- 20:05:00: Monorepo typecheck passed across all workspaces; production web build succeeded (`@velcine/web build`).
- 20:05:30: Dev server running live on `http://localhost:5173/`. Awaiting user review before Part 7.
- 22:15:00: Vendored `mesamirh/MovieBox-TUI` into `vendor/moviebox-tui` and built native Rust Axum Media Engine (`services/media-engine`) on port 8787.
- 22:17:30: Verified `/health`, `/api/engine/search`, `/api/engine/details`, `/api/engine/streams`, and `/api/engine/proxy/stream` (HTTP 206 Partial Content Range streaming proxy tested with live Matroska/HEVC bytes).
- 22:21:00: Implemented `CatalogService` (Stremio Cinemeta zero-key aggregator) and `TitleToStreamResolver` in `services/moviebox-bridge` on port 8080.
- 22:24:00: Verified `/api/catalog/home` and `/api/catalog/resolve-play` live with multi-audio dubs and direct stream resolutions.
- 22:27:00: Upgraded Web UI in `apps/web`: added `GlobalSearchModal` (`Ctrl+K`), Real-Time Engine Health Pill in `TubelightNavbar`, fixed navbar overlap (`pt-28`), and replaced all mock stock photos with real theatrical catalog data.
- 22:33:00: Verified 109/109 Vitest unit tests pass across `@velcine/db` and `@velcine/moviebox-bridge`.
- 22:34:00: Verified clean workspace typecheck (`pnpm -r typecheck`) and production web build (`dist/index.html` generated in 11.05s).
- 22:35:00: Dev servers running live on ports 5173 (Web), 8787 (Rust Media Engine), and 8080 (Catalog API).

## 2026-11-25
- 00:32:00: Created `@velcine/providers` package with `CrosswalkNormalizer`, `MultiEngineRegistry`, and 5 compatible engine adapters (`CinemaEmbedAdapter`, `MovieBoxRustAdapter`, `StremioHttpAddonAdapter`, `DirectHlsDashAdapter`, `JellyfinServerAdapter`).
- 00:34:00: Logged 9-repo architectural & licensing audit in `memory/DECISIONS_ADR.md` (zero GPLv2/C#/WASM/Next.js leakage).
- 00:35:00: Created Postgres migration `20261125000000_canonical_media_and_providers.sql` (`media_items`, `media_external_ids`, `playback_providers`, `provider_health`) and upgraded Dexie v2 + SQLite migrations to purge duplicate watchlist/catalog rows.
- 00:37:00: Updated `CatalogService` with `CrosswalkNormalizer`, AniList trending fetch, episode lists, and strict hero artwork filtering; added `/api/providers` & `/api/parties` endpoints to `moviebox-bridge` and `services/ml-api`.
- 00:40:00: Fixed all 8 confirmed Web UI bugs (`PosterFallback` badge strip, removed desktop Sync FAB, wrapped Sync mood chips + BYOK badge, dynamic `Watch (${quality})` CTAs, full `MediaDetailPage` with Season/Episode grid, live `/api/parties` in Admin & WatchPartyLobby).
- 00:42:00: Built lazy-loaded `<VelCinePlayer />` (`CinemaEmbedPlayer` with strict origin/source/Zod postMessage validation + `ArtPlayerEngine` wiring `Shaka Player` DASH `.mpd` & `hls.js` HLS) + unified `usePlaybackProgressReporter()`.
- 00:47:00: Verified full build & tests: 151/151 tests passed (84 `@velcine/db`, 7 `@velcine/providers`, 26 `@velcine/moviebox-bridge`, 25 `@velcine/web`, 9 `velcine-ml-api` Pytest); clean `pnpm -r typecheck` and lazy-chunked Vite build (`14.42s`).
- 01:22:00: Fixed all 5 live production bugs (Part 7 held per user directive):
  - Enforced real per-rail metadata filtering & live HTTP HEAD poster validation in `CatalogService` (`panIndia` Indian-only, `scifi` Sci-Fi-only, `anime` AniList-only, Top-10 `#1..#10`, *The Bodyguard* excluded = 0), added Home Genre Chip Bar & `See All ->` + paginated Load More in `ExploreCatalogView`.
  - Built full BOM/CRLF SRT & ASS->WebVTT converter (`SubtitleAggregator`) and CORS VTT proxy (`/api/proxy/subtitle`, HTTP 200 `text/vtt`), enforced `crossOrigin="anonymous"` + live WebVTT timestamp offset + OpenSubtitles fallback in `ArtPlayerEngine`, and added CineLite Embed subtitle guidance + 1-click MovieBox Direct switch.
  - Added `/api/catalog/:mediaType/:id/episodes` (`api.ani.zip` + AniList + Cinemeta) returning 170+ stills for Anime and TV seasons; fixed Anime `Episode X` display and upgraded 16:9 `InPlayerEpisodeDrawer`.
  - Upgraded `VelCinePlayer` engine switcher (`CineLite Embed`, `MovieBox-TUI`, `Stremio Addons`, `Direct HLS/DASH`, `Jellyfin Server`), per-engine badges, Custom Stream URL tester, and live footer engine badges.
  - Verified against live `:8080`, `:8787`, and `:5173` servers + 157/157 automated tests (29 `@velcine/web`, 28 `@velcine/moviebox-bridge`, 84 `@velcine/db`, 7 `@velcine/providers`, 9 Python Pytest).

- **[2026-11-24T20:15:30Z] Full TMDB v3/v4 Integration & Root `.env` Auto-Loader:**
  - Created `.env.example` and `services/moviebox-bridge/src/config/env.ts` (`loadWorkspaceEnv`, `getTmdbAuthConfig`, `hasTmdbConfigured`).
  - Updated `services/moviebox-bridge/src/server.ts` (`/api/health` `tmdbConfigured` + `/api/catalog/status`) and `services/moviebox-bridge/src/catalog/catalog-service.ts` (TMDB `/trending/movie/week`, `/movie/now_playing`, Pan-India/Sci-Fi/K-Drama `/discover`, transparent Hero `logoUrl` `/images`, IMDb->TMDB `/find`, episode stills, full `getDetails`).
  - Updated `apps/web/src/components/hero/SpotlightHero.tsx`, `HeroRotator.tsx`, and `catalogClient.ts` to render transparent PNG `logoUrl` with clean H1 fallback.
  - Verified: `pnpm -r typecheck` + `pnpm -r test` (`7` providers + `84` db + `30` moviebox-bridge + `30` web = `151/151` passed) + `pnpm --filter @velcine/web build` (`14.79s`).
- **[2026-11-24T20:20:00Z] Live TMDB Key Activation & CDN Resilience Fix:**
  - Moved user's TMDB key cleanly from `.env.example` to gitignored `.env`; cleared `.env.example`.
  - Added 2-attempt retry in `fetchTmdbJson` and skipped redundant CDN `HEAD` flood on verified `image.tmdb.org/t/p/` and `s4.anilist.co/` URLs in `catalog-service.ts`.
  - Verified `pnpm --filter @velcine/moviebox-bridge typecheck && vitest run` (`30/30` passed) and live `:8080` (`tmdbConfigured: true`, `HERO_COUNT: 4` with `The Batman` transparent PNG `logoUrl`, `TOP10_COUNT: 10`, `PANINDIA_COUNT: 6`, `DISCOVER_PANINDIA_TMDB: ['Kalki 2898-AD', 'Ramayana: Rise of a Legend', 'Jailer 2', 'RRR', 'Toxic']`, and Game of Thrones TMDB episode still `https://image.tmdb.org/t/p/w500/o4IX9Mm0kpLITVANJMx7inyEUaY.jpg`).

- **[2026-11-24T21:08:00Z] Clean Backend Reset, White-Label Rivo UI, Section Heroes, Player Fix & Playwright E2E:**
  - Inspected `https://rivo.st/`, `https://rivestream.ru/embed/docs`, `https://meowtv.ru/`, and `https://cinelite.xyz/` alongside user's Rivo reference screenshots (`SectionHeroRotator`, borderless poster hover cards, transparent title logos, and Crew & Cast circular portraits).
  - Fixed root `.env` resolution in `services/moviebox-bridge/src/config/env.ts` and `services/ml-api/src/core/config.py`; added `/api/engine/health` route + Vite rewrite; updated `/api/catalog/resolve-play` to HTTP `200` (`found: true/false`); added `/api/catalog/movies`, `/api/catalog/tv`, `/api/catalog/anime`, `/api/catalog/resolve-id`, `/api/search`, and `apps/web/public/favicon.svg`.
  - Replaced `images.metahub.space` paths when `TMDB_API_KEY` is active and enforced strict integer `tmdbId`/`anilistId` validation in `CinemaEmbedAdapter.buildUrl` + pre-resolution in `VelCinePlayer.tsx`.
  - Removed all user-facing plumbing leaks across `TubelightNavbar`, `GlobalSearchModal`, `VelCinePlayer`, `CinemaEmbedPlayer`, `MLMovieRail`, `MediaDetailPage`, `ExploreCatalogView`, `MovieDetailModal`, `TasteTunerModal`, `SubtitleEditorModal`, `UserVaultModal`, `PersonalLibraryView`, and `App.tsx`.
  - Fixed `VelCinePlayer` viewport clipping (bounded `max-h-[calc(100dvh-76px)]` + native Fullscreen button) and `GlobalSearchModal` closing (`X`, clickable `ESC`, `Escape` key, backdrop click).
  - Verified: `pnpm -r typecheck`, Vitest (`151/151`), Python Pytest (`9/9`), `pnpm --filter @velcine/web build` (`8.44s`), and Playwright Chromium E2E (`4/4` passed in `apps/web/e2e/velcine.spec.ts` covering 0 `/api/*` 404s, loaded artwork, section heroes, white-label leak scan, search close modes, player viewport + fullscreen, and detail season/episode rendering).
- **[2026-11-24T21:34:00Z] Rivo-Inspired Cinema UI Craft, 7 Native Discovery Pages & Live Catalog Pool/Canonical ID Fixes:**
  - Inspected `rivo.st` static HTML/CSS layout tokens only (`index.html`, `collections.html`, `compare.html`, `people.html`, `playlists.html`, `trending.html`, `search.html`, `download.html`) and implemented native React 19 + Tailwind v4 components with zero third-party JS/Next.js code and 100% white-label VelCine branding.
  - Added `.film-grain-overlay` SVG noise & `.cinema-surface` (`theme.css`), `Instrument Serif` typography (`index.html`), inline SVG `<RatingBadges />` (`apps/web/src/components/common/RatingBadges.tsx`), and single-line `TubelightNavbar` with compact `Browse` dropdown.
  - Built 7 native discovery pages + app download hub (`apps/web/src/pages/`): `GenrePage.tsx`, `TrendingPage.tsx`, `CollectionsPage.tsx`, `ComparePage.tsx`, `PeoplePage.tsx`, `PlaylistsPage.tsx`, `SearchPage.tsx`, and `DownloadPage.tsx`, plus backend discovery endpoints in `catalog-service.ts` & `server.ts` (`/api/catalog/genre/:type/:slug`, `/api/catalog/trending`, `/api/catalog/collections`, `/api/catalog/collections/:id`, `/api/catalog/people`, `/api/catalog/person/:id`, `/api/catalog/playlists`, extended `/api/search`).
  - Wired clickable collection banners & clickable Crew & Cast -> `/person/:id` in `MediaDetailPage.tsx`, `Quick Compare` actions, `See All ->` rail routing, and `View All Results ->` from `GlobalSearchModal.tsx`.
  - Fixed 1-card home rail collapse (updated `maxYearAllowed` in `catalog-service.ts` so 2026 TMDB releases pass filtering), fixed `Server 1: Unavailable` caused by `tmdb_` prefix leaking into `externalIds.tmdb` in `CrosswalkNormalizer` / `CinemaEmbedAdapter`, added 4-attempt `Connection: close` retry in `fetchTmdbJson()`, and returned `200 { found: false }` on `/api/catalog/meta/:type/:id` misses.
  - Verified: `pnpm -r typecheck` passed, `pnpm -r test` passed (`152/152` Vitest tests across 25 files), `pnpm --filter @velcine/web build` passed (`8.97s`), and Playwright Chromium E2E passed (`4/4` tests in `51.8s` against live `:5173`, `:8080`, and `:8787` servers).
- **[2026-11-25T04:23:00Z] Emergency Full-System Diagnosis, Deterministic Resolution Fixes & Zero-Mock Playwright Audit (`9/9`):**
  - Diagnosed live `:8080`, `:8787`, `:8000`, `:5173` runtime: verified `TMDB_API_KEY` loaded (`len 32`, TMDB `/trending/movie/week` HTTP `200`), logged missing `POST /api/providers/resolve` (`404`), `TitleToStreamResolver` picking wrong `:8787` hits (`"Interstellar Racing King"`), stale `canonicalItem` passed to `CinemaEmbedPlayer`, missing `/watch/:type/:id` reload hydration, nested `Promise.all` fragility in `CatalogService`, and `handleTabChange('sync')` blanking background pages.
  - Implemented `CanonicalStore` + disk Crosswalk cache (`.cache/velcine-crosswalk.json`), `GET /api/catalog/item/:id`, and `POST /api/providers/resolve` (`catalog-service.ts`, `server.ts`); added defensive ID prefix stripping in `crosswalk.ts`; replaced naive `:8787` `results[0]` fallback with title+year scored candidate ranking in `stream-resolver.ts`; converted `CatalogService` upstream calls to `Promise.allSettled` + pre-warmed `getHomeRails`/`getTrendingFeed` on boot.
  - Upgraded `VelCinePlayer.tsx` (cached `/api/providers/resolve` per `(id, season, episode)`, 0ms `Server 1` mount with verified IDs, fixed `resolvedCanonicalItem` prop, smart `triggerFailover` skipping unconfigured servers) and `App.tsx` (`/watch/` hard-reload hydration, `nonEmpty` rail guards, cross-ID watchlist deduplication, Sync AI overlay preservation), plus `scripts/dev-all.mjs` (`pnpm dev:all`).
  - Authored and verified zero-mock `apps/web/e2e/full-audit.spec.ts`: `9/9` passed (`1.4m`), saving proof screenshots (`home.png`, `movies.png`, `tv-detail.png`, `watch-working.png` in `apps/web/e2e/screenshots/`), `pnpm -r typecheck` passed, `pnpm -r test` passed (`152/152` Vitest), and `@velcine/web build` passed (`9.32s`).
- **[2026-11-25T05:01:02Z] Catalog Sync & Freshness Engine + Release Gate + Zero Cross-Rail Repeats (`10/10`):**
  - Added `GET /api/engine/catalog/latest` & `GET /api/engine/catalog/popular` to Rust `:8787` (`services/media-engine/src/main.rs`) harvesting MovieBox/4KHDHub/Dramachi (`8787_LATEST: 115`, `8787_POPULAR: 273`), rebuilt via `scripts/build_engine.ps1`, and restarted daemon.
  - Added `supabase/migrations/20261125000001_catalog_sync_release_fields.sql` (`release_date`, `has_direct_stream`, `provider_synced_at`, `bucket_tags`), `services/moviebox-bridge/src/catalog/catalog-sync-manager.ts` (6h scheduler, `:8787` + multi-page TMDB + AniList harvest, Crosswalk merge, disk + Supabase persistence), and `services/moviebox-bridge/src/catalog/page-rail-composer.ts` (`composeUniquePageRails`, `composeUniqueMoviesHub`, `composeUniqueTvHub`, `composeUniqueAnimeHub`, `isReleasedByDate`).
  - Wired `CatalogSyncManager` & unique hub/home composition + pre-warm caches into `catalog-service.ts`, added `POST /api/admin/catalog/sync`, `GET /api/admin/catalog/sync/status`, `sort` param on `/api/catalog/discover`, and `/api/admin` Vite proxy (`apps/web/vite.config.ts`).
  - Upgraded `SpotlightHero.tsx`, `MLMovieRail.tsx` (`COMING SOON`, `data-testid="rail-card"`), `ExploreCatalogView.tsx` (`latest`, `classics`, `sort`), `AdminControlModal.tsx` (`Catalog Management` tab + Force Sync CTA), `catalogClient.ts`, and `App.tsx` (11 disjoint Home rails + strict hubs + `/admin` initial routing).
  - Verified live: `424` unique synced items (`234` movies, `104` TV, `86` anime, `151` classics, `6` upcoming, `48` MovieBox-verified), `pnpm -r typecheck` passed, `pnpm -r test` passed (`155/155` Vitest across `26` files incl. `catalog-sync.test.ts`), `pnpm --filter @velcine/web build` passed (`9.62s`), and zero-mock `apps/web/e2e/full-audit.spec.ts` passed **`10/10` (`1.8m`)**.
- **[2026-11-25T06:28:00Z] 4-Pillar Donghua Engine, Strict Genre See More, Namespaced TMDB Verification Gate & Smart Failover (`11/11`):**
  - Added first-class Chinese Animation (`mediaSubtype: 'donghua'`, AniList `countryOfOrigin: 'CN'` RELEASING/POPULARITY/SCORE + TMDB `/discover/tv?with_genres=16&with_original_language=zh`, strict animation guard `isDonghuaItem` excluding live-action C-dramas), `GET /api/catalog/latest?type={all|movie|tv|anime|donghua}`, and 16 disjoint Home rails (`donghua`, `action`, `comedy`, `scifi`, `thriller`, `horror`, `romanceDrama`, `panIndia`, `classics`, `upcoming`, etc.).
  - Scoped `tmdb_movie`/`tmdb_tv` in `CrosswalkNormalizer` (`packages/providers`), `CinemaEmbedAdapter`, and `supabase/migrations/20261125000002_donghua_namespaced_ids_and_providers.sql`; bumped disk cache to v2; built `tmdb-http.ts` IPv4 HTTPS transport + `dns.setDefaultResultOrder('ipv4first')`, `verifyPlaybackIds()` auto-repair gate (`GET /api/catalog/verify-playback-ids/:id`), strict `evaluateCandidateMatch` scoring (`>= 0.78`, year ±1, no blind `results[0]`, top-3 `alternateCandidates`), and `TMDB Verified: OK (200)` boot logs on `:8080` and `:8000` (`services/ml-api/src/main.py`).
  - Added persistent `ProviderConfigStore` (`services/moviebox-bridge/src/providers/provider-store.ts`), 1-click `Switch Server` + alternate `Sources (N)` picker + status dots (`aria-hidden="true"`) + 8s stall watchdog (`VelCinePlayer.tsx`, `ArtPlayerEngine.tsx`), strict `/genre/:type/:slug` & `/anime?origin=CN|JP` & `/movies?region=pan-india` & `/tv?sort=latest` routing (`App.tsx`, `GenrePage.tsx`, `ExploreCatalogView.tsx`), and client/server `/api/providers/resolve` in-flight dedup + caching (`19ms` repeat resolves, zero HTTP/1.1 socket exhaustion).
  - Verified live: `641` unique synced items (`331` movies, `153` TV, `94` anime, `63` donghua, `214` classics, `3` upcoming, `48` MovieBox-verified), Comedy `See More` (`20` P1 / `20` P2 / `0` overlap), `pnpm -r typecheck` (`4/4` passed), `pnpm -r test` (`157/157` Vitest across `26` files), `pnpm --filter @velcine/web build` (`16.89s`), and zero-mock Playwright E2E `apps/web/e2e/full-audit.spec.ts` (**`11/11` passed in `2.9m`**).
- **[2026-11-25T06:48:00Z] STEP 1 & 2 PLAN — Multi-Audio Player + Sync AI Redesign + Footer/Legal + User/Admin Auth + Live Admin Dashboard:**
  - **Module 1 (Multi-Audio/Quality Player & Zero-404 Cleanup):**
    - *Plan:* Update `TitleToStreamResolver` (`stream-resolver.ts`) to query both `title` + `originalTitle`, strip trailing language/dub suffixes during scoring, group multi-audio variants + `dubs` into normalized `availableDubs` with direct per-dub stream URL resolution, order by user preference -> English -> Original, and prevent `"Unavailable"` whenever `>= 1` source exists. Add visible Audio Language & Quality controls in `VelCinePlayer.tsx` + `ArtPlayerEngine.tsx` (saving preference + preserving `currentTime` via seek-on-`loadedmetadata`, plus `CINELITE_SYNC_SETTINGS` `preferredQuality`/`preferredAudio` for Server 1), enforce `manifest.json` `resources` capability check in `StremioHttpAddonAdapter` (permanently stopping `v3-cinemeta.strem.io` 404s), and hide unconfigured addons/dev URL testers from default user Server Bar (moving them into Admin/Settings).
    - *Edge cases:* Timestamp loss on HTML5 source swap (capture `currentTime` in ref & seek in `loadedmetadata`/`canplay`); short-title false matches like `Your Fault` vs `Our Fault` when stripping tags; cold `:8787` timeouts >6s fixed via bounded 12s per-dub timeouts; React HMR + player unmounts.
  - **Module 2 (Sync AI Concierge UI/UX Redesign):**
    - *Plan:* Overhaul `SyncChatDrawer.tsx` with clean single-line header (`Sync AI`, status badge, `+ New Chat`, BYOK setup sheet toggle, `X` close), unified BYOK config sheet (`Gemini`, `Groq`, `OpenAI`, `OpenRouter`, model selector, encrypted local-vault indicator, 1-click key validation test), compact empty-state welcome + 4-6 cards, 85%+ conversation viewport height w/ tool badges + inline interactive 2:3 media cards (`Watch`, `+ Watchlist`, `Party`), and sticky auto-expanding composer w/ integrated Voice Mic & Send button.
    - *Edge cases:* Mobile viewport drawer overflow (use `h-[100dvh]`), unconfigured offline Web Speech API fallback, preserving existing `sync-ui.test.ts` contracts.
  - **Module 3 (Multi-Column Footer & 6 Legal/Support Pages):**
    - *Plan:* Build `Footer.tsx` (4 columns, hidden on `/watch/*`, `/admin*`, `/login`, `/signup`, zero Admin links, TMDB/AniList attribution) and 6 dedicated pages (`AboutPage`, `DmcaPage`, `PrivacyPage`, `TermsPage`, `ContactPage`, `FaqPage`) + backend `POST /api/reports/dmca` & `POST /api/reports/contact` persisted cleanly.
    - *Edge cases:* Form double-submits, validation feedback, mobile bottom-nav spacing (`pb-24 lg:pb-10`), white-label zero plumbing leakage.
  - **Module 4 (Remove Public Admin UI + User Auth `/login` & `/signup`):**
    - *Plan:* Remove `Admin & Engine Registry` from `TubelightNavbar` profile dropdown (and all public views); show active user identity + Sign Out or `Sign In` / `Create Account`; build `/login` & `/signup` UI (`Email+Password`, `Continue with Google`, `Continue as Guest`) backed by `POST /api/auth/{signup,login,logout}`, `GET /api/auth/me`, scrypt password hashing + signed HMAC-SHA256 JWT + automatic Dexie/localStorage guest-to-user merge (watchlist, watch progress, preferences).
    - *Edge cases:* Duplicate watchlist/progress rows on guest-to-user merge (deduplicate by canonical key & monotonic progress max); cross-tab logout cleanup; clear feedback when Google OAuth client env is unset locally.
  - **Module 5 (Dedicated `/admin/login` + RBAC + Migration + Live Traffic & Admin Console `/admin`):**
    - *Plan:* Add migration `supabase/migrations/20261125000003_auth_analytics_and_settings.sql` (`app_users`, `user_roles`, `analytics_events`, `site_settings`, `content_reports`, `admin_audit_logs`), atomic JSON+Supabase store (`services/moviebox-bridge/src/store/platform-store.ts`), `.env` bootstrap (`VELCINE_ADMIN_EMAIL`/`VELCINE_ADMIN_PASSWORD` + `pnpm admin:seed` + locked first-run setup when `0` admins exist), strict `requireAdmin` middleware (`401`/`403`) on EVERY `/api/admin/*` route, real first-party `/api/analytics/track` telemetry, and full `/admin` executive workspace (`Overview & Live Traffic`, `Site Settings` w/ live Announcement Banner / Maintenance Mode / Guest Browsing / Default Quality & Audio / Feature Flags, `Catalog Sync`, `Providers`, `Users & Roles`, `DMCA & Reports Inbox`, `Watch Parties`, `Audit Logs`) redirecting unauthenticated/non-admin visitors to `/admin/login`.
    - *Edge cases:* Existing `/api/admin/catalog/sync` & `/api/providers` calls from Admin tests/UI updated cleanly with admin Bearer token; `/admin` vs `/admin/login` reload preservation; zero hardcoded passwords in frontend.
- **[2026-11-25T13:59:00Z] COMPLETED MODULES 1–5 & FULL LIVE VERIFICATION (`16/16` Playwright E2E):**
  - **Module 1 (Multi-Audio/Quality Player & Zero 404s):** Updated `TitleToStreamResolver` (`services/moviebox-bridge/src/catalog/stream-resolver.ts`) with dual `title` + `originalTitle` search, dub-tag stripping + multi-word homophone guard (resolving *Our Fault* / *Culpa Nuestra* cleanly with `8` dubs & `4` qualities), `season=0&episode=0` movie stream handling + uncached miss retries; added `StremioHttpAddonAdapter` `manifest.json` resource guard eliminating `v3-cinemeta.strem.io` 404s; added `player-audio-select` & `player-quality-select` controls w/ timestamp preservation (`ArtPlayerEngine.tsx`, `CinemaEmbedPlayer.tsx`, `VelCinePlayer.tsx`, omitting empty `option.subtitle` on `Artplayer` init); hid unconfigured `Server 3` & dev `Server 4` by default.
  - **Module 2 (Sync AI Drawer Redesign):** Rewrote `apps/web/src/components/sync/SyncChatDrawer.tsx` with single-line non-wrapping header, inline BYOK sheet (`Gemini`/`Groq`/`OpenAI`/`OpenRouter`, model dropdown, key test), compact 6-suggestion empty state, 85%+ conversation viewport height w/ interactive media cards, and sticky Voice/Send `100dvh` composer.
  - **Module 3 (Footer & 6 Legal Pages):** Created `apps/web/src/components/layout/Footer.tsx` and `apps/web/src/pages/legal/{About,Dmca,Privacy,Terms,Contact,Faq}Page.tsx`, backed by `POST /api/reports/dmca` & `POST /api/reports/contact` and `apps/web/vite.config.ts` proxy updates.
  - **Module 4 (Remove Public Admin & User Auth):** Removed `Admin & Engine Registry` from `TubelightNavbar.tsx` dropdown; built `apps/web/src/services/authClient.ts` and `apps/web/src/pages/auth/AuthPage.tsx` (`/login`, `/signup`) w/ scrypt password hashing, signed HMAC JWT + HTTP-only cookie, Google OAuth URL endpoint, and Dexie Guest-to-User merge; added `authEpochRef` race guard in `apps/web/src/App.tsx`.
  - **Module 5 (Admin Auth, RBAC, Telemetry & Console):** Added `supabase/migrations/20261125000003_auth_analytics_and_settings.sql`, `services/moviebox-bridge/src/store/platform-store.ts`, `services/moviebox-bridge/src/scripts/admin-seed.ts` (`pnpm admin:seed` verified against `.env`), `apps/web/src/pages/admin/{AdminLoginPage,AdminDashboardPage}.tsx`, strict `requireAdmin` RBAC (`401`/`403`) on `/api/admin/*`, live `/api/analytics/track`, live `site_settings` Announcement Banner / Maintenance Mode reflection, and updated unit + live E2E tests (`providers-api.test.ts`, `sync-ui.test.ts`, `multi-engine-ui.test.ts`, `web.test.ts`, `production-bugs.test.ts`, `catalog-sync.test.ts`, `providers.test.ts`, `apps/web/e2e/full-audit.spec.ts`).
  - **Verified Commands (post-final edit):** `pnpm -r typecheck` (`4/4` packages passed), `pnpm -r test` (`159/159` Vitest tests across `26` files passed: `8` `@velcine/providers`, `84` `@velcine/db`, `36` `@velcine/moviebox-bridge`, `31` `@velcine/web`), `pnpm --filter @velcine/web build` (`2247` modules, `16.52s`), and `pnpm --filter @velcine/web exec playwright test e2e/full-audit.spec.ts --reporter=list` (**`16/16` passed in `3.3m`** against live `:5173`, `:8080`, `:8787` services).
- **[2026-11-25T14:22:54Z] Global Public Tunnel Enabled & Live Verified:**
  - Updated [apps/web/vite.config.ts](file:///c:/Users/rishy/Documents/App/Velcine/apps/web/vite.config.ts) (`host: true`, `allowedHosts: true` under `server`) so external tunnel Host headers proxy cleanly through `:5173` to `:8080` and `:8787` over relative `/api/*` routes.
  - Installed `Cloudflare.cloudflared` (`2026.11.2`) and started Quick Tunnel daemon (`task-4878`) exposing `https://consumer-aka-creatures-been.trycloudflare.com/`.
  - Verified live via external Chromium smoke check (`{"title":"VelCine — Cinema Streaming & Discovery","cards":207,"online":true,"errs":[],"fails":[]}`), HTTP `200` on `/`, `/api/catalog/home`, `/api/engine/health`, `/api/settings/public`, `pnpm --filter @velcine/web typecheck` (`tsc --noEmit` passed), and `pnpm --filter @velcine/web test` (`31/31` Vitest passed).
- **[2026-11-25T15:18:00Z] TASK C COMPLETE — Legal Sources, Live TV, Highlights Engine, Ambient Trailers & Full 19/19 E2E:**
  - **Step 0 (Docs & ADR 6):** Aligned Python `3.12` in `services/ml-api/pyproject.toml`, `MovieBox-TUI` (`MIT OR Apache-2.0`) across `docs/MOVIEBOX_TUI_FORENSICS.md` + `memory/{ARCHITECTURE_MAP,DECISIONS_ADR}.md`, deduplicated `services/` tree, and appended **ADR 6**.
  - **Step 1 (Legal Source Clients & Crosswalk):** Created token-bucket/circuit-broken `services/moviebox-bridge/src/catalog/sources/{source-client,anilist,jikan,tvmaze,iptv}.ts`; extended `packages/providers` (`ExternalIdSource`, `OfficialWatchLink`, `trailerYoutubeId`, `nextEpisodeAirDate`) & `CatalogService`/`CatalogSyncManager` (`watch/providers` `IN` + JustWatch links, AniList `externalLinks` + trailers + `idMal`, Jikan default-enabled adapter).
  - **Step 2 (Live TV Backend & Option 1B/2A):** Added `supabase/migrations/20261126000000_live_tv_and_highlights.sql`, `live-health-probe.ts`, `live-service.ts`, `/api/live/{channels,epg,manifest-proxy}` (UUID allowlist, zero open-proxy SSRF), and `/api/admin/{live/refresh,sources/status,sources/:source}`. Kept browser-blocked channels visible w/ `"Best on Android App"` badge (`780` India channels live) and hid EPG cleanly unless `EPG_XMLTV_URL` is configured.
  - **Step 3 (Automated Highlights & Schedulers):** Created `highlight-scorer.ts`, added staggered `CatalogSyncManager` schedulers (`30m`/`1h`/`6h`/`24h`), `highlights`/`airingThisWeek`/`thisYear`/`upcoming` countdowns in `PageRailComposer`, and `/api/catalog/{donghua,highlights}`.
  - **Step 4 (Universal Ambient Trailers, Pages & Admin Tab):** Created `AmbientTrailerBackdrop.tsx`, `OfficialWatchStrip.tsx`, `DonghuaPage.tsx` (`/donghua`), `LiveTvPage.tsx` (`/live`); wired into `HeroRotator.tsx`, `MediaDetailPage.tsx`, `TubelightNavbar.tsx` (`Donghua` + `Live TV` fitting cleanly within `1280px`), `AdminDashboardPage.tsx` (**Live TV & Sources** tab + Jikan toggle + EPG config), `App.tsx`, `MLMovieRail.tsx` (`countdownDays`), `AboutPage.tsx`, and `Footer.tsx` (TMDB/JustWatch/AniList/Jikan/TVMaze CC BY-SA 4.0/`iptv-org` attribution). Also fixed `packages/db/test/vault.test.ts` `'00'`/`'ff'` bit-flip determinism.
  - **Post-Final-Edit Verification:** `pnpm -r typecheck` (`4/4` passed), `pnpm -r test` (`174/174` Vitest across `29` files: `9` `@velcine/providers`, `84` `@velcine/db`, `46` `@velcine/moviebox-bridge`, `35` `@velcine/web`), `pnpm --filter @velcine/web build` (`2251` modules, `14.82s`), and `pnpm --filter @velcine/web exec playwright test e2e/full-audit.spec.ts --reporter=list` (**`19/19` passed in `4.4m`**).
- **[2026-11-25T16:33:00Z] UI POLISH, FAST TRAILERS, AMBIENT COLOR, FLOATING SYNC AI, STRICT SIMILARITY, MOVIE MAP & BLEND ML (PARTS 1–7) COMPLETE:**
  - **Part 1 (Fast Clean Trailers):** Added YouTube origin preconnects in `apps/web/index.html`, pre-resolved primary Hero trailers in `catalog-service.ts`, and refactored `AmbientTrailerBackdrop.tsx` (`isPrimaryHero` `0ms`/`250ms` settle, `scale-[1.18]` edge crop, strict `playerState === 1` PLAYING gate + `onError` suppression, fade before `pauseVideo`, visible high-priority backdrop `<img>`).
  - **Part 2 (Ambient Poster Color Wash):** Created `AmbientColorContext.tsx` (`16x16` offscreen canvas RGB sampler + genre palette fallback -> `0.22`-opacity viewport radial gradient + hovered poster rim glow) wired into `MLMovieRail.tsx`, `ExploreCatalogView.tsx`, and `App.tsx`.
  - **Part 3 (Streamlined Navbar & Library):** Removed standalone `Donghua`, `Collections`, and `• Online`/`Cloud & Offline Ready` chrome pills from `TubelightNavbar.tsx` and `PersonalLibraryView.tsx` while keeping `All | Japanese Anime | Donghua` tabs inside `/anime` (`/donghua` alias preserved), adding a `Collections` tab inside `Library`, and adding `Movie Map` + `Blend` to `Browse` and `Footer.tsx`.
  - **Part 4 (Floating Animated Sync AI):** Installed `motion` (`motion/react`), upgraded `SyncVoiceOrb.tsx` and redesigned `SyncChatDrawer.tsx` as a detachable floating glass spring drawer (`top-3 right-3 bottom-3 rounded-3xl`) with thinking step pills, staggered cards, `Map It` action, Escape/backdrop close, and unclipped `min-h-[48px]` composer.
  - **Part 5 (Cast Portraits & Strict Similarity):** Created `portrait-enrichment.ts` (TMDB `/person/{id}/images` + cached Wikipedia fallback) and `similarity-blend.ts`; upgraded `anilist.ts` (`characters`, `staff`, `fetchRecommendationsById`), `catalog-service.ts` (`aggregate_credits`, sorted cast profiles, `getSimilarTitles`), `server.ts` (`GET /api/catalog/similar/:mediaType/:id`), and `MediaDetailPage.tsx` (strict typed similarity rail + `Map It` button).
  - **Part 6 (Movie Map & Blend ML):** Created `MovieMapCanvas.tsx`, `MovieMapPage.tsx` (`/movie-map` 3D constellation graph), `BlendPage.tsx` (`/blend` Dual-Pick Blend), and `POST /api/ml/blend` in `server.ts` + `vite.config.ts` (`/api/ml` proxy) + `catalogClient.ts`.
  - **Post-Final-Edit Verification:** `pnpm -r typecheck` (`4/4` passed), `pnpm -r test` (`179/179` Vitest across `30` files: `9` `@velcine/providers`, `84` `@velcine/db`, `49` `@velcine/moviebox-bridge`, `37` `@velcine/web`), `pnpm --filter @velcine/web build` (`2685` modules, `17.00s`), and `pnpm --filter @velcine/web exec playwright test e2e/full-audit.spec.ts --reporter=list` (**`21/21` passed in `5.0m`**).
- **[2026-11-25T19:17:40Z] TRAILER ENGINE OVERHAUL, 1,000+ EPISODE NAVIGATOR, A/V SYNC FIX, CINEMATIC BLEND & 3D MOVIE MAP + REAL VISUAL QA HARNESS COMPLETE:**
  - **Part 1 (Official YouTube IFrame API Trailers):** Created `apps/web/src/utils/youtubeApi.ts` singleton loader and added `https://www.youtube.com/iframe_api` in `apps/web/index.html`. Rebuilt `AmbientTrailerBackdrop.tsx` without `playlist=` (zero `< || >` bleed), added `280ms`/`350ms` boot delay, `450ms` `PLAYING` settle gate, fade before `pauseVideo()` without unmounting player, `3.5s` watchdog, `useLayoutEffect` + `pagehide` `p.destroy()`, and `onAvailabilityChange` to hide dead Pause/Mute controls in `HeroRotator.tsx` & `MediaDetailPage.tsx`. Extended `catalog-service.ts` `include_video_language` and `15m` `detailCacheKey` cache.
  - **Part 2 (High-Scale 1,000+ Episode Navigator):** Fixed `catalog-service.ts` `ani.zip` parser (`absoluteEpisodeNumber || key` + deduplication -> unique `1..1,100+` episodes for *One Piece*). Created `EpisodeNavigator.tsx` (`50`-ep chunk tabs, Compact Grid `>30` vs Cards `<=30`, `Jump to Ep # or search title...`, `1 → N`/`N → 1` sort, single-string `Resume Ep` without SSR comment splitting) and wired into `MediaDetailPage.tsx` & `InPlayerEpisodeDrawer.tsx`.
  - **Part 3 (A/V Sync, Stream Ranking & Clean Header):** Updated `stream-resolver.ts` (H.264/AVC prioritized over HEVC, strict `mediaType`, blocked `0/0` fallback on TV/Anime), `VelCinePlayer.tsx` (`"Use Player Menu"` on Server 1, verified dub auto-switch `Server 1 -> Server 2` preserving `currentTime` + toast, hidden unconfigured Server 3/dev Server 4, responsive header fitting `1280px`), `ArtPlayerEngine.tsx` (`15s` stall watchdog + `isSwitchingStreamRef` guard), and `vite.config.ts` (`optimizeDeps.include`).
  - **Part 4 (Cinematic Blend Fusion & 3D Orbiting Movie Map):** Created `BlendFusionOverlay.tsx` and updated `BlendPage.tsx` (skippable ~4.2s fusion animation + preset canonical resolution + 5-col grid with `blendReason`). Upgraded `MovieMapCanvas.tsx` & `MovieMapPage.tsx` (`rAF` auto-orbit, `Pause/Resume Motion`, `minClear=132` dual-band equatorial clearance, collapse/bloom recenter, `More Like This` & `Blend With`).
  - **Part 5 (Real Media & Visual QA Harness):** Updated `playwright.config.ts` (`channel: 'chrome'`), added `apps/web/e2e/real-quality-gate.spec.ts` + `test:qa:visual` scripts + `stream-resolver.test.ts` (`3` tests) + `similarity-blend.test.ts` + `web.test.ts` (`20` tests), and hardened `full-audit.spec.ts`.
  - **Post-Final-Edit Verification:** `pnpm -r typecheck` (`4/4`), `pnpm -r test` (**`185/185` passed** across `31` files: `9` `@velcine/providers` `1.98s`, `84` `@velcine/db` `3.04s`, `52` `@velcine/moviebox-bridge` `8.73s`, `40` `@velcine/web` `3.59s`), `pnpm --filter @velcine/web build` (`2688` modules, `10.26s`), and `pnpm --filter @velcine/web exec playwright test e2e/full-audit.spec.ts e2e/real-quality-gate.spec.ts --reporter=list` (**`26/26` passed in `3.9m`**: `[QA Visual] Detail trailer (playing) settled in 6074ms`, `[QA Visual] Real <video> progression verified: t1=0.11s -> t2=2.77s`). Saved visual screenshots in `apps/web/e2e/screenshots/`.

## 2026-11-26T01:38:00Z — Zero-Tolerance Bug-Hunter Pass: Elimination of 1,000+ CORS Errors, Real WebSocket Watch Party, SPA Navigation & Live TV Teardown
- **Files Touched:**
  - `apps/web/src/context/AmbientColorContext.tsx`: Deleted 100% of client `new Image()` + `crossOrigin="anonymous"` canvas sampling on external TMDB/AniList CDNs. Wired server-side dominant color fallback and AniList GraphQL `coverImage.color`.
  - `services/moviebox-bridge/src/catalog/color-helper.ts`: Pure Node server dominant color extractor with file caching in `.cache/colors.json` and genre palette fallback.
  - `services/moviebox-bridge/src/catalog/sources/anilist.ts`: Added `color` to `coverImage` in AniList queries and mapped to `dominantColor`.
  - `services/moviebox-bridge/src/party/party-manager.ts`: Full WebSocket room manager on `/ws/party/:roomCode` broadcasting join/leave with exact participant counts, synchronized chat, playback sync, and reaction bursts.
  - `services/moviebox-bridge/src/server.ts`: Attached WebSocket server on `/ws/party/:roomCode`, added `GET /api/catalog/color`, updated `parties` endpoints.
  - `apps/web/vite.config.ts`: Added `/ws/party` WebSocket proxy.
  - `apps/web/src/components/party/WatchPartyTheater.tsx`: Removed all mock strings ("Sarah", "Alex", "wormhole", "48.2 MB", "P2P Relay", "NTP Drift"). Embedded live WebSocket client, real participant roster, synchronized chat, live reactions, copy invite link button, and real `<VelCinePlayer />`.
  - `apps/web/src/components/party/WatchPartyLobbyView.tsx`: Cleaned mock telemetry, wired join room and host party with route updates.
  - `apps/web/src/App.tsx`: Added global internal link click interception for SPA navigation without full-page reload, `popstate` history listener, and `/party/:roomCode` direct URL hydration.
  - `apps/web/src/components/player/ArtPlayerEngine.tsx`: Enforced unmount teardown (`hls.stopLoad(); hls.detachMedia(); hls.destroy(); video.src = ''; video.load();`) to eliminate stream leaks.
  - `apps/web/src/pages/LiveTvPage.tsx`: Added unmount cleanup clearing active channel, lazy-loading channel logos with monogram fallback on error.
  - `apps/web/src/components/AmbientTrailerBackdrop.tsx`: Set `YOUTUBE_HOST = 'https://www.youtube.com'` with client origin to eliminate `postMessage` origin mismatch.
  - `scripts/scan-fake-ui.mjs`: Gate 1 scanner for forbidden mock patterns, client canvas sampling, and un-intercepted page reloads.
  - `apps/web/e2e/zero-tolerance-audit.spec.ts`: Gate 2 Playwright test suite (0 CORS errors, 0 full-page reloads, 0 stream leaks after unmount, real 2-browser multi-tab Watch Party E2E, 1280px overflow checks).
  - `package.json` & `apps/web/package.json`: Wired `pnpm test:hunter`.
- **Verification & Test Results:**
  - `node scripts/scan-fake-ui.mjs`: **PASS (0 forbidden mock patterns)**
  - `pnpm -r typecheck`: **PASS (4/4 packages green)**
  - `pnpm -r test`: **PASS (185/185 tests green across 31 files)**
  - `pnpm --filter @velcine/web build`: **PASS (built in 9.83s, 2688 modules)**
  - `pnpm test:hunter`: **PASS (4/4 tests green in 39.4s)**
  - `pnpm --filter @velcine/web exec playwright test e2e/full-audit.spec.ts`: **PASS (21/21 tests green in 4.0m)**
  - Proof screenshot saved: `apps/web/e2e/screenshots/party-real-2users.png` (71,158 bytes)

## 2026-11-26T11:25:00Z — Pre-Part-7 Full-Stack Software Testing Suite & Exhaustive Site Audit
- **Files Created & Touched:**
  - `scripts/check-connections.mjs`: Automated pre-flight connectivity audit checking 11 local services and live external APIs (:5173, :8080, :8787, TMDB, AniList, TVMaze, IPTV-org, Dexie/SQLite fallback) with clean CLI formatting and `--json` support.
  - `scripts/scan-secrets.mjs`: Automated secret scanner preventing API key and JWT secret leaks in client bundles.
  - `scripts/run-perf-load.mjs`: Autocannon HTTP load testing against Express backend and Rust media engine, plus 10-client concurrent WebSocket room synchronization benchmark.
  - `scripts/run-release-gate.mjs`: 10-Gate comprehensive release pipeline orchestrator executing all verification suites sequentially.
  - `services/moviebox-bridge/src/proxy/ssrf-guard.ts`: Production SSRF defense blocking loopback, AWS/GCP metadata (`169.254.169.254`), and RFC1918 private subnets.
  - `services/moviebox-bridge/test/api-security-contract.test.ts`: Supertest API contract testing health endpoints, auth lifecycle, duplicate email 400 rejection, session verification, admin RBAC (401/403/200), and SSRF protection.
  - `apps/web/e2e/a11y-audit.spec.ts`: Playwright `@axe-core/playwright` WCAG 2.1 AA accessibility audit across 5 core views (Home, Live TV, Admin Login, Privacy, Contact).
  - `apps/web/e2e/complete-site-crawl.spec.ts`: Playwright crawl verifying 20 desktop routes, 7 mobile routes, auth registration & login, admin dashboard tabs, player iframe, real 2-user WebSocket room, and legal forms.
  - `package.json`: Wired `test:preflight`, `test:static`, `test:unit`, `test:api`, `test:e2e:all`, `test:a11y`, `test:perf`, `test:release-gate`.
  - `reports/pre-android-qa-report.md`: Formal Go / No-Go QA Release Report.
- **Verification & Test Results:**
  - `pnpm test:preflight`: **PASS (11/11 services checked, 100% critical endpoints online)**
  - `pnpm test:static`: **PASS (0 type errors, 0 fake UI mocks, 0 leaked credentials)**
  - `pnpm test:api`: **PASS (78/78 tests passed, 26/26 in security contract)**
  - `pnpm test`: **PASS (185/185 Vitest unit & integration tests across 4 packages)**
  - `services/ml-api pytest`: **PASS (9/9 Python ML unit tests passed in 0.8s)**
  - `services/media-engine cargo test`: **PASS (Rust Axum bridge unittests clean)**
  - `pnpm test:perf`: **PASS (282.0 req/s on :8080, 249.7 req/s on :8787, 10 concurrent WS clients synced)**
  - `pnpm test:a11y`: **PASS (5/5 pages passed, 0 critical WCAG 2.1 AA violations)**
  - `pnpm test:hunter`: **PASS (4/4 zero-tolerance tests passed: 0 CORS, 0 reloads, 0 leaks, 2-user WS room)**
  - `pnpm --filter @velcine/web exec playwright test e2e/complete-site-crawl.spec.ts`: **PASS (6/6 tests passed across 24+ routes)**
  - `pnpm test:release-gate`: **PASS (All 10 verification gates passed 100% in 274.0s)**
- **Verdict:** **VERIFIED GO FOR PART 7 (ANDROID)**

## 2026-11-26T13:30:00Z — PART 7: Complete Auto-Updating Android App (Capacitor 8 + Self-Hosted OTA + FTS5 + Downloads + PiP + Deep Links)
- **Plugin Version Matrix:**
  - `@capacitor/core`: `^8.6.3`
  - `@capacitor/cli`: `^8.6.3` (devDependencies)
  - `@capacitor/android`: `^8.6.3`
  - `@capacitor-community/sqlite`: `^8.1.1`
  - `@capgo/capacitor-updater`: `^8.54.2` (`autoUpdate: false`, self-hosted backend manifests)
  - `@capacitor/filesystem`: `^8.1.5`
  - `@capacitor/network`: `^8.0.1`
  - `@capacitor/screen-orientation`: `^8.0.2`
  - `@capacitor/status-bar`: `^8.0.4`
  - `@capacitor/app`: `^8.0.2`
- **Architecture Plan:**
  - **Module 1 (Scaffold):** `capacitor.config.ts`, `npx cap add android`, cinema splash `#08090C`, `AndroidManifest.xml` (PiP, deep links `velcine://` & `https://velcine.app/*`, network security config).
  - **Module 2 (Self-Hosted OTA):** `services/moviebox-bridge/src/ota/ota-service.ts`, `GET /api/ota/manifest`, `GET /api/ota/bundles/:filename`, `POST /api/admin/ota/publish`, `POST /api/admin/ota/rollback`, `scripts/publish-ota.mjs`, `apps/web/src/native/otaUpdater.ts` (`notifyAppReady`, non-intrusive toast, background download).
  - **Module 3 (SQLite FTS5 & Biometric Vault):** FTS5 virtual table on `catalog_fts` in `android-sqlite.ts`, `apps/web/src/native/nativeDatabase.ts`, offline search in Sync AI, device-local secure key vault.
  - **Module 4 (Media, Downloads, PiP & Bridge):** `downloadManager.ts` (large files to `@capacitor/filesystem`, metadata in SQLite, SHA-256 integrity), `nativePlayerControls.ts` + `VelCinePipPlugin.kt`, `nativeAppBridge.ts` (hardware back, deep links, server QR pairing), `runtimeConfig.ts` (API/WS origin resolution), upgraded `DownloadPage.tsx`.
  - **Module 5 (Verification & Honest Gradle):** Vitest suites (`ota-service.test.ts`, `native-bridge.test.ts`), full regression test pass (`test:static`, `test:api`, `test:hunter`), `cap sync android`, and honest JDK/Android SDK check.
- **Files Created & Touched:**
  - `apps/web/capacitor.config.ts`: Configured `appId: 'com.velcine.app'`, `appName: 'VelCine'`, `webDir: 'dist'`, `backgroundColor: '#08090C'`, `CapacitorUpdater: { autoUpdate: false }`.
  - `apps/web/android/`: Complete native Android project generated via `cap add android` with all 7 plugins registered.
  - `apps/web/android/app/src/main/res/values/colors.xml`: Cinema `#08090C` dark splash background & `#E11D48` accents.
  - `apps/web/android/app/src/main/res/xml/network_security_config.xml`: Permitted localhost/LAN HTTP in debug while enforcing HTTPS.
  - `apps/web/android/app/src/main/AndroidManifest.xml`: PiP `android:supportsPictureInPicture="true"`, intent filters for `velcine://` and `https://velcine.app/*`, network security config.
  - `apps/web/android/app/src/main/java/com/velcine/app/MainActivity.java`: Registered `VelCinePipPlugin.class`.
  - `apps/web/android/app/src/main/java/com/velcine/app/VelCinePipPlugin.java` & `VelCinePipPlugin.kt`: Picture-in-picture plugin with `isSupported` and `enterPictureInPicture`.
  - `apps/web/src/config/runtimeConfig.ts`: `isNativeApp()`, `getServerOrigin()`, `setServerOrigin()`, `getApiBaseUrl()`, `getWsBaseUrl()`.
  - `services/moviebox-bridge/src/ota/ota-service.ts`: `OtaService` with semver comparison, manifest retrieval, path-traversal guard, rollbackChannel, and file SHA-256 computation.
  - `services/moviebox-bridge/src/server.ts`: Mounted `/api/ota/manifest`, `/api/ota/bundles/:filename`, `/api/ota/apk/latest`, `/api/admin/ota/overview`, `/api/admin/ota/publish`, `/api/admin/ota/rollback`.
  - `scripts/publish-ota.mjs`: Flat zip packager (`index.html` at root), size & SHA-256 computation, registrar in `.cache/ota-releases.json` (`pnpm ota:publish`).
  - `apps/web/src/native/otaUpdater.ts`: Client OTA engine calling `CapacitorUpdater.notifyAppReady()`, background download, update ready callback.
  - `packages/db/src/adapters/android-sqlite.ts`: Added `catalog_fts` FTS5 virtual table + LIKE fallback, implemented `search()`.
  - `apps/web/src/native/nativeDatabase.ts`: Bridged `@capacitor-community/sqlite` with `ISQLiteDriver` and offline search.
  - `apps/web/src/native/downloadManager.ts`: File downloader to `@capacitor/filesystem` `Directory.Data`, SHA-256 verification, and metadata persistence.
  - `apps/web/src/native/nativePlayerControls.ts`: Fullscreen landscape locking, status bar hide/show, picture-in-picture triggering.
  - `apps/web/src/native/nativeAppBridge.ts`: Deep link parser (`velcine://` & universal links), hardware back double-tap exit, QR server pairing.
  - `apps/web/src/pages/DownloadPage.tsx`: Live OTA manifest card, direct APK download button, QR pairing card, and PWA install CTA.
  - `apps/web/src/pages/LiveTvPage.tsx`: Renders `"Native Stream Ready"` badge when native, keeping `"Best on Android App"` on web.
  - `apps/web/src/pages/admin/AdminDashboardPage.tsx`: Added dedicated "OTA & Mobile Updates" tab with channel status, rollback triggers, and bundle release table.
  - `apps/web/src/App.tsx`: Mounted `otaUpdater.init()` and `nativeAppBridge.init()`, rendered floating OTA update banner with "Apply Now" button.
  - `services/moviebox-bridge/test/ota-service.test.ts`: Supertest API contract testing manifest, traversal rejection, APK 404 shape, and admin publish/rollback.
  - `apps/web/test/native-bridge.test.ts`: Unit tests verifying deep link routing, QR pairing parsing, and origin resolution.
- **Verification Results:**
  - `pnpm test:static`: **PASS (0 type errors across monorepo, 0 fake UI mocks, 0 leaked credentials)**
  - `pnpm test:api`: **PASS (87/87 tests passed across 14 test suites)**
  - Full Monorepo Vitest Suites: **PASS (228/228 tests passed across 34 files in all 4 packages)**
  - `pnpm test:hunter`: **PASS (4/4 zero-tolerance tests passed: 0 CORS, 0 reloads, 0 leaks, 2-user WS room)**
  - `pnpm --filter @velcine/web build`: **PASS (built in 19.81s, 2699 modules transformed)**
  - `npx cap sync android`: **PASS (7 Capacitor plugins synced into Android project in 0.73s)**
  - `pnpm ota:publish`: **PASS (`velcine-web-0.1.0.zip` [812,693 bytes, SHA-256: `e44ed8b9...`] registered)**
  - **Honest Tooling Audit:** JDK & Android SDK are not installed on the host environment (`JAVA_HOME` and `ANDROID_HOME` unset). All 9 Kotlin, Java, Gradle, and Manifest files are validated on disk. Exact commands to compile `velcine-debug.apk` once JDK/SDK are installed:
    ```powershell
    cd apps/web/android
    .\gradlew.bat assembleDebug
    ```

## 2026-11-26T19:10:00Z — Onboarding Guide Tour, 5 Cinema Themes, Standalone Bridge Mode & Admin Genre Dashboard
- **Files Created & Touched:**
  - `apps/web/src/components/onboarding/WelcomeGuideTour.tsx`: Created Netflix-style spotlight cutout tour with 5 steps (Search, Sync AI, Catalog & Live TV, Watch Party & Library, Themes & Server Bridge), auto-triggering once for new visitors (`velcine_guide_completed_v1`), safe route filter (omitted on `/watch/*` and `/admin/*`), and `replayWelcomeTour()`.
  - `apps/web/src/context/ThemeContext.tsx`: Created theme context provider defining 5 curated themes (`velcine-default`, `rivo-noir`, `cyber-neon`, `horizon-light`, `forest-lounge`), syncing HTML `data-theme` attribute and meta `theme-color`, with safe fallback when used outside provider.
  - `apps/web/src/styles/theme.css`: Added CSS custom property overrides for all 5 themes with high-contrast accessibility and zero purple-AI gradients.
  - `apps/web/src/config/runtimeConfig.ts`: Added `isStandaloneMode()`, `testServerConnection(targetUrl?)` measuring round-trip latency against `/api/health`, and custom bridge origin persistence.
  - `apps/web/src/pages/DownloadPage.tsx`: Added "Connect Website / Bridge Instance" card with live connection tester, online/offline latency badge, and server origin persistence.
  - `apps/web/src/components/navbar/TubelightNavbar.tsx`: Added 5-theme picker with active indicator and "Replay App Tour" button in the Profile dropdown.
  - `apps/web/src/pages/legal/FaqPage.tsx`: Added "Replay App Tour" banner with direct launcher.
  - `apps/web/src/App.tsx`: Mounted `<ThemeProvider>` root wrapper and `<WelcomeGuideTour />`.
  - `apps/web/src/pages/admin/AdminLoginPage.tsx`: Added password visibility toggle (`Eye`/`EyeOff`), operator seed reference box, and error alerts.
  - `services/moviebox-bridge/src/store/platform-store.ts`: Extended `getAnalyticsSummary()` to calculate `mostWatchedGenres` with counts and percentage shares.
  - `apps/web/src/pages/admin/AdminDashboardPage.tsx`: Rendered "Most-Watched Genres & Audience Insights" card in Overview section (`data-testid="audience-genre-insights"`).
  - `scripts/generate-brand-assets.mjs`: Verified center emblem constrained to ~65% safe center zone; generated all 5 master PNGs cleanly.
  - `apps/web/test/onboarding-theme-bridge.test.ts`: Authored comprehensive test suite for themes, tour lifecycle, standalone mode, and bridge ping.
  - `apps/web/e2e/tour-and-themes.spec.ts`: Authored Playwright E2E suite verifying 5-step tour lifecycle, multi-theme switching, and live bridge testing.
- **Verification Results:**
  - `pnpm test:static`: **PASS (0 type errors, 0 fake UI mocks, 0 leaked credentials)**
  - `pnpm test:api`: **PASS (89/89 tests passed across 14 test suites)**
  - Monorepo Unit Tests: **PASS (244/244 Vitest tests passed across all 4 packages)**
  - `pnpm --filter @velcine/web build`: **PASS (built in 24.78s, 2751 modules)**
  - `npx cap sync android`: **PASS (all 15 Capacitor plugins synced into Android project in 2.69s)**
  - Playwright E2E (`tour-and-themes.spec.ts`): **PASS (3/3 tests passed in 39.4s)**

- **Files Created & Touched:**
  - `apps/web/src/native/haptics.ts`: Added light, medium, heavy, notification, warning, error, selection haptics with kill-switch and web graceful fallback.
  - `apps/web/src/native/mediaExperience.ts`: KeepAwake integration, standard Web MediaSession API metadata/controls, and brightness controls.
  - `apps/web/src/native/nativeActions.ts`: Native Share sheet, Capacitor barcode QR scanner, biometric authentication gate, and local download/reminder notifications.
  - `apps/web/src/native/otaUpdater.ts`: Multi-source manifest fetching, 3 rollout strategies (`silent`, `prompt`, `mandatory`), minimum native APK version guard, and launch device heartbeat.
  - `apps/web/android/app/src/main/res/xml/shortcuts.xml` & `strings.xml`: 4 native launcher shortcuts (`continue_watching`, `live_tv`, `sync_ai`, `search`).
  - `scripts/generate-brand-assets.mjs`: Pure Node PNG generator producing `#08090C`, `#E11D48`, and `#F59E0B` master assets in center 66%.
  - `apps/web/android/app/src/main/res/drawable/ic_launcher_monochrome.xml`: Material You monochrome adaptive icon vector drawable.
  - `apps/web/src/components/navbar/TubelightNavbar.tsx`: Standardized 44px touch targets, mobile top header (< 1024px), and floating mobile 5-tab bottom nav with Crimson indicator pill and haptic feedback.
  - `.github/workflows/ota-auto-publish.yml`: Automated CI/CD live OTA bundle builder on push to main or workflow dispatch.
  - `services/moviebox-bridge/src/ota/ota-service.ts`: Extended with `rolloutMode`, `minNativeVersion`, `getAdminOverview()`, and `setRolloutSettings()`.
  - `services/moviebox-bridge/src/store/platform-store.ts`: Added device heartbeats store, mobile fleet telemetry, and extended `featureFlags` with mobile kill-switches.
  - `services/moviebox-bridge/src/server.ts`: Mounted `POST /api/admin/ota/settings`, `POST /api/analytics/device-heartbeat`, and `GET /api/admin/mobile/fleet`.
  - `apps/web/src/pages/admin/AdminDashboardPage.tsx`: Collapsible mobile navigation drawer (< 1024px), fleet telemetry cards, rollout mode selector, min native version guard, and mobile feature kill-switches.
  - `apps/web/src/components/player/ArtPlayerEngine.tsx`: KeepAwake lifecycle, MediaSession controls, double-tap seek haptics, and left/right touch swipe gestures for brightness & volume with sleek glass HUD pill.
  - `services/moviebox-bridge/test/ota-service.test.ts`: Added test cases for rollout mode updates, device heartbeats, and mobile fleet telemetry with RBAC.
  - `apps/web/test/native-bridge.test.ts`: Added test cases for semver comparison, OTA channels, native binary guards, haptics, brightness, and native share.
- **Verification Results:**
  - `pnpm test:static`: **PASS (0 type errors, 0 fake UI mocks, 0 leaked credentials)**
  - `pnpm test:api`: **PASS (89/89 tests passed across 14 test suites)**
  - Monorepo Unit Tests: **PASS (236/236 Vitest tests passed across all 4 packages)**
  - `pnpm test:hunter`: **PASS (4/4 zero-tolerance tests passed: 0 CORS, 0 reloads, 0 leaks, 2-user WS room)**
  - Playwright Mobile Viewport: **PASS (390×844 core pages crawl passed in 1.3m)**
  - `pnpm --filter @velcine/web build`: **PASS (built in 44.57s, 2749 modules)**
  - `npx cap sync android`: **PASS (all 15 Capacitor plugins synced into Android project)**
  - `pnpm ota:publish`: **PASS (`velcine-web-0.1.0.zip` [927,550 bytes, SHA-256: `d62d529b...`] registered in `.cache/ota-releases.json`)**






## 2026-11-27T12:50:00Z — Bug-Hunter E2E Hardening, Donghua Engine, Catalog Multi-Row Depth & Admin Key Audit
- **Files Created & Touched:**
  - `services/moviebox-bridge/src/catalog/sources/bangumi.ts`: Created Bangumi API client implementing `fetchSubject` and `searchSubjects` with Zod validation, token bucket rate limiter (5 req/sec), custom `User-Agent: VelCine/1.0`, and optional `BANGUMI_ACCESS_TOKEN`.
  - `services/moviebox-bridge/src/catalog/sources/source-client.ts`: Added `bangumi` to `LegalSourceId`, `DEFAULT_SOURCE_CONFIGS`, and enabled source map.
  - `services/moviebox-bridge/src/catalog/catalog-sync-manager.ts`: Integrated `fetchBangumiDonghuaPool` into `runSync` pipeline and supported `bangumi` in `ForceSyncOptions`.
  - `services/moviebox-bridge/src/store/platform-store.ts`: Fixed admin login password matching to support trimmed inputs and synchronize disk/env snapshots on password mismatch.
  - `apps/web/src/pages/admin/AdminLoginPage.tsx`: Trimmed admin login inputs before calling `AuthClient.login`.
  - `services/moviebox-bridge/src/server.ts`: Mounted RBAC endpoint `GET /api/admin/config/api-keys` returning boolean configuration status for all 10 env keys with zero secret leakage.
  - `apps/web/src/pages/admin/AdminDashboardPage.tsx`: Added "API Keys & Connection Health" card (`data-testid="admin-api-keys-card"`) in Providers section showing live connection badges and direct acquisition links.
  - `apps/web/src/components/AmbientTrailerBackdrop.tsx`: Implemented `globalActiveAmbientId` singleton coordinator and subscription listeners so only ONE ambient YouTube iframe can be active across the app, passing `origin` and `widget_referrer`.
  - `apps/web/src/components/details/MediaDetailPage.tsx`: Gated ambient background trailer so it suppresses when `isFullTrailerOpen` is active.
  - `apps/web/src/components/movies/MLMovieRail.tsx`: Added `isDonghua` vs `isAnime` detection and renders emerald `DONGHUA` vs velvet `ANIME` badges.
  - `apps/web/src/App.tsx`: Added interactive genre filter bars, expanded `/movies` and `/tv` with fallback pools for immediate multi-row rendering, added mixed Anime + Donghua rails, and dedicated Donghua showcase hub on `/anime?origin=CN`. Fixed Watch Party room hydration on mount.
  - `apps/web/src/components/party/WatchPartyLobbyView.tsx`: Added robust fallback to theatrical movies when creating watch party before catalog pool finishes loading.
  - `apps/web/src/components/party/WatchPartyTheater.tsx`: Added `data-testid="party-room-code-badge"` for unambiguous test verification.
  - `apps/web/e2e/zero-tolerance-audit.spec.ts`: Added Test 5 (Zero Console Errors, Zero postMessage Origin Errors, and Zero Unexpected 401/500 across routes) and Test 6 (Multi-Row Depth & Donghua Showcase Validation).
- **Verification Results:**
  - `pnpm test:static`: **PASS (0 type errors, 0 fake UI mocks, 0 leaked credentials)**
  - `pnpm test:api`: **PASS (89/89 tests passed across 14 test suites)**
  - Monorepo Unit Tests: **PASS (244/244 Vitest tests passed across all 4 packages)**
  - `pnpm --filter @velcine/web build`: **PASS (built in 53s, 2751 modules)**
  - `npx cap sync android`: **PASS (15 Capacitor plugins synced into Android project)**
  - `pnpm test:hunter`: **PASS (6/6 zero-tolerance tests passed: 0 CORS, 0 leaks, 2-user synced WS room, viewport bounds, 0 console/origin/401 errors, multi-row catalog depth)**

## 2026-11-27T17:22:00Z — Admin Force Password Seed & Watch Party Mobile Polish
- **Files Touched:**
  - `services/moviebox-bridge/src/config/env.ts`: Updated `loadWorkspaceEnv` to allow overwriting existing environment variables when `force = true`.
  - `services/moviebox-bridge/src/store/platform-store.ts`: Added `options?: { forcePassword?: boolean }` to `ensureEnvAdminBootstrap` to force-hash and update credentials on disk.
  - `services/moviebox-bridge/src/scripts/admin-seed.ts`: Called `ensureEnvAdminBootstrap({ forcePassword: true })` and formatted confirmation message.
  - `apps/web/src/App.tsx`: Added explicit `setActivePartyRoomCode(code)` and `setIsPartyHost(false)` inside initial route watch party hydration effect.
  - `apps/web/src/components/party/WatchPartyTheater.tsx`: Added collapsible mobile chat drawer toggle and streamlined mobile top bar.
  - `apps/web/src/components/player/VelCinePlayer.tsx`: Supported `LazyCinemaEmbedPlayer` in watch party mode and optimized mobile control wrapping.
- **Verification Results:**
  - `pnpm admin:seed`: **PASS (admin@velcine.com role=admin, passwordUpdated=true, totalAdmins=2)**
  - Direct HTTP & Vite Proxy `/api/auth/login`: **PASS (200 OK with admin token for admin@velcine.com / velcine1410)**
  - `pnpm test:static`: **PASS (0 type errors, 0 forbidden mocks, 0 leaked credentials)**
  - `pnpm test:hunter`: **PASS (6/6 zero-tolerance tests passed in 2.4m)**

## 2026-11-27T19:00:00Z — Watch Party Search & WebRTC Voice/Cam, All-Genre Rails, FuzzyCritterFooter, PathDrawing Loader & 4 Brand Logos
- **Files Created & Touched:**
  - `apps/web/src/components/brand/VelCineLogo.tsx` & `apps/web/src/context/BrandContext.tsx`: Built 4 selectable VelCine vector emblems (`vanguard-blade` modeled on the crimson-gold winged crest, `crimson-prism`, `cinema-aperture`, `crown-projector`) plus custom GIF/image URL support, removing the red brand dot across `TubelightNavbar.tsx`, `Footer.tsx`, and `AuthPage.tsx`.
  - `services/moviebox-bridge/src/store/platform-store.ts` & `apps/web/src/pages/admin/AdminDashboardPage.tsx`: Added `brandLogoPreset` and `brandCustomLogoUrl` to `SiteSettingsConfig` and mounted the 4-Logo + Custom GIF uploader panel in Admin Dashboard -> Global Website Configuration.
  - `scripts/generate-brand-assets.mjs` & `apps/web/public/favicon.svg`: Regenerated 1024x1024 PNG master icons, 2732x2732 splash, favicon, and 74 Android adaptive mipmap/drawable resources via `npx capacitor-assets generate --android`.
  - `apps/web/src/components/ui/fuzzy-critter-footer.tsx`, `apps/web/src/components/layout/Footer.tsx`, & `apps/web/src/styles/theme.css`: Installed `three` + `@types/three`, mapped `--color-*` design tokens across all 5 VelCine themes, and integrated interactive 3D critter footer with SPA routing.
  - `apps/web/src/components/ui/path-drawing-portfolio-hero.tsx`, `apps/web/src/components/common/VelCineLoader.tsx`, `VelCinePlayer.tsx`, `CinemaEmbedPlayer.tsx`, `CineLitePlayer.tsx`, `ArtPlayerEngine.tsx`, & catalog route pages: Integrated path-drawn `VelCine` SVG loader across `page`, `choosing-server`, and `video` states.
  - `services/moviebox-bridge/src/party/party-manager.ts`, `server.ts`, `WatchPartyLobbyView.tsx`, `WatchPartyTheater.tsx`, & `App.tsx`: Added public party search (`?q=` + client filter), private room visibility filtering, clean distraction-free theater UI, WebRTC voice & camera P2P signaling (`rtc_offer`, `rtc_answer`, `rtc_ice_candidate`, `media_state`, `host_mute_all`), StrictMode-safe WS close check, Pre-Flight Preview & 3s Countdown Confirmation modal, and 1-click `Cut Mic & Cam` panic switch (`[M]` shortcut).
  - `services/moviebox-bridge/src/catalog/page-rail-composer.ts` & `apps/web/src/services/catalogClient.ts`: Added `allGenres` per-genre rails across `/movies`, `/tv`, and `/anime` while preserving strict global deduplication on Home/Search/Explore.
- **Verification Results:**
  - `pnpm test:static`: **PASS** (0 type errors across all 4 packages, 0 forbidden mocks, 0 hardcoded secrets)
  - `pnpm -r test`: **PASS** (244/244 tests passed: providers 9/9, db 84/84, web 62/62, moviebox-bridge 89/89)
  - `pnpm --filter @velcine/web build`: **PASS** (built in 15.38s, 2761 modules)
  - `npx cap sync android`: **PASS** (15 Capacitor plugins synced)
  - `pnpm test:hunter`: **PASS** (6/6 zero-tolerance tests green)

## 2026-11-28T13:25:00Z — VelCine Pass 1: Footer Audit, Taste Profile, 60fps Movie Map, Blend Engine, Compare UI & Smooth Loader
- **Files Created & Touched:**
  - `apps/web/src/components/ui/fuzzy-critter-footer.tsx`, `apps/web/src/styles/theme.css`, `AboutPage.tsx`, `PrivacyPage.tsx`, `TermsPage.tsx`, `ContactPage.tsx`, `DmcaPage.tsx`, `FaqPage.tsx`, `KeyboardShortcutsModal.tsx`, & `services/moviebox-bridge/src/catalog/catalog-service.ts`: Added clean `data-testid` hooks to every footer link, updated `.cinema-surface` and legal/support pages + shortcuts modal to respect all 5 CSS-token themes, and added AniList `countryOfOrigin` + local fallback merging to `searchCatalog` so Movies, TV, Anime, and Donghua all resolve seamlessly.
  - `apps/web/src/utils/tasteProfile.ts`, `tasteProfile.test.ts`, `UserVaultModal.tsx`, `TasteTunerModal.tsx`, `App.tsx`, & `apps/web/test/web.test.ts`: Implemented real Dexie/localStorage-derived Taste Profile metrics, removed fake hardcoded `0.84/0.72/0.91` stats, added persistent `velcine_taste_profile_v1` sliders (Pacing, Tone, Depth, Animation Affinity), Favorite/Exclude Genre chips, Reset to Auto, and live `computePersonalizedMatchScore` recomputation across `App.tsx`.
  - `apps/web/src/components/map/MovieMapCanvas.tsx`: Eliminated 60fps React re-renders by moving orbital angles & zoom into refs updated via GPU `translate3d` and direct SVG line attributes inside `requestAnimationFrame`, added `document.hidden` auto-pause, `12`/`8` node cap, `w342` lazy thumbnails, and `2D Grid / 3D Orbit` view mode toggle.
  - `services/moviebox-bridge/src/catalog/similarity-blend.ts`, `test/similarity-blend.test.ts`, & `apps/web/src/pages/BlendPage.tsx`: Implemented canonical core-genre normalization, strict unrelated-genre gate preventing Romance/Musical leakage into Action pairs, 50/25/15/10 weighted scoring with Anime & Donghua diversity inclusion, `"Shared: ... · XX% Blend"` summaries, and mixed-media picker badges.
  - `apps/web/src/pages/ComparePage.tsx`: Rebuilt into 3 equal side-by-side slot cards, centered `Title Picker Modal` with `All`/`Movies`/`TV`/`Anime`/`Donghua` filters (zero overlap), visual metric bars with gold winner highlights, emerald shared genre pills, shared cast overlap, `Ask Sync AI Verdict`, and quick spec table.
  - `apps/web/src/components/common/VelCineLoader.tsx` & `apps/web/src/styles/theme.css`: Upgraded video/page loader background with 4 GPU-composited opacity cross-fade ambient gradient layers and film grain.
  - `apps/web/e2e/zero-tolerance-audit.spec.ts`: Added Pass 1 Playwright E2E coverage verifying Footer navigation/modals, Compare Title Picker Modal, and Zero-Lag Movie Map.
- **Verification Results:**
  - `pnpm test:static`: **PASS** (0 type errors across all 4 packages, 0 forbidden mocks, 0 hardcoded secrets)
  - `pnpm -r test`: **PASS** (`@velcine/db` 84/84, `@velcine/providers` 9/9, `@velcine/moviebox-bridge` 90/90, `@velcine/web` 65/65 -> **248/248 passed**)
  - `pnpm --filter @velcine/web build`: **PASS** (`tsc && vite build` in 25.98s)
  - `pnpm test:hunter`: **PASS** (7/7 Playwright bug-hunter E2E tests passed)


## 2026-11-28T14:58:29Z — VelCine Pass 2: Real OTT Admin Console, Android Player Top Bar & Mobile/Tablet Responsive Audit
- **Files Created & Touched:**
  - `services/moviebox-bridge/src/store/platform-store.ts`, `catalog-service.ts`, `server.ts`, & `test/admin-ott.test.ts`: Added `/admin*` exclusion from `topPages`, canonical deduplication of `topWatchedTitles`, real `search` & `zeroResultSearches` logging via `/api/analytics/event`, 7-day daily activity & `platformSplit` (`web` vs `android`), What's New modal settings, targeted announcements (`all`/`web`/`android`), custom Maintenance notice, Catalog & Hero CMS (`applyHomeCmsOverrides`, `/api/admin/cms`, `/api/admin/cms/pin`, `/api/admin/cms/hide`), 5-slot Ads & AdMob manager + CTR tracking (`/api/ads/event`, `/api/admin/ads`), live upstream ping monitor (`/api/admin/system/ping`), and `/api/providers/reorder`.
  - `apps/web/vite.config.ts` & `apps/web/src/services/catalogClient.ts`: Proxied `/api/ads` & `/api/ota` to `:8080`, and wired `searchCatalog` to log real search events.
  - `apps/web/src/pages/admin/AdminDashboardPage.tsx`: Rebuilt with responsive Desktop fixed left sidebar (`>= 1024px`) + Mobile sticky header, slide-out drawer & bottom quick-nav (`< 1024px`), PillToggle controls, 7-day SVG telemetry, Broadcast/What's New/Maintenance controls, Catalog CMS, Ads Manager, Provider priority Up/Down controls, IPTV sync, System Ping Monitor, and fixed OTA adoption badges (`Latest: N`, `Older: N`, numeric breakdown pills — zero `[object Object]`).
  - `apps/web/src/components/player/VelCinePlayer.tsx`: Redesigned `< 1024px` mobile/tablet bar (`ArrowLeft` `44×44px`, truncated title, `S1`/`S2` pill, Party + Controls buttons opening `mobile-player-sheet` Bottom Sheet, compact Watch Party bar), preserving Desktop `>= 1024px` bar identically.
  - `apps/web/src/components/navbar/TubelightNavbar.tsx`, `apps/web/src/App.tsx`, `services/moviebox-bridge/src/party/party-manager.ts`, & `apps/web/src/components/party/WatchPartyLobbyView.tsx`: Extracted `profile-dropdown-menu` outside hidden desktop wrapper, hid mobile bottom nav on `/admin*`, replaced `lastScrollY` state dependency with `lastScrollYRef` (`scrollY <= 40` always visible), hid `<TubelightNavbar>` while `<VelCinePlayer />` is active, added `/map` route alias, eliminated Watch Party room-creation/StrictMode WS race (`await /api/parties` before theater mount + in-place `createRoom` upsert + last-socket leave check), deduplicated public lobby cards, and added `min-w-0` + responsive stacking to eliminate the `157px` `/party` overflow at Tablet `768×1024`.
  - `apps/web/e2e/mobile-tablet-audit.spec.ts`: Added responsive Playwright suite verifying horizontal overflow (`<= 2px`), zero clipped buttons, and zero blocked header buttons across 13 routes at `390×844`, `768×1024`, and `1440×900`, plus Admin OTT Console layout/OTA assertions.
- **Verification Results:**
  - `pnpm test:static`: **PASS** (0 type errors across all 4 packages, 0 forbidden mocks, 0 hardcoded secrets)
  - `pnpm test:api` (`@velcine/moviebox-bridge`): **PASS** (15 files, `91/91` tests)
  - `pnpm -r test`: **PASS** (`@velcine/providers` `9/9`, `@velcine/db` `84/84`, `@velcine/moviebox-bridge` `91/91`, `@velcine/web` `65/65` -> **`249/249` passed**)
  - `pnpm --filter @velcine/web build`: **PASS** (`tsc && vite build` in `24.03s`, `2762` modules)
  - `npx cap sync android`: **PASS** (`15` Capacitor plugins synced in `1.335s`)
  - `pnpm test:hunter` (`e2e/zero-tolerance-audit.spec.ts`): **PASS** (`7/7` tests passed in `3.0m`)
  - `e2e/mobile-tablet-audit.spec.ts`: **PASS** (`4/4` tests passed in `2.5m` across Android Phone `390×844`, Tablet `768×1024`, Desktop `1440×900`, and Admin OTT Console)


## 2026-11-28T18:50:29Z — Custom Cinema Trailer Frame, YouTube postMessage Fix & Massive IPTV Expansion
- **Files Created & Touched:**
  - `apps/web/src/components/AmbientTrailerBackdrop.tsx`, `apps/web/src/components/common/FullTrailerModal.tsx`, `HeroRotator.tsx`, & `MediaDetailPage.tsx`: Replaced raw trailer opacity layering with explicit `trailerState` (`idle | loading | playing | paused | ended | error`), crisp cross-fade (`duration-700`, backdrop fades completely to `opacity-0` while trailer fades to `opacity-100` with edge-only vignettes), custom `overflow-hidden scale-[1.18]` cinema frame cropping YouTube chrome & eliminating center pause overlays, `youtube-nocookie.com` mounting onto fresh empty `<div>` refs with `playerReadyRef.current` guards + clean teardown, Hero & Detail corner control pills (`Play/Pause`, `Mute/Unmute`, `Replay` on ended, `Full Trailer`), and reusable custom-framed `<FullTrailerModal />` (seek scrubber, mute, play/pause/replay, fullscreen).
  - `services/moviebox-bridge/src/catalog/sources/iptv.ts`, `live-service.ts`, `store/platform-store.ts`, `server.ts`, & `test/live-tv.test.ts`: Added `categories.json`/`countries.json` + `parseM3uPlaylist` India/category M3U & custom Admin M3U (`iptvPlaylistUrl`) ingestion, `streamUrl` dedup, `httpsOnly` & `GLOBAL`/`ALL` filtering, 300-item page cap, and `categoriesCount` summary (`10,454` total channels, `8,795` HTTPS `.m3u8`, `778` HTTPS India, `29` categories, `181` countries).
  - `apps/web/src/services/catalogClient.ts`, `LiveTvPage.tsx`, `AdminDashboardPage.tsx`, & `ArtPlayerEngine.tsx`: Added wrapped curated multi-category pills (`All`, `India`, `Movies`, `Sports`, `News`, `Entertainment`, `Animation & Kids`, `Music`, `Documentary`, `Global`), `HTTPS (.m3u8)` / Android HTTP toggle, `240`-item pagination w/ `Load More Channels`, `overflow-x-hidden`/`min-w-0` responsive layout, Admin `Categories` metric & `iptvPlaylistUrl` input, and `isLive` guard suppressing `<TheIntroDBOverlay />` (`Auto-Skip OFF`) on Live TV.
  - `apps/web/e2e/zero-tolerance-audit.spec.ts`: Added Test 8 asserting zero center pause overlay on Hero/Detail, zero `postMessage` origin errors, `>= 200` visible channels across India & Global categories on `/live`, and zero `Auto-Skip` overlay on Live TV.
- **Verification Results:**
  - `pnpm test:static`: **PASS** (0 type errors across all 4 packages, 0 forbidden mocks, 0 hardcoded secrets)
  - `pnpm test:api` (`@velcine/moviebox-bridge`): **PASS** (`15` files, `92/92` tests)
  - `pnpm -r test`: **PASS** (`@velcine/providers` `9/9`, `@velcine/db` `84/84`, `@velcine/moviebox-bridge` `92/92`, `@velcine/web` `65/65` -> **`250/250` passed**)
  - `pnpm --filter @velcine/web build`: **PASS** (`tsc && vite build` in `30.15s`)
  - `npx cap sync android`: **PASS** (`15` Capacitor plugins synced in `1.097s`)
  - `pnpm test:hunter` (`e2e/zero-tolerance-audit.spec.ts`): **PASS** (`8/8` tests in `3.0m`)
  - `e2e/mobile-tablet-audit.spec.ts`: **PASS** (`4/4` tests in `2.9m` across `390×844`, `768×1024`, `1440×900`, & Admin Console)


## 2026-11-29T06:08:51Z — Live TV (/live) UI/UX Redesign & Stream Reliability Engine
- **Files Created & Touched:**
  - `apps/web/src/components/live/LiveFilterPopover.tsx`: Built bounded, searchable Spotlight-first filter popover component (`Region`, `Category`, `Language`) with human-readable labels (`India (IN)`, `Hindi`, `English`, `Tamil`, `Telugu`, etc.) eliminating giant overlapping `<select>` lists.
  - `services/moviebox-bridge/src/catalog/sources/iptv.ts`, `live-service.ts`, `server.ts`, & `apps/web/src/services/catalogClient.ts`: Grouped multiple streams per channel into `backupStreamUrls` / `backupManifestUrls` (`/api/live/manifest-proxy?streamId=...&backupIdx=N` within strict allowlist), prioritized Spotlight `facets.countries` & `facets.languages` ahead of obscure codes (`abk`, etc.), and preserved `httpsOnly` & `GLOBAL`/`ALL` filtering.
  - `apps/web/src/components/player/ArtPlayerEngine.tsx` & `apps/web/src/pages/LiveTvPage.tsx`: Added HLS `NETWORK_ERROR` & `MEDIA_ERROR` recovery plus automatic failover through `backupStreamUrls` showing a non-blocking `"Trying backup stream..."` banner, suppressed VOD `"Subs: No external VTT found"` & `"Style & Offset Subs"` clutter when `isLive` has no subtitle tracks (alongside `"Auto-Skip OFF"`), added persisted `Favorites (★)` & `Recently Watched` one-tap rails in `LiveTvPage.tsx`, and added `HLS` / `Android HTTP` + `+N backup` badges on cards.
  - `services/moviebox-bridge/test/live-tv.test.ts`, `apps/web/test/web.test.ts`, & `apps/web/e2e/zero-tolerance-audit.spec.ts`: Added tests for backup stream grouping & `backupIdx` manifest proxy, Spotlight country/language facet order, `LiveFilterPopover`, `isLive` ArtPlayer control suppression, and live browser E2E checks.
- **Verification Results:**
  - `pnpm test:static`: **PASS** (0 type errors across all 4 packages, 0 forbidden mocks, 0 hardcoded secrets)
  - `pnpm test:api` (`@velcine/moviebox-bridge`): **PASS** (`15` files, `92/92` tests)
  - `pnpm -r test`: **PASS** (`@velcine/providers` `9/9`, `@velcine/db` `84/84`, `@velcine/moviebox-bridge` `92/92`, `@velcine/web` `66/66` -> **`251/251` passed**)
  - `pnpm --filter @velcine/web build`: **PASS** (`tsc && vite build` in `42.80s`)
  - `npx cap sync android`: **PASS** (`15` Capacitor plugins synced in `2.968s`)
  - `pnpm test:hunter` (`e2e/zero-tolerance-audit.spec.ts`): **PASS** (`8/8` tests passed in `4.8m`)
  - `e2e/mobile-tablet-audit.spec.ts`: **PASS** (`4/4` tests passed in `3.6m` across `390×844`, `768×1024`, `1440×900`, & Admin Console)


## 2026-11-29T07:20:30Z — Final Pass: Mobile Bug Fixes, Dynamic Multi-Server Failover, Audit & GPU Motion Polish
- **Files Created & Touched:**
  - `apps/web/src/components/player/ArtPlayerEngine.tsx` & `apps/web/src/pages/LiveTvPage.tsx`: Disabled `autoMini` (`false`) & scrubbed `.art-mini` remnants on teardown to eliminate leaked floating black boxes across `/live -> /party -> /library`; added opt-in compact Live TV `Mini-Player` (`w-[220px] max-w-[60vw] bottom-20 right-3 z-40`) with Expand & `×` Close buttons, `<LiveTvGridSkeleton />`, `velcine-star-pop` favorite animation, and `pb-24 lg:pb-16` bottom clearance.
  - `apps/web/src/components/explore/ExploreCatalogView.tsx` & `apps/web/src/components/ui/fuzzy-critter-footer.tsx`: Upgraded `/explore` mobile grid to `grid-cols-2 gap-3` (`sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5`), scrollable mobile category strip + `"Filters & Sort"` spring Bottom Sheet, `<PosterGridSkeleton />`, and `pb-24 lg:pb-12` bottom clearance above mobile nav.
  - `apps/web/src/components/player/VelCinePlayer.tsx`: Dynamic ingest & registration of all enabled `/api/providers` sorted by admin priority (incl. custom templates), `Ready`/`Loading`/`Fallback` status dots on Desktop & Mobile sheet, `velcine_pref_server` persistence, and 8s non-blocking `"Server Issue? Switch to Next"` helper banner.
  - `apps/web/src/components/common/{ErrorBoundary.tsx,CinemaSkeletons.tsx,BackToTopButton.tsx,ToastNotifications.tsx,finalPolish.test.ts}`, `main.tsx`, `theme.css`, `MLMovieRail.tsx`, `MediaDetailPage.tsx`, `modals/*.tsx`, `App.tsx`, & `apps/web/e2e/mobile-tablet-audit.spec.ts`: Added global `ErrorBoundary`, shimmer skeletons, floating Back-to-Top pill, `horizon-light` contrast polish, GPU sheen/modal/sheet/toast-progress/star-pop keyframes (`prefers-reduced-motion` guarded), IntersectionObserver rail reveal, Detail ambient aura, and E2E mobile regression assertions.
- **Verification Results:**
  - `pnpm test:static`: **PASS** (0 type errors, 0 forbidden mocks, 0 hardcoded secrets)
  - `pnpm test:api`: **PASS** (`15` files, `92/92` tests)
  - `pnpm -r test`: **PASS** (`@velcine/providers` `9/9`, `@velcine/db` `84/84`, `@velcine/moviebox-bridge` `92/92`, `@velcine/web` `68/68` -> **`253/253` passed**)
  - `pnpm --filter @velcine/web build`: **PASS** (`46.84s`)
  - `npx cap sync android`: **PASS** (`15` plugins synced in `3.372s`)
  - `pnpm test:hunter`: **PASS** (`8/8` tests in `4.3m`)
  - `e2e/mobile-tablet-audit.spec.ts`: **PASS** (`5/5` tests in `4.2m`)


## 2026-11-29T07:36:30Z — Live TV (Anime/US Channels & TVmaze EPG) + AniList Anime/Donghua Era Expansion
- **Files Created & Touched:**
  - `services/moviebox-bridge/src/catalog/sources/iptv.ts`, `live-service.ts`, `tvmaze.ts`, & `server.ts`: Added `us.m3u`, `gb.m3u`, `jp.m3u`, and `kr.m3u` regional M3Us alongside category M3Us (`1,777` US channels), extracted `#EXTM3U x-tvg-url` EPG pointers, tagged linear Anime/Animation channels (`130` channels matched via category or `isAnimeLinearChannel`), added keyless `TvMazeSourceClient.fetchOnNow()` & date-memoized `fetchFullSchedule()`, and exposed `GET /api/live/epg/on-now`.
  - `services/moviebox-bridge/src/catalog/sources/anilist.ts`, `catalog-sync-manager.ts`, `page-rail-composer.ts`, `catalog-service.ts`: Added `fetchCatalogByYearRange()` (`1960–2027` slicing under AniList's 5k cap) and `searchCatalog()` (`Fog Hill` -> 雾山五行), expanded multi-era JP Anime + CN Donghua sync waves & all 8 Bangumi classics, bumped `CACHE_SCHEMA_VERSION = 3`, and composed `wuxiaAction` + chronological `classicArchive` rails in `composeUniqueDonghuaHub`.
  - `apps/web/src/pages/LiveTvPage.tsx`, `apps/web/src/pages/DonghuaPage.tsx`, `apps/web/src/services/catalogClient.ts`, & `services/moviebox-bridge/test/live-tv.test.ts`: Added **Anime** preset tab & category option on `/live`, wired `Wuxia, Cultivation & Martial Arts` and `Classic to Modern Archive (1960–2026)` rails on `/donghua`, and added unit tests covering linear anime detection, M3U `x-tvg-url`, AniList `CN`/`JP` range search, and TVmaze On-Now schedule.
- **Verification Results:**
  - `pnpm test:static`: **PASS** (0 type errors across all 4 packages, 0 forbidden mocks, 0 hardcoded secrets)
  - `pnpm test:api`: **PASS** (`15` files, `93/93` tests)
  - `pnpm -r test`: **PASS** (`@velcine/providers` `9/9`, `@velcine/db` `84/84`, `@velcine/moviebox-bridge` `93/93`, `@velcine/web` `68/68` -> **`254/254` passed**)
  - `pnpm --filter @velcine/web build`: **PASS** (`16.96s`)
  - `npx cap sync android`: **PASS** (`1.287s`)
  - Live `:8080` Verification: **PASS** (`130` linear anime channels, `1,777` US channels, Donghua hub `hero:5 / airing:14 / popular:18 / topRated:18 / wuxia:18 / classicArchive:18`, TVmaze On-Now schedule active)


## 2026-11-29T09:11:00Z — Universal Standalone Android APK (Phone + Tablet + TV), Brand Icon & VC Splash, Website Bridge OTA & Tablet `/party` Fix
- **Files Created & Touched:**
  - `apps/web/android/app/src/main/AndroidManifest.xml`, `java/com/velcine/app/MainActivity.java`, `res/values/styles.xml`, `res/xml/network_security_config.xml`, & `apps/web/capacitor.config.ts`: Added `LEANBACK_LAUNCHER` alongside `LAUNCHER`, optional `leanback`/`touchscreen`/`gamepad` features, `@drawable/tv_banner`, cleartext traffic support, obsidian `Theme.SplashScreen`, `CapacitorHttp: { enabled: true }`, JS bridge (`VelCineNativeBridge` + `window.__VELCINE_NATIVE__`), and TV D-pad/media remote key forwarding.
  - `apps/web/src/tv/tvMode.ts`, `apps/web/src/tv/TvSpatialNavProvider.tsx`, `apps/web/src/styles/tv.css`, `apps/web/src/components/navbar/TvSidebarRail.tsx`, `apps/web/src/components/movies/MLMovieRail.tsx`, `apps/web/src/pages/LiveTvPage.tsx`: Added isolated 10-foot Android TV UI (`?tv=1` or native Leanback) with spatial D-pad navigation, async rail initial-focus recovery, `TvSidebarRail`, and channel stepping events.
  - `apps/web/src/config/runtimeConfig.ts`, `apps/web/src/services/standaloneNativeEngine.ts`, `apps/web/src/services/catalogClient.ts`, `apps/web/src/services/authClient.ts`, `apps/web/src/native/otaUpdater.ts`, `apps/web/src/pages/DownloadPage.tsx`, `apps/web/src/App.tsx`: Added true standalone client engine (TMDB v3 + Cinemeta + keyless AniList `JP`/`CN` + `iptv-org` M3Us + TVmaze), cloud bridge auto-discovery (`VITE_CLOUD_DISCOVERY_URL` / `VITE_DEFAULT_BRIDGE_URL`), silent standalone guardrails, `"Standalone Mode"` UI indicator, and TV Settings & Website Bridge modal.
  - `scripts/generate-brand-assets.mjs`, `apps/web/src/components/VelCineSplashIntro.tsx`, `apps/web/src/styles/theme.css`, `apps/web/src/components/party/WatchPartyLobbyView.tsx`: Generated mipmap icons, adaptive icons, obsidian splash assets, and `320×180` `drawable-xhdpi/tv_banner.png`; added Netflix-style `"VC"` crimson/gold ribbon-bloom splash; fixed `768px` tablet `/party` card overflow (`min-w-0` + responsive select/grid bounds).
  - `.github/workflows/build-android-apk.yml`, `apps/web/test/universal-apk-tv.test.ts`, & `apps/web/e2e/tv-and-splash.spec.ts`: Upgraded CI workflow to build `velcine-universal-phone-tablet-tv.apk` with manifest/banner validation and added unit + E2E verification for universal APK metadata, VC splash, and TV D-pad nav.
- **Verification Results:**
  - `pnpm test:static`: **PASS** (`0` TS errors across all 4 packages, `scan-fake-ui.mjs` PASS, `scan-secrets.mjs` PASS)
  - `pnpm test:api`: **PASS** (`15` files, `93/93` tests)
  - `pnpm -r test`: **PASS** (`@velcine/providers` `9/9`, `@velcine/db` `84/84`, `@velcine/moviebox-bridge` `93/93`, `@velcine/web` `71/71` -> **`257/257` passed**)
  - `pnpm --filter @velcine/web build`: **PASS** (`2775 modules`, `16.43s`)
  - `npx cap sync android`: **PASS** (`15` Capacitor plugins synced in `1.204s`; local bench has no `ANDROID_HOME` Android SDK so `.apk` Gradle compilation runs in GitHub Actions)
  - `pnpm test:hunter`: **PASS** (`8/8` tests in `3.6m`)
  - `npx playwright test e2e/mobile-tablet-audit.spec.ts e2e/tv-and-splash.spec.ts --workers=1 --reporter=list`: **PASS** (`7/7` tests in `4.3m`)


## 2026-11-29T10:08:30Z — Production README.md, Secret-Safe .gitignore/.env.example Audit & GitHub Push
- **Files Created & Touched:**
  - `.gitignore` & `.env.example`: Expanded exclusions for `.env*`, `.cache/`, `services/moviebox-bridge/.cache/`, `dist/`, `dist-ota/`, `playwright-report/`, `test-results/`, `*.log`, Android `.gradle`/`build`/`local.properties`/`*.keystore`/`*.jks`, Rust `target/`, Python `.venv/`/caches, `rivo.st/`, and local zips; added placeholder entries in `.env.example` for `BANGUMI_ACCESS_TOKEN`, `GEMINI_API_KEY`, `VITE_TMDB_API_KEY`, `VITE_DEFAULT_BRIDGE_URL`, `VITE_CLOUD_DISCOVERY_URL`, and `VITE_STANDALONE_DEFAULT`.
  - `README.md`: Created root documentation covering multi-source catalog discovery, Live TV + TVMaze EPG, Movie Map / Blend Them / Compare / Taste Profile / Sync AI, Watch Parties, 5 themes (`VelCine Velvet`, `Rivo Editorial Noir`, `Cyber Grid Neon`, `Forest & Amber Lounge`, `Horizon Daylight`), OTT Admin Console, Universal Android Phone/Tablet/TV + Standalone mode, architecture tree, local setup, GitHub Actions APK instructions (`velcine-universal-phone-tablet-tv.apk`), and QA test gates.
  - `.github/workflows/build-android-apk.yml`: Verified YAML syntax and pipeline steps (`workflow_dispatch`, `TMDB_API_KEY`, `generate-brand-assets.mjs`, `AndroidManifest.xml`/`tv_banner.png` assertions, standalone build, `cap sync android`, APK upload).
- **GitHub Repository & Verification Results:**
  - `pnpm test:static`: **PASS** (`0` TS errors across all 4 packages, `scan-fake-ui.mjs` PASS, `scan-secrets.mjs` PASS)
  - Pre-Commit Index Scan: **PASS** (`556` tracked files verified cleanly; `0` `.env`, secrets, `node_modules`, `.cache`, `velcine-platform-store.json`, `target/`, or Playwright outputs committed)
  - Git Push: **PASS** (`origin` -> `https://github.com/Rishi1431410/VelCine-Hybrid-Movie-Platform.git`, `main` rebased onto initial commit `bcf1cda` preserving `README.md`, pushed release commit `ead4aefe0f6d0b6ee30a233c8604fe9b589531ac`)


## 2026-12-02T14:08:00Z — Sync AI Mood/Sentiment, Context-Aware Recommendations & Live Server Failover
- **Files Created & Touched:**
  - `apps/web/src/utils/syncMoodEngine.ts` & `apps/web/src/components/sync/SyncChatDrawer.tsx`: Implemented `detectMoodAndSentiment()` & `rankCatalogForSyncAI()`, Detected Mood Pill (`sync-mood-pill`), 6 Quick Mood Chips (`Need a Laugh`, `Mind-Bending`, `Adrenaline Rush`, `Cozy / Comfort`, `Dark & Gritty`, `Epic Anime / Donghua`), Taste Profile excluded-genre & watch-history filtering, `"Why this fits you"` rationales, Watch Now / Blend / Compare / Watchlist / Party / Map It buttons, and zero-key fallback.
  - `apps/web/src/utils/recommendationEngine.ts`, `apps/web/src/components/player/VelCinePlayer.tsx`, `apps/web/src/components/details/MediaDetailPage.tsx`, `apps/web/src/pages/BlendPage.tsx`, `apps/web/src/pages/ComparePage.tsx`, & `apps/web/src/App.tsx`: Added Player `"Up Next & Similar Titles"` drawer + end-of-playback overlay, Taste-weighted `"More Like This"` + 1-Click **Auto-Blend** & **Auto-Compare** on Detail, and dynamic `"Picked From Your Watch History"` quick pairs on `/blend` & `/compare`.
  - `services/moviebox-bridge/src/catalog/stream-resolver.ts`, `packages/providers/src/registry.ts`, & `services/moviebox-bridge/src/server.ts`: Audited Movie/TV/Anime across all servers, deprioritized HTML landing URLs (`?id=`/`greenmotors.club`) below real media streams, added 8s auto-skip failover in `VelCinePlayer.tsx`, and added `MultiEngineRegistry.reportPlaybackHealth` + `POST /api/providers/:id/report-health`.
  - `apps/web/test/sync-recommendations.test.ts` & `services/moviebox-bridge/test/provider-health-failover.test.ts`: Added unit & API coverage for mood detection, excluded-genre filtering, Auto-Blend/Auto-Compare, history pairs, and runtime provider health reporting.
- **Verification Results:**
  - `pnpm test:static`: **PASS** (`tsc --noEmit` 0 errors across all 4 packages, `scan-fake-ui.mjs` PASS, `scan-secrets.mjs` PASS)
  - `pnpm test:api`: **PASS** (`16` files, `95/95` tests)
  - `pnpm -r test`: **PASS** (`@velcine/providers` `9/9`, `@velcine/db` `84/84`, `@velcine/moviebox-bridge` `95/95`, `@velcine/web` `74/74` -> **`262/262` passed**)
  - `pnpm --filter @velcine/web build`: **PASS** (`2777 modules` in `31.67s`)
  - `pnpm test:hunter`: **PASS** (`8/8` tests in `2.9m`)


## 2026-12-02T14:54:00Z — Watch / Player Top Bar Overflow, Duplicate Controls & Header Polish
- **Files Found & Modified:**
  - `apps/web/src/components/player/VelCinePlayer.tsx`: Removed 2 duplicate `Up Next` buttons injected inside mobile and desktop left title blocks; added `data-testid="desktop-player-topbar"` with `overflow-hidden` and `min-w-0 shrink` center group + `shrink-0` right controls; compacted `Server 2` (`(Multi-Audio)` at `2xl:`), `Switch Server`, `Up Next`, and `Episodes` labels below `2xl`; removed redundant `HD/4K Ready` top-bar badge; constrained audio select (`max-w-[96px]`).
  - `apps/web/src/components/party/WatchPartyTheater.tsx`: Added `overflow-x-hidden` on top bar container (`line 884`).
  - `apps/web/e2e/player-header-bounds.spec.ts`: Added 4-viewport Playwright assertion verifying `<= 1` `Up Next` button, `0` clipped controls, and `scrollWidth <= innerWidth + 1` at `1280×720`, `1440×900`, `768×1024`, and `390×844`.
- **Verification Results:**
  - `pnpm test:static`: **PASS** (`tsc --noEmit` 0 errors, `scan-fake-ui.mjs` PASS, `scan-secrets.mjs` PASS)
  - `pnpm test:api`: **PASS** (`16` files, `95/95` tests)
  - `pnpm -r test`: **PASS** (`@velcine/providers` `9/9`, `@velcine/db` `84/84`, `@velcine/moviebox-bridge` `95/95`, `@velcine/web` `74/74` -> **`262/262` passed**)
  - `pnpm --filter @velcine/web build`: **PASS** (`2777` modules in `23.09s`)
  - `npx playwright test e2e/player-header-bounds.spec.ts --workers=1 --reporter=list`: **PASS** (`4/4` tests in `37.0s`)


## 2026-12-02T16:02:00Z — One-Click Global URL Launcher (`VelCine-Controller.bat`), Detached Supervisor & Diagnostics
- **Files Created & Touched:**
  - `VelCine-Controller.bat` & `scripts/launcher/velcine-ui.ps1`: Created root one-click launcher opening a compact `600×500` dark-mode WPF controller (`-WindowStyle Hidden`, no lingering `cmd.exe` window) with `RUNNING`/`PARTIAL`/`STOPPED` badge, Global URL copy/open bar, Start/Restart/Stop/Check APIs & Code/View Log History controls, and 3 tabs.
  - `scripts/launcher/velcine-daemon.ps1`: Detached background supervisor starting Bridge (`:8080`), Web (`:5173`), Rust Engine (`:8787`), ML API (`:8000`), and `cloudflared` tunnel hidden, persisting PIDs & `globalUrl` to `logs/launcher/state.json`, monitoring crashes into `errors-history.log` & `session-history.log`, and cleanly killing process trees on `Stop`.
  - `scripts/launcher/velcine-diagnostics.ps1`: Checks `.env` keys without logging raw secrets, probes local ports & upstream APIs (TMDB, AniList, Bangumi, iptv-org), scans runtime logs, and runs `pnpm -r typecheck` (`-Full`) to report broken-code file/line diagnostics.
  - `.gitignore`: Added `logs/launcher/`.
- **Verification Results:**
  - PowerShell AST syntax parse (`velcine-daemon.ps1`, `velcine-diagnostics.ps1`, `velcine-ui.ps1`): **PASS**
  - `git check-ignore -v logs/launcher/*`: **PASS**
  - `velcine-diagnostics.ps1 -Full`: **PASS** (`4/4` local services `HTTP 200`, `4/4` upstream APIs `HTTP 200`, `4/4` required `.env` keys `OK`, `0` code errors)
  - `pnpm test:static`: **PASS** (`tsc --noEmit` 0 errors, `scan-fake-ui.mjs` PASS, `scan-secrets.mjs` PASS)


## 2026-12-02T17:37:00Z — Player Audio/Quality Sync, Server Cleanup, 3-View Robot Sync AI & Roaming Companion Pet
- **Files Created & Touched:**
  - `apps/web/src/utils/playbackPrefs.ts`: Created shared audio/quality normalization, subtitle/quality/audio deduplication (`deduplicateSubtitles`, `deduplicateQualities`, `deduplicateQualityLabels`, `deduplicateAudioTracks`), honest dub matching (`resolveAudioTrackAvailability`), and synchronized storage persistence (`loadSavedPlaybackPrefs`, `savePlaybackPrefs`).
  - `services/moviebox-bridge/src/catalog/stream-resolver.ts`: Filtered confirmed HTML landing traps (`greenmotors.club` / `?id=`), prioritized `1080p`/`720p` H.264 streams over multi-GB `2160p` cold MP4s, and deduplicated normalized subtitle/quality outputs.
  - `apps/web/src/components/player/ArtPlayerEngine.tsx`, `apps/web/src/components/player/VelCinePlayer.tsx`, `apps/web/src/components/details/MediaDetailPage.tsx`, & `apps/web/src/App.tsx`: Deduplicated ENG (OpenSubtitles)/480p controls; fixed Hindi/dub selection consistency & honest source availability banner (`artplayer-audio-honest-note` / `player-audio-availability-note`); enabled immediate Watch launch with chosen audio/quality from `MediaDetailPage`; increased server/direct-stream failover timeouts (`20s`/`25s`) so live Server 2 streams resolve & buffer cleanly.
  - `apps/web/src/components/sync/SyncRobotMascot.tsx` & `apps/web/src/components/sync/SyncChatDrawer.tsx`: Built animated 3D-shaded white/violet SVG robot mascot (`prefers-reduced-motion` compliant) and redesigned Sync AI into the 3-screen deep violet/indigo assistant (`Welcome -> Hub -> Chat`) with contextual speech bubbles, Web Speech fallback banner, and online fix ensuring `OfflineIntentRouter` never bypasses full mood/card recommendations.
  - `apps/web/src/components/sync/SyncCompanionPet.tsx` & `apps/web/src/components/navbar/TubelightNavbar.tsx`: Added persisted `Sync AI Pet` toggle (`velcine_sync_pet_enabled_v1`) to the `VC` dropdown menu and perimeter-roaming robot companion with contextual `Review This Movie`, `Voice Ask`, `Open Full Sync AI`, and `Hide Pet` controls.
  - `apps/web/test/sync-pet-detail-sync.test.ts` & `apps/web/e2e/sync-pet-and-detail.spec.ts`: Added unit & E2E coverage for Detail audio/quality launch sync, subtitle/quality dedup, Sync AI 3-view/mood flow, and VC dropdown Sync AI Pet toggle.
- **Verification Results:**
  - `pnpm test:static`: **PASS** (`tsc --noEmit` 0 errors across all 4 packages, `scan-fake-ui.mjs` PASS, `scan-secrets.mjs` PASS)
  - Monorepo Unit/API Tests (`vitest`): `@velcine/providers` **9/9**, `@velcine/db` **84/84**, `@velcine/moviebox-bridge` (`pnpm test:api`) **95/95**, `@velcine/web` **80/80** (**268/268 total**)
  - `pnpm --filter @velcine/web build`: **PASS** (`2780 modules`, `28.20s`)
  - Playwright E2E (`sync-pet-and-detail.spec.ts` + `player-header-bounds.spec.ts`): **PASS** (`7/7` in `1.6m`)
  - Playwright `real-quality-gate.spec.ts` Test 4 (`Real Video Playback Progression, Audio Auto-Switch`): **PASS** (`t1=0.22s -> t2=2.64s`, `32.8s`)
  - `pnpm test:hunter` (`zero-tolerance-audit.spec.ts`): **PASS** (`8/8`)


## 2026-12-02T18:04:15Z — Sync AI Header/Chip Layout Fix & `awesome-codex-pet` Companion Upgrade
- **Files Touched:**
  - `apps/web/src/components/sync/SyncChatDrawer.tsx`: Extracted `Welcome`/`Hub`/`Chat` controls out of `sync-drawer-header` into dedicated `sync-stage-switcher` bar underneath to prevent header overlap on narrow widths; switched `sync-quick-mood-chips` to `flex flex-wrap items-center gap-1.5` so no chip is clipped horizontally.
  - `apps/web/src/components/sync/SyncRobotMascot.tsx`: Added multi-state expressions & animations (`walking-left`, `walking-right`, `waving`, `curious`, `sleeping`, `happy`, blinking cadence, gaze tracking, `Zzz` sleep indicator).
  - `apps/web/src/components/sync/SyncCompanionPet.tsx`: Adopted `awesome-codex-pet` `PointerEvent` drag gesture recognition + `requestAnimationFrame` physics roaming constrained to bottom-right safe corridor, added `collidesWithProtectedControl` DOM bounding-box avoidance (never overlapping `Watch Now`, `More Info`, bottom nav, or inputs), and anchored `sync-pet-menu` / `sync-pet-hover-tip` absolutely above the `62×62` pod (`top-[calc(100%+10px)]` fallback when near top edge).
  - `apps/web/test/sync-pet-detail-sync.test.ts` & `apps/web/e2e/sync-pet-and-detail.spec.ts`: Expanded unit coverage for all robot states + `sync-stage-switcher` and added Playwright bounding-box checks at `390×844` and `1280×720` verifying zero header overlap, zero clipped mood chips, and zero Pet overlap on primary CTAs.
- **Verification Results:**
  - `pnpm test:static`: **PASS** (`tsc --noEmit` 0 errors across all 4 packages, `scan-fake-ui.mjs` PASS, `scan-secrets.mjs` PASS)
  - `pnpm -r test`: **PASS** (`@velcine/providers` **9/9**, `@velcine/db` **84/84**, `@velcine/moviebox-bridge` **95/95**, `@velcine/web` **80/80** -> **268/268 total**)
  - `pnpm --filter @velcine/web build`: **PASS** (`2780 modules`, `28.91s`)
  - Playwright E2E (`e2e/sync-pet-and-detail.spec.ts` + `e2e/player-header-bounds.spec.ts`): **PASS** (**8/8** in `1.8m`)


## 2026-12-02T18:36:00Z — Real Codex Pets Engine (`eva-coder` via `npx codex-pets`) & Transparent Frosted-Glass Sync AI UI
- **Files Created & Touched:**
  - `scripts/sync-codex-pets.mjs` & `package.json`: Created `pnpm pet:sync` script scanning `~/.codex/pets/` and `apps/web/public/codex-pets/`, copying `pet.json` + `spritesheet.webp`, and generating `apps/web/public/codex-pets/registry.json` (synced `eva-coder` & `boba`).
  - `services/moviebox-bridge/src/server.ts`: Added `GET /api/pets` & `GET /api/pets/:petId/:file` to serve bundled + local CLI-installed Codex pets safely.
  - `apps/web/src/utils/codexPets.ts` & `apps/web/src/components/CodexPetSprite.tsx`: Built Codex Pet V2 8×9 (`192×208` cell) sprite-sheet engine with `requestAnimationFrame` frame stepping across `idle`, `walk`, `talking`, `thinking`, `happy`, `listening`, and `sleep` (`45s` idle), plus `useReducedMotion()` guard.
  - `apps/web/src/components/sync/SyncChatDrawer.tsx`, `apps/web/src/components/sync/SyncCompanionPet.tsx`, `apps/web/src/components/navbar/TubelightNavbar.tsx`, & `apps/web/src/App.tsx`: Switched Sync AI mascot & Roaming Pet to `<CodexPetSprite>` (`eva-coder` default), added `Switch Pet` in the pet bubble and `Active Pet` dropdown (`navbar-active-pet-select`) in `VC` menu, and upgraded Sync AI to transparent frosted glassmorphism (`bg-[#0b0d16]/55 backdrop-blur-2xl`, `inset 0 1px 0 rgba(255,255,255,0.18)`, `bg-white/[0.06]` cards/chips/bar).
  - `apps/web/test/sync-pet-detail-sync.test.ts` & `apps/web/e2e/sync-pet-and-detail.spec.ts`: Added unit & E2E verification for `/codex-pets/eva-coder/{pet.json,spritesheet.webp}` HTTP `200`, `<CodexPetSprite>` in Sync AI & Roaming Pet, `VC` pet switcher, and zero header/chip/CTA overlap.
- **Verification Results:**
  - `pnpm test:static`: **PASS** (`tsc --noEmit` 0 errors across all 4 packages, `scan-fake-ui.mjs` PASS, `scan-secrets.mjs` PASS)
  - `pnpm -r test`: **PASS** (`@velcine/providers` **9/9**, `@velcine/db` **84/84**, `@velcine/moviebox-bridge` **95/95**, `@velcine/web` **80/80** -> **268/268 total**)
  - `pnpm --filter @velcine/web build`: **PASS** (`2781 modules`, `29.83s`)
  - Playwright E2E (`e2e/sync-pet-and-detail.spec.ts` + `e2e/player-header-bounds.spec.ts`): **PASS** (**8/8** in `1.9m`)


## 2026-12-02T18:53:00Z — Pet Size Slider (`48–200px`) & Shell-Safe CLI Pet Installer in `VC` Dropdown
- **Files Created & Touched:**
  - `services/moviebox-bridge/src/pets/codex-pet-installer.ts` & `services/moviebox-bridge/src/server.ts`: Implemented `parseCodexPetInstallInput`, `syncCodexPetsToPublic`, and `installCodexPetCli` (strict `/^[a-z0-9][a-z0-9-]{0,63}$/i` validation, shell-injection rejection, `execFile` with `shell: false`), mounted at `POST /api/pets/install`.
  - `apps/web/src/utils/codexPets.ts`, `apps/web/src/components/CodexPetSprite.tsx`, `apps/web/src/components/sync/SyncCompanionPet.tsx`, `apps/web/src/components/navbar/TubelightNavbar.tsx`, & `apps/web/src/App.tsx`: Added persisted Pet Size slider (`48`–`200px`, step `4`, default `96px`, `velcine_sync_pet_size_v1`, `Reset` button), live resize broadcast, transparent borderless `overflow-visible` roaming sprite, and `VC` dropdown CLI installer input (`navbar-pet-cli-input`) + inline status (`navbar-pet-cli-status`).
  - `services/moviebox-bridge/test/codex-pet-installer.test.ts` & `apps/web/test/sync-pet-detail-sync.test.ts`: Added unit & Supertest coverage for CLI parsing, shell-injection rejection (`HTTP 400`), size clamping (`48..200`), and `CodexPetSprite` custom pixel sizing.
- **Verification Results:**
  - `pnpm test:static`: **PASS** (`tsc --noEmit` 0 errors across all 4 packages, `scan-fake-ui.mjs` PASS, `scan-secrets.mjs` PASS)
  - `pnpm -r test`: **PASS** (`@velcine/providers` **9/9**, `@velcine/db` **84/84**, `@velcine/moviebox-bridge` **98/98**, `@velcine/web` **80/80** -> **271/271 total**)
  - `pnpm --filter @velcine/web build`: **PASS** (`2781 modules`, `28.20s`)


## 2026-12-15T06:12:00Z — Whole-Website Startup Fix & End-to-End Verification
- **Root Cause Fixed:**
  - `steamwebhelper.exe` was bound to `127.0.0.1:8080` returning `404`, blocking `@velcine/moviebox-bridge` and hijacking Vite `/api/*` proxies.
  - `npx tsx` in `velcine-daemon.ps1` hung on an interactive install prompt, and `pnpm --filter @velcine/moviebox-bridge exec tsx` failed because `tsx` is not in `moviebox-bridge/package.json`.
- **Files Touched:**
  - `apps/web/vite.config.ts`: Added `resolveBridgeTarget()` (`BRIDGE_PORT` / `.cache/bridge-port` fallback `8080`), updated all `/api/*` and `/ws/party` proxy targets, and added `/api/pets` proxy.
  - `scripts/dev-all.mjs` & `scripts/launcher/velcine-daemon.ps1`: Added free-port detection (`8080..18080` -> `.cache/bridge-port`), passed `PORT` / `BRIDGE_PORT`, and switched Bridge launch to non-interactive `npx --yes tsx services/moviebox-bridge/src/server.ts`.
- **Verification Results:**
  - Live Endpoints: `http://localhost:5173/`, `/api/health`, `http://127.0.0.1:8081/api/health`, `http://127.0.0.1:8787/health`, `http://127.0.0.1:8000/health`, `/api/providers` (`nxsha` & `tgvid` enabled), `/api/pets`, and `/api/search?q=Inception` (`10` results) all `200 OK`.
  - `pnpm test:static`: **PASS**
  - `pnpm -r test`: **PASS** (`@velcine/providers` `10/10`, `@velcine/db` `84/84`, `@velcine/moviebox-bridge` `98/98`, `@velcine/web` `80/80` = `272/272`)
  - Playwright E2E: `sync-pet-and-detail.spec.ts` + `player-header-bounds.spec.ts` **8/8 PASS** (`49.6s`); `zero-tolerance-audit.spec.ts` **8/8 PASS** (`1.5m`).


## 2026-12-15T06:48:30Z — Standalone Android APK Engine Upgrade & Capacitor Sync
- **Files Touched:**
  - `apps/web/vite.config.ts`: Added `envDir: path.resolve(__dirname, '../..')` so Vite reads `VITE_TMDB_API_KEY` from workspace root `.env`.
  - `apps/web/src/services/standaloneNativeEngine.ts`: Added `STANDALONE_TMDB_GENRES` mapping, TMDB Pan-India/Bollywood/South Indian/K-Drama/TV discovery rails in `getStandaloneHomeRails()`, and `resolveStandaloneTmdbId(title, mediaType, imdbId)` for IMDb→TMDB resolution.
  - `apps/web/src/services/catalogClient.ts`: Added `isStandaloneMode()` + `StandaloneNativeEngine` fallbacks for `searchAllTabs()` and `fetchTrendingPage()`.
  - `apps/web/src/components/player/VelCinePlayer.tsx`: Filtered out bridge-only/unconfigured servers in Standalone Mode (`moviebox-rust`, unconfigured `direct-hls-dash`/`jellyfin-server`, metadata-only `stremio-addon`), skipped `/api/providers` fetch in Standalone Mode, and resolved missing TMDB IDs via `StandaloneNativeEngine.resolveStandaloneTmdbId()`.
- **Verification Results:**
  - `pnpm test:static`: **PASS**
  - `pnpm -r test`: **PASS** (`272/272`: `@velcine/providers` `10/10`, `@velcine/db` `84/84`, `@velcine/moviebox-bridge` `98/98`, `@velcine/web` `80/80`)
  - `VITE_STANDALONE_DEFAULT=true pnpm --filter @velcine/web build`: **PASS** (`2782 modules`, `14.92s`)
  - `npx cap sync android` (`apps/web`): **PASS**
  - Note: Local Windows host has no `java` / `ANDROID_HOME` installed; `.apk` binary assembly runs via `.github/workflows/build-android-apk.yml` or Android Studio (`apps/web/android`).
