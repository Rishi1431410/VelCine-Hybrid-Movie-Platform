import { useEffect, useState } from 'react';
import { X, Sparkles, Sliders, RotateCcw, Ban, Heart, Compass } from 'lucide-react';
import {
  DEFAULT_TASTE_SETTINGS,
  loadTasteProfileSettings,
  resetTasteProfileSettings,
  saveTasteProfileSettings,
  TASTE_GENRE_OPTIONS,
  TasteProfileSettings,
} from '../../utils/tasteProfile';
import { cn } from '../../lib/utils';

interface TasteTunerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyTuning: (preferences: TasteProfileSettings) => void;
  onResetTuning?: () => void;
}

const SLIDER_CONFIG: Array<{
  key: 'pacing' | 'tone' | 'depth' | 'animeAffinity';
  label: string;
  leftLabel: string;
  rightLabel: string;
}> = [
  { key: 'pacing', label: 'Pacing', leftLabel: 'Slow-Burn', rightLabel: 'High-Octane' },
  { key: 'tone', label: 'Tone & Atmosphere', leftLabel: 'Light / Fun', rightLabel: 'Dark / Noir' },
  { key: 'depth', label: 'Narrative Depth', leftLabel: 'Popcorn', rightLabel: 'Cerebral' },
  { key: 'animeAffinity', label: 'Animation Affinity', leftLabel: 'Live-Action', rightLabel: 'Anime & Donghua' },
];

export function TasteTunerModal({
  isOpen,
  onClose,
  onApplyTuning,
  onResetTuning,
}: TasteTunerModalProps) {
  const [settings, setSettings] = useState<TasteProfileSettings>(() => loadTasteProfileSettings());

  useEffect(() => {
    if (isOpen) {
      setSettings(loadTasteProfileSettings());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleBoostGenre = (genre: string) => {
    setSettings((prev) => {
      const exists = prev.boostGenres.includes(genre);
      return {
        ...prev,
        boostGenres: exists ? prev.boostGenres.filter((g) => g !== genre) : [...prev.boostGenres, genre],
        excludeGenres: prev.excludeGenres.filter((g) => g !== genre),
      };
    });
  };

  const toggleExcludeGenre = (genre: string) => {
    setSettings((prev) => {
      const exists = prev.excludeGenres.includes(genre);
      return {
        ...prev,
        excludeGenres: exists ? prev.excludeGenres.filter((g) => g !== genre) : [...prev.excludeGenres, genre],
        boostGenres: prev.boostGenres.filter((g) => g !== genre),
      };
    });
  };

  const handleSave = () => {
    const saved = saveTasteProfileSettings(settings);
    onApplyTuning(saved);
    onClose();
  };

  const handleReset = () => {
    const reset = resetTasteProfileSettings();
    setSettings({ ...DEFAULT_TASTE_SETTINGS });
    if (onResetTuning) {
      onResetTuning();
    } else {
      onApplyTuning(reset);
    }
  };

  return (
    <div
      data-testid="taste-tuner-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in select-none text-[var(--text-primary)]"
    >
      <div className="velcine-modal-in relative w-full max-w-2xl max-h-[88vh] flex flex-col bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-3xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/30">
              <Sliders size={18} />
            </div>
            <div>
              <h3 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
                Taste Profile Tuner
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Calibrates Sync AI picks, Match % badges, Homepage rails, Movie Map neighbors, and Blend weighting.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="taste-tuner-close-btn"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Sliders */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-mono uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                <Compass size={13} className="text-[var(--accent-amber)]" />
                <span>Preference Axes</span>
              </h4>
              <span className="text-[11px] font-mono text-[var(--text-muted)]">Saved automatically on your device</span>
            </div>

            {SLIDER_CONFIG.map((cfg) => (
              <div key={cfg.key} className="p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">{cfg.label}</span>
                  <span className="font-mono-numbers text-xs font-bold text-[var(--accent-amber)]">
                    {settings[cfg.key]}%
                  </span>
                </div>
                <input
                  type="range"
                  data-testid={`taste-slider-${cfg.key}`}
                  min={0}
                  max={100}
                  value={settings[cfg.key]}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, [cfg.key]: Number(e.target.value) }))
                  }
                  className="w-full accent-[#F59E0B] cursor-pointer"
                />
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  <span>{cfg.leftLabel}</span>
                  <span>Neutral (50)</span>
                  <span>{cfg.rightLabel}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Boost Genres */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-mono uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
              <Heart size={13} className="text-emerald-400" />
              <span>Favorite Genre Boosts ({settings.boostGenres.length})</span>
            </h4>
            <div className="flex flex-wrap gap-2">
              {TASTE_GENRE_OPTIONS.map((genre) => {
                const active = settings.boostGenres.includes(genre);
                return (
                  <button
                    key={`boost-${genre}`}
                    type="button"
                    data-testid={`taste-boost-${genre.toLowerCase()}`}
                    onClick={() => toggleBoostGenre(genre)}
                    className={cn(
                      'px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer border',
                      active
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-sm'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {active ? `+ ${genre}` : genre}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exclude Genres */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-mono uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
              <Ban size={13} className="text-[#E11D48]" />
              <span>Exclude Genres ({settings.excludeGenres.length})</span>
            </h4>
            <div className="flex flex-wrap gap-2">
              {TASTE_GENRE_OPTIONS.map((genre) => {
                const active = settings.excludeGenres.includes(genre);
                return (
                  <button
                    key={`exclude-${genre}`}
                    type="button"
                    data-testid={`taste-exclude-${genre.toLowerCase()}`}
                    onClick={() => toggleExcludeGenre(genre)}
                    className={cn(
                      'px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer border',
                      active
                        ? 'bg-[#E11D48]/20 border-[#E11D48] text-rose-300 shadow-sm'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {active ? `− ${genre}` : genre}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            data-testid="taste-reset-btn"
            onClick={handleReset}
            className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <RotateCcw size={13} />
            <span>Reset to Auto</span>
          </button>

          <button
            type="button"
            data-testid="taste-save-btn"
            onClick={handleSave}
            className="px-5 py-2.5 rounded-xl bg-[#F59E0B] text-[#08090C] font-semibold text-xs hover:bg-amber-400 transition-all cursor-pointer shadow-lg shadow-amber-500/20 active:scale-95 flex items-center gap-1.5"
          >
            <Sparkles size={14} />
            <span>Save &amp; Recompute Matches</span>
          </button>
        </div>
      </div>
    </div>
  );
}
