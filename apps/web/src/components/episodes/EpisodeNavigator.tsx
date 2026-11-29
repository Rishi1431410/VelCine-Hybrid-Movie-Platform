import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Calendar,
  Check,
  Grid3x3,
  LayoutGrid,
  Play,
  RotateCcw,
  Search,
} from 'lucide-react';
import { SafeImage } from '../common/SafeImage';
import { cn } from '../../lib/utils';

export interface NavigatorEpisode {
  id: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  overview: string;
  thumbnailUrl?: string;
  airDate?: string;
  runtimeMins?: number;
  isWatched?: boolean;
  progressPercent?: number;
}

interface EpisodeNavigatorProps {
  episodes: NavigatorEpisode[];
  isAnime?: boolean;
  activeEpisodeNumber?: number;
  activeSeasonNumber?: number;
  defaultRuntimeMins?: number;
  compactDrawer?: boolean;
  onSelectEpisode: (ep: NavigatorEpisode) => void;
  onToggleWatched?: (ep: NavigatorEpisode) => void;
}

const CHUNK_SIZE = 50;

export function EpisodeNavigator({
  episodes,
  isAnime = false,
  activeEpisodeNumber,
  activeSeasonNumber,
  defaultRuntimeMins = 24,
  compactDrawer = false,
  onSelectEpisode,
  onToggleWatched,
}: EpisodeNavigatorProps) {
  const [viewMode, setViewMode] = useState<'grid' | 'cards'>(() =>
    episodes.length > 30 ? 'grid' : 'cards'
  );
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [searchInput, setSearchInput] = useState('');
  const [activeChunkIndex, setActiveChunkIndex] = useState(0);
  const [highlightedEp, setHighlightedEp] = useState<number | null>(null);
  const [userChangedView, setUserChangedView] = useState(false);

  // Auto-switch default view mode when episode count crosses threshold (unless user toggled)
  useEffect(() => {
    if (!userChangedView) {
      setViewMode(episodes.length > 30 ? 'grid' : 'cards');
    }
  }, [episodes.length, userChangedView]);

  const sortedEpisodes = useMemo(() => {
    const base = [...episodes].sort((a, b) => a.episodeNumber - b.episodeNumber);
    return sortOrder === 'desc' ? base.reverse() : base;
  }, [episodes, sortOrder]);

  const numericQuery = useMemo(() => {
    const clean = searchInput.trim();
    return /^\d+$/.test(clean) ? Number(clean) : null;
  }, [searchInput]);

  // Text filter applies when user enters non-numeric search text
  const textFilteredEpisodes = useMemo(() => {
    const clean = searchInput.trim().toLowerCase();
    if (!clean || numericQuery !== null) return sortedEpisodes;
    return sortedEpisodes.filter(
      (ep) =>
        ep.title.toLowerCase().includes(clean) ||
        ep.overview.toLowerCase().includes(clean) ||
        String(ep.episodeNumber).includes(clean)
    );
  }, [sortedEpisodes, searchInput, numericQuery]);

  const totalCount = textFilteredEpisodes.length;
  const usesChunks = totalCount > 25;

  const chunks = useMemo(() => {
    if (!usesChunks) {
      return [
        {
          index: 0,
          label: `1–${Math.max(1, totalCount)}`,
          items: textFilteredEpisodes,
        },
      ];
    }
    const list: Array<{ index: number; label: string; items: NavigatorEpisode[] }> = [];
    for (let i = 0; i < totalCount; i += CHUNK_SIZE) {
      const slice = textFilteredEpisodes.slice(i, i + CHUNK_SIZE);
      const firstEp = slice[0]?.episodeNumber ?? i + 1;
      const lastEp = slice[slice.length - 1]?.episodeNumber ?? i + slice.length;
      const label = sortOrder === 'asc' ? `${firstEp}–${lastEp}` : `${firstEp}–${lastEp}`;
      list.push({ index: list.length, label, items: slice });
    }
    return list;
  }, [textFilteredEpisodes, totalCount, usesChunks, sortOrder]);

  useEffect(() => {
    if (activeChunkIndex >= chunks.length) {
      setActiveChunkIndex(0);
    }
  }, [chunks.length, activeChunkIndex]);

  const resumeCandidate = useMemo(() => {
    const inProgress = episodes.find(
      (ep) => (ep.progressPercent || 0) > 2 && !ep.isWatched
    );
    if (inProgress) return inProgress;
    const watched = episodes.filter((ep) => ep.isWatched);
    if (watched.length > 0) {
      const maxWatched = Math.max(...watched.map((w) => w.episodeNumber));
      return episodes.find((e) => e.episodeNumber === maxWatched + 1) || watched[watched.length - 1];
    }
    return null;
  }, [episodes]);

  const handleJumpSubmit = () => {
    if (numericQuery === null) return;
    const idx = sortedEpisodes.findIndex((e) => e.episodeNumber === numericQuery);
    if (idx < 0) return;
    const chunkIdx = usesChunks ? Math.floor(idx / CHUNK_SIZE) : 0;
    setActiveChunkIndex(chunkIdx);
    setHighlightedEp(numericQuery);
  };

  useEffect(() => {
    if (numericQuery !== null) {
      const idx = sortedEpisodes.findIndex((e) => e.episodeNumber === numericQuery);
      if (idx >= 0) {
        setActiveChunkIndex(usesChunks ? Math.floor(idx / CHUNK_SIZE) : 0);
        setHighlightedEp(numericQuery);
      }
    } else if (!searchInput.trim()) {
      setHighlightedEp(null);
    }
  }, [numericQuery, searchInput, sortedEpisodes, usesChunks]);

  const visibleChunk = chunks[activeChunkIndex] || chunks[0];
  const visibleEpisodes = visibleChunk?.items || [];

  return (
    <div data-testid="episode-navigator" className="space-y-3.5">
      {/* Control Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-1 min-w-[200px] max-w-sm">
          <div className="relative flex-1">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8E95A5]" />
            <input
              type="text"
              data-testid="episode-jump-input"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleJumpSubmit();
                }
              }}
              placeholder="Jump to Ep # or search title..."
              className="w-full pl-8 pr-3 py-1.5 rounded-full bg-[#12151C] border border-white/10 text-xs text-[#F4F1EA] placeholder:text-[#8E95A5] focus:outline-none focus:border-[#E11D48]"
            />
          </div>
          {numericQuery !== null && (
            <button
              type="button"
              data-testid="episode-jump-go"
              onClick={handleJumpSubmit}
              className="px-3 py-1.5 rounded-full bg-[#E11D48] hover:bg-[#be123c] text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              Go
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {resumeCandidate && (
            <button
              type="button"
              data-testid="episode-resume-btn"
              onClick={() => onSelectEpisode(resumeCandidate)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 border border-[#F59E0B]/40 text-[#F59E0B] text-xs font-semibold cursor-pointer"
            >
              <RotateCcw size={12} />
              <span>{`Resume Ep ${resumeCandidate.episodeNumber}`}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="episode-sort-toggle"
            onClick={() => {
              setSortOrder((s) => (s === 'asc' ? 'desc' : 'asc'));
              setActiveChunkIndex(0);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#12151C] hover:bg-white/10 border border-white/10 text-xs font-mono text-[#F4F1EA] cursor-pointer"
            title="Reverse Episode Order"
          >
            <ArrowDownUp size={12} className="text-[#F59E0B]" />
            <span>{sortOrder === 'asc' ? '1 → N' : 'N → 1'}</span>
          </button>

          <div
            data-testid="episode-view-toggle"
            className="inline-flex items-center p-0.5 rounded-full bg-[#12151C] border border-white/10"
          >
            <button
              type="button"
              data-testid="episode-view-grid-btn"
              onClick={() => {
                setViewMode('grid');
                setUserChangedView(true);
              }}
              aria-label="Compact Number Grid"
              title="Compact Number Grid"
              className={cn(
                'p-1.5 rounded-full transition-colors cursor-pointer',
                viewMode === 'grid' ? 'bg-[#E11D48] text-white' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
              )}
            >
              <Grid3x3 size={13} />
            </button>
            <button
              type="button"
              data-testid="episode-view-cards-btn"
              onClick={() => {
                setViewMode('cards');
                setUserChangedView(true);
              }}
              aria-label="Detailed Episode Cards"
              title="Detailed Episode Cards"
              className={cn(
                'p-1.5 rounded-full transition-colors cursor-pointer',
                viewMode === 'cards' ? 'bg-[#E11D48] text-white' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
              )}
            >
              <LayoutGrid size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Chunk Range Tabs (> 25 episodes) */}
      {usesChunks && (
        <div
          data-testid="episode-chunk-tabs"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none no-scrollbar"
        >
          {chunks.map((chunk) => (
            <button
              key={`${chunk.index}-${chunk.label}`}
              type="button"
              data-testid="episode-chunk-tab"
              onClick={() => setActiveChunkIndex(chunk.index)}
              className={cn(
                'px-3 py-1 rounded-full text-xs font-mono font-semibold whitespace-nowrap border transition-all cursor-pointer shrink-0',
                activeChunkIndex === chunk.index
                  ? 'bg-[#E11D48] text-white border-[#E11D48] shadow'
                  : 'bg-white/5 text-[#8E95A5] border-white/10 hover:text-[#F4F1EA] hover:bg-white/10'
              )}
            >
              {chunk.label}
            </button>
          ))}
        </div>
      )}

      {/* Episode Content: Compact Number Grid vs Detailed Thumbnail Cards */}
      {visibleEpisodes.length === 0 ? (
        <div className="py-8 text-center text-xs font-mono text-[#8E95A5] rounded-2xl bg-[#12151C] border border-white/5">
          No episodes matched &quot;{searchInput}&quot;.
        </div>
      ) : viewMode === 'grid' ? (
        <div
          data-testid="episode-compact-grid"
          className={cn(
            'grid gap-2',
            compactDrawer
              ? 'grid-cols-5'
              : 'grid-cols-5 sm:grid-cols-8 md:grid-cols-10'
          )}
        >
          {visibleEpisodes.map((ep) => {
            const isCurrent =
              activeEpisodeNumber === ep.episodeNumber &&
              (activeSeasonNumber === undefined || activeSeasonNumber === ep.seasonNumber);
            const isHighlighted = highlightedEp === ep.episodeNumber;
            const tooltip = `${isAnime ? 'Ep' : `S${ep.seasonNumber}:E`}${ep.episodeNumber}: ${ep.title}${
              ep.airDate ? ` (${ep.airDate})` : ''
            }`;

            return (
              <button
                key={ep.id}
                type="button"
                data-testid="episode-grid-cell"
                data-episode-number={ep.episodeNumber}
                data-highlighted={isHighlighted ? 'true' : 'false'}
                title={tooltip}
                onClick={() => onSelectEpisode(ep)}
                className={cn(
                  'relative h-11 rounded-xl font-mono-numbers text-xs font-bold transition-all cursor-pointer flex items-center justify-center border overflow-hidden',
                  isCurrent
                    ? 'bg-[#E11D48] text-white border-[#E11D48] shadow-[0_0_16px_rgba(225,29,72,0.45)]'
                    : isHighlighted
                      ? 'bg-[#F59E0B]/25 text-[#F59E0B] border-[#F59E0B] ring-2 ring-[#F59E0B]/60'
                      : ep.isWatched
                        ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25 hover:border-[#E11D48]/60'
                        : 'bg-[#12151C] text-[#F4F1EA] border-white/10 hover:border-[#E11D48] hover:bg-white/10'
                )}
              >
                <span>{ep.episodeNumber}</span>
                {ep.isWatched && !isCurrent && (
                  <Check size={10} className="absolute top-1 right-1 text-emerald-400" />
                )}
                {typeof ep.progressPercent === 'number' && ep.progressPercent > 0 && (
                  <span
                    className="absolute bottom-0 left-0 h-0.5 bg-[#E11D48]"
                    style={{ width: `${ep.progressPercent}%` }}
                  />
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div
          data-testid="episode-detailed-grid"
          className={cn(
            'grid gap-4',
            compactDrawer ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
          )}
        >
          {visibleEpisodes.map((ep) => {
            const isCurrent =
              activeEpisodeNumber === ep.episodeNumber &&
              (activeSeasonNumber === undefined || activeSeasonNumber === ep.seasonNumber);
            const isHighlighted = highlightedEp === ep.episodeNumber;
            const label = isAnime
              ? `EP ${ep.episodeNumber}`
              : `S${ep.seasonNumber} • E${ep.episodeNumber}`;

            return (
              <div
                key={ep.id}
                data-testid="episode-detail-card"
                data-episode-number={ep.episodeNumber}
                data-highlighted={isHighlighted ? 'true' : 'false'}
                onClick={() => onSelectEpisode(ep)}
                className={cn(
                  'group rounded-2xl bg-[#12151C] border overflow-hidden transition-all cursor-pointer flex',
                  compactDrawer ? 'flex-row p-2 gap-3' : 'flex-col',
                  isCurrent
                    ? 'border-[#E11D48] shadow-lg'
                    : isHighlighted
                      ? 'border-[#F59E0B] ring-2 ring-[#F59E0B]/50'
                      : 'border-white/5 hover:border-[#E11D48]/50'
                )}
              >
                <div
                  className={cn(
                    'relative aspect-video overflow-hidden bg-[#1A1D26] shrink-0',
                    compactDrawer ? 'w-28 rounded-lg' : 'w-full'
                  )}
                >
                  <SafeImage
                    src={ep.thumbnailUrl || ''}
                    alt={ep.title}
                    fallbackTitle={isAnime ? `Ep ${ep.episodeNumber}` : `S${ep.seasonNumber}:E${ep.episodeNumber}`}
                    aspectRatioClass="aspect-video"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                  <div className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-black/75 text-[10px] font-mono-numbers font-bold text-[#F4F1EA] border border-white/10">
                    {label}
                  </div>
                  {ep.isWatched && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleWatched?.(ep);
                      }}
                      className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px] font-mono flex items-center gap-1 border border-emerald-500/30"
                    >
                      <Check size={10} />
                    </button>
                  )}
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="w-10 h-10 rounded-full bg-[#E11D48] text-white flex items-center justify-center shadow-lg">
                      <Play size={16} fill="currentColor" className="translate-x-0.5" />
                    </div>
                  </div>
                  {typeof ep.progressPercent === 'number' && ep.progressPercent > 0 && (
                    <div className="absolute bottom-0 inset-x-0 h-1 bg-white/10">
                      <div className="h-full bg-[#E11D48]" style={{ width: `${ep.progressPercent}%` }} />
                    </div>
                  )}
                </div>

                <div className={cn('flex-1 flex flex-col justify-between gap-1.5 min-w-0', compactDrawer ? 'py-0.5' : 'p-3.5')}>
                  <div>
                    <h4 className="font-semibold text-xs sm:text-sm text-[#F4F1EA] group-hover:text-[#E11D48] transition-colors line-clamp-1">
                      {ep.episodeNumber}. {ep.title}
                    </h4>
                    <p className="text-[11px] sm:text-xs text-[#8E95A5] line-clamp-2 mt-0.5">{ep.overview}</p>
                  </div>
                  {!compactDrawer && (
                    <div className="flex items-center justify-between text-[10px] font-mono-numbers text-[#8E95A5]">
                      <span className="flex items-center gap-1">
                        <Calendar size={10} />
                        {ep.airDate || 'Released'}
                      </span>
                      <span>{ep.runtimeMins || defaultRuntimeMins}m</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
