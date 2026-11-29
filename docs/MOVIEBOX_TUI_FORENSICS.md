# MovieBox-TUI Technical Forensics & Ecosystem Study

## 1. Executive Summary & Purpose
VelCine's media layer relies on the provider architecture, stream extraction techniques, and proxy patterns established by **MovieBox-TUI** (`mesamirh/MovieBox-TUI`), an open-source terminal streaming client written 98% in Rust under the `MIT OR Apache-2.0` license (~2,900 GitHub stars). 

This document details the reverse-engineered internal architecture of MovieBox-TUI, its anti-throttling mechanisms, failover protocols, and an exhaustive comparative survey of similar open-source projects. It outlines how VelCine adapts these patterns into its headless microservice (`services/moviebox-bridge`).

---

## 2. Deep Technical Teardown of MovieBox-TUI

### 2.1 Core Architectural Layers
MovieBox-TUI decomposes terminal video streaming into four decoupled Rust modules:
1. **Provider Registry (`src/service.rs`, `src/provider/`):**
   - Implements a unified `Provider` trait and optional `ReleaseProvider` trait for multi-mirror sources.
   - Built-in providers:
     - `MovieBox`: Primary catalog featuring multi-language audio tracks, season/episode hierarchies, and subtitle lookups.
     - `4KHDHub`: High-bitrate 4K UHD and 1080p CDN mirrors.
     - `Dramachi`: Asian drama aggregator with dedicated episode scrapers.
     - `BDIX Mirrors`: Local high-speed FTP/CDN mirrors (CircleFTP, DhakaFlix).
     - `Stremio HTTP Addons`: Integrates Cinemeta catalog and community stream addons.
     - `Live IPTV`: M3U8 playlist parser with EPG channel mapping.
   - Responses are serialized into compact binary MessagePack envelopes to minimize memory footprint and parsing overhead.

2. **Stream Extraction & Scraper Forensics:**
   - Targets dynamic JavaScript-rendered and encrypted stream lockers (e.g., StreamWish, VidCloud, FileLions, DoodStream, SuperStream).
   - De-obfuscation patterns:
     - Evaluates packed JS functions (`eval(function(p,a,c,k,e,d)...)`) to unpack hidden `file:` or `sources:` URLs.
     - AES-256 / XOR decryption of encrypted JSON payloads returned from provider backend endpoints.
     - Upstream failover query: When primary endpoints return deprecation status codes or Cloudflare challenges, MovieBox-TUI queries `/resource-position/v2` with episode-level scoping to retrieve fresh, signed MP4/HLS links.

3. **Anti-Throttling & Header Masking:**
   - Many CDNs enforce strict `Referer`, `Origin`, and `User-Agent` validation, while blocking browser-originated CORS preflight requests (`OPTIONS`).
   - MovieBox-TUI strips DASH/HLS `Referer` headers to circumvent CDN HTTP 429 rate limits.
   - Emulates mobile app request signatures (e.g., Dalvik/2.1.0 Android user agents) to access higher-bandwidth, unthrottled video subnets.

4. **StreamRelay Local Proxy Sidecar (`docs/players.md`):**
   - Launches an internal loopback proxy on `127.0.0.1` when streaming DASH (`.mpd`) or cookie-authenticated CloudFront streams.
   - Rewrites manifests in RAM so audio and video tracks synchronize cleanly.
   - Warm-prefetches initialization fragments (`init.mp4`).
   - Fetches `.m4s` video chunks via parallel 95 KB HTTP Range sub-requests, maintaining a sliding window of lookahead segments ($N+1 \dots N+3$).

5. **Resumable HTTP Range Downloader:**
   - Multi-connection HTTP chunk downloader with pause/resume support.
   - Automatic skipping of already downloaded episodes.
   - External tool orchestration via `yt-dlp` and `ffmpeg` when muxing separate DASH audio/video tracks into an `.mp4` container.

---

## 3. Comparative Ecosystem Survey: Similar & Same Projects

To ensure VelCine has maximum provider coverage and resilience, we analyzed the broader landscape of open-source streaming clients and scrapers:

| Project | Primary Stack | Core Strengths | Weaknesses / Limitations | VelCine Adaptation |
|---|---|---|---|---|
| **mesamirh/MovieBox-TUI** | Rust | Multi-provider trait, StreamRelay proxy, Stremio addon support, MessagePack caching. | Terminal-only UI; launches external `mpv`/`vlc`; cannot run in browser directly. | **Primary Reference:** Extracted provider logic and StreamRelay CORS proxy into `services/moviebox-bridge`. |
| **KapilYadav-dev/Flixtube** | Java, Android, Firebase | Clean mobile cinema UI, watchlist sync, teasers, and offline state. | Legacy codebase (6 years old, outdated Gradle); no unified scraping engine. | UI inspiration for VelCine's React + Tailwind mobile layouts. |
| **stremio/stremio-core** | Rust, WebAssembly | Massive community addon ecosystem, decentralized torrent/HTTPS streaming, Cinemeta metadata. | Complex multi-crate build; heavy desktop client footprint. | VelCine bridges Stremio HTTP Addons via Cinemeta provider in `services/moviebox-bridge/src/providers/stremio.ts`. |
| **popcorn-official/popcorn-desktop** | JavaScript / Node / NW.js | Battle-tested BitTorrent streaming with sequential piece prioritization and subtitle auto-match. | Abandoned client tech (NW.js); torrent-only focus without direct CDN failover. | Sequential buffer pre-fetching concepts adopted in VelCine's offline chunk validator. |
| **pystardust/ani-cli** & **ani-cli-ru** | Shell / Python | Lightweight terminal scraper with fast episode selection and `mpv` piping. | Fragile regex scrapers easily broken by DOM changes; no multi-audio or DASH support. | Scraper failover heuristics and query normalization. |
| **movie-web/movie-web** | TypeScript | Pure client-side scraper extensions, multi-provider failover, and modern web UI. | Frequent DMCA domain takedowns; requires self-hosted proxy servers for CORS. | VelCine's self-contained `StreamRelayProxy` eliminates external CORS proxy dependencies. |
| **miru-project/miru-app** | Flutter, Dart | Cross-platform multi-extension anime/manga/movie app with custom JS extension sandboxing. | Flutter web has heavier bundle size and canvas rendering quirks. | Extension sandbox patterns inform VelCine's provider registry design. |
| **streamlink/streamlink** | Python | CLI pipe that extracts streams from diverse services into local media players; robust plugin framework. | Focused purely on stream extraction; no persistent catalog, recommendations, or UI. | Robust HTTP session handling, header spoofing, and stream retry policies. |

---

## 4. How VelCine Adapts MovieBox-TUI for Web & Android

VelCine transforms MovieBox-TUI's terminal capabilities into a high-performance, web-compatible media engine:
```
[Browser HTML5 Video / Capacitor ExoPlayer]
        │
        │ HTTP GET (CORS enabled, Range requests)
        ▼
[services/moviebox-bridge (Express / Node)]
        │
        ├── 64MB LRU Cache (Manifests & .m4s fragments)
        ├── StreamRelayProxy (Header masking, Referer stripping)
        ├── SubtitleAggregator & SubtitleEditor (SRT -> VTT, cue sync)
        │
        ├── ProviderRegistry
        │   ├── MovieBoxProvider (Scrapes endpoints, resolves /resource-position/v2)
        │   ├── StremioAddonProvider (Cinemeta & HTTP community streams)
        │   └── OpenMoviesFallbackProvider (Blender 4K/1080p open HLS streams)
        │
        ▼
[Upstream CDNs / CloudFront / Direct Media Hosts]
```

### Key Architectural Invariants
1. **Never Stream Raw Upstream Manifests Directly to Browsers:** Upstream manifests reference chunks on origin CDNs that block browser requests with CORS or 429 errors. All manifests are rewritten in RAM so chunk URLs route through `/api/proxy/manifest`.
2. **Deterministic Fallback Pipeline:** If MovieBox scrapers fail due to an upstream API change, the registry immediately fails over to Stremio Addons, and ultimately to OpenMovies, ensuring the cinema player never crashes.
3. **Multi-Track Subtitle Normalization:** Regardless of whether the upstream provider returns `.srt`, `.ass`, or raw text, the bridge normalizes all subtitle tracks to WebVTT with millisecond sync offset controls.
