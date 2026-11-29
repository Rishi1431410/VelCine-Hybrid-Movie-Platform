import { useState } from 'react';
import { ChevronDown, HelpCircle, Compass, RotateCcw } from 'lucide-react';
import { cn } from '../../lib/utils';
import { replayWelcomeTour } from '../../components/onboarding/WelcomeGuideTour';

const FAQ_ITEMS = [
  {
    q: 'How do Watch Parties stay synchronized?',
    a: 'Watch Party rooms use direct adaptive playback alongside shared room state, synchronizing play, pause, seek timestamps, and group recommendations across participants.',
  },
  {
    q: 'How do I switch audio languages (English, Hindi, Original) or video quality?',
    a: 'Use the Audio and Quality selectors directly inside the player control bar, or switch to Server 2 (Multi-Audio) for dubbed tracks while keeping your current playback timestamp.',
  },
  {
    q: 'How do I customize subtitles or adjust subtitle timing?',
    a: 'Select a subtitle track inside the player and open Style & Offset Subs to adjust font size, color, background opacity, or millisecond timing shifts cleanly.',
  },
  {
    q: 'How does BYOK Sync AI protect my API keys?',
    a: 'Your Gemini, Groq, OpenAI, or OpenRouter key is encrypted inside browser Web Crypto AES-256-GCM storage on your device and never transmitted to VelCine user databases.',
  },
  {
    q: 'How can I install VelCine on Android or Desktop?',
    a: 'Visit the Download App / PWA page from Browse or the footer to install the mobile build or Progressive Web App, then pair your devices with a 6-character code.',
  },
];

export function FaqPage() {
  const [openIdx, setOpenIdx] = useState<number>(0);

  return (
    <div data-testid="page-faq" className="max-w-3xl mx-auto px-6 sm:px-10 py-10 space-y-6 text-[var(--text-primary)]">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-[var(--accent-amber)]">
          <HelpCircle size={14} />
          <span>Help &amp; FAQ</span>
        </div>
        <h1 className="font-editorial text-3xl font-bold">Frequently Asked Questions</h1>
      </div>

      {/* Interactive Tour Replay Card */}
      <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#E11D48]/15 border border-[#E11D48]/30 text-[#E11D48] flex items-center justify-center shrink-0">
            <Compass size={17} />
          </div>
          <div>
            <h2 className="text-xs font-bold text-[var(--text-primary)]">First-Time User Guide Tour</h2>
            <p className="text-[11px] text-[var(--text-muted)]">Walk through key features: Search, Sync AI, Live TV, Watch Party, and Themes.</p>
          </div>
        </div>
        <button
          type="button"
          data-testid="replay-tour-btn"
          onClick={() => replayWelcomeTour()}
          className="px-3.5 py-2 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-lg shadow-rose-600/20"
        >
          <RotateCcw size={13} />
          <span>Replay App Tour</span>
        </button>
      </div>

      <div className="space-y-3">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openIdx === idx;
          return (
            <div key={item.q} className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left text-sm font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-white/[0.02]"
              >
                <span>{item.q}</span>
                <ChevronDown
                  size={16}
                  className={cn('text-[var(--text-muted)] shrink-0 transition-transform', isOpen && 'rotate-180 text-[#E11D48]')}
                />
              </button>
              {isOpen && (
                <div className="px-5 pb-4 text-xs text-[var(--text-muted)] leading-relaxed border-t border-[var(--border-subtle)] pt-3">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
