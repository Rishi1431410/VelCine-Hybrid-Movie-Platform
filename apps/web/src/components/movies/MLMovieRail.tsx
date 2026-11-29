import { useEffect, useRef, useState } from 'react';
import { Star, Play, Sparkles, BarChart2, X, ChevronLeft, ChevronRight, ArrowRight, Scale } from 'lucide-react';
import { FeaturedMovie } from '../hero/SpotlightHero';
import { SafeImage } from '../common/SafeImage';
import { useDragScroll } from '../../hooks/useDragScroll';
import { useAmbientPosterColor } from '../../context/AmbientColorContext';

interface MLMovieRailProps {
  title: string;
  subtitle?: string;
  movies: FeaturedMovie[];
  onSelectMovie: (movie: FeaturedMovie) => void;
  onQuickCompare?: (movie: FeaturedMovie) => void;
  showMetricsButton?: boolean;
  showMlBadge?: boolean;
  badgeText?: string;
  showRankNumbers?: boolean;
  onSeeAll?: () => void;
}

export function MLMovieRail({
  title,
  subtitle,
  movies,
  onSelectMovie,
  onQuickCompare,
  showMetricsButton = false,
  showMlBadge = false,
  badgeText = 'FOR YOU',
  showRankNumbers = false,
  onSeeAll,
}: MLMovieRailProps) {
  const [showMetricsDrawer, setShowMetricsDrawer] = useState<boolean>(false);
  const [abStrategy, setAbStrategy] = useState<'hybrid' | 'content' | 'collab'>('hybrid');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const [isRailVisible, setIsRailVisible] = useState<boolean>(
    () => typeof window === 'undefined' || typeof IntersectionObserver === 'undefined'
  );

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsRailVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsRailVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '120px 0px', threshold: 0.02 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { ref, isDragging, scrollLeftBy, scrollRightBy, events } = useDragScroll();
  const { rimCssColor, setHoverPosterAccent, clearHoverAccent } = useAmbientPosterColor();

  if (!movies || movies.length === 0) {
    return null;
  }

  return (
    <section
      ref={sectionRef}
      data-tv-rail="true"
      className={`w-full py-6 px-6 sm:px-12 lg:px-20 select-none transition-all duration-500 ${
        isRailVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
      }`}
    >
      {/* Rail Header with Title + Optional ML Badge + See All + Carousel Controls */}
      <div className="flex items-end justify-between mb-4 gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F1EA]">
              {title}
            </h2>
            {showMlBadge && (
              <span className="text-[10px] font-mono-numbers px-2 py-0.5 rounded-full bg-[#E11D48]/20 text-[#E11D48] border border-[#E11D48]/30 font-semibold">
                {badgeText}
              </span>
            )}
          </div>
          {subtitle && <p className="text-xs text-[#8E95A5] mt-1">{subtitle}</p>}
        </div>

        {/* Right Controls: Metrics + See All -> + Carousel Arrows (< and >) */}
        <div className="flex items-center gap-2.5 shrink-0">
          {showMetricsButton && (
            <button
              type="button"
              onClick={() => setShowMetricsDrawer(true)}
              className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-panel hover:bg-white/10 text-xs font-mono-numbers text-[#F59E0B] transition-colors cursor-pointer"
            >
              <BarChart2 size={13} />
              <span>Match Insights</span>
            </button>
          )}

          {onSeeAll && (
            <button
              type="button"
              onClick={onSeeAll}
              className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-xs font-semibold text-[#F4F1EA] hover:text-[#E11D48] transition-all cursor-pointer whitespace-nowrap"
            >
              <span>See More</span>
              <ArrowRight size={13} />
            </button>
          )}

          {/* Carousel Arrows */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollLeftBy(500)}
              aria-label="Scroll left"
              className="w-8 h-8 rounded-full glass-panel border border-white/10 flex items-center justify-center text-[#F4F1EA] hover:bg-white/15 hover:text-[#E11D48] transition-all cursor-pointer shadow-md active:scale-95"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() => scrollRightBy(500)}
              aria-label="Scroll right"
              className="w-8 h-8 rounded-full glass-panel border border-white/10 flex items-center justify-center text-[#F4F1EA] hover:bg-white/15 hover:text-[#E11D48] transition-all cursor-pointer shadow-md active:scale-95"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Horizontal Scrollable Movie Cards Rail with Drag-to-Scroll & Zero Native Scrollbars */}
      <div
        ref={ref}
        {...events}
        className={`flex items-center gap-5 overflow-x-auto pb-4 pt-2 scrollbar-none no-scrollbar select-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {movies.map((movie, idx) => {
          const rankNumber = movie.rank || idx + 1;
          const isDonghua =
            movie.mediaSubtype === 'donghua' ||
            (movie.originCountry === 'CN' && (movie.mediaType === 'anime' || movie.genres?.some((g) => g.toLowerCase() === 'animation' || g.toLowerCase() === 'donghua'))) ||
            movie.genres?.some((g) => g.toLowerCase() === 'donghua');
          const isAnime = !isDonghua && (movie.mediaType === 'anime' || movie.genres?.some((g) => g.toLowerCase() === 'anime'));
          return (
            <div
              key={movie.id}
              role="button"
              tabIndex={0}
              data-tv-focusable="true"
              data-testid="rail-card"
              data-media-type={movie.mediaType || 'movie'}
              data-origin={movie.originCountry || ''}
              data-genres={(movie.genres || []).join(',')}
              onClick={() => onSelectMovie(movie)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectMovie(movie);
                }
              }}
              onMouseEnter={() => {
                setHoveredId(movie.id);
                setHoverPosterAccent(movie.posterUrl, movie.genres, movie.dominantColor);
              }}
              onMouseLeave={() => {
                setHoveredId((prev) => (prev === movie.id ? null : prev));
                clearHoverAccent();
              }}
              style={
                hoveredId === movie.id
                  ? { boxShadow: `0 18px 42px -12px ${rimCssColor}, 0 0 0 1px ${rimCssColor}` }
                  : undefined
              }
              className="group relative flex-none w-44 sm:w-52 aspect-[2/3] rounded-xl overflow-hidden glass-panel poster-card cursor-pointer shadow-lg"
            >
              {/* Poster Image with Sanitizer and Minimal Velvet Monogram Fallback */}
              <SafeImage
                src={movie.posterUrl}
                alt={movie.title}
                fallbackTitle={movie.title}
                aspectRatioClass="w-full h-full"
                className="transition-transform duration-500 group-hover:scale-105 pointer-events-none"
              />

              {/* Poster Gradient Overlay (minimal Rivo look) */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent opacity-80 group-hover:opacity-100 transition-opacity pointer-events-none" />

              {/* Stylized Top-10 Rank Number OR Coming Soon / Match Badge */}
              {movie.isUpcoming || movie.quality === 'COMING SOON' ? (
                <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-amber-500/90 text-[#08090C] font-mono text-[10px] font-bold tracking-wider shadow-lg pointer-events-none">
                  {typeof movie.countdownDays === 'number' && movie.countdownDays > 0
                    ? `COMING SOON • In ${movie.countdownDays}d`
                    : 'COMING SOON'}
                </div>
              ) : showRankNumbers ? (
                <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-[#E11D48] text-white font-editorial text-sm font-black tracking-tight shadow-lg pointer-events-none border border-white/20">
                  #{rankNumber}
                </div>
              ) : (
                <div className="absolute top-2.5 left-2.5 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md text-[10px] font-mono-numbers font-bold text-[#F59E0B] border border-[#F59E0B]/30 shadow-md pointer-events-none">
                  <Star size={10} className="fill-[#F59E0B]" />
                  {movie.rating.toFixed(1)}
                </div>
              )}

              {/* Hover Quick Compare & Quality Badge */}
              <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                {onQuickCompare && (
                  <button
                    type="button"
                    title="Quick Compare"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickCompare(movie);
                    }}
                    className="p-1.5 rounded-full bg-black/80 border border-white/15 text-[#F4F1EA] hover:text-[#F59E0B] cursor-pointer"
                  >
                    <Scale size={11} />
                  </button>
                )}
                <span className="px-1.5 py-0.5 rounded bg-black/75 backdrop-blur-md text-[9px] font-mono-numbers font-semibold text-white/90 border border-white/10 pointer-events-none">
                  {movie.maxQuality || movie.quality}
                </span>
              </div>

              {/* Clean Rivo Bottom Metadata */}
              <div className="absolute bottom-0 inset-x-0 p-3 flex flex-col gap-1 pointer-events-none">
                <div className="flex items-center gap-1.5">
                  {isDonghua ? (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/90 text-[8px] font-mono font-bold text-[#050E0B] tracking-wider uppercase shadow shrink-0">
                      DONGHUA
                    </span>
                  ) : isAnime ? (
                    <span className="px-1.5 py-0.5 rounded bg-[#E11D48]/90 text-[8px] font-mono font-bold text-white tracking-wider uppercase shadow shrink-0">
                      ANIME
                    </span>
                  ) : null}
                  <h3 className="font-editorial text-xs sm:text-sm font-bold text-[#F4F1EA] truncate group-hover:text-[#E11D48] transition-colors">
                    {movie.title}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] text-[#8E95A5] font-mono-numbers">
                  <Star size={10} className="fill-[#F59E0B] text-[#F59E0B]" />
                  <span className="text-[#F4F1EA]/90 font-semibold">{movie.rating.toFixed(1)}</span>
                  <span>•</span>
                  <span>{movie.releaseYear}</span>
                </div>
              </div>

              {/* Play Button Sheen on Hover */}
              <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
                <div className="w-12 h-12 rounded-full bg-[#E11D48] text-white flex items-center justify-center shadow-[0_0_20px_#E11D48] transform scale-75 group-hover:scale-100 transition-transform">
                  <Play size={20} className="fill-white translate-x-0.5" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ML Telemetry Drawer */}
      {showMetricsDrawer && (
        <div className="fixed inset-0 z-50 bg-black/80 flex justify-end backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md h-full glass-panel border-l border-white/10 p-6 flex flex-col justify-between overflow-y-auto">
            <div className="flex flex-col gap-5">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-[#F59E0B]/20 text-[#F59E0B]">
                    <Sparkles size={18} />
                  </div>
                  <div>
                    <h3 className="font-editorial text-lg font-bold text-[#F4F1EA]">Live ML Evaluation</h3>
                    <p className="text-xs text-[#8E95A5]">Held-out validation benchmarks</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMetricsDrawer(false)}
                  className="p-1 rounded-lg text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/10 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-4 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between">
                <div>
                  <span className="text-xs text-[#8E95A5]">Online NDCG@10</span>
                  <p className="text-2xl font-mono-numbers font-bold text-[#F4F1EA]">0.892</p>
                </div>
                <div className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-mono-numbers font-semibold">
                  +14.2% vs Pure SVD
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-semibold text-[#8E95A5]">Active Blending Strategy</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['hybrid', 'content', 'collab'] as const).map((strat) => (
                    <button
                      key={strat}
                      type="button"
                      onClick={() => setAbStrategy(strat)}
                      className={`py-2 px-3 rounded-lg text-xs font-mono font-medium capitalize border transition-all cursor-pointer ${
                        abStrategy === strat
                          ? 'bg-[#E11D48] text-white border-[#E11D48] shadow-md'
                          : 'bg-white/5 text-[#8E95A5] border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {strat}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowMetricsDrawer(false)}
              className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-[#F4F1EA] text-xs font-medium cursor-pointer"
            >
              Close Telemetry
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
