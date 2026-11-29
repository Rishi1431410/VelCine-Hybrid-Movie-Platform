import { FastForward, Check } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface TheIntroDBSegment {
  type: 'intro' | 'recap' | 'credits' | 'preview';
  start_sec: number;
  end_sec: number;
}

interface TheIntroDBOverlayProps {
  currentSec: number;
  segments: TheIntroDBSegment[];
  onSeek: (targetSec: number) => void;
  onNextEpisode?: () => void;
  autoSkipIntro?: boolean;
  onToggleAutoSkip?: () => void;
}

export function TheIntroDBOverlay({
  currentSec,
  segments,
  onSeek,
  onNextEpisode,
  autoSkipIntro = false,
  onToggleAutoSkip,
}: TheIntroDBOverlayProps) {
  // Check if current time falls within any segment
  const activeSegment = segments.find(
    (s) => currentSec >= s.start_sec && currentSec < s.end_sec
  );

  if (!activeSegment) return null;

  const label = {
    intro: 'Skip Intro',
    recap: 'Skip Recap',
    credits: 'Next Episode',
    preview: 'Skip Preview',
  }[activeSegment.type];

  const handleAction = () => {
    if (activeSegment.type === 'credits' && onNextEpisode) {
      onNextEpisode();
    } else {
      onSeek(activeSegment.end_sec + 0.5);
    }
  };

  return (
    <div className="absolute bottom-24 right-8 z-30 flex items-center gap-2 animate-fade-in select-none">
      {onToggleAutoSkip && (
        <button
          type="button"
          onClick={onToggleAutoSkip}
          className={cn(
            'flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-mono backdrop-blur-md border transition-all cursor-pointer',
            autoSkipIntro
              ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
              : 'bg-black/60 border-white/10 text-[#8E95A5] hover:text-[#F4F1EA]'
          )}
          title="Automatically skip intros without clicking"
        >
          {autoSkipIntro && <Check size={12} />}
          <span>Auto-Skip {autoSkipIntro ? 'ON' : 'OFF'}</span>
        </button>
      )}

      <button
        type="button"
        onClick={handleAction}
        className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-xl border border-white/20 text-[#F4F1EA] text-xs font-semibold shadow-2xl transition-all cursor-pointer active:scale-95 hover:border-white/40"
      >
        <FastForward size={14} className="text-[#E11D48]" />
        <span>{label}</span>
      </button>
    </div>
  );
}
