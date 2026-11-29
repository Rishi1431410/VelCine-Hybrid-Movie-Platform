import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Sparkles, Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export type VoiceOrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

interface SyncVoiceOrbProps {
  state: VoiceOrbState;
  onClick?: () => void;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  className?: string;
}

export function SyncVoiceOrb({
  state,
  onClick,
  size = 'md',
  showLabel = false,
  className,
}: SyncVoiceOrbProps) {
  const [frequencies, setFrequencies] = useState<number[]>([12, 24, 18, 30, 16]);

  useEffect(() => {
    if (state !== 'listening' && state !== 'speaking') return;

    const interval = setInterval(() => {
      setFrequencies([
        Math.floor(10 + Math.random() * 24),
        Math.floor(15 + Math.random() * 34),
        Math.floor(10 + Math.random() * 28),
        Math.floor(18 + Math.random() * 36),
        Math.floor(12 + Math.random() * 24),
      ]);
    }, 110);

    return () => clearInterval(interval);
  }, [state]);

  const sizeDimensions = {
    sm: 'w-10 h-10',
    md: 'w-16 h-16',
    lg: 'w-24 h-24',
  }[size];

  const iconSizes = {
    sm: 16,
    md: 24,
    lg: 30,
  }[size];

  return (
    <div className={cn('relative flex flex-col items-center justify-center select-none', className)}>
      {/* Luminous Amber + Velvet Cinema Halo */}
      <motion.div
        animate={{
          scale: state === 'idle' ? [1, 1.08, 1] : state === 'listening' ? [1, 1.25, 1] : [1, 1.15, 1],
          opacity: state === 'idle' ? [0.45, 0.7, 0.45] : 0.85,
        }}
        transition={{ repeat: Infinity, duration: state === 'idle' ? 3.4 : 1.4, ease: 'easeInOut' }}
        className={cn(
          'absolute rounded-full pointer-events-none blur-xl',
          state === 'idle' && 'w-20 h-20 bg-[#F59E0B]/20',
          state === 'listening' && 'w-32 h-32 bg-[#F59E0B]/40 animate-pulse',
          state === 'thinking' && 'w-28 h-28 bg-[#E11D48]/35',
          state === 'speaking' && 'w-32 h-32 bg-[#F59E0B]/45 animate-ping'
        )}
      />

      {/* Orbital Hairline Ring */}
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: state === 'thinking' ? 2.2 : 11, ease: 'linear' }}
        className={cn(
          'absolute -m-2 rounded-full pointer-events-none border border-dashed',
          sizeDimensions,
          state === 'thinking' ? 'border-[#E11D48]/60' : 'border-[#F59E0B]/35'
        )}
      />

      {/* Pulsing Concentric Sound Waves (Listening State) */}
      {state === 'listening' && (
        <>
          <div className="absolute inset-0 -m-3 rounded-full border border-[#F59E0B]/45 animate-ping opacity-75 pointer-events-none" />
          <div className="absolute inset-0 -m-6 rounded-full border border-[#E11D48]/30 animate-pulse pointer-events-none" />
        </>
      )}

      {/* Core Interactive Voice Orb Button */}
      <motion.button
        type="button"
        onClick={onClick}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        aria-label={`Sync AI Voice Orb (${state})`}
        className={cn(
          'relative rounded-full flex items-center justify-center cursor-pointer transition-colors duration-300 shadow-2xl border border-white/20',
          sizeDimensions,
          state === 'idle' &&
            'bg-gradient-to-tr from-[#171214] via-[#261816] to-[#F59E0B]/35 hover:border-[#F59E0B]/60 shadow-[0_0_24px_rgba(245,158,11,0.25)]',
          state === 'listening' &&
            'bg-gradient-to-tr from-[#38260E] via-[#F59E0B] to-[#FBBF24] border-[#F59E0B] shadow-[0_0_30px_rgba(245,158,11,0.7)]',
          state === 'thinking' &&
            'bg-gradient-to-tr from-[#251318] via-[#E11D48] to-[#F59E0B] border-[#E11D48] shadow-[0_0_28px_rgba(225,29,72,0.55)]',
          state === 'speaking' &&
            'bg-gradient-to-tr from-[#F59E0B] via-[#FBBF24] to-[#FDE68A] border-amber-300 shadow-[0_0_35px_rgba(245,158,11,0.85)]'
        )}
      >
        {state === 'listening' || state === 'speaking' ? (
          <div className="flex items-center gap-0.5 justify-center z-10">
            {frequencies.map((h, i) => (
              <span
                key={i}
                style={{ height: `${Math.min(h, size === 'sm' ? 14 : size === 'md' ? 24 : 34)}px` }}
                className="w-1 rounded-full bg-[#08090C] transition-all duration-100"
              />
            ))}
          </div>
        ) : state === 'thinking' ? (
          <Loader2 size={iconSizes} className="text-white animate-spin z-10" />
        ) : (
          <Sparkles size={iconSizes} className="text-[#F59E0B] z-10" />
        )}
      </motion.button>

      {showLabel && (
        <div className="mt-2.5 text-center">
          <span
            className={cn(
              'text-[11px] font-mono-numbers font-semibold tracking-wider uppercase',
              state === 'idle' && 'text-[#8E95A5]',
              state === 'listening' && 'text-[#F59E0B] animate-pulse',
              state === 'thinking' && 'text-[#E11D48]',
              state === 'speaking' && 'text-amber-400'
            )}
          >
            {state === 'idle' && 'Sync Idle (Tap to Speak)'}
            {state === 'listening' && 'Listening...'}
            {state === 'thinking' && 'Sync Thinking...'}
            {state === 'speaking' && 'Speaking...'}
          </span>
        </div>
      )}
    </div>
  );
}
