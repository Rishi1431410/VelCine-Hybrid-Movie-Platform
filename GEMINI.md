# GEMINI.md — VelCine Workspace Operating Standards

## Locked Runtime Stack & Licensing Rules
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4 (NO Next.js runtime).
- **Core Backend:** Python 3.12 FastAPI + PostgreSQL 16 (`pgvector`) + Redis (`services/ml-api`) + Express Bridge (`services/moviebox-bridge`).
- **Media Sidecar:** Native Rust Axum microservice wrapping `mesamirh/MovieBox-TUI` (`services/media-engine` on `:8787`).
- **Strict License Boundary:** Zero GPLv2 code copied from `stremio-web` or `jellyfin`, zero C#/.NET bundling, and zero `stremio-core` WASM. All integration occurs via clean HTTP JSON protocols (`StremioHttpAddonAdapter`, `JellyfinServerAdapter`, `CinemaEmbedAdapter`) and original React 19 components.

## Architecture Invariants
- Canonical identity uses `media_items` (UUID + `canonical_key`) and `media_external_ids` (`tmdb | imdb | anilist | moviebox | jellyfin`).
- Playback engines normalize to `IPlaybackProvider` and route cleanly through lazy-loaded `<VelCinePlayer />` (`CinemaEmbedPlayer` or `ArtPlayerEngine` with `Shaka Player` + `hls.js`).
- Watch progress persists per composite `(user_id, media_item_id, COALESCE(season, 0), COALESCE(episode, 0))`.
- Cinema Embed `postMessage` validates `event.origin`, `event.source`, and Zod numeric bounds, and NEVER sends outbound messages to wildcard `'*'`.
