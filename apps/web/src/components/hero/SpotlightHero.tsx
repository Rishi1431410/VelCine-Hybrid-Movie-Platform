import { useState, useEffect } from 'react';
import { Play, Plus, Star, ShieldCheck, Film } from 'lucide-react';

export interface FeaturedMovie {
  id: string;
  title: string;
  originalTitle?: string;
  subtitle?: string;
  overview: string;
  backdropUrl: string;
  posterUrl: string;
  logoUrl?: string;
  matchScore: number;
  rating: number;
  releaseYear: number;
  runtimeMins: number;
  genres: string[];
  quality: '4K UHD' | '1080p' | string;
  maxQuality?: string;
  rank?: number;
  originalLanguage?: string;
  originCountry?: string;
  mediaType?: 'movie' | 'tv' | 'anime' | 'series';
  mediaSubtype?: 'movie' | 'tv' | 'anime' | 'donghua';
  dominantColor?: string;
  canonicalKey?: string;
  externalIds?: Partial<
    Record<
      | 'tmdb_movie'
      | 'tmdb_tv'
      | 'tmdb'
      | 'imdb'
      | 'anilist'
      | 'mal'
      | 'kitsu'
      | 'tvmaze'
      | 'iptv_channel'
      | 'moviebox'
      | 'jellyfin',
      string
    >
  >;
  streamUrl?: string;
  seasonsCount?: number;
  trailerYoutubeId?: string;
  officialWatchLinks?: Array<{
    provider: string;
    url: string;
    type?: 'stream' | 'rent' | 'buy' | 'free' | 'info' | 'official';
    region?: string;
    logoUrl?: string | null;
  }>;
  nextEpisodeAirDate?: string;
  countdownDays?: number | null;
  cast?: string[];
  castProfiles?: Array<{ id?: number; name: string; character?: string; job?: string; profileUrl?: string }>;
  director?: string[];
  imdbRating?: number;
  rtCriticsScore?: number;
  rtAudienceScore?: number;
  isUpcoming?: boolean;
  hasDirectStream?: boolean;
  releaseDate?: string;
  collection?: {
    id: number;
    name: string;
    posterUrl?: string;
    backdropUrl?: string;
  };
}

interface SpotlightHeroProps {
  movie: FeaturedMovie;
  onPlay: (movie: FeaturedMovie) => void;
  onStartWatchParty: (movie: FeaturedMovie) => void;
  onAddToWatchlist: (movie: FeaturedMovie) => void;
  inWatchlist?: boolean;
}

export function SpotlightHero({
  movie,
  onPlay,
  onStartWatchParty,
  onAddToWatchlist,
  inWatchlist = false,
}: SpotlightHeroProps) {
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    setLogoFailed(false);
  }, [movie.id, movie.logoUrl]);

  return (
    <section className="relative w-full min-h-[580px] lg:min-h-[660px] flex items-end pb-16 pt-32 px-6 sm:px-12 lg:px-20 overflow-hidden select-none">
      {/* Full-Bleed Backdrop Image with Vignette */}
      <div
        className="absolute inset-0 bg-cover bg-center transition-transform duration-1000 scale-105"
        style={{ backgroundImage: `url(${movie.backdropUrl})` }}
      >
        {/* Cinema-Grade Multi-Stop Vignette Gradients */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#08090C] via-[#08090C]/60 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#08090C] via-[#08090C]/70 to-transparent w-full lg:w-3/4" />
      </div>

      {/* Ambient Color Backlight Glow */}
      <div className="absolute -left-20 top-1/4 w-[450px] h-[450px] rounded-full bg-[#E11D48] ambient-glow" />

      {/* Hero Content */}
      <div className="relative z-10 max-w-2xl flex flex-col items-start gap-4">
        {/* Badges Bar */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono-numbers">
          <span className="px-2.5 py-1 rounded bg-[#F59E0B]/20 text-[#F59E0B] font-semibold border border-[#F59E0B]/30 flex items-center gap-1 shadow-sm">
            <Star size={12} className="fill-[#F59E0B]" />
            {movie.matchScore}% MATCH
          </span>
          <span className="px-2 py-0.5 rounded bg-white/10 text-[#F4F1EA] border border-white/10 font-bold">
            {movie.quality}
          </span>
          <span className="text-[#8E95A5]">{movie.releaseYear}</span>
          <span className="text-[#8E95A5]">•</span>
          <span className="text-[#8E95A5]">{movie.runtimeMins}m</span>
          <span className="text-[#8E95A5]">•</span>
          <span className="text-[#8E95A5]">{movie.genres.join(', ')}</span>
        </div>

        {/* Theatrical Kinetic Headline / TMDB Transparent PNG Title Logo */}
        {movie.logoUrl && !logoFailed ? (
          <img
            src={movie.logoUrl}
            alt={movie.title}
            onError={() => setLogoFailed(true)}
            className="max-h-24 sm:max-h-32 w-auto max-w-[85%] object-contain object-left drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)]"
          />
        ) : (
          <h1 className="font-editorial text-4xl sm:text-6xl font-extrabold tracking-tight text-[#F4F1EA] leading-[1.08] drop-shadow-md">
            {movie.title}
          </h1>
        )}

        {/* Subtitle / Tagline */}
        <p className="text-sm sm:text-base text-[#8E95A5] font-medium italic">
          "{movie.subtitle}"
        </p>

        {/* Plot Synopsis */}
        <p className="text-xs sm:text-sm text-[#F4F1EA]/80 line-clamp-3 leading-relaxed max-w-xl">
          {movie.overview}
        </p>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3.5 pt-3">
          <button
            type="button"
            onClick={() => onPlay(movie)}
            className="flex items-center gap-2.5 px-6 py-3 rounded-full bg-[#E11D48] hover:bg-[#be123c] text-white font-semibold text-sm shadow-[0_4px_24px_rgba(225,29,72,0.4)] transition-all transform hover:scale-105 active:scale-95 cursor-pointer"
          >
            <Play size={16} className="fill-white" />
            Watch ({movie.maxQuality || movie.quality})
          </button>

          <button
            type="button"
            onClick={() => onStartWatchParty(movie)}
            className="flex items-center gap-2 px-5 py-3 rounded-full glass-panel hover:bg-white/15 text-[#F4F1EA] font-semibold text-sm transition-all cursor-pointer"
          >
            <Film size={15} className="text-[#F59E0B]" />
            Start Watch Party
          </button>

          <button
            type="button"
            onClick={() => onAddToWatchlist(movie)}
            title={inWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
            className="p-3 rounded-full glass-panel hover:bg-white/15 text-[#F4F1EA] transition-all cursor-pointer"
          >
            {inWatchlist ? <ShieldCheck size={18} className="text-[#10B981]" /> : <Plus size={18} />}
          </button>
        </div>
      </div>
    </section>
  );
}
