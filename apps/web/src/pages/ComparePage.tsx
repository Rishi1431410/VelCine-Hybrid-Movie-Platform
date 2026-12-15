import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Calendar,
  Clock,
  Film,
  Loader2,
  Play,
  Plus,
  Scale,
  Search,
  Sparkles,
  Star,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { FeaturedMovie } from '../components/hero/SpotlightHero';
import { SafeImage } from '../components/common/SafeImage';
import { RatingBadges } from '../components/common/RatingBadges';
import { CatalogClient } from '../services/catalogClient';
import { buildHistoryQuickPairs } from '../utils/recommendationEngine';
import { cn } from '../lib/utils';

interface ComparePageProps {
  initialItems?: FeaturedMovie[];
  historyItems?: FeaturedMovie[];
  availableCatalog?: FeaturedMovie[];
  onPlayMovie: (movie: FeaturedMovie) => void;
  onSelectMovie: (movie: FeaturedMovie) => void;
  onAskSyncAI: (titles: string[]) => void;
}

type CompareMediaFilter = 'all' | 'movie' | 'tv' | 'anime' | 'donghua';

function getMediaBadge(item: Pick<FeaturedMovie, 'mediaType' | 'mediaSubtype' | 'originCountry'>): {
  label: string;
  className: string;
  kind: CompareMediaFilter;
} {
  if (item.mediaSubtype === 'donghua' || item.originCountry === 'CN') {
    return { label: 'DONGHUA', kind: 'donghua', className: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30' };
  }
  if (item.mediaType === 'anime') {
    return { label: 'ANIME', kind: 'anime', className: 'bg-violet-500/20 text-violet-300 border-violet-400/30' };
  }
  if (item.mediaType === 'tv' || item.mediaType === 'series') {
    return { label: 'TV', kind: 'tv', className: 'bg-sky-500/20 text-sky-300 border-sky-400/30' };
  }
  return { label: 'MOVIE', kind: 'movie', className: 'bg-[#F59E0B]/20 text-[#F59E0B] border-[#F59E0B]/30' };
}

function normalizeSlotTuple(initialItems: FeaturedMovie[], availableCatalog: FeaturedMovie[]): Array<FeaturedMovie | null> {
  if (initialItems.length >= 2) {
    return [initialItems[0] || null, initialItems[1] || null, initialItems[2] || null];
  }
  if (initialItems.length === 1) {
    const second = availableCatalog.find((c) => c.id !== initialItems[0].id) || null;
    return [initialItems[0], second, null];
  }
  return [availableCatalog[0] || null, availableCatalog[1] || null, null];
}

export function ComparePage({
  initialItems = [],
  historyItems = [],
  availableCatalog = [],
  onPlayMovie,
  onSelectMovie,
  onAskSyncAI,
}: ComparePageProps) {
  const historyQuickPairs = useMemo(
    () => buildHistoryQuickPairs(historyItems, availableCatalog),
    [historyItems, availableCatalog]
  );
  const [slots, setSlots] = useState<Array<FeaturedMovie | null>>(() =>
    normalizeSlotTuple(initialItems, availableCatalog)
  );
  const [detailedMap, setDetailedMap] = useState<Record<string, FeaturedMovie>>({});

  // Centered Picker Modal state (replaces inline overlapping dropdown)
  const [pickerSlotIdx, setPickerSlotIdx] = useState<number | null>(null);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerType, setPickerType] = useState<CompareMediaFilter>('all');
  const [remoteResults, setRemoteResults] = useState<FeaturedMovie[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);

  // Sync slots cleanly if initialItems arrive after mount
  useEffect(() => {
    if (initialItems.length > 0) {
      setSlots(normalizeSlotTuple(initialItems, availableCatalog));
    }
  }, [initialItems, availableCatalog]);

  // Search live API whenever Picker Modal query updates
  useEffect(() => {
    if (pickerSlotIdx === null) return;
    const clean = pickerQuery.trim();
    if (!clean) {
      setRemoteResults([]);
      setSearchingRemote(false);
      return;
    }

    let cancelled = false;
    setSearchingRemote(true);
    const t = setTimeout(() => {
      CatalogClient.searchCatalog(clean)
        .then((res) => {
          if (!cancelled) setRemoteResults(res);
        })
        .catch(() => {
          if (!cancelled) setRemoteResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingRemote(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [pickerQuery, pickerSlotIdx]);

  // Hydrate full details + cast for each active slot
  useEffect(() => {
    for (const item of slots) {
      if (!item || detailedMap[item.id]?.cast) continue;
      const kind =
        item.mediaType === 'anime'
          ? 'anime'
          : item.mediaType === 'tv' || item.mediaType === 'series'
            ? 'tv'
            : 'movie';
      const fetchId =
        (kind === 'movie' || kind === 'tv') && item.externalIds?.tmdb
          ? `tmdb_${item.externalIds.tmdb}`
          : item.id;
      CatalogClient.fetchDetails(kind, fetchId)
        .then((full) => {
          if (full) {
            setDetailedMap((prev) => ({ ...prev, [item.id]: full }));
          }
        })
        .catch(() => { });
    }
  }, [slots, detailedMap]);

  const mergedSlotTuples = slots.map((s) => (s ? detailedMap[s.id] || s : null));
  const activeSlots = mergedSlotTuples.filter((s): s is FeaturedMovie => s !== null);

  const openPickerForSlot = (idx: number) => {
    setPickerSlotIdx(idx);
    setPickerQuery('');
    setPickerType('all');
    setRemoteResults([]);
  };

  const handleSelectPickerItem = (item: FeaturedMovie) => {
    if (pickerSlotIdx === null) return;
    setSlots((prev) => {
      const next = [...prev];
      const existingIdx = next.findIndex((s) => s?.id === item.id);
      if (existingIdx !== -1 && existingIdx !== pickerSlotIdx) {
        // Swap positions cleanly so titles never duplicate across slots
        next[existingIdx] = next[pickerSlotIdx];
      }
      next[pickerSlotIdx] = item;
      return next;
    });
    setPickerSlotIdx(null);
    setPickerQuery('');
    setRemoteResults([]);
  };

  const handleClearSlot = (idx: number) => {
    setSlots((prev) => {
      const next = [...prev];
      next[idx] = null;
      return next;
    });
  };

  const pickerCandidates = useMemo(() => {
    const clean = pickerQuery.trim().toLowerCase();
    const localFiltered = availableCatalog.filter((item) =>
      clean ? item.title.toLowerCase().includes(clean) : true
    );
    const combined = clean ? [...remoteResults, ...localFiltered] : localFiltered;
    const deduped: FeaturedMovie[] = [];
    const seen = new Set<string>();
    for (const item of combined) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const badge = getMediaBadge(item);
      if (pickerType !== 'all' && badge.kind !== pickerType) continue;
      deduped.push(item);
    }
    return deduped.slice(0, 24);
  }, [availableCatalog, remoteResults, pickerQuery, pickerType]);

  // Matrix statistics & shared metadata across filled slots
  const maxRating = activeSlots.length > 0 ? Math.max(...activeSlots.map((s) => s.rating || 0)) : 0;
  const maxMatch = activeSlots.length > 0 ? Math.max(...activeSlots.map((s) => s.matchScore || 0)) : 0;
  const maxRuntime = activeSlots.length > 0 ? Math.max(...activeSlots.map((s) => s.runtimeMins || 0)) : 0;
  const maxYear = activeSlots.length > 0 ? Math.max(...activeSlots.map((s) => s.releaseYear || 0)) : 0;

  const genreCounts = new Map<string, number>();
  const castCounts = new Map<string, number>();
  for (const s of activeSlots) {
    for (const g of new Set(s.genres || [])) {
      genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
    }
    for (const c of new Set(s.cast || [])) {
      castCounts.set(c, (castCounts.get(c) || 0) + 1);
    }
  }
  const sharedGenres = Array.from(genreCounts.entries())
    .filter(([, count]) => count >= 2)
    .map(([g]) => g);
  const sharedGenreSet = new Set(sharedGenres.map((g) => g.toLowerCase()));
  const sharedCast = Array.from(castCounts.entries())
    .filter(([, count]) => count >= 2)
    .map(([name]) => name);

  return (
    <div data-testid="compare-page" className="w-full max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-widest text-[var(--accent-amber)]">
            <Scale size={12} />
            Head-to-Head Matrix
          </span>
          <h1 className="font-editorial text-3xl sm:text-4xl font-extrabold text-[var(--text-primary)] mt-1">
            Compare Titles
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Put up to 3 movies, series, anime, or donghua side-by-side: ratings, match score, runtime, and cast overlap.
          </p>
        </div>

        {activeSlots.length >= 2 && (
          <button
            type="button"
            data-testid="compare-ask-sync-btn"
            onClick={() => onAskSyncAI(activeSlots.map((s) => s.title))}
            className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F59E0B] hover:bg-amber-400 text-[#08090C] font-bold text-xs cursor-pointer shadow-lg shrink-0"
          >
            <Sparkles size={14} />
            <span>Ask Sync AI Verdict</span>
          </button>
        )}
      </div>

      {historyQuickPairs.length > 0 && (
        <div data-testid="compare-history-pairs" className="space-y-2">
          <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
            Picked From Your Watch History
          </p>
          <div className="flex flex-wrap gap-2">
            {historyQuickPairs.map((pair) => (
              <button
                key={pair.id}
                type="button"
                onClick={() => setSlots([pair.pickA, pair.pickB, null])}
                className="px-3.5 py-2 rounded-xl cinema-surface border-emerald-500/25 hover:border-emerald-400/60 text-left transition-all cursor-pointer"
              >
                <span className="text-xs font-semibold text-[#F4F1EA]">{pair.label}</span>
                <span className="block text-[10px] text-[#8E95A5]">{pair.subtitle}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 3 Equal Side-by-Side Comparison Slots */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {mergedSlotTuples.map((item, idx) => {
          if (!item) {
            return (
              <button
                key={`empty-slot-${idx}`}
                type="button"
                data-testid={`compare-add-slot-${idx}`}
                onClick={() => openPickerForSlot(idx)}
                className="min-h-[220px] rounded-3xl border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#F59E0B]/60 flex flex-col items-center justify-center gap-2.5 p-6 text-center transition-colors cursor-pointer group"
              >
                <div className="w-11 h-11 rounded-full bg-white/5 border border-[var(--border-subtle)] group-hover:bg-[#F59E0B]/20 group-hover:border-[#F59E0B]/50 flex items-center justify-center text-[var(--text-muted)] group-hover:text-[#F59E0B] transition-colors">
                  <Plus size={18} />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--text-primary)]">Add Title to Slot {idx + 1}</p>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">Search Movies, TV, Anime &amp; Donghua</p>
                </div>
              </button>
            );
          }

          const badge = getMediaBadge(item);
          return (
            <div
              key={`${item.id}-${idx}`}
              data-testid={`compare-slot-${idx}`}
              className="rounded-3xl cinema-surface p-4 flex flex-col justify-between gap-4 relative overflow-hidden"
            >
              <div className="flex items-start gap-3.5">
                <button
                  type="button"
                  onClick={() => onSelectMovie(item)}
                  className="w-20 aspect-[2/3] rounded-xl overflow-hidden shrink-0 border border-[var(--border-subtle)] cursor-pointer"
                >
                  <SafeImage
                    src={item.posterUrl}
                    alt={item.title}
                    fallbackTitle={item.title}
                    aspectRatioClass="w-full h-full"
                    className="w-full h-full object-cover"
                  />
                </button>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase tracking-wider',
                        badge.className
                      )}
                    >
                      {badge.label}
                    </span>
                    <button
                      type="button"
                      data-testid={`compare-remove-slot-${idx}`}
                      onClick={() => handleClearSlot(idx)}
                      aria-label={`Remove ${item.title} from slot ${idx + 1}`}
                      className="p-1 rounded-full bg-black/30 hover:bg-[#E11D48] text-[var(--text-muted)] hover:text-white transition-colors cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </div>

                  <h2
                    onClick={() => onSelectMovie(item)}
                    className="font-editorial text-base font-bold text-[var(--text-primary)] hover:text-[#F59E0B] line-clamp-2 cursor-pointer"
                  >
                    {item.title}
                  </h2>

                  <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--text-muted)]">
                    <span>{item.releaseYear}</span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 text-[#F59E0B]">
                      <Star size={11} className="fill-[#F59E0B]" />
                      {item.rating.toFixed(1)}
                    </span>
                    <span>•</span>
                    <span className="text-emerald-400">{item.matchScore}% match</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => onPlayMovie(item)}
                  className="flex-1 py-2 px-3 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play size={12} fill="currentColor" />
                  <span>Watch Now</span>
                </button>
                <button
                  type="button"
                  data-testid={`compare-change-slot-${idx}`}
                  onClick={() => openPickerForSlot(idx)}
                  className="py-2 px-3 rounded-xl bg-white/5 hover:bg-white/15 border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeftRight size={12} />
                  <span>Change Title</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Shared Genre Summary Banner */}
      {activeSlots.length >= 2 && (
        <div className="p-4 rounded-2xl cinema-surface flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-mono uppercase tracking-wider text-emerald-400 font-semibold flex items-center gap-1.5">
            <Film size={13} />
            Shared Genres:
          </span>
          {sharedGenres.length > 0 ? (
            sharedGenres.map((genre) => (
              <span
                key={genre}
                className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-xs font-semibold text-emerald-300"
              >
                {genre}
              </span>
            ))
          ) : (
            <span className="text-xs text-[var(--text-muted)]">Distinct genre blend across selected titles</span>
          )}
        </div>
      )}

      {/* Enhanced Comparison Matrix */}
      {activeSlots.length >= 2 ? (
        <div className="space-y-4">
          {/* Metric Comparison Rows with Visual Bars & Gold Winners */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* IMDb / TMDB Rating */}
            <div className="p-4 rounded-2xl cinema-surface space-y-3">
              <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">
                <span className="flex items-center gap-1.5">
                  <Star size={13} className="text-[#F59E0B]" />
                  <span>Audience Rating</span>
                </span>
                <span>Winner in Gold</span>
              </div>
              {activeSlots.map((item) => {
                const isWinner = item.rating === maxRating && maxRating > 0;
                const pct = Math.min(100, Math.round((item.rating / 10) * 100));
                return (
                  <div key={`rate-${item.id}`} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className={cn('font-semibold truncate max-w-[60%]', isWinner ? 'text-[#F59E0B]' : 'text-[var(--text-primary)]')}>
                        {item.title}
                      </span>
                      <span className="font-mono font-bold inline-flex items-center gap-1">
                        {isWinner && <Trophy size={12} className="text-[#F59E0B]" />}
                        <span className={isWinner ? 'text-[#F59E0B]' : 'text-[var(--text-primary)]'}>
                          {item.rating.toFixed(1)} / 10
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className={cn('h-full rounded-full transition-all', isWinner ? 'bg-[#F59E0B]' : 'bg-white/35')}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Personal Match % */}
            <div className="p-4 rounded-2xl cinema-surface space-y-3">
              <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">
                <span className="flex items-center gap-1.5">
                  <Sparkles size={13} className="text-[#E11D48]" />
                  <span>Personal Taste Match %</span>
                </span>
                <span>Profile Synced</span>
              </div>
              {activeSlots.map((item) => {
                const isWinner = item.matchScore === maxMatch && maxMatch > 0;
                return (
                  <div key={`match-${item.id}`} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className={cn('font-semibold truncate max-w-[60%]', isWinner ? 'text-[#F59E0B]' : 'text-[var(--text-primary)]')}>
                        {item.title}
                      </span>
                      <span className="font-mono font-bold inline-flex items-center gap-1">
                        {isWinner && <Trophy size={12} className="text-[#F59E0B]" />}
                        <span className={isWinner ? 'text-[#F59E0B]' : 'text-emerald-400'}>
                          {item.matchScore}%
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className={cn('h-full rounded-full transition-all', isWinner ? 'bg-[#F59E0B]' : 'bg-emerald-500/70')}
                        style={{ width: `${item.matchScore}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Runtime / Episode Length */}
            <div className="p-4 rounded-2xl cinema-surface space-y-3">
              <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">
                <span className="flex items-center gap-1.5">
                  <Clock size={13} className="text-sky-400" />
                  <span>Runtime / Ep Duration</span>
                </span>
              </div>
              {activeSlots.map((item) => {
                const mins = item.runtimeMins || 0;
                const isWinner = mins === maxRuntime && maxRuntime > 0;
                const pct = maxRuntime > 0 ? Math.min(100, Math.round((mins / maxRuntime) * 100)) : 20;
                return (
                  <div key={`runtime-${item.id}`} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--text-primary)] truncate max-w-[60%]">{item.title}</span>
                      <span className={cn('font-mono', isWinner ? 'text-[#F59E0B] font-bold' : 'text-[var(--text-muted)]')}>
                        {mins > 0 ? `${mins}m` : 'Series / N/A'}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className={cn('h-full rounded-full', isWinner ? 'bg-[#F59E0B]' : 'bg-sky-400/60')}
                        style={{ width: `${mins > 0 ? pct : 15}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Release Year + Quality Badges */}
            <div className="p-4 rounded-2xl cinema-surface space-y-3">
              <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">
                <span className="flex items-center gap-1.5">
                  <Calendar size={13} className="text-violet-400" />
                  <span>Release Year &amp; Format</span>
                </span>
              </div>
              {activeSlots.map((item) => {
                const isNewest = item.releaseYear === maxYear && maxYear > 0;
                return (
                  <div
                    key={`year-${item.id}`}
                    className="flex items-center justify-between gap-2 py-1.5 border-b border-[var(--border-subtle)] last:border-0 text-xs"
                  >
                    <span className="font-semibold text-[var(--text-primary)] truncate">{item.title}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <RatingBadges
                        rating={item.rating}
                        imdbRating={item.imdbRating}
                        rtCriticsScore={item.rtCriticsScore}
                        compact={true}
                      />
                      <span className={cn('font-mono px-2 py-0.5 rounded-md border', isNewest ? 'border-[#F59E0B]/40 text-[#F59E0B] bg-[#F59E0B]/10 font-bold' : 'border-[var(--border-subtle)] text-[var(--text-muted)]')}>
                        {item.releaseYear}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Genre Breakdown + Shared Cast */}
          <div className="rounded-3xl cinema-surface p-5 space-y-4">
            <h3 className="text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Genres &amp; Top Billing Comparison
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {activeSlots.map((item) => (
                <div key={`detail-${item.id}`} className="p-3.5 rounded-2xl bg-black/25 border border-[var(--border-subtle)] space-y-2.5">
                  <p className="text-xs font-bold text-[var(--text-primary)] truncate">{item.title}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(item.genres || []).slice(0, 5).map((g) => {
                      const isShared = sharedGenreSet.has(g.toLowerCase());
                      return (
                        <span
                          key={g}
                          className={cn(
                            'px-2 py-0.5 rounded-full text-[10px] font-mono border',
                            isShared
                              ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300 font-semibold'
                              : 'bg-white/5 border-[var(--border-subtle)] text-[var(--text-muted)]'
                          )}
                        >
                          {g}
                        </span>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                    <span className="text-[var(--text-primary)] font-semibold">Cast: </span>
                    {(item.cast || []).slice(0, 4).join(', ') || 'Loading cast...'}
                  </p>
                </div>
              ))}
            </div>

            {sharedCast.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-center gap-2 text-xs text-[#F59E0B]">
                <Users size={15} className="shrink-0" />
                <span>
                  <strong>Shared Cast / Crew Overlap:</strong> {sharedCast.join(', ')}
                </span>
              </div>
            )}
          </div>

          {/* Semantic Quick Spec Table */}
          <div className="rounded-3xl cinema-surface overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-black/20">
                  <th className="p-3.5 font-mono uppercase tracking-wider text-[11px] text-[var(--text-muted)] w-40">
                    Metric
                  </th>
                  {activeSlots.map((item) => (
                    <th key={`th-${item.id}`} className="p-3.5 font-editorial text-sm font-bold text-[var(--text-primary)]">
                      {item.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                <tr>
                  <td className="p-3.5 font-mono text-[11px] text-[var(--text-muted)]">Media Type</td>
                  {activeSlots.map((item) => (
                    <td key={`mt-${item.id}`} className="p-3.5 font-mono text-[var(--text-primary)]">
                      {getMediaBadge(item).label}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3.5 font-mono text-[11px] text-[var(--text-muted)]">Rating</td>
                  {activeSlots.map((item) => (
                    <td key={`rt-${item.id}`} className="p-3.5 font-mono-numbers text-[var(--accent-amber)] font-semibold">
                      ★ {item.rating.toFixed(1)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3.5 font-mono text-[11px] text-[var(--text-muted)]">Match %</td>
                  {activeSlots.map((item) => (
                    <td key={`mc-${item.id}`} className="p-3.5 font-mono-numbers text-emerald-400 font-semibold">
                      {item.matchScore}%
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-3.5 font-mono text-[11px] text-[var(--text-muted)]">Runtime</td>
                  {activeSlots.map((item) => (
                    <td key={`rn-${item.id}`} className="p-3.5 font-mono text-[var(--text-primary)]">
                      {item.runtimeMins ? `${item.runtimeMins}m` : 'Series'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="p-10 rounded-3xl cinema-surface text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Select at least 2 titles above to compare side-by-side
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Use any slot&apos;s Change Title or Add Title button to search across Movies, TV, Anime, and Donghua.
          </p>
        </div>
      )}

      {/* Dedicated Centered Title Picker Modal (Zero Slot Overlap) */}
      {pickerSlotIdx !== null && (
        <div
          data-testid="compare-picker-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in"
          onClick={() => setPickerSlotIdx(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-3xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#F59E0B]">
                  Compare Slot {pickerSlotIdx + 1}
                </span>
                <h3 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
                  Pick a Movie, TV Series, Anime, or Donghua
                </h3>
              </div>
              <button
                type="button"
                data-testid="compare-picker-close-btn"
                onClick={() => setPickerSlotIdx(null)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/10 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Search Input & Type Chips */}
            <div className="p-4 border-b border-[var(--border-subtle)] space-y-3 bg-[var(--bg-surface)]/50">
              <div className="relative">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  autoFocus
                  data-testid="compare-picker-input"
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder="Type title name (e.g. Solo Leveling, Inception, Dark, Soul Land)..."
                  className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#F59E0B]"
                />
                {searchingRemote && (
                  <Loader2 size={15} className="animate-spin absolute right-3.5 top-1/2 -translate-y-1/2 text-[#F59E0B]" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'movie', label: 'Movies' },
                    { id: 'tv', label: 'TV' },
                    { id: 'anime', label: 'Anime' },
                    { id: 'donghua', label: 'Donghua' },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    data-testid={`compare-filter-${chip.id}`}
                    onClick={() => setPickerType(chip.id)}
                    className={cn(
                      'px-3 py-1 rounded-full text-xs font-mono font-semibold cursor-pointer transition-colors border',
                      pickerType === chip.id
                        ? 'bg-[#E11D48] border-[#E11D48] text-white'
                        : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Search Candidates List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {pickerCandidates.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                  {searchingRemote ? 'Searching catalog...' : 'No matching titles found for this filter.'}
                </div>
              ) : (
                pickerCandidates.map((item) => {
                  const badge = getMediaBadge(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid="compare-picker-option"
                      onClick={() => handleSelectPickerItem(item)}
                      className="w-full flex items-center gap-3 p-2.5 rounded-2xl hover:bg-white/10 transition-colors text-left cursor-pointer border border-transparent hover:border-[var(--border-subtle)]"
                    >
                      <div className="w-10 h-14 rounded-lg overflow-hidden shrink-0 bg-black/40 border border-[var(--border-subtle)]">
                        <SafeImage
                          src={item.posterUrl}
                          alt={item.title}
                          fallbackTitle={item.title}
                          aspectRatioClass="w-full h-full"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {item.title}
                          </span>
                          <span
                            className={cn(
                              'px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold shrink-0',
                              badge.className
                            )}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                          {item.releaseYear} • {(item.genres || []).slice(0, 3).join(', ')} • ★ {item.rating.toFixed(1)}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
