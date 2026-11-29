import { useState, useEffect } from 'react';
import { X, Play, Users, Bookmark, Star, Clock, Sparkles, Check, Server, ShieldCheck, Volume2, Loader2 } from 'lucide-react';
import { FeaturedMovie } from '../hero/SpotlightHero';
import { SafeImage } from '../common/SafeImage';
import { cn } from '../../lib/utils';
import { CatalogClient, ResolvedPlayData } from '../../services/catalogClient';

interface MovieDetailModalProps {
  movie: FeaturedMovie | null;
  isOpen: boolean;
  onClose: () => void;
  onPlayMovie: (movie: FeaturedMovie, sourceUrl?: string) => void;
  onStartWatchParty: (movie: FeaturedMovie) => void;
  onToggleWatchlist: (movie: FeaturedMovie) => void;
  inWatchlist: boolean;
  similarMovies?: FeaturedMovie[];
}

export function MovieDetailModal({
  movie,
  isOpen,
  onClose,
  onPlayMovie,
  onStartWatchParty,
  onToggleWatchlist,
  inWatchlist,
  similarMovies = [],
}: MovieDetailModalProps) {
  const [resolvedStream, setResolvedStream] = useState<ResolvedPlayData | null>(null);
  const [isResolving, setIsResolving] = useState<boolean>(false);
  const [selectedQuality, setSelectedQuality] = useState<string>('1080p');
  const [selectedDubId, setSelectedDubId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!isOpen || !movie) {
      setResolvedStream(null);
      return;
    }

    let active = true;
    setIsResolving(true);
    CatalogClient.resolvePlay(movie.title, movie.releaseYear, 1, 1, selectedDubId)
      .then((data) => {
        if (active && data) {
          setResolvedStream(data);
          if (data.availableQualities.length > 0) {
            setSelectedQuality(data.availableQualities[0].quality);
          }
        }
      })
      .finally(() => {
        if (active) setIsResolving(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, movie, selectedDubId]);

  if (!isOpen || !movie) return null;

  const currentStreamUrl =
    resolvedStream?.availableQualities.find((q) => q.quality === selectedQuality)?.url ||
    resolvedStream?.streamUrl ||
    movie.streamUrl;

  const handlePlay = () => {
    onPlayMovie(movie, currentStreamUrl);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in select-none text-[#F4F1EA]">
      <div className="velcine-modal-in relative w-full max-w-4xl max-h-[90vh] flex flex-col bg-[#0D0F14] border border-white/10 rounded-3xl shadow-2xl overflow-hidden">
        {/* Backdrop Banner with Ambient Sheen */}
        <div className="relative h-72 sm:h-80 w-full overflow-hidden bg-[#1A1D26]">
          <SafeImage
            src={movie.backdropUrl}
            alt={movie.title}
            fallbackTitle={movie.title}
            aspectRatioClass="w-full h-full"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0D0F14] via-[#0D0F14]/60 to-transparent" />

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-black/60 hover:bg-black/80 text-[#F4F1EA] transition-colors cursor-pointer border border-white/10"
          >
            <X size={18} />
          </button>

          {/* Title Banner Content */}
          <div className="absolute bottom-6 left-6 right-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-mono-numbers font-bold bg-[#F59E0B] text-[#08090C] shadow-md flex items-center gap-1">
                  <Sparkles size={11} />
                  {movie.matchScore}% Vibe Match
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-white/10 backdrop-blur-md text-[#F4F1EA] border border-white/10">
                  {movie.quality}
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-1">
                  <ShieldCheck size={10} />
                  StreamRelay Verified
                </span>
              </div>

              <h2 className="font-editorial text-2xl sm:text-4xl font-bold tracking-tight text-[#F4F1EA]">
                {movie.title}
              </h2>
              {movie.subtitle && (
                <p className="text-xs sm:text-sm text-[#8E95A5] italic mt-0.5 max-w-xl">
                  &quot;{movie.subtitle}&quot;
                </p>
              )}
            </div>

            {/* Quick Play CTA */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handlePlay}
                disabled={isResolving}
                className="px-5 py-2.5 rounded-xl bg-[#E11D48] text-white text-xs font-semibold hover:bg-rose-600 transition-all cursor-pointer flex items-center gap-1.5 shadow-xl shadow-rose-900/40 active:scale-95 disabled:opacity-50"
              >
                {isResolving ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Resolving Streams...</span>
                  </>
                ) : (
                  <>
                    <Play size={14} fill="currentColor" />
                    <span>Play in Cinema Player ({selectedQuality})</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => onStartWatchParty(movie)}
                className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#F4F1EA] transition-all cursor-pointer border border-white/10"
                title="Start Watch Party"
              >
                <Users size={16} />
              </button>

              <button
                type="button"
                onClick={() => onToggleWatchlist(movie)}
                className={cn(
                  'p-2.5 rounded-xl transition-all cursor-pointer border',
                  inWatchlist
                    ? 'bg-[#E11D48]/30 text-[#E11D48] border-[#E11D48]/50'
                    : 'bg-white/10 hover:bg-white/20 text-[#8E95A5] hover:text-[#F4F1EA] border-white/10'
                )}
                title={inWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
              >
                <Bookmark size={16} fill={inWatchlist ? 'currentColor' : 'none'} />
              </button>
            </div>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-white/[0.02] border border-white/5 text-xs">
            <div>
              <span className="text-[10px] font-mono text-[#8E95A5] uppercase">IMDb Rating</span>
              <p className="font-mono-numbers text-sm font-bold text-amber-400 flex items-center gap-1 mt-0.5">
                <Star size={13} fill="currentColor" />
                {movie.rating.toFixed(1)} / 10
              </p>
            </div>
            <div>
              <span className="text-[10px] font-mono text-[#8E95A5] uppercase">Duration</span>
              <p className="font-mono-numbers text-sm font-semibold text-[#F4F1EA] flex items-center gap-1 mt-0.5">
                <Clock size={13} />
                {movie.runtimeMins} mins
              </p>
            </div>
            <div>
              <span className="text-[10px] font-mono text-[#8E95A5] uppercase">Audio Specs</span>
              <p className="font-mono text-xs font-semibold text-[#F4F1EA] mt-0.5">Dolby Atmos • 7.1</p>
            </div>
            <div>
              <span className="text-[10px] font-mono text-[#8E95A5] uppercase">Age Rating</span>
              <p className="font-mono text-xs font-semibold text-[#F4F1EA] mt-0.5">PG-13 • Theatrical</p>
            </div>
          </div>

          {/* Overview */}
          <div>
            <h4 className="text-xs font-mono uppercase text-[#8E95A5] mb-1.5 tracking-wider">
              Synopsis
            </h4>
            <p className="text-xs sm:text-sm text-[#F4F1EA]/90 leading-relaxed font-sans">
              {movie.overview}
            </p>
          </div>

          {/* Upstream Audio Dubs & Quality Deck */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-1.5">
                <Volume2 size={14} className="text-[#F59E0B]" />
                <h4 className="text-xs font-mono uppercase text-[#F4F1EA] tracking-wider font-semibold">
                  Audio & Dub Language Tracks
                </h4>
              </div>
              <span className="text-[11px] font-mono text-emerald-400">
                {resolvedStream ? `${resolvedStream.provider.toUpperCase()} Multi-Audio` : 'Auto-Resolving...'}
              </span>
            </div>

            {resolvedStream?.availableDubs && resolvedStream.availableDubs.length > 0 ? (
              <div className="flex flex-wrap gap-2 mb-4">
                {resolvedStream.availableDubs.map((dub) => {
                  const isSelected = selectedDubId === dub.id || (!selectedDubId && dub.language.toLowerCase().includes('english'));
                  return (
                    <button
                      key={dub.id}
                      type="button"
                      onClick={() => setSelectedDubId(dub.id)}
                      className={cn(
                        'px-3 py-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5',
                        isSelected
                          ? 'bg-[#E11D48]/20 border-[#E11D48] text-[#F4F1EA]'
                          : 'bg-white/5 border-white/5 text-[#8E95A5] hover:text-[#F4F1EA]'
                      )}
                    >
                      <Volume2 size={12} className={isSelected ? 'text-[#E11D48]' : 'text-current'} />
                      <span>{dub.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="text-xs text-[#8E95A5] mb-4 font-mono-numbers">
                Default Theatrical Audio (English / Original 5.1 Surround)
              </div>
            )}

            {/* Quality Stream Options */}
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <Server size={14} className="text-[#E11D48]" />
                <h4 className="text-xs font-mono uppercase text-[#F4F1EA] tracking-wider font-semibold">
                  Stream Resolution Options
                </h4>
              </div>
              <span className="text-[11px] font-mono text-emerald-400">Adaptive HD/4K Streaming</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(resolvedStream?.availableQualities && resolvedStream.availableQualities.length > 0
                ? resolvedStream.availableQualities
                : [
                    { quality: '4K UHD', resolution: '2160p', url: '', directUrl: '' },
                    { quality: '1080p FHD', resolution: '1080p', url: '', directUrl: '' },
                    { quality: '720p HD', resolution: '720p', url: '', directUrl: '' },
                    { quality: '480p SD', resolution: '480p', url: '', directUrl: '' },
                  ]
              ).map((q) => {
                const isSelected = selectedQuality === q.quality;
                return (
                  <button
                    key={q.quality}
                    type="button"
                    onClick={() => setSelectedQuality(q.quality)}
                    className={cn(
                      'p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between',
                      isSelected
                        ? 'bg-[#151922] border-[#E11D48] text-[#F4F1EA] shadow-lg shadow-rose-950/30'
                        : 'bg-white/[0.02] border-white/5 text-[#8E95A5] hover:bg-white/5 hover:text-[#F4F1EA]'
                    )}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-mono-numbers text-xs font-bold text-[#F4F1EA]">{q.quality}</span>
                      {isSelected && <Check size={12} className="text-[#E11D48]" />}
                    </div>
                    <span className="text-[10px] text-[#8E95A5] mt-1 font-mono-numbers">{q.resolution} • Direct Stream</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Similar Vibe Matches */}
          {similarMovies.length > 0 && (
            <div>
              <h4 className="text-xs font-mono uppercase text-[#8E95A5] mb-2.5 tracking-wider">
                More Like This
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {similarMovies.slice(0, 4).map((sim) => (
                  <div
                    key={sim.id}
                    onClick={() => onPlayMovie(sim)}
                    className="p-2 rounded-xl bg-white/[0.02] border border-white/5 hover:border-white/20 transition-all cursor-pointer group flex items-center gap-2.5"
                  >
                    <SafeImage
                      src={sim.posterUrl}
                      alt={sim.title}
                      fallbackTitle={sim.title}
                      aspectRatioClass="w-10 h-14"
                      className="w-10 h-14 object-cover rounded-lg shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F4F1EA] truncate group-hover:text-[#E11D48] transition-colors">
                        {sim.title}
                      </p>
                      <span className="text-[10px] font-mono-numbers text-amber-400">
                        {sim.matchScore}% Match
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
