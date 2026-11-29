export interface RatingBadgesProps {
  rating?: number;
  imdbRating?: number;
  rtCriticsScore?: number;
  rtAudienceScore?: number;
  quality?: string;
  compact?: boolean;
}

/**
 * Crisp inline SVG rating and hardware quality pills backed strictly by real metadata.
 * Never fabricates synthetic Rotten Tomatoes or IMDb scores when metadata is absent.
 */
export function RatingBadges({
  rating,
  imdbRating,
  rtCriticsScore,
  rtAudienceScore,
  quality,
  compact = false,
}: RatingBadgesProps) {
  const displayScore = typeof imdbRating === 'number' && imdbRating > 0
    ? imdbRating
    : typeof rating === 'number' && rating > 0
      ? rating
      : undefined;

  return (
    <div className={`inline-flex flex-wrap items-center ${compact ? 'gap-1.5' : 'gap-2'} font-mono-numbers`}>
      {displayScore !== undefined && (
        <span
          title="IMDb / TMDB Score"
          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#F5C518]/15 border border-[#F5C518]/35 text-[#F4F1EA] text-[11px] font-bold"
        >
          <svg width="26" height="12" viewBox="0 0 26 12" aria-hidden="true" className="shrink-0">
            <rect width="26" height="12" rx="2.5" fill="#F5C518" />
            <text
              x="13"
              y="9"
              textAnchor="middle"
              fill="#08090C"
              fontSize="7.5"
              fontWeight="900"
              fontFamily="sans-serif"
            >
              IMDb
            </text>
          </svg>
          <span>{displayScore.toFixed(1)}</span>
        </span>
      )}

      {typeof rtCriticsScore === 'number' && rtCriticsScore > 0 && (
        <span
          title="Critics Tomatometer"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-[#F4F1EA] text-[11px] font-bold"
        >
          <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0">
            <circle cx="8" cy="9" r="6" fill={rtCriticsScore >= 60 ? '#FA320A' : '#10B981'} />
            <path d="M5 4C6.5 2.5 9.5 2.5 11 4L8 5.5Z" fill="#22C55E" />
          </svg>
          <span>{rtCriticsScore}%</span>
        </span>
      )}

      {typeof rtAudienceScore === 'number' && rtAudienceScore > 0 && (
        <span
          title="Audience Popcorn Score"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-[#F4F1EA] text-[11px] font-bold"
        >
          <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0">
            <path d="M3 6H13L11.5 14H4.5L3 6Z" fill="#F59E0B" />
            <circle cx="5.5" cy="4.5" r="2" fill="#FEF3C7" />
            <circle cx="8.5" cy="3.8" r="2.2" fill="#FEF3C7" />
            <circle cx="11" cy="5" r="1.8" fill="#FEF3C7" />
          </svg>
          <span>{rtAudienceScore}%</span>
        </span>
      )}

      {quality && (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[10px] font-bold text-[#F4F1EA] uppercase tracking-wide">
          {quality.includes('4K') && (
            <span className="w-1.5 h-1.5 rounded-full bg-[#E11D48]" />
          )}
          {quality}
        </span>
      )}
    </div>
  );
}
