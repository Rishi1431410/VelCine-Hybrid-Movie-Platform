# VelCine Project State
**Active Phase:** Sync AI Mood/Sentiment, Context-Aware Recommendations (Watch/Detail/Blend/Compare) & Live Video Server Failover — 100% VERIFIED
**Date:** 2026-12-02
**Status:** Verified across Unit, API, Build, Live Provider Probes, and Playwright E2E Gates:
- `pnpm test:static`: PASS (`tsc --noEmit` 0 errors across all 4 packages, `scan-fake-ui.mjs` PASS, `scan-secrets.mjs` PASS)
- `pnpm test:api`: PASS (`16` files, `95/95` tests incl. `provider-health-failover.test.ts`)
- `pnpm -r test`: PASS (`262/262` tests across `@velcine/providers` 9, `@velcine/db` 84, `@velcine/moviebox-bridge` 95, `@velcine/web` 74 incl. `sync-recommendations.test.ts`)
- Web Production Build: PASS (`pnpm --filter @velcine/web build` -> `2777 modules` in `31.67s`)
- Playwright Bug-Hunter E2E (`zero-tolerance-audit.spec.ts` via `pnpm test:hunter`): PASS (`8/8` tests in `2.9m`)
**Environment Ports:**
- Web: `http://localhost:5173/` (Vite React 19 + Tailwind v4 + `motion/react`)
- Media Engine: `http://127.0.0.1:8787/` (MovieBox-TUI Axum + `/api/engine/proxy/stream`)
- Catalog, ML, Auth & Watch Party Bridge: `http://127.0.0.1:8080/` (Express + WS `/ws/party/:roomCode` + TMDB + Live TV + Failover + OTA Service)
- ML Engine: `http://127.0.0.1:8000/` (Python 3.12 + FastAPI)
- Unified Release Gate: `pnpm test:release-gate` (`node scripts/run-release-gate.mjs`)
