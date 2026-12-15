# VelCine State Snapshot (< 3 KB)
**Active Part:** STANDALONE ANDROID APK ENGINE UPGRADE & CAPACITOR SYNC — 100% GREEN
**Next Part:** Assemble `.apk` via GitHub Actions (`build-android-apk.yml`) or Android Studio (`apps/web/android`)
**Last Updated:** 2026-12-15T06:48:30Z
**GitHub Repo:** `https://github.com/Rishi1431410/VelCine-Hybrid-Movie-Platform.git`
**Dev Servers (Live & Verified):**
- Web: `http://localhost:5173/` | Bridge/WS: `http://127.0.0.1:8081/` | Engine: `http://127.0.0.1:8787/` | ML API: `http://127.0.0.1:8000/`

## Verified Completion
- **Standalone Android Mode Fixes (`standaloneNativeEngine.ts`, `catalogClient.ts`, `VelCinePlayer.tsx`, `vite.config.ts`):**
  - Added `envDir: path.resolve(__dirname, '../..')` in `apps/web/vite.config.ts` and synced `VITE_TMDB_API_KEY` into gitignored `.env` so standalone Capacitor builds bundle TMDB v3 access cleanly.
  - Upgraded `StandaloneNativeEngine` with TMDB genre mapping, Pan-India/Bollywood/South Indian/K-Drama/TV discovery rails, and `resolveStandaloneTmdbId(title, mediaType, imdbId)` (`/find/{imdbId}` + `/search/{mediaType}` fallback).
  - Updated `CatalogClient` (`searchAllTabs`, `fetchTrendingPage`) with `isStandaloneMode()` / `StandaloneNativeEngine` fallback.
  - Updated `VelCinePlayer.tsx` so in Standalone Mode it skips bridge-only `moviebox-rust` and unconfigured `direct-hls-dash`/`jellyfin-server`/metadata-only `stremio-addon`, resolves missing TMDB IDs via `resolveStandaloneTmdbId`, and plays directly via `cinema-embed` (`Server 1`), `nxsha`, and `tgvid`.
- **Verification:** `pnpm test:static` PASS; `pnpm -r test` **272/272 PASS**; `VITE_STANDALONE_DEFAULT=true pnpm --filter @velcine/web build` PASS (`2782` modules, `14.92s`); `npx cap sync android` PASS.
