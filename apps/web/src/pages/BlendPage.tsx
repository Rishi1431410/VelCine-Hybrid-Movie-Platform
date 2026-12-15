import { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Compass,
  GitMerge,
  Loader2,
  Play,
  Plus,
  Search,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { FeaturedMovie } from '../components/hero/SpotlightHero';
import { SafeImage } from '../components/common/SafeImage';
import { BlendFusionOverlay } from '../components/blend/BlendFusionOverlay';
import { CatalogClient } from '../services/catalogClient';
import { useAmbientPosterColor } from '../context/AmbientColorContext';
import { buildHistoryQuickPairs } from '../utils/recommendationEngine';
import { cn } from '../lib/utils';

interface BlendPageProps {
  initialFirstPick?: FeaturedMovie | null;
  initialSecondPick?: FeaturedMovie | null;
  autoRunOnMount?: boolean;
  historyItems?: FeaturedMovie[];
  availableCatalog: FeaturedMovie[];
  onPlayMovie: (movie: FeaturedMovie) => void;
  onSelectMovie: (movie: FeaturedMovie) => void;
  onToggleWatchlist: (movie: FeaturedMovie) => void;
  onStartWatchParty: (movie: FeaturedMovie) => void;
  onOpenMovieMap: (movie: FeaturedMovie) => void;
}

const PRESET_PAIRS = [
  {
    label: 'Interstellar + Dark',
    subtitle: 'Cosmic time dilation meets German mystery puzzles',
    queryA: 'Interstellar',
    fallbackIdA: 'tmdb_157336',
    queryB: 'Dark',
    fallbackIdB: 'tmdb_70523',
  },
  {
    label: 'Solo Leveling + John Wick',
    subtitle: 'Relentless precision leveling & stylish choreography',
    queryA: 'Solo Leveling',
    fallbackIdA: 'anilist_151807',
    queryB: 'John Wick',
    fallbackIdB: 'tmdb_245891',
  },
  {
    label: '3 Idiots + Walter Mitty',
    subtitle: 'Uplifting self-discovery & heartfelt adventure',
    queryA: '3 Idiots',
    fallbackIdA: 'tmdb_20453',
    queryB: 'Secret Life of Walter Mitty',
    fallbackIdB: 'tmdb_116745',
  },
];

export function BlendPage({
  initialFirstPick,
  initialSecondPick,
  autoRunOnMount = false,
  historyItems = [],
  availableCatalog,
  onPlayMovie,
  onSelectMovie,
  onToggleWatchlist,
  onStartWatchParty,
  onOpenMovieMap,
}: BlendPageProps) {
  const [pickA, setPickA] = useState<FeaturedMovie | null>(initialFirstPick || availableCatalog[0] || null);
  const [pickB, setPickB] = useState<FeaturedMovie | null>(initialSecondPick || availableCatalog[1] || null);
  const [queryA, setQueryA] = useState('');
  const [queryB, setQueryB] = useState('');
  const [resultsA, setResultsA] = useState<FeaturedMovie[]>([]);
  const [resultsB, setResultsB] = useState<FeaturedMovie[]>([]);
  const [mediaFilter, setMediaFilter] = useState<'all' | 'movie' | 'tv' | 'anime'>('all');
  const [blendedResults, setBlendedResults] = useState<
    Array<FeaturedMovie & { blendScore: number; pickAShare: number; pickBShare: number; blendReason: string }>
  >([]);
  const [isBlending, setIsBlending] = useState(false);
  const [hasBlendedOnce, setHasBlendedOnce] = useState(false);
  const [showFusionOverlay, setShowFusionOverlay] = useState(false);
  const [isBlendApiDone, setIsBlendApiDone] = useState(true);
  const { setHoverPosterAccent, clearHoverAccent } = useAmbientPosterColor();

  const historyQuickPairs = useMemo(
    () => buildHistoryQuickPairs(historyItems, availableCatalog),
    [historyItems, availableCatalog]
  );

  useEffect(() => {
    if (initialFirstPick) setPickA(initialFirstPick);
    if (initialSecondPick) setPickB(initialSecondPick);
    if (autoRunOnMount && initialFirstPick && initialSecondPick) {
      void runBlend(initialFirstPick, initialSecondPick, mediaFilter);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFirstPick?.id, initialSecondPick?.id, autoRunOnMount]);

  useEffect(() => {
    if (!queryA.trim()) {
      setResultsA([]);
      return;
    }
    const cleanLower = queryA.trim().toLowerCase();
    const localHits = availableCatalog.filter((c) => c.title.toLowerCase().includes(cleanLower)).slice(0, 4);
    const t = setTimeout(() => {
      CatalogClient.searchCatalog(queryA)
        .then((r) => {
          const merged = [...r];
          for (const lh of localHits) {
            if (!merged.some((x) => x.id === lh.id)) merged.push(lh);
          }
          setResultsA(merged.slice(0, 8));
        })
        .catch(() => setResultsA(localHits));
    }, 220);
    return () => clearTimeout(t);
  }, [queryA, availableCatalog]);

  useEffect(() => {
    if (!queryB.trim()) {
      setResultsB([]);
      return;
    }
    const cleanLower = queryB.trim().toLowerCase();
    const localHits = availableCatalog.filter((c) => c.title.toLowerCase().includes(cleanLower)).slice(0, 4);
    const t = setTimeout(() => {
      CatalogClient.searchCatalog(queryB)
        .then((r) => {
          const merged = [...r];
          for (const lh of localHits) {
            if (!merged.some((x) => x.id === lh.id)) merged.push(lh);
          }
          setResultsB(merged.slice(0, 8));
        })
        .catch(() => setResultsB(localHits));
    }, 220);
    return () => clearTimeout(t);
  }, [queryB, availableCatalog]);

  const runBlend = async (
    a: FeaturedMovie | null,
    b: FeaturedMovie | null,
    filter = mediaFilter,
    animateFusion = true
  ) => {
    if (!a || !b) return;
    setIsBlending(true);
    setHasBlendedOnce(true);
    setIsBlendApiDone(false);
    if (animateFusion) {
      setShowFusionOverlay(true);
    }
    try {
      const idA = (a.mediaType === 'movie' || a.mediaType === 'tv') && a.externalIds?.tmdb ? `tmdb_${a.externalIds.tmdb}` : a.id;
      const idB = (b.mediaType === 'movie' || b.mediaType === 'tv') && b.externalIds?.tmdb ? `tmdb_${b.externalIds.tmdb}` : b.id;
      const res = await CatalogClient.computeBlend({
        firstId: idA,
        secondId: idB,
        mediaTypeFilter: filter,
        limit: 15,
      });
      setBlendedResults(res.results);
    } finally {
      setIsBlending(false);
      setIsBlendApiDone(true);
    }
  };

  const applyPreset = async (preset: (typeof PRESET_PAIRS)[number]) => {
    setIsBlending(true);
    const resolvePresetPick = async (q: string, fallbackId: string): Promise<FeaturedMovie | null> => {
      const kind: 'movie' | 'tv' | 'anime' = fallbackId.startsWith('anilist_')
        ? 'anime'
        : fallbackId === 'tmdb_70523'
          ? 'tv'
          : 'movie';
      const cleanId = fallbackId.replace(/^tmdb_/, '');
      const localMatch = availableCatalog.find(
        (m) =>
          m.id === fallbackId ||
          m.externalIds?.tmdb === cleanId ||
          (m.externalIds?.anilist && `anilist_${m.externalIds.anilist}` === fallbackId) ||
          m.title.toLowerCase().trim() === q.toLowerCase().trim()
      );
      if (localMatch) return localMatch;

      const byId = await CatalogClient.fetchItemById(fallbackId, kind).catch(() => null);
      if (byId) return byId;

      const found = await CatalogClient.searchCatalog(q).catch(() => []);
      const exact = found.find((x) => x.title.toLowerCase().trim() === q.toLowerCase().trim());
      return exact || found[0] || CatalogClient.fetchDetails(kind, fallbackId);
    };
    const [a, b] = await Promise.all([
      resolvePresetPick(preset.queryA, preset.fallbackIdA),
      resolvePresetPick(preset.queryB, preset.fallbackIdB),
    ]);
    if (a) setPickA(a);
    if (b) setPickB(b);
    if (a && b) {
      await runBlend(a, b, mediaFilter);
    } else {
      setIsBlending(false);
    }
  };

  return (
    <div data-testid="blend-page" className="w-full max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-8 animate-fade-in">
      <BlendFusionOverlay
        isOpen={showFusionOverlay}
        pickA={pickA}
        pickB={pickB}
        isApiDone={isBlendApiDone}
        onCompleteOrSkip={() => setShowFusionOverlay(false)}
      />
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-widest text-[#F59E0B]">
            <GitMerge size={12} />
            Dual-Profile ML Consensus
          </span>
          <h1 className="font-editorial text-3xl sm:text-4xl font-extrabold text-[#F4F1EA] mt-1">
            Find what sits between two titles
          </h1>
          <p className="text-xs sm:text-sm text-[#8E95A5] mt-1">
            Pick any two movies, TV shows, or anime in any mix — perfect when two friends or a couple can&apos;t agree.
          </p>
        </div>

        {/* Media Type Output Filter */}
        <div className="flex items-center gap-1.5 p-1 rounded-full bg-[#12151C] border border-white/10 self-start">
          {(['all', 'movie', 'tv', 'anime'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                setMediaFilter(f);
                if (hasBlendedOnce) void runBlend(pickA, pickB, f);
              }}
              className={cn(
                'px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer uppercase font-mono',
                mediaFilter === f ? 'bg-[#E11D48] text-white' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
              )}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Dual Picker Columns + Center Plus Emblem */}
      <div className="grid grid-cols-1 lg:grid-cols-11 gap-4 items-stretch">
        {/* Pick A */}
        <div className="lg:col-span-5 rounded-3xl cinema-surface p-4 sm:p-5 space-y-4 relative z-20">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#F59E0B] font-semibold">
              First pick
            </span>
            <div className="relative flex-1 max-w-xs">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8E95A5]" />
              <input
                type="text"
                data-testid="blend-search-a"
                value={queryA}
                onChange={(e) => setQueryA(e.target.value)}
                placeholder="Search any movie, show, anime..."
                className="w-full pl-8 pr-3 py-1.5 rounded-full bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] placeholder:text-[#8E95A5] focus:outline-none focus:border-[#F59E0B]"
              />
              {resultsA.length > 0 && (
                <div className="absolute inset-x-0 top-full mt-1.5 rounded-2xl bg-[#12151C] border border-white/15 shadow-2xl p-1.5 z-40 max-h-72 overflow-y-auto">
                  {resultsA.map((item) => {
                    const typeBadge =
                      item.mediaSubtype === 'donghua' || item.originCountry === 'CN'
                        ? 'DONGHUA'
                        : item.mediaType === 'anime'
                          ? 'ANIME'
                          : item.mediaType === 'tv' || item.mediaType === 'series'
                            ? 'TV'
                            : 'MOVIE';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setPickA(item);
                          setQueryA('');
                          setResultsA([]);
                        }}
                        className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-white/10 text-left cursor-pointer"
                      >
                        <div className="w-7 h-10 rounded overflow-hidden shrink-0 bg-black/50 border border-white/10">
                          <SafeImage
                            src={item.posterUrl}
                            alt={item.title}
                            fallbackTitle={item.title}
                            aspectRatioClass="w-full h-full"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <span className="text-xs font-semibold text-[#F4F1EA] truncate flex-1">{item.title}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-mono text-[#F59E0B] shrink-0">
                          {typeBadge}
                        </span>
                        <span className="text-[10px] font-mono text-[#8E95A5] shrink-0">{item.releaseYear}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {pickA && (
            <div className="relative rounded-2xl overflow-hidden border border-white/10 min-h-[200px] flex items-end p-4 bg-[#08090C]">
              <div
                className="absolute inset-0 bg-cover bg-center opacity-50"
                style={{ backgroundImage: `url(${pickA.backdropUrl || pickA.posterUrl})` }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#08090C] via-[#08090C]/70 to-transparent" />
              <div className="relative z-10 flex items-end gap-3.5 w-full">
                <div className="w-20 aspect-[2/3] rounded-xl overflow-hidden border border-white/15 shrink-0">
                  <SafeImage
                    src={pickA.posterUrl}
                    alt={pickA.title}
                    fallbackTitle={pickA.title}
                    aspectRatioClass="w-full h-full"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-white/10 text-[#F59E0B]">
                    {pickA.mediaType || 'movie'} • {pickA.releaseYear}
                  </span>
                  <h2 className="font-editorial text-lg font-bold text-[#F4F1EA] truncate">{pickA.title}</h2>
                  <p className="text-[11px] text-[#8E95A5] line-clamp-2">{pickA.overview}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Center Plus Divider */}
        <div className="lg:col-span-1 flex items-center justify-center py-2">
          <div className="w-11 h-11 rounded-full bg-[#12151C] border border-[#F59E0B]/40 flex items-center justify-center text-[#F59E0B] shadow-[0_0_24px_rgba(245,158,11,0.2)]">
            <Plus size={20} />
          </div>
        </div>

        {/* Pick B */}
        <div className="lg:col-span-5 rounded-3xl cinema-surface p-4 sm:p-5 space-y-4 relative z-20">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#E11D48] font-semibold">
              Second pick
            </span>
            <div className="relative flex-1 max-w-xs">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8E95A5]" />
              <input
                type="text"
                data-testid="blend-search-b"
                value={queryB}
                onChange={(e) => setQueryB(e.target.value)}
                placeholder="Search second title..."
                className="w-full pl-8 pr-3 py-1.5 rounded-full bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] placeholder:text-[#8E95A5] focus:outline-none focus:border-[#E11D48]"
              />
              {resultsB.length > 0 && (
                <div className="absolute inset-x-0 top-full mt-1.5 rounded-2xl bg-[#12151C] border border-white/15 shadow-2xl p-1.5 z-40 max-h-72 overflow-y-auto">
                  {resultsB.map((item) => {
                    const typeBadge =
                      item.mediaSubtype === 'donghua' || item.originCountry === 'CN'
                        ? 'DONGHUA'
                        : item.mediaType === 'anime'
                          ? 'ANIME'
                          : item.mediaType === 'tv' || item.mediaType === 'series'
                            ? 'TV'
                            : 'MOVIE';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setPickB(item);
                          setQueryB('');
                          setResultsB([]);
                        }}
                        className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-white/10 text-left cursor-pointer"
                      >
                        <div className="w-7 h-10 rounded overflow-hidden shrink-0 bg-black/50 border border-white/10">
                          <SafeImage
                            src={item.posterUrl}
                            alt={item.title}
                            fallbackTitle={item.title}
                            aspectRatioClass="w-full h-full"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <span className="text-xs font-semibold text-[#F4F1EA] truncate flex-1">{item.title}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-mono text-[#E11D48] shrink-0">
                          {typeBadge}
                        </span>
                        <span className="text-[10px] font-mono text-[#8E95A5] shrink-0">{item.releaseYear}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {pickB && (
            <div className="relative rounded-2xl overflow-hidden border border-white/10 min-h-[200px] flex items-end p-4 bg-[#08090C]">
              <div
                className="absolute inset-0 bg-cover bg-center opacity-50"
                style={{ backgroundImage: `url(${pickB.backdropUrl || pickB.posterUrl})` }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#08090C] via-[#08090C]/70 to-transparent" />
              <div className="relative z-10 flex items-end gap-3.5 w-full">
                <div className="w-20 aspect-[2/3] rounded-xl overflow-hidden border border-white/15 shrink-0">
                  <SafeImage
                    src={pickB.posterUrl}
                    alt={pickB.title}
                    fallbackTitle={pickB.title}
                    aspectRatioClass="w-full h-full"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-white/10 text-[#E11D48]">
                    {pickB.mediaType || 'movie'} • {pickB.releaseYear}
                  </span>
                  <h2 className="font-editorial text-lg font-bold text-[#F4F1EA] truncate">{pickB.title}</h2>
                  <p className="text-[11px] text-[#8E95A5] line-clamp-2">{pickB.overview}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Blend CTA + Preset Inspiration Pairs */}
      <div className="flex flex-col items-center gap-5">
        <button
          type="button"
          data-testid="blend-submit-btn"
          disabled={!pickA || !pickB || isBlending}
          onClick={() => void runBlend(pickA, pickB, mediaFilter)}
          className="px-8 py-3.5 rounded-full bg-gradient-to-r from-[#E11D48] to-[#F59E0B] text-white font-bold text-sm shadow-[0_12px_36px_rgba(225,29,72,0.4)] hover:brightness-110 transition-all cursor-pointer flex items-center gap-2.5 disabled:opacity-50"
        >
          {isBlending ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
          <span>{isBlending ? 'Blending Taste Profiles...' : 'Blend Them'}</span>
        </button>

        {historyQuickPairs.length > 0 && (
          <div data-testid="blend-history-pairs" className="w-full space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
              Picked From Your Watch History
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {historyQuickPairs.map((pair) => (
                <button
                  key={pair.id}
                  type="button"
                  onClick={() => {
                    setPickA(pair.pickA);
                    setPickB(pair.pickB);
                    void runBlend(pair.pickA, pair.pickB, mediaFilter);
                  }}
                  className="p-4 rounded-2xl cinema-surface border-emerald-500/25 hover:border-emerald-400/60 text-left transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-semibold text-[#F4F1EA] group-hover:text-emerald-300 truncate">
                      {pair.label}
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400 shrink-0">Blend History</span>
                  </div>
                  <p className="text-[11px] text-[#8E95A5] truncate">{pair.subtitle}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-3">
          {PRESET_PAIRS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              data-testid="blend-preset-btn"
              onClick={() => void applyPreset(preset)}
              className="p-4 rounded-2xl cinema-surface hover:border-[#F59E0B]/40 text-left transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-semibold text-[#F4F1EA] group-hover:text-[#F59E0B]">
                  {preset.label}
                </span>
                <span className="text-[10px] font-mono text-[#F59E0B]">Try this · tap to use</span>
              </div>
              <p className="text-[11px] text-[#8E95A5]">{preset.subtitle}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Ranked Blended Results Grid */}
      {hasBlendedOnce && (
        <section data-testid="blend-results-grid" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl font-bold text-[#F4F1EA]">
              Blended Matches ({blendedResults.length})
            </h2>
            {pickA && pickB && (
              <span className="text-xs font-mono text-[#8E95A5]">
                Bridging {pickA.title} + {pickB.title}
              </span>
            )}
          </div>

          {blendedResults.length === 0 && !isBlending ? (
            <div className="p-10 rounded-3xl cinema-surface text-center text-sm text-[#8E95A5]">
              No matching bridge titles found under the current filter. Try switching filter to ALL or picking another pair.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {blendedResults.map((item) => (
                <div
                  key={item.id}
                  data-testid="blend-result-card"
                  onMouseEnter={() => setHoverPosterAccent(item.posterUrl, item.genres)}
                  onMouseLeave={() => clearHoverAccent()}
                  className="group rounded-2xl cinema-surface hover:border-[#F59E0B]/50 p-3 flex flex-col gap-3 transition-all"
                >
                  <div
                    onClick={() => onSelectMovie(item)}
                    className="relative w-full aspect-[2/3] rounded-xl overflow-hidden cursor-pointer bg-[#12151C]"
                  >
                    <SafeImage
                      src={item.posterUrl}
                      alt={item.title}
                      fallbackTitle={item.title}
                      aspectRatioClass="w-full h-full"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 border border-[#F59E0B]/40 text-[#F59E0B] text-[10px] font-mono-numbers font-bold">
                      {item.matchScore}% Blend
                    </span>
                    <span className="absolute top-2 right-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono-numbers text-[#F4F1EA]">
                      <Star size={10} className="fill-[#F59E0B] text-[#F59E0B]" />
                      {item.rating.toFixed(1)}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                    <div className="space-y-1">
                      <h3
                        onClick={() => onSelectMovie(item)}
                        className="font-editorial text-sm font-bold text-[#F4F1EA] group-hover:text-[#F59E0B] truncate cursor-pointer"
                      >
                        {item.title}
                      </h3>
                      <p
                        data-testid="blend-reason-text"
                        className="text-[11px] font-mono text-[#F59E0B]/90 line-clamp-2 min-h-[30px]"
                      >
                        {item.blendReason}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1 pt-1">
                      <button
                        type="button"
                        onClick={() => onPlayMovie(item)}
                        className="px-2 py-1 rounded-lg bg-[#E11D48] text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Play size={10} fill="currentColor" />
                        <span>Watch</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenMovieMap(item)}
                        className="px-2 py-1 rounded-lg bg-white/10 hover:bg-[#F59E0B]/20 text-[#F4F1EA] hover:text-[#F59E0B] text-[10px] flex items-center gap-1 cursor-pointer"
                      >
                        <Compass size={10} />
                        <span>Map It</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleWatchlist(item)}
                        title="Save to Watchlist"
                        className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-[#F4F1EA] text-[10px] flex items-center cursor-pointer"
                      >
                        <BookmarkPlus size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartWatchParty(item)}
                        title="Start Watch Party"
                        className="p-1 rounded-lg bg-[#F59E0B]/20 text-[#F59E0B] text-[10px] flex items-center cursor-pointer"
                      >
                        <Users size={11} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
