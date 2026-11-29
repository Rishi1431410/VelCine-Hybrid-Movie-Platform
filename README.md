# VelCine — Hybrid Streaming, Discovery & Universal Android Platform

Curated cinema discovery, synchronized WebSocket watch parties, adaptive multi-engine playback, live IPTV channels, and a universal standalone Android Phone, Tablet & Android TV experience.

[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![Vite 6](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![TypeScript 5.8](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Capacitor 8](https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor&logoColor=white)](https://capacitorjs.com/)
[![Express Bridge](https://img.shields.io/badge/Express-Bridge-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![Rust Axum](https://img.shields.io/badge/Rust-Axum%200.8-000000?logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![Python FastAPI](https://img.shields.io/badge/Python-FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Playwright](https://img.shields.io/badge/Playwright-E2E-2EAD33?logo=playwright&logoColor=white)](https://playwright.dev/)
[![Android Universal](https://img.shields.io/badge/Android-Phone%20%7C%20Tablet%20%7C%20TV-3DDC84?logo=android&logoColor=white)](./.github/workflows/build-android-apk.yml)

---

## Core Capabilities

- **Multi-Source Discovery & Catalog:** Unified catalog pipelines across **Movies**, **TV Series**, **Japanese Anime**, and a dedicated multi-API Chinese **Donghua Hub** backed by **TMDB**, **AniList GraphQL**, **Bangumi v0**, **Jikan / MyAnimeList**, and **TVMaze**, normalized into canonical UUID records (`CrosswalkNormalizer`) with release-date gating and zero duplicate rail items.
- **Live TV Engine (`/live`):** 8,000+ indexed public HLS channels (India, US, UK, Japan, South Korea, and 130+ linear Anime channels via `iptv-org`), Spotlight-first searchable filter popovers (`LiveFilterPopover`), persistent Favorites & Recently Watched rails, keyless **TVMaze On-Now** schedule (`GET /api/live/epg/on-now`), automatic `hls.js` network/media error recovery, and multi-stream failover.
- **Interactive Discovery Tools:**
  - **Movie Map (`/movie-map`):** 60 FPS GPU-accelerated 3D orbit canvas with instant 2D Grid toggle.
  - **Blend Them (`/blend`):** Weighted dual-title consensus mixer across Movies, TV Series, Anime, and Donghua.
  - **Compare Titles (`/compare`):** 3-slot side-by-side matrix comparing ratings, runtime, genre overlap, and match telemetry.
  - **Taste Profile Tuner & Sync AI:** Persisted user genre boost/exclude sliders (`TasteTunerModal`) paired with a BYOK multi-provider **Sync AI** cinema concierge drawer (`SyncBYOKClient`).
- **Synchronized Watch Parties (`/party`):** Real-time WebSocket cinema rooms (`/ws/party/:roomCode`) with host-authoritative playback sync, live participant tracking, room search, party chat, and emoji reactions.
- **5 Design-Token Cinema Themes:** Switch seamlessly between **VelCine Velvet**, **Rivo Editorial Noir**, **Cyber Grid Neon**, **Forest & Amber Lounge**, and **Horizon Daylight** (full daylight palette).
- **Mobile-Ready OTT Admin Console (`/admin`):** RBAC-protected console featuring real viewer telemetry, search & 0-result gap analytics, Catalog & Hero CMS pin/hide controls, scheduled Broadcast Banners / What's New modals & Maintenance Mode, 5-slot Direct Sponsor + AdMob Ads Manager, Provider Priority ordering, Live Ping Monitor, and **Capgo OTA Fleet Controls**.
- **Universal Standalone Android App (Phone + Tablet + Android TV):**
  - Single universal Android project (`LAUNCHER` + `LEANBACK_LAUNCHER`) with `leanback`, `touchscreen`, and `gamepad` marked optional (`required="false"`), zero forced portrait lock, `usesCleartextTraffic` enabled for IPTV playback, and `320×180` Android TV banner (`drawable-xhdpi/tv_banner.png`).
  - Dedicated 10-foot **Android TV Spatial UI** (`TvSpatialNavProvider` + `TvSidebarRail` + `tv.css`) supporting hardware D-pad arrows, Select/Enter, Back, and media remote keys.
  - Custom Vanguard adaptive launcher icons (`mipmap-anydpi-v26`) and Netflix-style crimson/gold **"VC"** animated splash intro (`VelCineSplashIntro`).
  - **Standalone Zero-Server Engine:** Runs natively on device via `CapacitorHttp` + `standaloneNativeEngine.ts` (TMDB v3, Cinemeta, keyless AniList `JP`/`CN`, `iptv-org`, and TVMaze) with built-in **Website Bridge Auto-Discovery & Capgo OTA** wiring ready whenever your web backend goes live.

---

## Architecture & Monorepo Structure

```text
velcine/
├── apps/
│   └── web/                         # React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + ArtPlayer / hls.js / Shaka
│       ├── android/                 # Universal Capacitor 8 Phone + Tablet + Android TV project
│       ├── e2e/                     # Playwright E2E suites (bug-hunter, mobile/tablet audit, TV/splash, a11y)
│       ├── src/
│       │   ├── components/          # Hero, Movie Rails, Player, Watch Party, Sync AI, Admin, VC Splash, TV Sidebar
│       │   ├── config/              # runtimeConfig.ts (Standalone Mode, Bridge Auto-Discovery, API/WS URL resolution)
│       │   ├── native/              # Capgo OTA updater, Haptics, PiP, Biometric/QR, SQLite FTS5, SHA-256 downloads
│       │   ├── pages/               # Home, Movies, TV, Anime, Donghua, Live TV, Movie Map, Blend, Compare, Admin, Download
│       │   ├── services/            # standaloneNativeEngine.ts, catalogClient.ts, authClient.ts
│       │   └── tv/                  # tvMode.ts & TvSpatialNavProvider.tsx (10-foot Android TV D-pad engine)
│       └── test/                    # Vitest suites (incl. universal-apk-tv.test.ts)
├── services/
│   ├── moviebox-bridge/             # Express + WebSocket catalog, Live TV, auth/RBAC, Watch Party, OTA & failover proxy (:8080)
│   ├── media-engine/                # Rust Axum 0.8 HTTP 206 streaming engine (:8787)
│   └── ml-api/                      # Python 3.12 FastAPI hybrid recommendation service (:8000)
├── packages/
│   ├── db/                          # Shared Dexie/SQLite hybrid DB, outbox sync, cryptographic vault & Sync AI tools
│   └── providers/                   # Multi-engine playback adapters, CrosswalkNormalizer & Zod postMessage schemas
├── supabase/
│   └── migrations/                  # PostgreSQL 16 + pgvector schema, RLS & canonical crosswalk tables
├── vendor/
│   └── moviebox-tui/                # Vendored MovieBox-TUI crate (MIT OR Apache-2.0)
├── scripts/
│   ├── dev-all.mjs                  # Concurrent local stack launcher
│   ├── generate-brand-assets.mjs    # Mipmap launcher icons, splash screens & Android TV 320x180 banner generator
│   ├── publish-ota.mjs              # Flat OTA zip bundler & SHA-256 manifest registrar
│   ├── scan-fake-ui.mjs             # Static guard banning mock telemetry & unsafe browser canvas sampling
│   └── scan-secrets.mjs             # Static guard preventing hardcoded secrets in client packages
└── .github/workflows/
    ├── build-android-apk.yml        # Universal Phone + Tablet + TV APK CI workflow
    └── ota-auto-publish.yml         # Automated Web-to-Android Capgo OTA bundle workflow
```

---

## Local Development Quick Start

### Prerequisites
- **Node.js 20+** (`Node 22` recommended) and **pnpm** (`npm i -g pnpm`)
- *(Optional)* **Rust toolchain** (`cargo`) for the `:8787` media sidecar and **Python 3.12** for `:8000` ML API

### Setup & Run
1. Install workspace dependencies:
   ```bash
   pnpm install
   ```
2. Create your local gitignored `.env` from `.env.example` and add your `TMDB_API_KEY` and admin credentials:
   ```bash
   cp .env.example .env
   ```
3. Bootstrap the local Admin account:
   ```bash
   pnpm admin:seed
   ```
4. Launch the development stack (`:8787` Rust media engine if configured, `:8080` Express/WS bridge, and `:5173` Vite frontend):
   ```bash
   pnpm dev:all
   ```
5. Preview device & launch modes directly in Chrome:
   - **Cold-Launch "VC" Splash Intro:** `http://localhost:5173/?splash=1`
   - **Android TV 10-Foot D-Pad Mode:** `http://localhost:5173/?tv=1`

---

## Building the Universal Android APK (No Local Android SDK Required)

You do **not** need Android Studio or a local Android SDK on your machine — GitHub Actions builds the universal APK cleanly in the cloud:

1. In your GitHub repository, open **Settings -> Secrets and variables -> Actions** and add:
   - `TMDB_API_KEY` *(Required for built-in standalone TMDB catalog discovery inside the APK)*
   - `VITE_CLOUD_DISCOVERY_URL` / `VITE_DEFAULT_BRIDGE_URL` *(Optional — configure later when connecting a hosted backend)*
2. Open the **Actions** tab, select **Build VelCine Universal Android APK (Phone + Tablet + TV)** (`.github/workflows/build-android-apk.yml`), and click **Run workflow**.
3. Wait for the build job to finish, then download **`velcine-universal-phone-tablet-tv.apk`** from **Artifacts**.
4. Install the single APK on Android Phones, Tablets, or Android TV / Google TV devices.

> **Future Live Website & OTA Updates:** When you later deploy the backend web bridge globally, package and publish live frontend OTA updates with `pnpm ota:publish` (or trigger `.github/workflows/ota-auto-publish.yml`). Existing APK installs can connect via **Settings -> Website Bridge** or automatic cloud discovery (`VITE_CLOUD_DISCOVERY_URL`).

---

## Testing & QA Verification Gates

```bash
# 1. Static checks (TypeScript across all packages, anti-mock UI scan, client secret scan)
pnpm test:static

# 2. Backend bridge & OTA API contract suite (15 files, 93 tests)
pnpm test:api

# 3. Full monorepo unit & integration test suite (257 tests across 4 workspace packages)
pnpm -r test

# 4. Production web bundle + Capacitor Android asset/plugin sync
pnpm --filter @velcine/web build
cd apps/web && npx cap sync android

# 5. Playwright Zero-Tolerance Bug-Hunter E2E audit (8 tests)
pnpm test:hunter

# 6. Playwright Phone (390x844), Tablet (768x1024), Desktop (1440x900), VC Splash & TV D-Pad E2E (7 tests)
cd apps/web && npx playwright test e2e/mobile-tablet-audit.spec.ts e2e/tv-and-splash.spec.ts --workers=1 --reporter=list
```

---

## Data Attribution & License Note

- Metadata, artwork, schedules, and open playlists are attributed to **TMDB**, **JustWatch**, **AniList**, **Bangumi**, **Jikan / MyAnimeList**, **TVMaze** (CC BY-SA 4.0), and **iptv-org**.
- Vendored upstream crate [`mesamirh/MovieBox-TUI`](./vendor/moviebox-tui) is used under `MIT OR Apache-2.0`.
- Clean-room architecture: **zero GPLv2 code** copied from third-party media servers; all external protocol integrations operate over standard HTTP/JSON and WebSocket interfaces.
