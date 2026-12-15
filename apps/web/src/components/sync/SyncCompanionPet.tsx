import { type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { Bot, EyeOff, Mic, RefreshCw, Sparkles, Wand2, X } from 'lucide-react';
import { CodexPetSprite, CodexPetState } from '../CodexPetSprite';
import {
  ACTIVE_PET_EVENT,
  CodexPetManifest,
  DEFAULT_CODEX_PET_ID,
  DEFAULT_CODEX_PET_SIZE,
  FALLBACK_CODEX_PETS,
  SYNC_PET_SIZE_EVENT,
  clampCodexPetSize,
  fetchCodexPetsRegistry,
  loadActiveCodexPetId,
  loadCodexPetSize,
  saveActiveCodexPetId,
} from '../../utils/codexPets';
import { cn } from '../../lib/utils';

export const SYNC_PET_STORAGE_KEY = 'velcine_sync_pet_enabled_v1';

function getPetBoxDims(vw: number, customSizePx?: number): { width: number; height: number } {
  const base = clampCodexPetSize(customSizePx ?? DEFAULT_CODEX_PET_SIZE);
  const width = vw < 1024 ? Math.min(base, 144) : base;
  return { width, height: Math.round((width * 208) / 192) };
}
const GESTURE_SAMPLE_WINDOW_MS = 140;
const GESTURE_MIN_DISTANCE_PX = 10;
const GESTURE_AXIS_BIAS = 1.12;
const SLEEP_IDLE_AFTER_MS = 45000;

interface DragSample {
  x: number;
  y: number;
  time: number;
}

interface SyncCompanionPetProps {
  enabled: boolean;
  activePetId?: string;
  petSizePx?: number;
  onChangePet?: (petId: string) => void;
  isPlayerActive?: boolean;
  isSyncOpen?: boolean;
  isModalOpen?: boolean;
  activeMovieTitle?: string;
  activeMediaType?: 'movie' | 'tv' | 'anime' | 'donghua';
  activeRouteLabel?: string;
  onReviewCurrent: (prompt: string) => void;
  onVoiceAsk: () => void;
  onOpenFullSync: () => void;
  onHidePet: () => void;
}

export function loadSyncPetEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(SYNC_PET_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveSyncPetEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SYNC_PET_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Non-fatal
  }
}

function resolveDragDirection(samples: DragSample[]): 'left' | 'right' | 'vertical' | null {
  if (samples.length < 2) return null;
  const first = samples[0];
  const last = samples[samples.length - 1];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (Math.max(absX, absY) < GESTURE_MIN_DISTANCE_PX) return null;
  if (absX > absY * GESTURE_AXIS_BIAS) return dx < 0 ? 'left' : 'right';
  if (absY > absX * GESTURE_AXIS_BIAS) return 'vertical';
  return null;
}

function getSafeCorridorBounds(vw: number, vh: number, customSizePx?: number) {
  const { width: petW, height: petH } = getPetBoxDims(vw, customSizePx);
  const bottomDockReserve = vw < 1024 ? 86 : 18;
  const topNavReserve = 84;
  // Constrain autonomous roaming to bottom-right safe edge so primary hero CTAs (Watch Now, More Info, BROWSE:) never collide
  const maxRoamX = Math.max(14, vw - petW - 16);
  const minRoamX = Math.max(Math.round(vw * 0.64), maxRoamX - 110);
  const maxRoamY = Math.max(topNavReserve, vh - petH - bottomDockReserve);
  const minRoamY = Math.max(topNavReserve, maxRoamY - 28);
  return {
    minRoamX: Math.min(minRoamX, maxRoamX),
    maxRoamX,
    minRoamY: Math.min(minRoamY, maxRoamY),
    maxRoamY,
    clampMinX: 14,
    clampMaxX: Math.max(14, vw - petW - 14),
    clampMinY: topNavReserve,
    clampMaxY: Math.max(topNavReserve, vh - petH - bottomDockReserve),
  };
}

function collidesWithProtectedControl(x: number, y: number, petRoot: HTMLElement | null, customSizePx?: number): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  const { width: petW, height: petH } = getPetBoxDims(window.innerWidth, customSizePx);
  const pad = 8;
  const left = x - pad;
  const right = x + petW + pad;
  const top = y - pad;
  const bottom = y + petH + pad;

  const protectedNodes = document.querySelectorAll(
    'button, a, input, select, textarea, video, [data-testid="mobile-bottom-nav"], [data-testid="back-to-top-btn"]'
  );
  for (let i = 0; i < protectedNodes.length; i++) {
    const el = protectedNodes[i] as HTMLElement;
    if (petRoot && petRoot.contains(el)) continue;
    if (el.offsetParent === null) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    // Only avoid clickable pills/CTAs cleanly without treating full-width poster cards as blockers
    const isLargeCard = rect.width > 280 && rect.height > 180;
    if (isLargeCard) continue;
    if (left < rect.right && right > rect.left && top < rect.bottom && bottom > rect.top) {
      return true;
    }
  }
  return false;
}

export function SyncCompanionPet({
  enabled,
  activePetId: providedPetId,
  petSizePx: providedPetSizePx,
  onChangePet,
  isPlayerActive = false,
  isSyncOpen = false,
  isModalOpen = false,
  activeMovieTitle,
  activeMediaType,
  activeRouteLabel,
  onReviewCurrent,
  onVoiceAsk,
  onOpenFullSync,
  onHidePet,
}: SyncCompanionPetProps) {
  const reducedMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);

  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const posRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const targetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastActivityRef = useRef<number>(Date.now());

  const [petState, setPetState] = useState<CodexPetState>('idle');
  const [roamDirection, setRoamDirection] = useState<'left' | 'right'>('right');
  const [localPetId, setLocalPetId] = useState<string>(() => providedPetId || loadActiveCodexPetId());
  const [localPetSizePx, setLocalPetSizePx] = useState<number>(() => providedPetSizePx ?? loadCodexPetSize());
  const [availablePets, setAvailablePets] = useState<CodexPetManifest[]>(FALLBACK_CODEX_PETS);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [hasBlockingFocus, setHasBlockingFocus] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const effectivePetId = providedPetId || localPetId || DEFAULT_CODEX_PET_ID;
  const effectivePetSizePx = clampCodexPetSize(providedPetSizePx ?? localPetSizePx);

  useEffect(() => {
    if (providedPetId) setLocalPetId(providedPetId);
  }, [providedPetId]);

  useEffect(() => {
    if (providedPetSizePx !== undefined) setLocalPetSizePx(clampCodexPetSize(providedPetSizePx));
  }, [providedPetSizePx]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSizeChanged = (e: Event) => {
      const next = (e as CustomEvent<number>).detail;
      if (typeof next === 'number') setLocalPetSizePx(clampCodexPetSize(next));
    };
    window.addEventListener(SYNC_PET_SIZE_EVENT, onSizeChanged);
    return () => window.removeEventListener(SYNC_PET_SIZE_EVENT, onSizeChanged);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void fetchCodexPetsRegistry().then((list) => {
      if (active && list.length > 0) setAvailablePets(list);
    });
    const onPetChanged = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      if (next) setLocalPetId(next);
    };
    window.addEventListener(ACTIVE_PET_EVENT, onPetChanged);
    return () => {
      active = false;
      window.removeEventListener(ACTIVE_PET_EVENT, onPetChanged);
    };
  }, [enabled]);

  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    movedPx: number;
    samples: DragSample[];
  } | null>(null);

  const contextualGreeting = useMemo(() => {
    if (activeMovieTitle) {
      const kind =
        activeMediaType === 'donghua'
          ? 'donghua'
          : activeMediaType === 'anime'
            ? 'anime'
            : activeMediaType === 'tv'
              ? 'series'
              : 'movie';
      return `Watching or browsing ${activeMovieTitle} (${kind})? Want a review or double-feature match?`;
    }
    if (activeRouteLabel) {
      return `Exploring ${activeRouteLabel}? Tap me for mood picks or voice ask.`;
    }
    return 'Hey! Tap me for mood picks, Blends, or a quick review.';
  }, [activeMovieTitle, activeMediaType, activeRouteLabel]);

  // Monitor inputs & dialogs so pet pauses/ducks out of the way
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    const checkBlockingUI = () => {
      const active = document.activeElement;
      const tag = active?.tagName?.toLowerCase();
      const inputFocused = tag === 'input' || tag === 'textarea' || tag === 'select';
      const dialogPresent = Boolean(document.querySelector('[role="dialog"]'));
      setHasBlockingFocus(inputFocused || dialogPresent);
    };
    checkBlockingUI();
    document.addEventListener('focusin', checkBlockingUI);
    document.addEventListener('focusout', checkBlockingUI);
    const observer = new MutationObserver(checkBlockingUI);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      document.removeEventListener('focusin', checkBlockingUI);
      document.removeEventListener('focusout', checkBlockingUI);
      observer.disconnect();
    };
  }, [enabled]);

  // Pointer reactivity (curious gaze tracking + wake from sleep)
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const onPointerMove = (e: PointerEvent) => {
      lastActivityRef.current = Date.now();
      if (isDragging || isMenuOpen) return;
      const { width: petW, height: petH } = getPetBoxDims(window.innerWidth);
      const dx = e.clientX - (posRef.current.x + petW / 2);
      const dy = e.clientY - (posRef.current.y + petH / 2);
      const dist = Math.hypot(dx, dy);
      if (dist < 260 && dist > 8) {
        setRoamDirection(dx < 0 ? 'left' : 'right');
        setPetState((cur) => (cur === 'sleeping' || cur === 'idle' ? 'curious' : cur));
      } else {
        setPetState((cur) => (cur === 'sleeping' ? 'idle' : cur));
      }
    };
    const onScrollOrKey = () => {
      lastActivityRef.current = Date.now();
      setPetState((cur) => (cur === 'sleeping' ? 'idle' : cur));
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScrollOrKey, { passive: true });
    window.addEventListener('keydown', onScrollOrKey, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScrollOrKey);
      window.removeEventListener('keydown', onScrollOrKey);
    };
  }, [enabled, isDragging, isMenuOpen]);

  // Initialize bottom-right safe coordinates + keep safely bounded on resize or pet size slider changes
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const snapToSafeCorner = () => {
      const bounds = getSafeCorridorBounds(window.innerWidth, window.innerHeight, effectivePetSizePx);
      const initPos = { x: bounds.maxRoamX, y: bounds.maxRoamY };
      posRef.current = initPos;
      targetRef.current = initPos;
      setPos(initPos);
    };
    snapToSafeCorner();
    window.addEventListener('resize', snapToSafeCorner);
    return () => window.removeEventListener('resize', snapToSafeCorner);
  }, [enabled, effectivePetSizePx]);

  // Physics-based requestAnimationFrame roaming + awesome-codex-pet idle/wave/sleep scheduler
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    if (isPlayerActive || isSyncOpen || isModalOpen) return;

    let rafId = 0;
    let ambientTimer = 0;
    let stateResetTimer = 0;
    let lastTs = performance.now();

    const pickNextSafeTarget = () => {
      const bounds = getSafeCorridorBounds(window.innerWidth, window.innerHeight);
      // Try 6 candidate points in the bottom-right corridor, keeping the one with zero CTA overlap
      for (let i = 0; i < 6; i++) {
        const cx = bounds.minRoamX + Math.random() * Math.max(0, bounds.maxRoamX - bounds.minRoamX);
        const cy = bounds.minRoamY + Math.random() * Math.max(0, bounds.maxRoamY - bounds.minRoamY);
        if (!collidesWithProtectedControl(cx, cy, rootRef.current)) {
          targetRef.current = { x: Math.round(cx), y: Math.round(cy) };
          return;
        }
      }
      targetRef.current = { x: Math.round(bounds.maxRoamX), y: Math.round(bounds.maxRoamY) };
    };

    const scheduleNextAction = () => {
      const delayMs = 5200 + Math.random() * 3800;
      ambientTimer = window.setTimeout(() => {
        if (reducedMotion || isDragging || isMenuOpen || hasBlockingFocus) {
          scheduleNextAction();
          return;
        }
        const idleDuration = Date.now() - lastActivityRef.current;
        if (idleDuration >= SLEEP_IDLE_AFTER_MS) {
          setPetState('sleeping');
          scheduleNextAction();
          return;
        }
        const roll = Math.random();
        if (roll < 0.25) {
          setPetState('waving');
          stateResetTimer = window.setTimeout(() => setPetState('idle'), 2000);
        } else {
          pickNextSafeTarget();
        }
        scheduleNextAction();
      }, delayMs);
    };

    scheduleNextAction();

    const stepFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;

      if (!reducedMotion && !isDragging && !isMenuOpen && !hasBlockingFocus && posRef.current.x > 0) {
        const dx = targetRef.current.x - posRef.current.x;
        const dy = targetRef.current.y - posRef.current.y;
        const dist = Math.hypot(dx, dy);

        if (dist > 2.5) {
          const speedPxPerSec = Math.min(68, Math.max(24, dist * 1.4));
          const step = Math.min(dist, speedPxPerSec * dt);
          const nextX = posRef.current.x + (dx / dist) * step;
          const nextY = posRef.current.y + (dy / dist) * step;

          if (!collidesWithProtectedControl(nextX, nextY, rootRef.current)) {
            posRef.current = { x: nextX, y: nextY };
            setPos({ x: nextX, y: nextY });
            setRoamDirection(dx < -1.2 ? 'left' : 'right');
            setPetState(dx < -1.2 ? 'walking-left' : 'walking-right');
          } else {
            const bounds = getSafeCorridorBounds(window.innerWidth, window.innerHeight);
            targetRef.current = { x: bounds.maxRoamX, y: bounds.maxRoamY };
          }
        } else {
          setPetState((cur) =>
            cur === 'walking-left' || cur === 'walking-right' ? 'idle' : cur
          );
        }
      }

      rafId = window.requestAnimationFrame(stepFrame);
    };

    if (!reducedMotion) {
      rafId = window.requestAnimationFrame(stepFrame);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (ambientTimer) window.clearTimeout(ambientTimer);
      if (stateResetTimer) window.clearTimeout(stateResetTimer);
    };
  }, [enabled, reducedMotion, isDragging, isMenuOpen, hasBlockingFocus, isPlayerActive, isSyncOpen, isModalOpen]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    lastActivityRef.current = Date.now();
    const { width: petW, height: petH } =
      typeof window !== 'undefined' ? getPetBoxDims(window.innerWidth) : { width: 192, height: 208 };
    const curX = posRef.current.x || (typeof window !== 'undefined' ? window.innerWidth - petW - 16 : 0);
    const curY = posRef.current.y || (typeof window !== 'undefined' ? window.innerHeight - petH - 18 : 0);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: curX,
      originY: curY,
      movedPx: 0,
      samples: [{ x: e.clientX, y: e.clientY, time: performance.now() }],
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId || typeof window === 'undefined') return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    drag.movedPx = Math.max(drag.movedPx, Math.hypot(dx, dy));

    if (drag.movedPx < 6) return;
    setIsDragging(true);

    const now = performance.now();
    drag.samples.push({ x: e.clientX, y: e.clientY, time: now });
    drag.samples = drag.samples.filter((s) => now - s.time <= GESTURE_SAMPLE_WINDOW_MS);

    const dir = resolveDragDirection(drag.samples);
    if (dir === 'left') {
      setRoamDirection('left');
      setPetState('walking-left');
    } else if (dir === 'right') {
      setRoamDirection('right');
      setPetState('walking-right');
    } else if (dir === 'vertical') setPetState('happy');

    const bounds = getSafeCorridorBounds(window.innerWidth, window.innerHeight);
    const nextX = Math.max(bounds.clampMinX, Math.min(bounds.clampMaxX, drag.originX + dx));
    const nextY = Math.max(bounds.clampMinY, Math.min(bounds.clampMaxY, drag.originY + dy));
    posRef.current = { x: nextX, y: nextY };
    targetRef.current = { x: nextX, y: nextY };
    setPos({ x: nextX, y: nextY });
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);

    if (drag.movedPx < 6) {
      setIsMenuOpen((prev) => {
        const next = !prev;
        setPetState(next ? 'happy' : 'idle');
        return next;
      });
    } else {
      setIsDragging(false);
      // If dropped over a CTA button, bounce politely to safe bottom-right corner
      if (typeof window !== 'undefined' && collidesWithProtectedControl(posRef.current.x, posRef.current.y, rootRef.current)) {
        const bounds = getSafeCorridorBounds(window.innerWidth, window.innerHeight);
        targetRef.current = { x: bounds.maxRoamX, y: bounds.maxRoamY };
      }
      setPetState('happy');
      window.setTimeout(() => setPetState('idle'), 900);
    }
  };

  if (!enabled || isPlayerActive || isSyncOpen || isModalOpen) return null;

  const vw = typeof window === 'undefined' ? 1280 : window.innerWidth;
  const { width: petW, height: petH } = getPetBoxDims(vw, effectivePetSizePx);
  const isDesktop = vw >= 1024;
  const fallbackBottom = isDesktop ? 18 : 86;
  const positionStyle: React.CSSProperties =
    pos !== null
      ? { position: 'fixed', left: `${pos.x}px`, top: `${pos.y}px`, zIndex: 38 }
      : { position: 'fixed', right: '16px', bottom: `${fallbackBottom}px`, zIndex: 38 };

  const activeVisualState: CodexPetState = isMenuOpen
    ? 'talking'
    : isHovered && petState === 'idle'
      ? 'waving'
      : petState;

  const alignLeftEdge = pos !== null && pos.x < 240;
  const openMenuBelow = pos !== null && pos.y < 230;

  return (
    <div
      ref={rootRef}
      data-testid="sync-companion-pet"
      style={{
        ...positionStyle,
        width: petW,
        height: petH,
        opacity: hasBlockingFocus ? 0.45 : 1,
        transition: 'opacity 180ms ease',
      }}
      className="pointer-events-auto select-none bg-transparent border-0 shadow-none overflow-visible"
    >
      {/* Lightweight Hover Tooltip Speech Pill when menu collapsed */}
      {isHovered && !isMenuOpen && (
        <div
          data-testid="sync-pet-hover-tip"
          className={cn(
            'absolute w-max max-w-[210px] px-2.5 py-1 rounded-xl bg-[#161030]/95 border border-violet-300/30 text-[10px] text-violet-100 shadow-lg pointer-events-none',
            openMenuBelow ? 'top-[calc(100%+8px)]' : 'bottom-[calc(100%+8px)]',
            alignLeftEdge ? 'left-0 rounded-bl-sm' : 'right-0 rounded-br-sm'
          )}
        >
          {activeMovieTitle ? `Ask Sync about ${activeMovieTitle}` : 'Tap me or drag me along the corner!'}
        </div>
      )}

      {/* Interactive Contextual Speech Bubble & Actions (anchored cleanly above the 62x62 pod without pushing pod off-screen) */}
      {isMenuOpen && (
        <div
          data-testid="sync-pet-menu"
          className={cn(
            'absolute w-64 p-3 rounded-2xl border border-violet-300/30 bg-gradient-to-b from-[#1A1335]/96 to-[#0E1120]/96 backdrop-blur-xl shadow-[0_18px_48px_rgba(76,29,149,0.55)] text-[#F4F1EA] space-y-2.5 z-50',
            openMenuBelow ? 'top-[calc(100%+10px)]' : 'bottom-[calc(100%+10px)]',
            alignLeftEdge ? 'left-0' : 'right-0'
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-violet-300">
              <Bot size={12} className="text-cyan-300" />
              <span>Sync Companion</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsMenuOpen(false);
                setPetState('idle');
              }}
              aria-label="Close pet menu"
              className="p-0.5 rounded-md text-violet-200/70 hover:text-white cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>

          <p data-testid="sync-pet-greeting" className="text-[11px] leading-relaxed text-violet-50/90">
            {contextualGreeting}
          </p>

          <div className="grid grid-cols-1 gap-1.5">
            <button
              type="button"
              data-testid="sync-pet-review-btn"
              onClick={() => {
                setIsMenuOpen(false);
                onReviewCurrent(
                  activeMovieTitle
                    ? `Give me a spoiler-free review, tone breakdown, and double-feature pick for "${activeMovieTitle}".`
                    : `Pick a great movie or show based on my current mood and taste profile.`
                );
              }}
              className="w-full px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-110 text-white text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Wand2 size={12} />
              <span>{activeMovieTitle ? 'Review This Movie' : 'Smart Mood Pick'}</span>
            </button>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="sync-pet-voice-btn"
                onClick={() => {
                  setIsMenuOpen(false);
                  onVoiceAsk();
                }}
                className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-violet-500/25 border border-white/10 text-[11px] text-white flex items-center justify-center gap-1 cursor-pointer"
              >
                <Mic size={11} className="text-cyan-300" />
                <span>Voice Ask</span>
              </button>

              <button
                type="button"
                data-testid="sync-pet-open-btn"
                onClick={() => {
                  setIsMenuOpen(false);
                  onOpenFullSync();
                }}
                className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-violet-500/25 border border-white/10 text-[11px] text-white flex items-center justify-center gap-1 cursor-pointer"
              >
                <Sparkles size={11} className="text-violet-300" />
                <span>Open Sync AI</span>
              </button>
            </div>

            {availablePets.length > 1 && (
              <button
                type="button"
                data-testid="sync-pet-switch-btn"
                onClick={() => {
                  const idx = availablePets.findIndex((p) => p.id === effectivePetId);
                  const nextPet = availablePets[(idx + 1) % availablePets.length] || availablePets[0];
                  if (nextPet) {
                    setLocalPetId(nextPet.id);
                    saveActiveCodexPetId(nextPet.id);
                    onChangePet?.(nextPet.id);
                    setPetState('happy');
                  }
                }}
                className="w-full px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-[11px] text-white/90 flex items-center justify-between gap-1.5 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <RefreshCw size={11} className="text-cyan-300" />
                  <span>Switch Pet</span>
                </span>
                <span className="text-[10px] font-mono text-violet-200">
                  {availablePets.find((p) => p.id === effectivePetId)?.displayName || effectivePetId}
                </span>
              </button>
            )}

            <button
              type="button"
              data-testid="sync-pet-hide-btn"
              onClick={() => {
                setIsMenuOpen(false);
                onHidePet();
              }}
              className="w-full px-2.5 py-1 rounded-xl bg-transparent hover:bg-white/5 text-[10px] text-violet-200/70 hover:text-white flex items-center justify-center gap-1 cursor-pointer"
            >
              <EyeOff size={11} />
              <span>Hide Pet</span>
            </button>
          </div>
        </div>
      )}

      {/* Draggable & Clickable Multi-State Companion Pod */}
      <button
        type="button"
        data-testid="sync-pet-trigger"
        onMouseEnter={() => {
          lastActivityRef.current = Date.now();
          setIsHovered(true);
        }}
        onMouseLeave={() => setIsHovered(false)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsMenuOpen((v) => !v);
          }
        }}
        aria-label="Sync AI Companion Pet"
        title={contextualGreeting}
        style={{ width: petW, height: petH, touchAction: 'none' }}
        className="group relative bg-transparent border-0 shadow-none flex items-center justify-center cursor-grab active:cursor-grabbing transition-transform hover:scale-105 overflow-visible p-0"
      >
        <CodexPetSprite
          petId={effectivePetId}
          customSizePx={petW}
          state={activeVisualState}
          direction={roamDirection}
        />
      </button>
    </div>
  );
}
