# VelCine High-Value Upgrades & Suggestions Backlog

## Approved Directives for Parts 2, 3, & 5 (Benchmarked from Open-Source References)
1. **[APPROVED for Part 2 & Part 5] Zero-Friction Guest Mode + Instant Sync Upgrade:**
   - Allow full browsing, searching, and playback without forcing login (modeled on `CinemaCity` anti-pattern avoidance).
   - Persist guest watchlists and watch progress in local store (Dexie/SQLite), auto-merging into Supabase upon Google OAuth sign-in.
2. **[APPROVED for Part 3] Smart Failover Engine ("Server Guardian"):**
   - Modular `Provider` interface (modeled on `meowtv` + `LandeMon`) with an "Auto" mode that probes sources with a 4-second timeout and silently switches on stall or HTTP error.
   - Expose stream quality/language badges (`4K`, `1080p`, `Multi-Audio`, `Sub/Dub`) with decoupled provider plugins.
3. **[APPROVED for Part 5] Pro-Grade Custom Video Player (TheIntroDB + Gesture HUD):**
   - Double-tap left/right (±10s) seek overlay animation + touch swipe gestures for Android brightness/volume.
   - `TheIntroDB` integration (by TMDB ID + S/E): show floating "Skip Intro", "Skip Recap", and "Next Episode (10s)" countdown overlays with auto-skip toggle.
   - Live Subtitle Customizer (font size, color, background opacity, and ±0.5s sync offset directly inside the player).
   - In-player Season/Episode drawer with episode thumbnail previews and "Mark as Watched" toggle.
   - Lock mobile fullscreen viewport to `100dvh` with screen orientation lock on Capacitor Android.
4. **[APPROVED for Part 5] Cinema Discovery & Navigation Polish:**
   - `SmartNavbar`: translucent glass navbar that hides on scroll down and snaps back on scroll up.
   - `HeroRotator`: auto-rotating featured hero with muted trailer backdrop + mute/restart controls.
   - Dedicated category tabs: Movies, TV Series, Anime, K-Drama, plus "Streaming Platform" hubs (Netflix, Prime, Disney+, Apple TV+) and "Franchise / Collection" rows.
   - Global `Ctrl + Shift + R` ("ML Surprise Me") shortcut launching a top-scored unseen recommendation from ML engine.
   - Poster badges: `HD/4K`, `S#E#` for latest episode, rating score, and live watch-progress bar.
   - Trakt/Simkl/CSV watch-history importer during onboarding to immediately populate the user's `taste_embedding` vector.
5. **[APPROVED for Part 5] Watch Party Theater Mode:**
   - Distraction-free Theater Mode with floating emoji reactions over video canvas and automatic voice ducking when someone speaks.

## Previously Implemented Upgrades
6. [IMPLEMENTED in Part 2] Differential Delta Compaction for `_sync_outbox`
7. [IMPLEMENTED in Part 4] Client-Side Vector Distance Cache (`ClientVectorDistanceCache`)
8. [IMPLEMENTED in Part 2] Cryptographic Integrity Hash on Offline Downloads
9. [IMPLEMENTED in Part 2] Biometric Vault Unlock Option for Android
10. [IMPLEMENTED in Part 3] Multi-Tab BroadcastChannel Sync for Web (`VelCineBroadcastSync`)
11. [IMPLEMENTED in Part 3] Encrypted Vault Export / Import Bundle (`VaultBundleExporter`)
12. [IMPLEMENTED in Part 3] MovieBox-TUI In-Memory Stream Segment Cache (`StreamLRUCache` 64MB)
13. [IMPLEMENTED in Part 4] Subtitle Editor & Cue Time-Shifter (`SubtitleEditor`)
14. [IMPLEMENTED in Part 4] Watch-Party Group Consensus Recommender (`GroupConsensusEngine`)
15. [IMPLEMENTED in Part 5] Dynamic Peer-to-Peer WebRTC Stream Relay foundation in Watch Party
16. [IMPLEMENTED in Part 5] Real-Time Voice Activity Subtitle Auto-Ducking in Theater View
17. [IMPLEMENTED in Part 5] Device Pairing QR Code & 6-Character Code Modal on Web UI
18. [IMPLEMENTED in Part 6] Sync Hands-Free Voice Controller with Ambient Visual Orb (`SyncVoiceOrb`)
19. [IMPLEMENTED in Part 6] Sync Tool Call Dry-Run Inspector (`SyncToolDryRunInspector`)
20. [IMPLEMENTED in Part 6] Offline Local Intent Router (`OfflineIntentRouter`)
21. [QUEUED FOR PART 7] Android Picture-in-Picture (PiP) Native Overlay with Sync Voice Controls
22. [QUEUED FOR PART 7] Offline SQLite Full-Text Search (FTS5) for Sync AI on Android
23. [QUEUED FOR PART 7] Capgo Auto-Updater Progressive Rollout Channels
