# VelCine State Snapshot (< 3 KB)
**Active Part:** UNIVERSAL STANDALONE ANDROID APK (PHONE + TABLET + ANDROID TV) + BRAND ICON / VC SPLASH + OTA BRIDGE — 100% GREEN
**Next Part:** GitHub Actions CI APK Build / Website Production Deploy & Bridge Auto-Discovery
**Last Updated:** 2026-11-29T09:11:00Z
**Dev Servers:**
- Web: `http://localhost:5173/` | Engine: `http://127.0.0.1:8787/` | Bridge/WS: `http://127.0.0.1:8080/` | ML API: `http://127.0.0.1:8000/`

## Verified Completion
- **Universal Manifest & Native TV Bridge (`AndroidManifest.xml`, `MainActivity.java`, `styles.xml`, `network_security_config.xml`, `capacitor.config.ts`):** Added `LEANBACK_LAUNCHER` + `LAUNCHER`, `leanback`/`touchscreen`/`gamepad` `required="false"`, `@drawable/tv_banner`, cleartext IPTV support, zero-flash obsidian `Theme.SplashScreen`, `CapacitorHttp: { enabled: true }`, `VelCineNativeBridge` (`getNativeMetaJson`, `setImeInputActive`), and D-pad/media remote forwarding to JS.
- **10-Foot Android TV Spatial UI (`tvMode.ts`, `TvSpatialNavProvider.tsx`, `TvSidebarRail.tsx`, `tv.css`, `MLMovieRail.tsx`, `LiveTvPage.tsx`):** Isolated TV layout & spatial D-pad navigator (`?tv=1` or native Leanback), async rail focus re-anchoring, TV left sidebar rail, and channel stepping.
- **Standalone Native Engine & Future Website Bridge (`standaloneNativeEngine.ts`, `runtimeConfig.ts`, `catalogClient.ts`, `authClient.ts`, `otaUpdater.ts`, `DownloadPage.tsx`):** Zero-backend TMDB v3 + Cinemeta + keyless AniList (`JP`/`CN`) + `iptv-org` M3U + TVmaze runtime, `VITE_CLOUD_DISCOVERY_URL` / `VITE_DEFAULT_BRIDGE_URL` auto-discovery, zero `/api/*` error spam, `"Standalone Mode"` indicator, and TV Settings & Website Bridge modal.
- **Vanguard Icon, TV Banner & Netflix-Style VC Splash (`generate-brand-assets.mjs`, `VelCineSplashIntro.tsx`, `theme.css`):** Generated all mipmap densities, adaptive icons, obsidian `splash.png`, and `320×180` `drawable-xhdpi/tv_banner.png`; added crimson/gold `"VC"` ribbon-bloom cold-launch / `?splash=1` splash intro.
- **CI Workflow, Tablet `/party` Fix & Tests (`build-android-apk.yml`, `WatchPartyLobbyView.tsx`, `universal-apk-tv.test.ts`, `tv-and-splash.spec.ts`):** Fixed `768px` `/party` grid select overflow (`min-w-0`), configured CI APK artifact `velcine-universal-phone-tablet-tv.apk` (no local Android SDK on bench), and verified `pnpm test:static`, `pnpm test:api` (`93/93`), `pnpm -r test` (`257/257`), `vite build`, `cap sync android`, `pnpm test:hunter` (`8/8`), and `mobile-tablet-audit` + `tv-and-splash` (`7/7`).
