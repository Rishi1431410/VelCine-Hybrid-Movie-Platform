import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { GitMerge, Plus, Sparkles } from 'lucide-react';
import { FeaturedMovie } from '../hero/SpotlightHero';
import { SafeImage } from '../common/SafeImage';
import { fallbackRgbFromGenres } from '../../context/AmbientColorContext';

interface BlendFusionOverlayProps {
  isOpen: boolean;
  pickA: FeaturedMovie | null;
  pickB: FeaturedMovie | null;
  isApiDone: boolean;
  onCompleteOrSkip: () => void;
}

/**
 * Full-screen ~4.3s skippable Blend Fusion Sequence:
 * - Phase 1 (0.0-1.8s): Pick A (left) and Pick B (right) glide inward inside extracted ambient halos + ember sparks
 * - Phase 2 (1.8-3.0s): Posters accelerate into the center and fuse into one luminous core
 * - Phase 3 (3.0-4.3s): Concentric Amber/white radial supernova rings burst outward before unveiling the grid
 */
export function BlendFusionOverlay({
  isOpen,
  pickA,
  pickB,
  isApiDone,
  onCompleteOrSkip,
}: BlendFusionOverlayProps) {
  const prefersReducedMotion = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'approach' | 'collide' | 'supernova'>('approach');
  const [minAnimDone, setMinAnimDone] = useState(false);

  const rgbA = useMemo(
    () => fallbackRgbFromGenres(pickA?.genres, pickA?.posterUrl),
    [pickA?.genres, pickA?.posterUrl]
  );
  const rgbB = useMemo(
    () => fallbackRgbFromGenres(pickB?.genres, pickB?.posterUrl),
    [pickB?.genres, pickB?.posterUrl]
  );

  useEffect(() => {
    if (!isOpen) {
      setPhase('approach');
      setMinAnimDone(false);
      return;
    }

    if (prefersReducedMotion) {
      setPhase('supernova');
      const t = setTimeout(() => setMinAnimDone(true), 500);
      return () => clearTimeout(t);
    }

    setPhase('approach');
    setMinAnimDone(false);
    const t1 = setTimeout(() => setPhase('collide'), 1750);
    const t2 = setTimeout(() => setPhase('supernova'), 3000);
    const t3 = setTimeout(() => setMinAnimDone(true), 4200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [isOpen, prefersReducedMotion]);

  // Complete automatically once both animation climax and API blend response settle
  useEffect(() => {
    if (isOpen && minAnimDone && isApiDone) {
      onCompleteOrSkip();
    }
  }, [isOpen, minAnimDone, isApiDone, onCompleteOrSkip]);

  // Subtle lightweight HTML5 Canvas particle sparks & radial shockwave rings
  useEffect(() => {
    if (!isOpen || prefersReducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const startMs = performance.now();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const sparks = Array.from({ length: 42 }, (_, idx) => {
      const side = idx % 2 === 0 ? -1 : 1;
      const rgb = side < 0 ? rgbA : rgbB;
      return {
        angle: (idx * 2.399) % (Math.PI * 2),
        orbit: 85 + (idx % 7) * 26,
        size: 1.4 + (idx % 3) * 0.9,
        speed: (0.008 + (idx % 5) * 0.003) * side,
        color: `${rgb.r},${rgb.g},${rgb.b}`,
      };
    });

    const draw = (now: number) => {
      const elapsed = (now - startMs) / 1000;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const cx = w / 2;
      const cy = h / 2;
      ctx.clearRect(0, 0, w, h);

      // Orbiting & converging halo sparks
      const converge = Math.max(0.08, elapsed < 1.8 ? 1 : elapsed < 3.0 ? 1 - (elapsed - 1.8) / 1.3 : 1.4);
      sparks.forEach((sp) => {
        sp.angle += sp.speed * (elapsed > 1.8 ? 2.1 : 1);
        const r = sp.orbit * converge;
        const x = cx + Math.cos(sp.angle) * r;
        const y = cy + Math.sin(sp.angle) * (r * 0.65);
        ctx.beginPath();
        ctx.arc(x, y, sp.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${sp.color}, ${elapsed > 3.0 ? 0.85 : 0.6})`;
        ctx.fill();
      });

      // Phase 3 Concentric radial supernova rings & streaks
      if (elapsed >= 2.95) {
        const ringT = Math.min(1, (elapsed - 2.95) / 1.3);
        [0, 0.18, 0.36].forEach((delay, idx) => {
          const lt = Math.max(0, ringT - delay);
          if (lt <= 0) return;
          const radius = lt * Math.max(w, h) * 0.52;
          const alpha = Math.max(0, (1 - lt) * (idx === 0 ? 0.55 : 0.35));
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.strokeStyle = idx === 1 ? `rgba(255,255,255,${alpha})` : `rgba(245,158,11,${alpha})`;
          ctx.lineWidth = idx === 0 ? 2 : 1.1;
          ctx.stroke();
        });
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [isOpen, prefersReducedMotion, rgbA, rgbB]);

  return (
    <AnimatePresence>
      {isOpen && pickA && pickB && (
        <motion.div
          data-testid="blend-fusion-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="fixed inset-0 z-50 bg-[#050508]/95 backdrop-blur-2xl flex flex-col items-center justify-between py-8 px-6 select-none overflow-hidden"
        >
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full"
          />

          {/* Top-center Blend badge */}
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative z-10 flex flex-col items-center gap-2 text-center"
          >
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/35 text-[11px] font-mono uppercase tracking-widest text-[#F59E0B]">
              <Sparkles size={12} />
              Blend Engine Synthesizing
            </span>
            <h2 className="font-editorial text-2xl sm:text-3xl font-extrabold text-[#F4F1EA]">
              {pickA.title} + {pickB.title}
            </h2>
          </motion.div>

          {/* Center Poster Fusion Stage */}
          <div className="relative z-10 flex items-center justify-center w-full max-w-2xl h-72 sm:h-80">
            {/* Pick A Poster (Left -> Center) */}
            <motion.div
              initial={{ x: -160, opacity: 0, scale: 0.85, rotate: -6 }}
              animate={
                phase === 'approach'
                  ? { x: -84, opacity: 1, scale: 1, rotate: -3 }
                  : phase === 'collide'
                    ? { x: 0, opacity: 0.95, scale: 1.06, rotate: 0 }
                    : { x: 0, opacity: 0, scale: 1.35, rotate: 0 }
              }
              transition={{ type: 'spring', stiffness: 120, damping: 16 }}
              style={{
                boxShadow: `0 0 65px 10px rgba(${rgbA.r}, ${rgbA.g}, ${rgbA.b}, ${
                  phase === 'collide' ? 0.72 : 0.45
                })`,
              }}
              className="absolute w-32 sm:w-40 aspect-[2/3] rounded-2xl overflow-hidden border border-white/25 bg-[#12151C]"
            >
              <SafeImage
                src={pickA.posterUrl}
                alt={pickA.title}
                fallbackTitle={pickA.title}
                aspectRatioClass="w-full h-full"
                className="w-full h-full object-cover"
              />
            </motion.div>

            {/* Luminous Center '+' Emblem / Fused Core */}
            <motion.div
              animate={
                phase === 'collide'
                  ? { scale: [1, 1.45, 1.15], opacity: 1 }
                  : phase === 'supernova'
                    ? { scale: 2.2, opacity: 0 }
                    : { scale: 1, opacity: 0.95 }
              }
              transition={{ duration: 0.7 }}
              className="relative z-20 w-12 h-12 rounded-full bg-[#12151C]/90 border border-[#F59E0B] flex items-center justify-center text-[#F59E0B] shadow-[0_0_40px_rgba(245,158,11,0.75)]"
            >
              {phase === 'approach' ? <Plus size={22} /> : <GitMerge size={20} />}
            </motion.div>

            {/* Pick B Poster (Right -> Center) */}
            <motion.div
              initial={{ x: 160, opacity: 0, scale: 0.85, rotate: 6 }}
              animate={
                phase === 'approach'
                  ? { x: 84, opacity: 1, scale: 1, rotate: 3 }
                  : phase === 'collide'
                    ? { x: 0, opacity: 0.95, scale: 1.06, rotate: 0 }
                    : { x: 0, opacity: 0, scale: 1.35, rotate: 0 }
              }
              transition={{ type: 'spring', stiffness: 120, damping: 16 }}
              style={{
                boxShadow: `0 0 65px 10px rgba(${rgbB.r}, ${rgbB.g}, ${rgbB.b}, ${
                  phase === 'collide' ? 0.72 : 0.45
                })`,
              }}
              className="absolute w-32 sm:w-40 aspect-[2/3] rounded-2xl overflow-hidden border border-white/25 bg-[#12151C]"
            >
              <SafeImage
                src={pickB.posterUrl}
                alt={pickB.title}
                fallbackTitle={pickB.title}
                aspectRatioClass="w-full h-full"
                className="w-full h-full object-cover"
              />
            </motion.div>
          </div>

          {/* Bottom Skip CTA */}
          <div className="relative z-10 flex flex-col items-center gap-2">
            <span className="text-[11px] font-mono text-[#8E95A5]">
              {phase === 'approach'
                ? 'Extracting genre vectors & pacing signatures...'
                : phase === 'collide'
                  ? 'Bridging mutual overlap...'
                  : 'Unveiling shared constellation...'}
            </span>
            <button
              type="button"
              data-testid="blend-skip-btn"
              onClick={onCompleteOrSkip}
              className="px-5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-mono text-[#F4F1EA] transition-colors cursor-pointer"
            >
              Click to skip
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
