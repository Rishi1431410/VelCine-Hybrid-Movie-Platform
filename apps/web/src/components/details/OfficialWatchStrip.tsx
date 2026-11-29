import { ExternalLink, Play, Tv } from 'lucide-react';
import { FeaturedMovie } from '../hero/SpotlightHero';

interface OfficialWatchStripProps {
  movie: FeaturedMovie;
  onOpenFullTrailer?: () => void;
}

export function OfficialWatchStrip({ movie, onOpenFullTrailer }: OfficialWatchStripProps) {
  const links = movie.officialWatchLinks || [];
  const hasTrailer = Boolean(movie.trailerYoutubeId);
  if (links.length === 0 && !hasTrailer) return null;

  const isAnimeOrDonghua = movie.mediaType === 'anime' || movie.mediaSubtype === 'donghua';
  const hasRegionIn = links.some((l) => l.region === 'IN');

  return (
    <div
      data-testid="official-watch-strip"
      className="mt-4 pt-3.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#8E95A5]">
          <Tv size={12} className="text-[#F59E0B]" />
          <span>Official Platforms &amp; Trailer</span>
          {hasRegionIn && (
            <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] text-[#F4F1EA]">IN</span>
          )}
        </span>

        {links.slice(0, 6).map((lnk) => (
          <a
            key={`${lnk.provider}-${lnk.url}`}
            href={lnk.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 hover:bg-[#E11D48]/25 border border-white/10 hover:border-[#E11D48]/50 text-[11px] font-medium text-[#F4F1EA] transition-colors"
          >
            {lnk.logoUrl && (
              <img
                src={lnk.logoUrl}
                alt=""
                aria-hidden="true"
                className="w-4 h-4 rounded object-cover"
              />
            )}
            <span>{lnk.provider}</span>
            <ExternalLink size={10} className="text-[#8E95A5]" />
          </a>
        ))}

        {links.length > 0 && (
          <span className="text-[10px] text-[#8E95A5] font-mono">
            {isAnimeOrDonghua ? 'Links via AniList / MAL' : 'Availability via TMDB & JustWatch'}
          </span>
        )}
      </div>

      {hasTrailer && onOpenFullTrailer && (
        <button
          type="button"
          data-testid="watch-full-trailer-btn"
          onClick={onOpenFullTrailer}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-[#E11D48] border border-white/15 text-xs font-semibold text-[#F4F1EA] transition-colors cursor-pointer"
        >
          <Play size={12} fill="currentColor" />
          <span>Watch Full Trailer</span>
        </button>
      )}
    </div>
  );
}
