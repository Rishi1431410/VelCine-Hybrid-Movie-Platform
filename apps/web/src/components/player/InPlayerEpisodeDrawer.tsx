import { useMemo } from 'react';
import { X } from 'lucide-react';
import { EpisodeNavigator, NavigatorEpisode } from '../episodes/EpisodeNavigator';

export interface EpisodeItem {
  id: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  overview: string;
  runtimeMins: number;
  thumbnailUrl: string;
  isWatched: boolean;
  progressPercent?: number;
}

interface InPlayerEpisodeDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  seriesTitle: string;
  isAnime?: boolean;
  episodes: EpisodeItem[];
  activeEpisodeId: string;
  onSelectEpisode: (ep: EpisodeItem) => void;
  onToggleWatched: (episodeId: string) => void;
}

export function InPlayerEpisodeDrawer({
  isOpen,
  onClose,
  seriesTitle,
  isAnime = false,
  episodes,
  activeEpisodeId,
  onSelectEpisode,
  onToggleWatched,
}: InPlayerEpisodeDrawerProps) {
  const activeEp = useMemo(
    () => episodes.find((e) => e.id === activeEpisodeId),
    [episodes, activeEpisodeId]
  );

  if (!isOpen) return null;

  return (
    <div
      data-testid="inplayer-episode-drawer"
      className="absolute inset-y-0 right-0 z-40 w-full sm:w-[430px] bg-[#08090C]/95 backdrop-blur-xl border-l border-white/10 shadow-2xl flex flex-col text-[#F4F1EA] animate-slide-in-right select-none"
    >
      {/* Header */}
      <div className="p-4 border-b border-white/10 flex items-center justify-between">
        <div className="min-w-0">
          <span className="text-[10px] font-mono text-[#E11D48] uppercase tracking-wider">
            Episode Selection ({episodes.length})
          </span>
          <h3 className="font-editorial text-base font-bold text-[#F4F1EA] truncate">
            {seriesTitle}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      {/* Scalable Chunked Episode Navigator */}
      <div className="flex-1 overflow-y-auto p-3.5">
        <EpisodeNavigator
          episodes={episodes}
          isAnime={isAnime}
          activeEpisodeNumber={activeEp?.episodeNumber}
          activeSeasonNumber={activeEp?.seasonNumber}
          compactDrawer
          onSelectEpisode={(ep: NavigatorEpisode) => {
            const matched = episodes.find((e) => e.id === ep.id);
            if (matched) onSelectEpisode(matched);
          }}
          onToggleWatched={(ep: NavigatorEpisode) => onToggleWatched(ep.id)}
        />
      </div>
    </div>
  );
}
