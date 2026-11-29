# VelCine Architectural Decision Records (ADRs)

## ADR 1: Local-First Dual Engine (Dexie.js + Capacitor SQLite)
- **Context:** VelCine runs on both Web browsers and native Android. IndexedDB is the web standard; SQLite with WAL mode is the Android native standard.
- **Decision:** Implement `IVelCineLocalStore` with two interchangeable adapters: `WebDexieAdapter` and `AndroidSQLiteAdapter`, selected automatically at runtime.
- **Consequence:** Identical query semantics and zero code duplication in application UI.

## ADR 2: Deterministic 384-Dimensional Embeddings
- **Context:** `sentence-transformers/all-MiniLM-L6-v2` produces 384-dimensional dense vectors.
- **Decision:** Define `embedding vector(384)` in Supabase PostgreSQL using `pgvector` with HNSW cosine indexes.
- **Consequence:** Sub-25ms semantic nearest-neighbor search.

## ADR 3: Domain-Aware Conflict Resolution for Watch Progress
- **Context:** Pure LWW (Last-Write-Wins) can lose watch position if user switches devices with clock skew.
- **Decision:** Compare timestamps; if within 10 seconds, take the maximum `position_seconds`. If outside 10 seconds, respect LWW. Also key progress on composite `(user_id, media_item_id, COALESCE(season, 0), COALESCE(episode, 0))` so Episode 2 never overwrites Episode 1.
- **Consequence:** Seamless per-episode and per-device transition during playback.

## ADR 4: Canonical Media Identity & External ID Crosswalk (Jellyfin Pattern)
- **Context:** Merging Stremio/Cinemeta, MovieBox-TUI, TMDB, and AniList feeds without a shared key produces duplicate cards across Explore, Home rails, and Watchlist.
- **Decision:** Introduce canonical `media_items` (UUID primary key + unique normalized `canonical_key`) and `media_external_ids` (`media_item_id` FK, `source`, `external_id`, `UNIQUE(source, external_id)`). Normalize all incoming feeds through `CrosswalkNormalizer` before rendering or persisting.
- **Consequence:** Zero duplicate cards and seamless provider failover across TMDB/IMDb/AniList/MovieBox/Jellyfin IDs.

## ADR 5: 9-Repository Multi-Engine Compatibility & Strict Licensing Audit
- **Context:** VelCine synthesizes best-in-class streaming, playback, and library concepts from 9 open-source ecosystems without introducing incompatible runtimes or copyleft contamination.
- **Audit Table & Boundaries:**
  1. **`mesamirh/MovieBox-TUI`** (`MIT OR Apache-2.0` / Rust): Wrapped cleanly as a standalone **Rust Axum `:8787` sidecar** (`services/media-engine`) + HTTP 206 StreamRelay proxy. Integrated via `MovieBoxRustAdapter`.
  2. **`xalonious/streaming-app`** (Next.js/TMDB+AniList+Embed Templates): **Zero Next.js runtime copied**. Extracted configurable embed template URL pattern (`/movie/{tmdbId}`, `/tv/{tmdbId}/{season}/{episode}`, `/anime/{anilistId}/{episode}`) and `postMessage` sync patterns into original TypeScript/React 19 `CinemaEmbedAdapter`.
  3. **`yashiels/skystream`** (Flutter/Provider Architecture): **Zero Dart/Flutter UI copied**. Adopted clean modular provider capability flags, priority ordering, and automatic failover scoring into `IPlaybackProvider`.
  4. **`Stremio/stremio-web`** (GPLv2): **STRICT NO-COPY RULE**. Zero code copied and zero `stremio-core` WASM bundled. Replicated UX concepts cleanly from scratch in React 19.
  5. **`Stremio/stremio-addon-sdk`** (MIT/Protocol): Implemented pure HTTP JSON protocol client (`StremioHttpAddonAdapter`) supporting `manifest.json`, `/stream/{type}/{imdbId}.json`, and `/subtitles/{type}/{imdbId}.json` using crosswalk-resolved IMDb IDs.
  6. **`media-hub-frontend`** (Metadata/Collection Hierarchy): Inspired our full `/tv/:id` and `/anime/:id` Season/Episode grids and collection presentation in original React 19 components.
  7. **`zhw2590582/artplayer`** (MIT): Selected as VelCine's **single unified direct-playback UI shell** (`ArtPlayerEngine`, lazy-loaded via `React.lazy()`), styled with `#E11D48` Velvet tokens.
  8. **`shaka-project/shaka-player`** (Apache-2.0): Wired as the adaptive streaming engine inside `ArtPlayer.customType.mpd` (DASH) and fallback `m3u8` (HLS) without exposing a competing player HUD.
  9. **`jellyfin/jellyfin`** (GPLv2): **STRICT NO-COPY & NO .NET RULE**. Adopted conceptual `media_external_ids` crosswalk architecture cleanly from scratch and created `JellyfinServerAdapter` communicating exclusively over standard HTTP REST JSON to user-supplied self-hosted Jellyfin servers.
- **Locked Runtime Stack:** React 19 + Vite (Frontend) + Python 3.12 FastAPI + Postgres/pgvector + Redis (Core Backend) + Rust Axum (MovieBox-TUI Sidecar).

## ADR 6: Legal Source Boundaries, Attribution & Commercial Launch Triggers
- **Context:** VelCine integrates official metadata, official streaming-availability guides, ambient YouTube trailers, anime/TV broadcast schedules, and public IPTV playlists alongside isolated `IPlaybackProvider` adapters. Commercial distribution requires strict separation of licensed/attributed sources, clean rate limiting, and zero copyright/anti-circumvention violations.
- **Decision & Attribution Matrix:**
  1. **TMDB API (`/3/*`, `/videos`, `/watch/providers`):** Official metadata, artwork, YouTube trailer keys, and regional `"JustWatch"` official watch-provider links (`region=IN`). Requires explicit TMDB attribution + JustWatch credit wherever regional availability strips appear. Never hotlink or mirror copyrighted video assets beyond TMDB CDN artwork.
  2. **AniList GraphQL (`graphql.anilist.co`):** Official Anime & Donghua (`countryOfOrigin: "JP" | "CN"`) discovery, `airingSchedules`, `externalLinks`, and YouTube `trailer { id, site }`. Enforced with `25 req/min` token bucket + `Retry-After` compliance and strict `isDonghuaItem()` animation gating.
  3. **TVMaze (`api.tvmaze.com`, `CC BY-SA 4.0`):** Free episode schedules (`/schedule`, `/schedule/web`), daily delta invalidations (`/updates/shows?since=day`), and IMDb lookups (`/lookup/shows?imdb=`). Governed under `CC BY-SA 4.0` (attributing TVMaze in Footer/About/metadata docs; rate-limited `15 req / 10s` on a single HTTP keep-alive socket).
  4. **Jikan / MyAnimeList (`api.jikan.moe`):** Enabled by default for MAL ID crosswalk enrichment and synopsis/score fallbacks (`2 req/s`, `50 req/min` token bucket + Admin runtime toggle switch; zero bulk scraping).
  5. **`iptv-org` Open Public Streams (`iptv-org.github.io/api`):** Free, publicly broadcast FAST/IPTV channels filtered strictly against `blocklist.json`, `closed` statuses, and `xxx`/NSFW categories (`country=IN` default). Manifest proxy (`/api/live/manifest-proxy?streamId=...`) strictly allowlists known DB `streamId` UUIDs to prevent SSRF and rewrites `.m3u8` URIs only—never re-hosting media video segments. Channels failing browser HTTPS/CORS checks render transparently with `"Best on Android App"`.
  6. **YouTube Official Trailers (`youtube-nocookie.com/embed`):** Privacy-enhanced muted ambient embeds only; never rip/download `.mp4` streams from YouTube.
  7. **Legacy Provider Isolation:** Existing playback adapters remain strictly isolated behind `IPlaybackProvider`; zero GPLv2 code copied anywhere in the workspace.
- **Commercial-Launch License Triggers:** Before monetized commercial launch or app-store distribution:
  - Upgrade TMDB API usage from non-commercial developer tier to a signed **TMDB Commercial Agreement** (+ JustWatch partner attribution approval).
  - Verify **TVMaze Commercial API / CC BY-SA 4.0** compliance terms and review **Jikan/MAL** usage limits or disable `jikan` via the Admin source toggle if commercial SLA terms apply.
  - Restrict Live TV defaults exclusively to broadcaster-authorized FAST feeds or region-verified free-to-air channels and surface operator DMCA intake (`/dmca`, `POST /api/reports/dmca`).
