import { useCallback, useEffect, useState } from 'react';
import { isNativeApp } from '../config/runtimeConfig';
import { cn } from '../lib/utils';

const SPLASH_SESSION_KEY = 'velcine_cold_splash_played_v1';

export function shouldPlayColdSplash(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const qs = new URLSearchParams(window.location.search);
    if (qs.get('splash') === '1' || qs.get('splash') === 'true') {
      return true;
    }
    if (isNativeApp() && sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1') {
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
      return true;
    }
  } catch {
    // Ignore storage restriction
  }
  return false;
}

const RIBBON_STREAKS = [
  { left: '16%', delay: '120ms', width: '4px', color: 'from-[#E11D48] via-[#FB7185] to-transparent', opacity: '0.7' },
  { left: '26%', delay: '60ms', width: '7px', color: 'from-[#EAB308] via-[#F59E0B] to-transparent', opacity: '0.65' },
  { left: '36%', delay: '0ms', width: '10px', color: 'from-[#E11D48] via-[#E11D48] to-transparent', opacity: '0.85' },
  { left: '46%', delay: '40ms', width: '5px', color: 'from-[#FEF08A] via-[#EAB308] to-transparent', opacity: '0.75' },
  { left: '54%', delay: '30ms', width: '9px', color: 'from-[#E11D48] via-[#FB7185] to-transparent', opacity: '0.85' },
  { left: '64%', delay: '80ms', width: '6px', color: 'from-[#F59E0B] via-[#EAB308] to-transparent', opacity: '0.7' },
  { left: '74%', delay: '110ms', width: '4px', color: 'from-[#E11D48] via-[#E11D48] to-transparent', opacity: '0.65' },
  { left: '84%', delay: '150ms', width: '3px', color: 'from-[#EAB308] to-transparent', opacity: '0.55' },
];

export function VelCineSplashIntro({ onComplete }: { onComplete?: () => void }) {
  const [visible, setVisible] = useState<boolean>(() => shouldPlayColdSplash());
  const [fadingOut, setFadingOut] = useState(false);

  const dismissSplash = useCallback(() => {
    setFadingOut(true);
    setTimeout(() => {
      setVisible(false);
      onComplete?.();
    }, 350);
  }, [onComplete]);

  useEffect(() => {
    // Always hide Android native SplashScreen the instant React mounts so #08090C transition has zero flash
    if (isNativeApp()) {
      void import('@capacitor/splash-screen')
        .then(({ SplashScreen }) => SplashScreen.hide({ fadeOutDuration: 150 }))
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const holdMs = reduced ? 650 : 1550;

    const timer = setTimeout(() => {
      dismissSplash();
    }, holdMs);

    const onKey = (e: KeyboardEvent) => {
      if (['Enter', ' ', 'Escape', 'Backspace'].includes(e.key)) {
        e.preventDefault();
        dismissSplash();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [visible, dismissSplash]);

  if (!visible) return null;

  return (
    <div
      data-testid="velcine-splash-intro"
      role="dialog"
      aria-label="VelCine Cinema Intro"
      onClick={dismissSplash}
      className={cn(
        'fixed inset-0 z-[999] bg-[#08090C] flex flex-col items-center justify-center overflow-hidden select-none cursor-pointer transition-opacity duration-350',
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      )}
    >
      {/* Crimson + Royal Gold Cinema Ribbon Streaks (Netflix-style Ribbon Bloom) */}
      <div aria-hidden="true" className="absolute inset-0 flex items-center justify-center pointer-events-none">
        {RIBBON_STREAKS.map((s, idx) => (
          <span
            key={idx}
            className={cn(
              'velcine-splash-ribbon absolute inset-y-0 bg-gradient-to-b',
              s.color
            )}
            style={{
              left: s.left,
              width: s.width,
              opacity: Number(s.opacity),
              animationDelay: s.delay,
            }}
          />
        ))}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(225,29,72,0.20)_0%,rgba(234,179,8,0.08)_34%,#08090C_72%)]" />
      </div>

      {/* Geometric VC Monogram w/ Metallic Sheen + Velvet Ribbon Zoom */}
      <div className="relative z-10 flex flex-col items-center justify-center gap-5 px-6 text-center velcine-splash-zoom">
        <div className="relative inline-flex items-center justify-center">
          <div className="absolute -inset-6 rounded-full bg-gradient-to-r from-[#E11D48]/30 via-[#EAB308]/25 to-[#E11D48]/30 blur-2xl" />
          <div className="relative px-8 py-4 rounded-3xl bg-[#0B0D12]/90 border border-[#EAB308]/35 shadow-[0_0_60px_rgba(225,29,72,0.45)] overflow-hidden">
            <span
              className="relative z-10 font-editorial text-7xl sm:text-8xl font-black tracking-[-0.06em] leading-none flex items-center"
              aria-label="VC"
            >
              <span className="bg-gradient-to-b from-[#FFFFFF] via-[#F4F1EA] to-[#CBD5E1] bg-clip-text text-transparent drop-shadow-[0_4px_24px_rgba(225,29,72,0.5)]">
                V
              </span>
              <span className="bg-gradient-to-b from-[#FB7185] via-[#E11D48] to-[#9F1239] bg-clip-text text-transparent drop-shadow-[0_4px_24px_rgba(234,179,8,0.45)] -ml-1.5">
                C
              </span>
            </span>
            {/* Metallic Light Sheen Sweep across VC */}
            <div aria-hidden="true" className="velcine-splash-sheen pointer-events-none absolute inset-y-0 -left-full w-2/3 bg-gradient-to-r from-transparent via-white/35 to-transparent skew-x-[-20deg]" />
          </div>
        </div>

        {/* Letter-spaced VELCINE Wordmark Reveal */}
        <div className="velcine-splash-wordmark flex flex-col items-center gap-1.5">
          <span className="font-editorial text-xl sm:text-2xl font-extrabold tracking-[0.42em] text-[#F4F1EA] pl-[0.42em]">
            VEL<span className="text-[#E11D48]">CINE</span>
          </span>
          <span className="h-[2px] w-24 bg-gradient-to-r from-transparent via-[#EAB308] to-transparent opacity-80" />
        </div>
      </div>

      <span className="absolute bottom-6 text-[10px] font-mono uppercase tracking-[0.2em] text-[#8E95A5]/65">
        Tap or Press OK to Skip
      </span>
    </div>
  );
}
