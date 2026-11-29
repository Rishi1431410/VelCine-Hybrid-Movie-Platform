import { useEffect, useState, useCallback } from 'react';
import {
  Search,
  Sparkles,
  Film,
  Users,
  Palette,
  ArrowRight,
  ArrowLeft,
  X,
  CheckCircle2,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { hapticLight } from '../../native/haptics';

export const STORAGE_KEY_GUIDE_COMPLETED = 'velcine_guide_completed_v1';

export interface TourStep {
  title: string;
  badge: string;
  icon: typeof Search;
  description: string;
  highlightText: string;
  accentColor: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    title: 'Universal Instant Search',
    badge: 'Search & Shortcuts',
    icon: Search,
    description:
      'Search across 640+ movies, TV series, anime, donghua, people, and curated collections with zero-lag suggestions. Press ⌘K or tap Search at any time.',
    highlightText: 'Press ⌘K or tap the search bar to jump into any title immediately.',
    accentColor: '#E11D48',
  },
  {
    title: 'Sync AI Cinema Concierge',
    badge: 'Sync BYOK Agent',
    icon: Sparkles,
    description:
      'Meet Sync — your private AI movie concierge. Ask for curated mood picks, deep comparisons, or launch hands-free voice discovery with zero server telemetry.',
    highlightText: 'Tap the glowing amber orb in the bottom-right or nav header.',
    accentColor: '#F59E0B',
  },
  {
    title: 'Theatrical Rails & Live TV',
    badge: 'Universal Catalog',
    icon: Film,
    description:
      'Explore verified theatrical releases, seasonal anime episodes, Donghua originals, and over 1,000+ live broadcast TV channels with real-time stream checks.',
    highlightText: 'Browse Home, Movies, TV, Anime, Donghua, and Live TV from the top nav.',
    accentColor: '#38BDF8',
  },
  {
    title: 'Watch Party & Offline Library',
    badge: 'Social & Storage',
    icon: Users,
    description:
      'Host synchronized watch parties with millisecond audio ducking and real-time room chat, or save titles to your private local-first offline library.',
    highlightText: 'Create a room code and invite friends for real synchronized playback.',
    accentColor: '#A855F7',
  },
  {
    title: '5 Cinema Themes & Server Bridge',
    badge: 'Themes & Hardware',
    icon: Palette,
    description:
      'Switch between 5 theater themes (VelCine Velvet, Rivo Noir, Cyber Neon, Horizon Light, Forest Lounge) and connect a self-hosted MovieBox bridge for live OTA updates.',
    highlightText: 'Open the profile menu to customize your theme or connect a bridge.',
    accentColor: '#10B981',
  },
];

interface WelcomeGuideTourProps {
  currentPath?: string;
  isPlayerActive?: boolean;
}

export function WelcomeGuideTour({ currentPath = '/', isPlayerActive = false }: WelcomeGuideTourProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [currentStepIdx, setCurrentStepIdx] = useState(0);

  const startTour = useCallback(() => {
    setCurrentStepIdx(0);
    setIsOpen(true);
  }, []);

  const closeTour = useCallback((markCompleted = true) => {
    if (markCompleted) {
      try {
        localStorage.setItem(STORAGE_KEY_GUIDE_COMPLETED, 'true');
      } catch {
        // Ignore storage errors
      }
    }
    setIsOpen(false);
  }, []);

  useEffect(() => {
    // Listen for manual replay requests
    const handleReplayEvent = () => {
      startTour();
    };
    window.addEventListener('velcine:start-tour', handleReplayEvent);
    return () => {
      window.removeEventListener('velcine:start-tour', handleReplayEvent);
    };
  }, [startTour]);

  useEffect(() => {
    // Check if first-time user
    try {
      const completed = localStorage.getItem(STORAGE_KEY_GUIDE_COMPLETED);
      if (!completed) {
        // Give the page 1 second to hydrate before popping the welcome tour
        const timer = setTimeout(() => {
          setIsOpen(true);
        }, 800);
        return () => clearTimeout(timer);
      }
    } catch {
      // Ignore
    }
  }, []);

  // Strict route safety guard: NEVER show on watch pages or admin console
  const isExcludedRoute =
    isPlayerActive ||
    currentPath.startsWith('/watch') ||
    currentPath.startsWith('/admin') ||
    currentPath === '/admin-login';

  if (!isOpen || isExcludedRoute) {
    return null;
  }

  const step = TOUR_STEPS[currentStepIdx];
  const StepIcon = step.icon;
  const isFirst = currentStepIdx === 0;
  const isLast = currentStepIdx === TOUR_STEPS.length - 1;

  const handleNext = () => {
    hapticLight();
    if (isLast) {
      closeTour(true);
    } else {
      setCurrentStepIdx((prev) => prev + 1);
    }
  };

  const handlePrev = () => {
    hapticLight();
    if (!isFirst) {
      setCurrentStepIdx((prev) => prev - 1);
    }
  };

  const handleSkip = () => {
    hapticLight();
    closeTour(true);
  };

  return (
    <div
      data-testid="welcome-guide-tour"
      role="dialog"
      aria-modal="true"
      aria-label="VelCine Welcome Tour"
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in select-none"
    >
      <div className="relative w-full max-w-lg rounded-3xl bg-[#12151C] border border-white/15 p-6 sm:p-8 shadow-[0_24px_70px_rgba(0,0,0,0.8)] space-y-6">
        {/* Top Header & Step Progress Bar */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center border"
                style={{
                  backgroundColor: `${step.accentColor}18`,
                  borderColor: `${step.accentColor}40`,
                  color: step.accentColor,
                }}
              >
                <StepIcon size={16} />
              </div>
              <span className="text-[11px] font-mono uppercase tracking-widest text-[#8E95A5]">
                {step.badge}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span
                data-testid="tour-step-counter"
                className="text-xs font-mono font-semibold px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[#F4F1EA]"
              >
                {currentStepIdx + 1} / {TOUR_STEPS.length}
              </span>
              <button
                type="button"
                onClick={handleSkip}
                className="p-1 rounded-lg text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close tour"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Stepper Dots / Bars */}
          <div className="grid grid-cols-5 gap-1.5">
            {TOUR_STEPS.map((_, idx) => (
              <div
                key={idx}
                className={cn(
                  'h-1 rounded-full transition-all duration-300',
                  idx === currentStepIdx
                    ? 'bg-[#E11D48] shadow-[0_0_8px_rgba(225,29,72,0.8)]'
                    : idx < currentStepIdx
                    ? 'bg-white/40'
                    : 'bg-white/10'
                )}
              />
            ))}
          </div>
        </div>

        {/* Content Body */}
        <div className="space-y-3">
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[#F4F1EA] tracking-tight">
            {step.title}
          </h2>
          <p className="text-sm text-[#8E95A5] leading-relaxed">
            {step.description}
          </p>

          <div
            className="p-3.5 rounded-2xl border text-xs leading-relaxed flex items-start gap-2.5"
            style={{
              backgroundColor: `${step.accentColor}10`,
              borderColor: `${step.accentColor}30`,
              color: '#F4F1EA',
            }}
          >
            <CheckCircle2
              size={15}
              className="shrink-0 mt-0.5"
              style={{ color: step.accentColor }}
            />
            <span className="font-medium">{step.highlightText}</span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
          <button
            type="button"
            data-testid="tour-skip-btn"
            onClick={handleSkip}
            className="text-xs text-[#8E95A5] hover:text-[#F4F1EA] px-3 py-2 rounded-xl hover:bg-white/5 transition-colors cursor-pointer font-medium"
          >
            Skip Tour
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                data-testid="tour-prev-btn"
                onClick={handlePrev}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-[#F4F1EA] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft size={14} />
                <span>Back</span>
              </button>
            )}

            <button
              type="button"
              data-testid={isLast ? 'tour-finish-btn' : 'tour-next-btn'}
              onClick={handleNext}
              className={cn(
                'px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 shadow-lg transition-all cursor-pointer',
                isLast
                  ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/30'
                  : 'bg-[#E11D48] hover:bg-rose-600 shadow-rose-600/30'
              )}
            >
              <span>{isLast ? 'Got it! Start Watching' : 'Next'}</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Trigger the Welcome Tour programmatically from anywhere in the app.
 */
export function replayWelcomeTour(): void {
  try {
    localStorage.removeItem(STORAGE_KEY_GUIDE_COMPLETED);
  } catch {
    // Ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('velcine:start-tour'));
  }
}
