# AGENTS.md — VelCine Project Standards & Agent Protocols

## Project Overview
VelCine is an end-to-end hybrid ML movie recommendation platform, social watch party with voice chat & audio ducking, custom cinema player, "Sync" BYOK AI concierge, and auto-updating Android application (Capacitor 7).

## Mandatory Startup Protocol for All Agents
Before executing any prompt or modifying code, agents MUST:
1. Read `memory/STATE.md` (or `memory/PROJECT_STATE.md`) to load current active phase and exact next task.
2. Read `memory/LESSONS_LEARNED.md` to avoid previously encountered pitfalls and maintain platform constraints.
3. Check `memory/KNOWN_ISSUES.md` for known runtime workarounds.
4. Always verify code with automated tests before claiming a phase is complete.

## Core Tech Stack
- Web Frontend: React 19 + TypeScript + Vite + Tailwind CSS v4 + Motion
- Mobile: Ionic Capacitor 7 + @capgo/capacitor-updater (Self-hosted live OTA) + @capacitor-community/sqlite
- Database & Auth: PostgreSQL 16 + pgvector + Canonical `media_items` + `media_external_ids` crosswalk + Local-First Dexie.js (Web) / SQLite (Android)
- Multi-Engine Compatibility Layer: `@velcine/providers` (`IPlaybackProvider`, `MultiEngineRegistry`, `CrosswalkNormalizer`) supporting CineLite Iframe Embed, MovieBox-TUI Rust (:8787), Stremio HTTP Addons, Direct HLS/DASH, and Personal Jellyfin Server
- Media Backend: Headless Rust Axum microservice (MovieBox-TUI provider bridge & StreamRelay HTTP 206 proxy)
- ML Engine: Python 3.12 + FastAPI + sentence-transformers (all-MiniLM-L6-v2, 384 dimensions) + implicit ALS/SVD++
- Player: Lazy-loaded `<VelCinePlayer />` (`CinemaEmbedPlayer` iframe + `ArtPlayer.js` unified shell with `Shaka Player` DASH `.mpd` & `hls.js` HLS)
- AI Concierge ("Sync"): BYOK client-vault model (Gemini, OpenAI, Groq, OpenRouter) with user-scoped JWT tool registry

## Testing Commands
- Full Workspace Tests: `pnpm -r test`
- Database & Sync Tests: `pnpm --filter @velcine/db test`
- Multi-Engine Providers & Crosswalk Tests: `pnpm --filter @velcine/providers test`
- Typecheck: `pnpm -r typecheck`
- Web Build: `pnpm --filter @velcine/web build`
