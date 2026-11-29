import { useState, useEffect } from 'react';
import {
  Play,
  Plus,
  Check,
  Users,
  Pause,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Volume2,
  VolumeX,
  RotateCcw,
  Maximize2,
} from 'lucide-react';
import { FeaturedMovie } from './SpotlightHero';
import { RatingBadges } from '../common/RatingBadges';
import { AmbientTrailerBackdrop, TrailerPlaybackState } from '../AmbientTrailerBackdrop';
import { FullTrailerModal } from '../common/FullTrailerModal';
import { useAmbientPosterColor } from '../../context/AmbientColorContext';

interface HeroRotatorProps {
  movies: FeaturedMovie[];
  sectionLabel?: string;
  onPlay: (movie: FeaturedMovie) => void;
  onStartWatchParty: (movie: FeaturedMovie) => void;
  onAddToWatchlist: (movie: FeaturedMovie) => void;
  onOpenDetail?: (movie: FeaturedMovie) => void;
  watchlistIds?: string[];
}

export function HeroRotator({
  movies,
  sectionLabel,
  onPlay,
  onStartWatchParty,
  onAddToWatchlist,
  onOpenDetail,
  watchlistIds = [],
}: HeroRotatorProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [logoFailed, setLogoFailed] = useState(false);
  const [trailerAvailable, setTrailerAvailable] = useState(false);
  const [trailerState, setTrailerState] = useState<TrailerPlaybackState>('idle');
  const [replaySignal, setReplaySignal] = useState(0);
  const [isFullTrailerOpen, setIsFullTrailerOpen] = useState(false);

  const safeMovies = movies.slice(0, 5);

  useEffect(() => {
    setCurrentIndex(0);
  }, [sectionLabel, safeMovies.length]);

  useEffect(() => {
    if (isPaused || isHovered || isFullTrailerOpen || safeMovies.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % safeMovies.length);
    }, 9000);
    return () => clearInterval(timer);
  }, [isPaused, isHovered, isFullTrailerOpen, safeMovies.length]);

  const activeMovie = safeMovies[currentIndex] || safeMovies[0];
  const inWatchlist = watchlistIds.includes(activeMovie?.id);
  const { setHeroAccent } = useAmbientPosterColor();

  useEffect(() => {
    setLogoFailed(false);
    setReplaySignal(0);
    setTrailerState(activeMovie?.trailerYoutubeId ? 'loading' : 'idle');
    setTrailerAvailable(Boolean(activeMovie?.trailerYoutubeId));
    if (activeMovie) {
      setHeroAccent(activeMovie.posterUrl || activeMovie.backdropUrl, activeMovie.genres, activeMovie.dominantColor);
    }
  }, [activeMovie?.id, activeMovie?.logoUrl, activeMovie?.posterUrl, activeMovie?.trailerYoutubeId, setHeroAccent]);

  if (!activeMovie) return null;

  return (
    <section
      data-testid="section-hero"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative w-full min-h-[540px] lg:min-h-[630px] flex items-end pb-16 pt-28 px-6 sm:px-12 lg:px-20 overflow-hidden select-none"
    >
      {/* Full-Bleed Static Backdrop + Custom VelCine Cinema Trailer Frame */}
      <AmbientTrailerBackdrop
        key={activeMovie.id}
        trailerYoutubeId={isFullTrailerOpen ? null : activeMovie.trailerYoutubeId}
        backdropUrl={activeMovie.backdropUrl}
        isPlaying={!isPaused && !isFullTrailerOpen}
        isMuted={isMuted}
        isPrimaryHero={currentIndex === 0}
        replaySignal={replaySignal}
        onAvailabilityChange={setTrailerAvailable}
        onStateChange={setTrailerState}
      />

      {/* Hero Foreground Content */}
      <div className="relative z-10 max-w-2xl flex flex-col items-start gap-3.5">
        {sectionLabel && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 backdrop-blur-md border border-white/10 text-[10px] font-mono uppercase tracking-widest text-[#F4F1EA]/90">
            <Sparkles size={10} className="text-[#F59E0B]" />
            {sectionLabel}
          </span>
        )}

        {/* Transparent PNG Logo or Crisp Editorial Title */}
        {activeMovie.logoUrl && !logoFailed ? (
          <img
            src={activeMovie.logoUrl}
            alt={activeMovie.title}
            onError={() => setLogoFailed(true)}
            className="max-h-24 sm:max-h-32 lg:max-h-36 w-auto max-w-[85%] object-contain object-left drop-shadow-[0_6px_28px_rgba(0,0,0,0.85)]"
          />
        ) : (
          <h1 className="font-editorial text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#F4F1EA] leading-[1.06] drop-shadow-xl">
            {activeMovie.title}
          </h1>
        )}

        {/* Compact Metadata Line with Authentic SVG Rating Badges */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm font-mono-numbers text-[#F4F1EA]/85">
          <RatingBadges
            rating={activeMovie.rating}
            imdbRating={activeMovie.imdbRating}
            rtCriticsScore={activeMovie.rtCriticsScore}
            rtAudienceScore={activeMovie.rtAudienceScore}
            quality={activeMovie.maxQuality || activeMovie.quality}
          />
          <span className="font-semibold text-[#F4F1EA]">{activeMovie.releaseYear}</span>
          {activeMovie.genres.length > 0 && (
            <>
              <span className="text-white/40">•</span>
              <span className="text-[#F4F1EA]/75">{activeMovie.genres.slice(0, 3).join(' | ')}</span>
            </>
          )}
        </div>

        {/* Overview */}
        <p className="text-xs sm:text-sm text-[#F4F1EA]/80 line-clamp-3 leading-relaxed max-w-xl">
          {activeMovie.overview}
        </p>

        {/* Rivo-Inspired Action Controls */}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onPlay(activeMovie)}
            className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#F4F1EA] hover:bg-white text-[#08090C] font-bold text-sm shadow-xl transition-all duration-200 cursor-pointer active:scale-95"
          >
            <Play size={15} fill="currentColor" />
            <span>Watch Now</span>
          </button>

          {onOpenDetail && (
            <button
              type="button"
              onClick={() => onOpenDetail(activeMovie)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-[#F4F1EA] font-semibold text-sm backdrop-blur-md border border-white/15 transition-all duration-200 cursor-pointer"
            >
              <span>More Info</span>
            </button>
          )}

          <button
            type="button"
            data-testid="hero-watch-party-btn"
            onClick={() => onStartWatchParty(activeMovie)}
            className="flex items-center gap-2 px-3 sm:px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-[#F4F1EA] font-semibold text-xs sm:text-sm backdrop-blur-md border border-white/10 transition-all duration-200 cursor-pointer whitespace-nowrap"
          >
            <Users size={15} className="text-[#F59E0B]" />
            <span>Watch Party</span>
          </button>

          <button
            type="button"
            onClick={() => onAddToWatchlist(activeMovie)}
            aria-label={inWatchlist ? 'In Watchlist' : 'Add to Watchlist'}
            className="flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-full bg-black/50 hover:bg-white/15 text-[#F4F1EA] backdrop-blur-md transition-all duration-200 cursor-pointer border border-white/15 text-xs sm:text-sm font-medium"
          >
            {inWatchlist ? <Check size={15} className="text-[#E11D48]" /> : <Plus size={15} />}
            <span>{inWatchlist ? 'Saved' : 'Watchlist'}</span>
          </button>
        </div>
      </div>

      {/* Bottom-Right VelCine Corner Control Pill + Slide Carousel */}
      <div className="hidden sm:flex items-center gap-1.5 absolute right-6 sm:right-12 lg:right-20 bottom-14 z-20 px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/10 shadow-lg">
        {(trailerAvailable || safeMovies.length > 1) && (
          <button
            type="button"
            data-testid="hero-trailer-play-btn"
            onClick={() => {
              if (trailerState === 'ended') {
                setIsPaused(false);
                setReplaySignal((n) => n + 1);
              } else {
                setIsPaused((p) => !p);
              }
            }}
            aria-label={trailerState === 'ended' ? 'Replay Trailer' : isPaused ? 'Play Trailer' : 'Pause Trailer'}
            title={trailerState === 'ended' ? 'Replay Trailer' : isPaused ? 'Play Trailer' : 'Pause Trailer'}
            className="p-1.5 rounded-full hover:bg-white/10 text-[#F4F1EA] transition-colors cursor-pointer"
          >
            {trailerState === 'ended' ? (
              <RotateCcw size={18} />
            ) : isPaused ? (
              <Play size={18} fill="currentColor" />
            ) : (
              <Pause size={18} />
            )}
          </button>
        )}
        {trailerAvailable && (
          <>
            <button
              type="button"
              data-testid="hero-trailer-mute-btn"
              onClick={() => setIsMuted((m) => !m)}
              aria-label={isMuted ? 'Unmute Trailer' : 'Mute Trailer'}
              title={isMuted ? 'Unmute Trailer' : 'Mute Trailer'}
              className="p-1.5 rounded-full hover:bg-white/10 text-[#F4F1EA] transition-colors cursor-pointer"
            >
              {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} className="text-[#F59E0B]" />}
            </button>
            {activeMovie.trailerYoutubeId && (
              <button
                type="button"
                data-testid="hero-full-trailer-btn"
                onClick={() => setIsFullTrailerOpen(true)}
                aria-label="Watch Full Trailer"
                title="Watch Full Trailer"
                className="p-1.5 rounded-full hover:bg-white/10 text-[#F4F1EA] transition-colors cursor-pointer"
              >
                <Maximize2 size={18} />
              </button>
            )}
          </>
        )}
        {safeMovies.length > 1 && (
          <>
            <span className="w-px h-4 bg-white/15 mx-0.5" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setCurrentIndex((prev) => (prev - 1 + safeMovies.length) % safeMovies.length)}
              aria-label="Previous Slide"
              className="p-1 rounded-full hover:bg-white/10 text-[#8E95A5] hover:text-[#F4F1EA] transition-colors cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <div className="flex items-center gap-1.5">
              {safeMovies.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  aria-label={`Slide ${idx + 1}`}
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === currentIndex ? 'w-6 bg-[#F4F1EA]' : 'w-1.5 bg-white/35 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => setCurrentIndex((prev) => (prev + 1) % safeMovies.length)}
              aria-label="Next Slide"
              className="p-1 rounded-full hover:bg-white/10 text-[#8E95A5] hover:text-[#F4F1EA] transition-colors cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>
          </>
        )}
      </div>

      <FullTrailerModal
        isOpen={isFullTrailerOpen}
        youtubeId={activeMovie.trailerYoutubeId}
        title={activeMovie.title}
        onClose={() => setIsFullTrailerOpen(false)}
      />
    </section>
  );
}

export const SectionHeroRotator = HeroRotator;
