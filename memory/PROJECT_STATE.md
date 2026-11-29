# VelCine Project State
**Active Phase:** Universal Standalone Android APK (Phone + Tablet + Android TV) + Custom Brand Icon + VC Splash + Website Bridge & OTA — 100% VERIFIED
**Date:** 2026-11-29
**Status:** Verified across Web Desktop (`1440×900`), Phone (`390×844`), Tablet (`768×1024`), TV Mode (`?tv=1`, `1920×1080`), Splash (`?splash=1`), Capacitor Android Sync, CI Manifest/Asset Checks, and Security Gates:
- `pnpm test:static`: PASS (0 type errors across all 4 packages, 0 fake UI mocks, 0 leaked credentials)
- `pnpm test:api`: PASS (93/93 tests passed across 15 suites)
- `pnpm -r test`: PASS (257/257 tests passed across `@velcine/providers` 9, `@velcine/db` 84, `@velcine/moviebox-bridge` 93, `@velcine/web` 71 incl. `universal-apk-tv.test.ts`)
- Web Production Build: PASS (`pnpm --filter @velcine/web build` -> `2775 modules` in `16.43s`)
- `npx cap sync android`: PASS (15 Capacitor plugins synced into `apps/web/android` in `1.204s`; native Gradle `.apk` compilation runs in GitHub Actions `.github/workflows/build-android-apk.yml` as local Windows bench has no Android SDK/`ANDROID_HOME`)
- Playwright Bug-Hunter E2E (`zero-tolerance-audit.spec.ts` via `pnpm test:hunter`): PASS (8/8 tests passed in `3.6m`)
- Playwright Responsive + TV/Splash E2E (`mobile-tablet-audit.spec.ts` + `tv-and-splash.spec.ts`, 1 worker): PASS (7/7 tests passed in `4.3m` — incl. `768×1024` `/party` zero overflow, `?splash=1` VC reveal, and `?tv=1` real `ArrowRight`/`ArrowDown`/`Enter` D-pad navigation)
**Environment Ports:**
- Web: `http://localhost:5173/` (Vite React 19 + Tailwind v4 + `motion/react`)
- Media Engine: `http://127.0.0.1:8787/` (MovieBox-TUI Axum + `/api/engine/catalog/{latest,popular}`)
- Catalog, ML, Auth & Watch Party Bridge: `http://127.0.0.1:8080/` (Express + WS `/ws/party/:roomCode` + TMDB + Live TV + backup failover proxy + SSRF Guard + OTA Service)
- ML Engine: `http://127.0.0.1:8000/` (Python 3.12 + FastAPI)
- Unified Release Gate: `pnpm test:release-gate` (`node scripts/run-release-gate.mjs`)
