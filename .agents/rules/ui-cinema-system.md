---
trigger: glob
pattern: apps/web/**
description: VelCine Cinema UI design tokens, anti-AI-slop rules, and motion invariants
---
# VelCine Cinema-Grade UI/UX Design System (Anti-AI-Slop Spec)

## Color Tokens
- Canvas: `#08090C` (Primary deep velvet-obsidian stage)
- Surface: `#12151C` (Elevated panels, 1px solid rgba(255,255,255,0.07))
- Glass HUD: `rgba(16, 19, 26, 0.72)` (backdrop-filter: blur(20px) saturate(140%))
- Velvet Accent: `#E11D48` (Primary play actions, active timeline scrubber, live party indicator)
- Amber Accent: `#F59E0B` (ML match badges, Sync Voice Orb glow, IMDb ratings)
- Text Primary: `#F4F1EA` (Warm cinema ivory)

## Invariants
- No bright purple neon gradients or generic SaaS bento layouts.
- 8px strict spacing rhythm; 2:3 theatrical poster aspect ratio.
- Display fonts: Syne / Instrument Serif; UI: Plus Jakarta Sans; Monospace: JetBrains Mono.
