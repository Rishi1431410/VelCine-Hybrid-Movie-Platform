import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Search, Sparkles } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface FilterPopoverOption {
  value: string;
  label: string;
  badge?: string;
  spotlight?: boolean;
}

interface LiveFilterPopoverProps {
  label: string;
  value: string;
  options: FilterPopoverOption[];
  onChange: (value: string) => void;
  searchPlaceholder?: string;
  icon?: ReactNode;
  testId?: string;
}

export const SPOTLIGHT_COUNTRY_LABELS: Record<string, string> = {
  ALL: 'All Spotlight',
  IN: 'India (IN)',
  US: 'United States (US)',
  GB: 'United Kingdom (GB)',
  UK: 'United Kingdom (UK)',
  JP: 'Japan (JP)',
  KR: 'South Korea (KR)',
  CA: 'Canada (CA)',
  AU: 'Australia (AU)',
  AE: 'UAE (AE)',
  DE: 'Germany (DE)',
  FR: 'France (FR)',
  SG: 'Singapore (SG)',
  GLOBAL: 'Global / Other',
};

export const SPOTLIGHT_LANGUAGE_LABELS: Record<string, string> = {
  '': 'All Languages',
  hin: 'Hindi',
  eng: 'English',
  tam: 'Tamil',
  tel: 'Telugu',
  mal: 'Malayalam',
  kan: 'Kannada',
  mar: 'Marathi',
  ben: 'Bengali',
  pan: 'Punjabi',
  jpn: 'Japanese',
  kor: 'Korean',
  zho: 'Chinese',
  cmn: 'Chinese (Mandarin)',
  spa: 'Spanish',
  ara: 'Arabic',
};

export function formatCountryOptionLabel(code: string): string {
  const upper = code.toUpperCase();
  return SPOTLIGHT_COUNTRY_LABELS[upper] || upper;
}

export function formatLanguageOptionLabel(code: string): string {
  const lower = code.toLowerCase();
  return SPOTLIGHT_LANGUAGE_LABELS[lower] || upperFirst(lower);
}

function upperFirst(text: string): string {
  if (!text) return 'All';
  return text.toUpperCase();
}

export function LiveFilterPopover({
  label,
  value,
  options,
  onChange,
  searchPlaceholder = 'Search...',
  icon,
  testId,
}: LiveFilterPopoverProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const activeOption = useMemo(
    () => options.find((o) => o.value === value) || options[0],
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q)
    );
  }, [options, query]);

  const spotlightOptions = useMemo(
    () => (query.trim() ? [] : filtered.filter((o) => o.spotlight)),
    [filtered, query]
  );
  const regularOptions = useMemo(
    () => (query.trim() ? filtered : filtered.filter((o) => !o.spotlight)),
    [filtered, query]
  );

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        type="button"
        data-testid={testId}
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
          setQuery('');
        }}
        className={cn(
          'min-h-[40px] max-w-full px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap',
          open
            ? 'bg-white/10 border-[#E11D48] text-[#F4F1EA]'
            : 'bg-black/50 border-white/10 text-[#F4F1EA] hover:border-white/25'
        )}
      >
        {icon}
        <span className="text-[#8E95A5] hidden sm:inline">{label}:</span>
        <span className="font-semibold truncate max-w-[130px]">{activeOption?.label || label}</span>
        <ChevronDown size={13} className={cn('text-[#8E95A5] transition-transform shrink-0', open && 'rotate-180')} />
      </button>

      {open && (
        <div
          data-testid={testId ? `${testId}-menu` : undefined}
          className="absolute left-0 sm:right-0 sm:left-auto top-full mt-2 z-40 w-[min(290px,calc(100vw-2rem))] rounded-2xl bg-[#12151C] border border-white/15 shadow-2xl overflow-hidden"
        >
          <div className="p-2.5 border-b border-white/10 bg-[#0D0F14]">
            <div className="relative">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8E95A5]" />
              <input
                type="text"
                autoFocus
                data-testid={testId ? `${testId}-search` : undefined}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full pl-7 pr-2.5 py-1.5 rounded-lg bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] placeholder-[#8E95A5] focus:outline-none focus:border-[#E11D48]"
              />
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto p-1.5 space-y-1">
            {spotlightOptions.length > 0 && (
              <div className="space-y-0.5 pb-1.5 border-b border-white/10">
                <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-[#F59E0B] flex items-center gap-1">
                  <Sparkles size={10} />
                  <span>Spotlight</span>
                </div>
                {spotlightOptions.map((opt) => {
                  const selected = opt.value === value;
                  return (
                    <button
                      key={`spot_${opt.value}`}
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={cn(
                        'w-full px-2.5 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors',
                        selected
                          ? 'bg-[#E11D48]/20 text-[#F4F1EA] font-semibold'
                          : 'text-[#F4F1EA]/90 hover:bg-white/5'
                      )}
                    >
                      <span className="truncate">{opt.label}</span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {opt.badge && (
                          <span className="text-[10px] font-mono text-[#8E95A5]">{opt.badge}</span>
                        )}
                        {selected && <Check size={12} className="text-[#E11D48]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {regularOptions.length === 0 && spotlightOptions.length === 0 ? (
              <div className="py-5 text-center text-xs text-[#8E95A5]">
                No matches for &ldquo;{query.trim()}&rdquo;
              </div>
            ) : (
              regularOptions.map((opt) => {
                const selected = opt.value === value;
                return (
                  <button
                    key={`opt_${opt.value || 'all'}`}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={cn(
                      'w-full px-2.5 py-1.5 rounded-xl text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors',
                      selected
                        ? 'bg-[#E11D48]/20 text-[#F4F1EA] font-semibold'
                        : 'text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/5'
                    )}
                  >
                    <span className="truncate">{opt.label}</span>
                    {selected && <Check size={12} className="text-[#E11D48] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
