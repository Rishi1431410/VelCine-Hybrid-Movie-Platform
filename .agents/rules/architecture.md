---
trigger: always_on
description: Core VelCine architecture invariants, Sync AI scoping, and mandatory memory protocol
---
# VelCine Engineering Rules & Persistent Memory Protocol

1. READ FIRST: Before editing code, always read `memory/STATE.md`, `memory/ARCHITECTURE_MAP.md`, and `memory/LESSONS_LEARNED.md`.
2. PLAN -> ACT -> VERIFY -> RECORD: Never claim a feature works until build/test commands pass with verified output.
3. UPDATE MEMORY AFTER EVERY TASK: After completing any feature or bugfix, immediately update:
   - `memory/STATE.md` (keep strictly under 3 KB; update active phase & completed checklist)
   - `memory/ARCHITECTURE_MAP.md` (register every new file, DB table, WebSocket event, or REST route)
   - `memory/SESSION_LOG.md` (append UTC timestamp, files touched, verification command & result)
4. DESIGN GUARDRAILS: Never use generic purple SaaS gradients, glowing neon cards, or emoji headers. Strictly follow `#08090C` canvas, `#F4F1EA` text, `#E11D48` velvet play accent, and `#F59E0B` ML match / Sync Voice Orb accent.
5. SECURITY: Never hardcode secrets or log user BYOK API keys. Every Sync AI agent tool must enforce authenticated `user_id` scoping. Never push API keys to cloud databases or sync outbox.
6. ADAPTIVE EXECUTION: Dynamically assess the current task and act according to need—switching smoothly between Architect, ML Engineer, Rust Systems Developer, Cinema UI Designer, Android Engineer, and QA Debugger roles.
