# VelCine Architecture Map

## Monorepo Layout
```
velcine/
├── apps/
│   └── web/                   # Vite + React 19 + Tailwind v4 + ArtPlayer + HLS.js
│       ├── android/           # Native Capacitor 8 Universal Phone + Tablet + Android TV project (AndroidManifest LEANBACK_LAUNCHER/banner, MainActivity D-pad & VelCineNativeBridge, cleartext network_security_config, Theme.SplashScreen, drawable-xhdpi/tv_banner.png, mipmap-* adaptive icons)
│       ├── assets/            # Source generated icon-foreground/background/only & obsidian splash PNGs
│       ├── capacitor.config.ts # com.velcine.app configuration, CapacitorHttp enabled, dark cinema splash, Capgo OTA config
│       ├── src/
│       │   ├── components/
│       │   │   ├── admin/     # AdminControlModal (Catalog Management Sync UI, Provider Manager, Template Editor, Live Parties & Flags)
│       │   │   ├── blend/     # BlendFusionOverlay (skippable ~4.2s canvas sparks & supernova fusion transition)
│       │   │   ├── common/    # SafeImage, PosterFallback, RatingBadges, VelCineLoader, FullTrailerModal, ErrorBoundary, CinemaSkeletons, BackToTopButton, ToastNotifications (progress bar); brand/VelCineLogo; ui/{FuzzyCritterFooter,PathDrawingPortfolioHero}
│       │   │   ├── details/   # MediaDetailPage (/movie/:id, /tv/:id, /anime/:id, AmbientTrailerBackdrop, top-right corner trailer controls + FullTrailerModal, EpisodeNavigator, OfficialWatchStrip, clickable Crew -> /person/:id, Map It button, strict /api/catalog/similar)
│       │   │   ├── episodes/  # EpisodeNavigator (chunked 50-ep tabs, Compact Grid >30 / Cards <=30, Jump-to-Ep, 1->N/N->1 sort, Resume Ep)
│       │   │   ├── explore/   # ExploreCatalogView (2-col mobile grid, scrollable strip + Filters & Sort Bottom Sheet, PosterGridSkeleton, deduplicated grid, Ctrl+Shift+R)
│       │   │   ├── hero/      # SpotlightHero, HeroRotator & SectionHeroRotator (AmbientTrailerBackdrop + Play/Pause/Replay/Mute/Full Trailer controls, verified artwork, RatingBadges)
│       │   │   ├── AmbientTrailerBackdrop.tsx # Custom VelCine cinema frame (youtube-nocookie.com, fresh div mount, playerReadyRef guard, overflow-hidden scale-[1.18], zero double-exposure backdrop, zero center pause overlay)
│       │   │   ├── VelCineSplashIntro.tsx # Netflix-style crimson/gold "VC" ribbon-bloom splash overlay (cold launch on native or ?splash=1, SplashScreen.hide coordination)
│       │   │   ├── layout/    # Footer (4-column cinema footer w/ TMDB/JustWatch/AniList/Jikan/TVMaze/iptv-org attribution + Movie Map/Blend links; hidden in /watch, /admin*, /login, /signup)
│       │   │   ├── library/   # PersonalLibraryView (Watchlist, Collections tab, Continue Watching, SHA-256 downloads)
│       │   │   ├── live/      # LiveFilterPopover (Spotlight-first searchable country/category/language popovers + ISO label maps)
│       │   │   ├── map/       # MovieMapCanvas (zero-rerender rAF GPU translate3d 3D orbit + 2D Grid toggle, 12/8 node cap, visibility pause)
│       │   │   ├── modals/    # MovieDetailModal, UserVaultModal (real TasteMetrics summary), TasteTunerModal (persisted sliders & genre boost/exclude), KeyboardShortcutsModal
│       │   │   ├── movies/    # MLMovieRail (carousel buttons, drag-to-scroll, ambient poster hover rim glow, TV data-tv-rail & card tabIndex/data-tv-focusable, See All ->, Quick Compare, Upcoming countdown badges)
│       │   │   ├── navbar/    # TubelightNavbar (clean single-line IA: Home/Movies/TV/Anime/Live TV/Library + Browse dropdown + VC Profile dropdown w/ Sync AI Pet toggle + mobile bottom nav hidden on /admin*) & TvSidebarRail (Android TV left rail)
│       │   │   ├── onboarding/# WelcomeGuideTour (interactive 5-step Netflix-style spotlight tour, localStorage completed flag, safe route filter)
│       │   │   ├── pairing/   # DevicePairingModal (QR code, 6-char code)
│       │   │   ├── party/     # WatchPartyLobbyView (responsive min-w-0 grid/select, room code dedup, live search) & WatchPartyTheater
│       │   │   ├── player/    # VelCinePlayer (dynamic /api/providers priority ingest, custom template registration, velcine_pref_server persistence, 20s readiness helper toast, honest audio indicator, desktop & mobile bottom sheet), ArtPlayerEngine (autoMini disabled + .art-mini scrub, 25s stall watchdog, HLS recovery + backup failover, subtitle/quality dedup, isLive cleanup), InPlayerEpisodeDrawer
│       │   │   ├── search/    # GlobalSearchModal (Ctrl+K + View All Results -> /search)
│       │   │   ├── subtitles/ # SubtitleEditorModal (live sync & find/replace)
│       │   │   └── sync/      # SyncVoiceOrb, SyncCompanionPet (CodexPetSprite roaming w/ drag, CTA collision avoidance & Switch Pet), SyncChatDrawer (frosted-glass Welcome->Hub->Chat drawer), SyncToolDryRunInspector; CodexPetSprite.tsx (8x9 Codex Pet V2 animator)
│       │   ├── context/       # ThemeContext (5 curated themes), BrandContext (4 brand presets + custom GIF) & AmbientColorContext (16x16 canvas poster sampler + genre fallback -> fixed-opacity ambient radial gradient wash)
│       │   ├── tv/            # tvMode (isAndroidTv/?tv=1 detection) & TvSpatialNavProvider (10-foot D-pad spatial navigator + async focus re-anchor)
│       │   ├── config/        # runtimeConfig (isNativeApp, isStandaloneMode, discoverCloudBridgeOrigin, testServerConnection, getServerOrigin, getApiBaseUrl, getWsBaseUrl)
│       │   ├── native/        # otaUpdater (Capgo notifyAppReady, multi-source manifest, rolloutMode silent/prompt/mandatory, minNativeVersion, device heartbeat), haptics (Haptics impact/notification/selection), mediaExperience (KeepAwake, Web MediaSession, MX/VLC touch gestures & HUD pill), nativeActions (Native Share sheet, QR barcode scanner, Biometric verification, LocalNotifications), nativeAppBridge (back button, deep link router), nativeDatabase (SQLite FTS5 + LIKE fallback), downloadManager (Filesystem Data dir, SHA-256), nativePlayerControls (PiP + orientation)
│       │   ├── pages/         # MovieMapPage (/movie-map, /map), BlendPage (/blend), DonghuaPage (/donghua w/ Airing, Popular, Top Rated, Wuxia & 1960-2026 Classic Archive rails), LiveTvPage (/live w/ LiveFilterPopover, Anime linear pill, TV channel step listener, Favorites/Recents rails, opt-in Mini-Player, HLS/Android HTTP badges & backup failover), GenrePage, TrendingPage, CollectionsPage, ComparePage, PeoplePage, PlaylistsPage, SearchPage, DownloadPage (Standalone Mode badge + Website Bridge & OTA), auth/AuthPage, admin/{AdminLoginPage,AdminDashboardPage} (desktop left sidebar + mobile sticky header/drawer/bottom bar, 7-day SVG telemetry, Broadcast/What's New/Maintenance, Catalog CMS pin/hide, 5-slot Ads/AdMob CTR, Live Ping Monitor, OTA adoption badges), legal/{About,Dmca,Privacy,Terms,Contact,Faq}Page
│       │   ├── hooks/         # useDragScroll, usePlaybackProgressReporter (composite season/episode reporter)
│       │   ├── services/      # standaloneNativeEngine (zero-backend TMDB v3 + Cinemeta + keyless AniList JP/CN + iptv-org M3Us + TVmaze), catalogClient (+ getSimilarTitles, blendTitles, analytics search event logging), authClient (session JWT cookie/storage, analytics track, Auth/Profile API)
│       │   ├── utils/         # mediaImage (poster/backdrop sanitizers), codexPets (eva-coder/boba registry loader + active pet storage), playbackPrefs (audio/quality/subtitle dedup & storage sync), youtubeApi, tasteProfile, syncMoodEngine, recommendationEngine
│       │   ├── lib/           # cn() styling utility
│       │   ├── styles/        # theme.css (Tailwind v4 tokens, VC splash keyframes, horizon-light contrast polish, safe area insets, .poster-card sheen & hairline, prefers-reduced-motion guard) & tv.css (isolated 10-foot Android TV typography/focus-ring styling)
│       │   └── App.tsx        # Flagship cinema application shell w/ ErrorBoundary in main.tsx, TvSpatialNavProvider, VelCineSplashIntro, TvSidebarRail & TV Settings/Website Bridge modal, AmbientColorProvider, BackToTopButton, OTA update toast/banner
│       └── test/              # Vitest (11 files, 80 tests incl. sync-pet-detail-sync.test.ts, sync-recommendations.test.ts, universal-apk-tv.test.ts, finalPolish.test.ts, native-bridge.test.ts & tasteProfile.test.ts) + e2e/{velcine,full-audit,real-quality-gate,zero-tolerance-audit,mobile-tablet-audit,tv-and-splash,a11y-audit,complete-site-crawl,player-header-bounds,sync-pet-and-detail}.spec.ts
├── services/
│   ├── media-engine/          # Native Rust Axum HTTP service (:8787)
│   │   ├── Cargo.toml         # Axum 0.8, Tower-HTTP, Tokio, moviebox_tui path dependency
│   │   └── src/main.rs        # /health, /search, /details, /streams, /proxy/stream, /api/engine/catalog/{latest,popular}
│   ├── ml-api/                # Python 3.12/FastAPI Hybrid ML Engine (:8000)
│   │   ├── src/
│   │   │   ├── core/          # App config and hybrid weights
│   │   │   ├── models/        # Pydantic schemas for items, users, recommendations
│   │   │   ├── engine/        # ContentTower, CollaborativeTower, HybridRecommender, GroupConsensus, Metrics
│   │   │   └── main.py        # REST API endpoints (/api/recommend/*, /api/ml/metrics)
│   │   └── tests/             # Pytest test suite
│   └── moviebox-bridge/       # Node/Express catalog, auth, telemetry & failover proxy (:8080)
│       ├── src/
│       │   ├── cache/         # StreamLRUCache (64MB fragment & manifest cache)
│       │   ├── catalog/       # CatalogSyncManager (4-pillar + Donghua + staggered 30m/1h/6h/24h schedulers), color-helper (server dominant color extractor w/ .cache/colors.json), HighlightScorer, similarity-blend (strict similarity + Dual-Pick Blend), LiveTvService, LiveHealthProbe, PageRailComposer (0 repeats + release gate + Highlights/Airing/ThisYear), CatalogService (hero trailer pre-warm, international video langs, 15m detail cache, ani.zip absolute ep dedup), tmdb-http.ts, TitleToStreamResolver (H.264-first sort, TV/Anime 0/0 block), sources/{source-client,portrait-enrichment,anilist,jikan,tvmaze,iptv}.ts
│       │   ├── config/        # Root .env auto-loader (ipv4first, EPG_XMLTV_URL) & TMDB v3/v4 Bearer auth resolver
│       │   ├── ota/           # OtaService (Self-hosted Capgo live updater, semver comparison, manifest generator, path-traversal guard, rollbackChannel)
│       │   ├── party/         # Live Watch Party Manager (in-memory room registry, WS connection handling on /ws/party/:roomCode, playback sync, real chat & reactions)
│       │   ├── providers/     # ProviderConfigStore (persistent playback_providers disk/Supabase store), MovieBox, Stremio, Fallback
│       │   ├── proxy/         # StreamRelay CORS Proxy, HLS manifest rewriter & ssrf-guard.ts (RFC1918 + Cloud metadata defense)
│       │   ├── scripts/       # admin-seed.ts (`pnpm admin:seed` from VELCINE_ADMIN_EMAIL / VELCINE_ADMIN_PASSWORD)
│       │   ├── store/         # PlatformStore (app_users, user_roles, scrypt + HMAC JWT auth, analytics_events w/ /admin exclusion, 0-result searches, 7-day SVG series & platformSplit, site_settings w/ WhatsNew, Maintenance, iptvPlaylistUrl & AdsConfig, adMetrics, cmsOverrides, content_reports, admin_audit_logs)
│       │   ├── subtitles/     # SubtitleAggregator & SubtitleEditor (time-shifting, regex replace)
│       │   └── server.ts      # REST API & WebSocket router (/ws/party/:roomCode, /api/health, /api/catalog/{color,donghua,highlights,similar/:type/:id}, /api/ml/blend, /api/analytics/{track,event}, /api/ads/event, /api/live/{channels,epg,epg/on-now,manifest-proxy}, /api/settings/public, /api/providers/{resolve,reorder,:id/report-health}, /api/admin/{ads,cms,cms/pin,cms/hide,system/ping,ota/*,live/refresh}, /api/ota/*)
│       └── test/              # Vitest & Supertest test suites (16 files, 95 tests incl. provider-health-failover.test.ts, live-tv.test.ts, admin-ott.test.ts, ota-service.test.ts, similarity-blend.test.ts, api-security-contract.test.ts)
├── scripts/
│   ├── launcher/              # Detached background daemon (velcine-daemon.ps1), API/code diagnostics (velcine-diagnostics.ps1) & compact WPF controller (velcine-ui.ps1)
│   ├── dev-all.mjs            # Concurrent development runner
│   ├── generate-brand-assets.mjs # Universal Android mipmap launcher icons, obsidian splash.png & 320x180 drawable-xhdpi/tv_banner.png generator
│   ├── check-connections.mjs  # Pre-flight service & live API connectivity audit (pnpm test:preflight)
│   ├── publish-ota.mjs        # Automated flat zip OTA release packager & manifest registrar (pnpm ota:publish)
│   ├── scan-fake-ui.mjs       # Gate 1 zero-tolerance static scanner for forbidden mocks, client canvas sampling, and un-intercepted page reloads
│   ├── scan-secrets.mjs       # Static scanner detecting client-exposed API keys and JWT credentials
│   ├── run-perf-load.mjs      # Autocannon HTTP load testing (:8080 & :8787) + 10-client concurrent WS room benchmark
│   └── run-release-gate.mjs   # Comprehensive 10-Gate Release Pipeline runner (pnpm test:release-gate)
├── reports/
│   └── pre-android-qa-report.md # Comprehensive Go/No-Go QA Release Report for Part 7 (Android)
├── apps/
│   └── web/
│       ├── e2e/               # Playwright E2E suites (a11y-audit.spec.ts [5 tests], zero-tolerance-audit.spec.ts [4 tests], complete-site-crawl.spec.ts [6 tests], full-audit.spec.ts [21 tests])
│       │   └── screenshots/   # party-real-2users.png (2-user live Watch Party proof screenshot)
├── packages/
│   ├── providers/             # Multi-Engine Compatibility Layer (@velcine/providers)
│   │   ├── src/
│   │   │   ├── adapters/      # CinemaEmbedAdapter, MovieBoxRustAdapter, StremioHttpAddonAdapter, DirectHlsDashAdapter, JellyfinServerAdapter
│   │   │   ├── crosswalk.ts   # CrosswalkNormalizer & deduplicateDisplayItems
│   │   │   ├── registry.ts    # MultiEngineRegistry (mediaType + WatchParty compatibility & failover)
│   │   │   └── types.ts       # IPlaybackProvider, Zod CinemaEmbed postMessage schemas
│   │   └── test/              # 7 unit tests (Crosswalk, Registry, Security postMessage)
│   └── db/                    # Shared Hybrid DB, Sync Engine & Sync AI
│       ├── src/
│       │   ├── adapters/      # Dexie (Web) & SQLite (Android)
│       │   ├── admin/         # AdminManager (telemetry, roles, feature flags)
│       │   ├── auth/          # AuthManager & DevicePairingManager (QR / 6-char)
│       │   ├── downloads/     # DownloadIntegrityVerifier (SHA-256 chunk checks)
│       │   ├── ml/            # ClientVectorDistanceCache & GroupConsensusEngine
│       │   ├── sync/      # SyncVoiceOrb, SyncCompanionPet (CodexPetSprite roaming w/ drag, CTA collision avoidance & Switch Pet), SyncChatDrawer (frosted-glass Welcome->Hub->Chat drawer), SyncToolDryRunInspector; CodexPetSprite.tsx (8x9 Codex Pet V2 animator)
│       │   ├── sync-ai/       # SyncBYOKClient (Gemini/OpenAI/Groq/OpenRouter), SyncToolRegistry, OfflineIntentRouter
│       │   ├── vault/         # SecureKeyVault (Biometric) & VaultBundleExporter
│       │   └── types/         # Domain & DB type definitions
│       └── test/              # Vitest test suites (14 suites, 84 tests)
├── supabase/
│   ├── migrations/            # PostgreSQL 16 + pgvector schema, RLS & RPCs
│   │   ├── 20261124000000_init_hybrid_schema.sql
│   │   ├── 20261124000001_rls_and_rpc.sql
│   │   ├── 20261124000002_auth_and_integrity.sql
│   │   ├── 20261124000003_admin_pairing_features.sql
│   │   ├── 20261125000000_canonical_media_and_providers.sql
│   │   ├── 20261125000001_catalog_sync_release_fields.sql
│   │   ├── 20261125000002_donghua_namespaced_ids_and_providers.sql
│   │   ├── 20261125000003_auth_analytics_and_settings.sql
│   │   └── 20261126000000_live_tv_and_highlights.sql
│   └── seed.sql               # 20 movies/series with 384-dim mock vectors
├── vendor/
│   └── moviebox-tui/          # mesamirh/MovieBox-TUI v0.1.30 (MIT OR Apache-2.0 Rust sidecar dependencies)
├── docs/
│   └── MOVIEBOX_TUI_FORENSICS.md # Deep technical teardown and comparative ecosystem study
├── memory/                    # Persistent Agent State & Lessons
├── .github/workflows/         # build-android-apk.yml (universal APK artifact) & ota-auto-publish.yml
├── .env.example               # Placeholder-only environment template (real .env is gitignored)
├── .gitignore                 # Strict secret, cache, build, Android keystore/gradle, logs/launcher & scratch exclusions
├── VelCine-Controller.bat     # One-click hidden-shell launcher for the compact VelCine WPF background controller
├── README.md                  # Portfolio-grade VelCine architecture, standalone APK CI & QA docs
└── .agents/                   # Agent rules & workflows
```