import { useEffect, useId, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '../../lib/utils';

export type RobotMoodState =
  | 'idle'
  | 'walking-left'
  | 'walking-right'
  | 'waving'
  | 'curious'
  | 'sleeping'
  | 'happy'
  | 'listening'
  | 'thinking'
  | 'speaking';

interface SyncRobotMascotProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  state?: RobotMoodState;
  gazeOffset?: { x: number; y: number };
  speechBubble?: string;
  className?: string;
  badgeText?: string;
}

const SIZE_MAP: Record<NonNullable<SyncRobotMascotProps['size']>, { box: string; px: number }> = {
  xs: { box: 'w-12 h-12', px: 48 },
  sm: { box: 'w-16 h-16', px: 64 },
  md: { box: 'w-24 h-24', px: 96 },
  lg: { box: 'w-32 h-32', px: 128 },
};

export function SyncRobotMascot({
  size = 'md',
  state = 'idle',
  gazeOffset = { x: 0, y: 0 },
  speechBubble,
  badgeText,
  className,
}: SyncRobotMascotProps) {
  const uid = useId().replace(/:/g, '');
  const reducedMotion = useReducedMotion();
  const dims = SIZE_MAP[size];
  const [isBlinking, setIsBlinking] = useState(false);

  // Natural idle blink cadence
  useEffect(() => {
    if (reducedMotion || state === 'sleeping' || state === 'thinking') return;
    let blinkTimer: number | undefined;
    let openTimer: number | undefined;
    const scheduleBlink = () => {
      const waitMs = 2600 + Math.random() * 2400;
      blinkTimer = window.setTimeout(() => {
        setIsBlinking(true);
        openTimer = window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 125);
      }, waitMs);
    };
    scheduleBlink();
    return () => {
      if (blinkTimer) window.clearTimeout(blinkTimer);
      if (openTimer) window.clearTimeout(openTimer);
    };
  }, [reducedMotion, state]);

  const eyeColor =
    state === 'listening'
      ? '#F472B6'
      : state === 'thinking'
        ? '#A78BFA'
        : state === 'happy' || state === 'waving'
          ? '#34D399'
          : state === 'sleeping'
            ? '#94A3B8'
            : '#67E8F9';

  const directionalEyeShift =
    state === 'walking-left'
      ? { x: -2.4, y: 0.4 }
      : state === 'walking-right'
        ? { x: 2.4, y: 0.4 }
        : {
            x: Math.max(-2.5, Math.min(2.5, gazeOffset.x)),
            y: Math.max(-1.8, Math.min(1.8, gazeOffset.y)),
          };

  const motionAnim = reducedMotion
    ? undefined
    : state === 'walking-left'
      ? { y: [0, -3.5, 0], rotate: [-4, -7, -4] }
      : state === 'walking-right'
        ? { y: [0, -3.5, 0], rotate: [4, 7, 4] }
        : state === 'waving' || state === 'happy'
          ? { y: [0, -6, 0], rotate: [0, -3, 3, 0] }
          : state === 'sleeping'
            ? { y: [0, -1.5, 0], rotate: [0, 1.5, 0] }
            : state === 'thinking'
              ? { y: [0, -3, 0] }
              : state === 'listening'
                ? { y: [0, -4, 0], rotate: [-2, 2, -2] }
                : { y: [0, -4.5, 0] };

  return (
    <div className={cn('relative inline-flex flex-col items-center select-none', className)}>
      {speechBubble && (
        <div
          data-testid="sync-robot-speech-bubble"
          className="mb-2 max-w-[260px] px-3 py-1.5 rounded-2xl rounded-bl-sm bg-white/12 backdrop-blur-md border border-violet-300/25 text-[11px] leading-snug text-violet-50 shadow-[0_10px_28px_rgba(91,33,182,0.32)]"
        >
          {speechBubble}
        </div>
      )}

      {state === 'sleeping' && (
        <span
          aria-hidden="true"
          className="absolute -top-2 -right-1 z-20 px-1.5 py-0.5 rounded-full bg-indigo-950/90 border border-violet-300/30 text-[9px] font-mono text-violet-200 animate-pulse"
        >
          Zzz
        </span>
      )}

      <div className="relative flex items-center justify-center">
        {/* Soft violet / pink / cyan ambient glow behind robot */}
        <motion.div
          aria-hidden="true"
          animate={
            reducedMotion
              ? undefined
              : {
                  scale: state === 'listening' || state === 'happy' ? [1, 1.18, 1] : [1, 1.08, 1],
                  opacity: state === 'sleeping' ? 0.28 : state === 'idle' ? [0.46, 0.72, 0.46] : 0.85,
                }
          }
          transition={{ repeat: Infinity, duration: state === 'listening' ? 1.5 : 3.6, ease: 'easeInOut' }}
          className={cn(
            'absolute inset-1 rounded-full blur-2xl pointer-events-none',
            state === 'listening'
              ? 'bg-gradient-to-tr from-fuchsia-500/45 via-violet-500/45 to-cyan-400/35'
              : 'bg-gradient-to-tr from-violet-600/40 via-indigo-500/35 to-fuchsia-400/30'
          )}
        />

        <motion.div
          animate={motionAnim}
          transition={{
            repeat: Infinity,
            duration:
              state === 'walking-left' || state === 'walking-right'
                ? 0.55
                : state === 'waving' || state === 'happy'
                  ? 1.1
                  : state === 'sleeping'
                    ? 4.2
                    : 3.1,
            ease: 'easeInOut',
          }}
          className={cn('relative z-10', dims.box)}
        >
          <svg
            viewBox="0 0 128 128"
            width={dims.px}
            height={dims.px}
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-label="Sync AI Robot Mascot"
            className="w-full h-full drop-shadow-[0_14px_24px_rgba(76,29,149,0.5)]"
          >
            <defs>
              <radialGradient id={`bodyGrad-${uid}`} cx="38%" cy="28%" r="72%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="65%" stopColor="#EDE9FE" />
                <stop offset="100%" stopColor="#C4B5FD" />
              </radialGradient>
              <linearGradient id={`violetAccent-${uid}`} x1="0" y1="0" x2="128" y2="128" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#A855F7" />
                <stop offset="50%" stopColor="#7C3AED" />
                <stop offset="100%" stopColor="#4F46E5" />
              </linearGradient>
              <linearGradient id={`visorGrad-${uid}`} x1="30" y1="38" x2="98" y2="74" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#1E1B4B" />
                <stop offset="55%" stopColor="#0F172A" />
                <stop offset="100%" stopColor="#312E81" />
              </linearGradient>
              <linearGradient id={`torsoGrad-${uid}`} x1="40" y1="80" x2="88" y2="118" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="70%" stopColor="#DDD6FE" />
                <stop offset="100%" stopColor="#A78BFA" />
              </linearGradient>
            </defs>

            {/* Antenna tip */}
            <rect x="61.5" y="10" width="5" height="12" rx="2.5" fill={`url(#violetAccent-${uid})`} />
            <circle cx="64" cy="9" r="5" fill={eyeColor} opacity="0.9" />
            <circle cx="64" cy="9" r="2.4" fill="#FFFFFF" />

            {/* Left & Right Ear Pods */}
            <rect x="16" y="46" width="12" height="24" rx="6" fill={`url(#violetAccent-${uid})`} />
            <rect x="100" y="46" width="12" height="24" rx="6" fill={`url(#violetAccent-${uid})`} />
            <rect x="19" y="51" width="4" height="14" rx="2" fill="#E9D5FF" opacity="0.7" />
            <rect x="105" y="51" width="4" height="14" rx="2" fill="#E9D5FF" opacity="0.7" />

            {/* Rounded Floating Arms (wave right arm upward when waving/happy) */}
            <ellipse
              cx="30"
              cy="95"
              rx="8"
              ry="12"
              transform="rotate(-14 30 95)"
              fill={`url(#bodyGrad-${uid})`}
            />
            <ellipse
              cx="98"
              cy={state === 'waving' || state === 'happy' ? '81' : '95'}
              rx="8"
              ry="12"
              transform={
                state === 'waving' || state === 'happy' ? 'rotate(-36 98 81)' : 'rotate(14 98 95)'
              }
              fill={`url(#bodyGrad-${uid})`}
            />

            {/* Rounded Torso */}
            <path
              d="M42 82C42 77 46 74 52 74H76C82 74 86 77 86 82V96C86 106 76 113 64 113C52 113 42 106 42 96V82Z"
              fill={`url(#torsoGrad-${uid})`}
            />
            {/* Violet Chest Core Orb */}
            <circle cx="64" cy="94" r="9" fill={`url(#violetAccent-${uid})`} />
            <circle cx="64" cy="94" r="4.5" fill={eyeColor} />

            {/* White-and-Violet 3D Head Shell */}
            <rect x="24" y="21" width="80" height="58" rx="26" fill={`url(#bodyGrad-${uid})`} />
            {/* Forehead highlight */}
            <ellipse cx="52" cy="30" rx="18" ry="5" fill="#FFFFFF" opacity="0.85" />

            {/* Glossy Dark Visor */}
            <rect x="33" y="34" width="62" height="36" rx="16" fill={`url(#visorGrad-${uid})`} />
            {/* Visor top sheen */}
            <path
              d="M41 38H85C88 38 90 40 90 43C80 45 50 45 38 43C38 40 39.5 38 41 38Z"
              fill="#FFFFFF"
              opacity="0.14"
            />

            {/* Expressive State-Aware Eyes */}
            {state === 'sleeping' ? (
              <>
                <path d="M44 51Q50 56 56 51" stroke={eyeColor} strokeWidth="2.8" strokeLinecap="round" />
                <path d="M72 51Q78 56 84 51" stroke={eyeColor} strokeWidth="2.8" strokeLinecap="round" />
              </>
            ) : state === 'happy' || state === 'waving' ? (
              <>
                <path d="M44 52Q50 44 56 52" stroke={eyeColor} strokeWidth="3.2" strokeLinecap="round" />
                <path d="M72 52Q78 44 84 52" stroke={eyeColor} strokeWidth="3.2" strokeLinecap="round" />
              </>
            ) : isBlinking || state === 'thinking' ? (
              <>
                <rect x="44" y="49" width="11" height="4" rx="2" fill={eyeColor} />
                <rect x="73" y="49" width="11" height="4" rx="2" fill={eyeColor} />
              </>
            ) : (
              <g transform={`translate(${directionalEyeShift.x}, ${directionalEyeShift.y})`}>
                <ellipse cx="50" cy="50" rx="5.5" ry="7" fill={eyeColor} />
                <ellipse cx="78" cy="50" rx="5.5" ry="7" fill={eyeColor} />
                <circle cx="48.5" cy="47.5" r="2" fill="#FFFFFF" />
                <circle cx="76.5" cy="47.5" r="2" fill="#FFFFFF" />
              </g>
            )}

            {/* Friendly Smile */}
            {state !== 'sleeping' && (
              <path
                d={
                  state === 'speaking' || state === 'happy'
                    ? 'M56 59Q64 67 72 59'
                    : 'M58 60Q64 64 70 60'
                }
                stroke={eyeColor}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            )}
          </svg>
        </motion.div>
      </div>

      {/* Soft grounded shadow */}
      <div
        aria-hidden="true"
        className="mt-1 h-2 w-14 rounded-full bg-violet-950/70 blur-[3px]"
      />

      {badgeText && (
        <span className="mt-1 px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-300/30 text-[10px] font-mono text-violet-100">
          {badgeText}
        </span>
      )}
    </div>
  );
}
