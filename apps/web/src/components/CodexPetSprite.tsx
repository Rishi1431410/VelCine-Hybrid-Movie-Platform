import { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import {
  CodexPetManifest,
  DEFAULT_CODEX_PET_ID,
  FALLBACK_CODEX_PETS,
} from '../utils/codexPets';
import { cn } from '../lib/utils';

export type CodexPetState =
  | 'idle'
  | 'walk'
  | 'walking-left'
  | 'walking-right'
  | 'waving'
  | 'talking'
  | 'speaking'
  | 'thinking'
  | 'curious'
  | 'listening'
  | 'happy'
  | 'excited'
  | 'sleep'
  | 'sleeping';

interface RowAnimationSpec {
  row: number;
  durations: number[];
}

// Official Codex Pet V2 8x9 (1536x1872, 192x208 per cell) animation rows
const ANIMATION_ROWS: Record<string, RowAnimationSpec> = {
  idle: { row: 0, durations: [280, 110, 110, 140, 140, 320] },
  'running-right': { row: 1, durations: [120, 120, 120, 120, 120, 120, 120, 220] },
  'running-left': { row: 2, durations: [120, 120, 120, 120, 120, 120, 120, 220] },
  waving: { row: 3, durations: [140, 140, 140, 280] },
  jumping: { row: 4, durations: [140, 140, 140, 140, 280] },
  failed: { row: 5, durations: [140, 140, 140, 140, 140, 140, 140, 240] },
  waiting: { row: 6, durations: [150, 150, 150, 150, 150, 260] },
  running: { row: 7, durations: [120, 120, 120, 120, 120, 220] },
  review: { row: 8, durations: [150, 150, 150, 150, 150, 280] },
};

function resolveRowSpec(state: CodexPetState, direction: 'left' | 'right'): { spec: RowAnimationSpec; flipX: boolean } {
  switch (state) {
    case 'walking-left':
      return { spec: ANIMATION_ROWS['running-left'], flipX: false };
    case 'walking-right':
      return { spec: ANIMATION_ROWS['running-right'], flipX: false };
    case 'walk':
      return {
        spec: direction === 'left' ? ANIMATION_ROWS['running-left'] : ANIMATION_ROWS['running-right'],
        flipX: false,
      };
    case 'waving':
    case 'talking':
    case 'speaking':
      return { spec: ANIMATION_ROWS.waving, flipX: false };
    case 'happy':
    case 'excited':
      return { spec: ANIMATION_ROWS.jumping, flipX: false };
    case 'thinking':
    case 'curious':
      return { spec: ANIMATION_ROWS.review, flipX: false };
    case 'listening':
      return { spec: ANIMATION_ROWS.waiting, flipX: false };
    case 'sleep':
    case 'sleeping':
      return {
        spec: { row: ANIMATION_ROWS.waiting.row, durations: [420, 420, 420, 420, 420, 620] },
        flipX: false,
      };
    case 'idle':
    default:
      return { spec: ANIMATION_ROWS.idle, flipX: false };
  }
}

const SIZE_PX: Record<'xs' | 'sm' | 'md' | 'lg' | 'native', { width: number; height: number }> = {
  xs: { width: 52, height: 56 },
  sm: { width: 88, height: 95 },
  md: { width: 126, height: 136 },
  lg: { width: 156, height: 169 },
  native: { width: 192, height: 208 },
};

interface CodexPetSpriteProps {
  petId?: string;
  state?: CodexPetState;
  direction?: 'left' | 'right';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'native';
  customSizePx?: number;
  speechBubble?: string;
  badgeText?: string;
  className?: string;
}

export function CodexPetSprite({
  petId = DEFAULT_CODEX_PET_ID,
  state = 'idle',
  direction = 'right',
  size = 'md',
  customSizePx,
  speechBubble,
  badgeText,
  className,
}: CodexPetSpriteProps) {
  const reducedMotion = useReducedMotion();
  const [manifest, setManifest] = useState<CodexPetManifest>(
    () => FALLBACK_CODEX_PETS.find((p) => p.id === petId) || FALLBACK_CODEX_PETS[0]
  );
  const [frameCol, setFrameCol] = useState(0);

  // Load pet.json metadata cleanly from /codex-pets/<id>/pet.json (or /api/pets/<id>/pet.json fallback)
  useEffect(() => {
    const builtIn = FALLBACK_CODEX_PETS.find((p) => p.id === petId);
    if (builtIn) setManifest(builtIn);

    if (typeof fetch !== 'function') return;
    let active = true;
    const loadManifest = async () => {
      for (const base of [`/codex-pets/${petId}`, `/api/pets/${petId}`]) {
        try {
          const resp = await fetch(`${base}/pet.json`);
          if (!resp.ok) continue;
          const json = await resp.json();
          if (!active) return;
          setManifest({
            id: String(json.id || petId),
            displayName: String(json.displayName || petId),
            description: String(json.description || ''),
            spritesheetPath: String(json.spritesheetPath || 'spritesheet.webp'),
            spriteVersionNumber: Number(json.spriteVersionNumber || 2),
            kind: String(json.kind || 'creature'),
            baseUrl: base,
          });
          return;
        } catch {
          // Try next endpoint
        }
      }
    };
    void loadManifest();
    return () => {
      active = false;
    };
  }, [petId]);

  const { spec, flipX } = resolveRowSpec(state, direction);
  const isSleeping = state === 'sleep' || state === 'sleeping';

  // Smooth requestAnimationFrame frame stepping per Codex Pet animation-rows duration table
  useEffect(() => {
    setFrameCol(0);
    if (reducedMotion || typeof window === 'undefined') return;

    let rafId = 0;
    let currentCol = 0;
    let lastSwitch = performance.now();

    const tick = (now: number) => {
      const frameDuration = spec.durations[currentCol % spec.durations.length] || 150;
      if (now - lastSwitch >= frameDuration) {
        currentCol = (currentCol + 1) % spec.durations.length;
        lastSwitch = now;
        setFrameCol(currentCol);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [spec.row, spec.durations.length, reducedMotion]);

  const dims = customSizePx
    ? { width: customSizePx, height: Math.round((customSizePx * 208) / 192) }
    : SIZE_PX[size];
  const safeCol = reducedMotion ? 0 : frameCol % spec.durations.length;
  const bgPosX = (safeCol / 7) * 100;
  const bgPosY = (spec.row / 8) * 100;
  const sheetUrl = `${manifest.baseUrl}/${manifest.spritesheetPath}`;

  return (
    <div
      data-testid="codex-pet-sprite"
      data-pet-id={manifest.id}
      data-pet-state={state}
      className={cn(
        'relative inline-flex flex-col items-center select-none bg-transparent border-0 shadow-none overflow-visible',
        className
      )}
    >
      {speechBubble && (
        <div
          data-testid="sync-robot-speech-bubble"
          className="mb-2 max-w-[260px] px-3 py-1.5 rounded-2xl rounded-bl-sm bg-white/10 backdrop-blur-md border border-white/15 text-[11px] leading-snug text-white shadow-[0_10px_28px_rgba(0,0,0,0.35)]"
        >
          {speechBubble}
        </div>
      )}

      {isSleeping && (
        <span
          aria-hidden="true"
          className="absolute -top-2 -right-1 z-20 px-1.5 py-0.5 rounded-full bg-[#0b0d16]/85 border border-white/20 text-[9px] font-mono text-cyan-200 animate-pulse"
        >
          Zzz
        </span>
      )}

      <div
        role="img"
        aria-label={`${manifest.displayName} Codex Pet (${state})`}
        style={{
          width: `${dims.width}px`,
          height: `${dims.height}px`,
          backgroundImage: `url("${sheetUrl}")`,
          backgroundSize: '800% 900%',
          backgroundPosition: `${bgPosX}% ${bgPosY}%`,
          backgroundRepeat: 'no-repeat',
          transform: flipX ? 'scaleX(-1)' : undefined,
          imageRendering: 'auto',
          filter: 'drop-shadow(0 12px 20px rgba(0, 0, 0, 0.45))',
        }}
        className="relative z-10 transition-transform duration-150 bg-transparent overflow-visible"
      />

      {badgeText && (
        <span className="mt-1 px-2 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10px] font-mono text-white/90">
          {badgeText}
        </span>
      )}
    </div>
  );
}
