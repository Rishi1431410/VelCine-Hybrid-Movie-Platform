import { useEffect, useRef, useState, useCallback } from 'react';
import { AlertCircle, RefreshCw, ExternalLink, X } from 'lucide-react';
import { FeaturedMovie } from '../hero/SpotlightHero';
import { VelCineLoader } from '../common/VelCineLoader';

export interface CineLitePlayerProps {
  movie: FeaturedMovie;
  season?: number;
  episode?: number;
  onClose?: () => void;
  onProgress?: (progress: { currentTime: number; duration: number; completed: boolean }) => void;
}

export function CineLitePlayer({
  movie,
  season = 1,
  episode = 1,
  onClose,
  onProgress,
}: CineLitePlayerProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // Construct CineLite embed route
  // Clean TMDB ID or fallback
  const rawId = movie.id.startsWith('tt') ? movie.id : (movie.id || 'tt0816692');
  const isSeries = movie.genres.some((g) => g.toLowerCase().includes('series')) || (season > 1 || episode > 1);

  // Build target URL
  const embedBase = 'https://embed.cinelite.st';
  const targetUrl = isSeries
    ? `${embedBase}/tv/${rawId}/${season}/${episode}?color=e11d48`
    : `${embedBase}/movie/${rawId}?color=e11d48`;

  // Listen for bidirectional postMessage progress events from CineLite player
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      // Validate origin if coming from CineLite
      if (event.origin === embedBase && event.source === iframeRef.current?.contentWindow) {
        const data = event.data;
        if (data && (data.type === 'CINELITE_PLAYBACK_PROGRESS' || data.event === 'timeupdate')) {
          const currentTime = Number(data.currentTime || data.time || 0);
          const duration = Number(data.duration || 0);
          const completed = Boolean(data.completed || (duration > 0 && currentTime / duration > 0.92));
          if (onProgress) {
            onProgress({ currentTime, duration, completed });
          }
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onProgress]);

  const handleReload = useCallback(() => {
    setIsLoading(true);
    setLoadError(false);
    if (iframeRef.current) {
      iframeRef.current.src = targetUrl;
    }
  }, [targetUrl]);

  return (
    <div className="relative w-full h-full bg-[#08090C] rounded-2xl overflow-hidden shadow-2xl flex flex-col select-none">
      {/* Top Embedded Stream Banner */}
      <div className="w-full flex items-center justify-between px-4 py-2 bg-[#0D0F14] border-b border-white/10 text-xs font-mono-numbers">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_#34D399]" />
          <span className="font-semibold text-[#F4F1EA]">CineLite 4K Stream</span>
          <span className="text-[#8E95A5]">•</span>
          <span className="text-[#8E95A5]">{movie.title}</span>
          {isSeries && (
            <span className="px-1.5 py-0.5 rounded bg-white/10 text-white/90 text-[10px]">
              S{season}:E{episode}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close Player"
              className="p-1 rounded hover:bg-white/10 text-[#8E95A5] hover:text-[#F4F1EA] transition-colors cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={handleReload}
            title="Reload Embed Stream"
            className="p-1 rounded hover:bg-white/10 text-[#8E95A5] hover:text-[#F4F1EA] transition-colors cursor-pointer"
          >
            <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
          </button>
          <a
            href={targetUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Open in new window"
            className="p-1 rounded hover:bg-white/10 text-[#8E95A5] hover:text-[#F4F1EA] transition-colors"
          >
            <ExternalLink size={13} />
          </a>
        </div>
      </div>

      {/* Main Iframe Player Viewport */}
      <div className="relative flex-1 w-full h-full min-h-[460px] lg:min-h-[580px] bg-black">
        {isLoading && (
          <VelCineLoader
            mode="video"
            title={movie.title}
            className="absolute inset-0 z-10 rounded-none"
          />
        )}

        {loadError ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 p-6 text-center bg-[#08090C]">
            <AlertCircle size={32} className="text-[#E11D48]" />
            <div>
              <h4 className="font-editorial text-lg font-bold text-[#F4F1EA]">Stream Offline</h4>
              <p className="text-xs text-[#8E95A5] mt-1 max-w-sm">
                CineLite could not resolve this title. Switch to Native MovieBox engine in the player bar.
              </p>
            </div>
            <button
              type="button"
              onClick={handleReload}
              className="px-4 py-2 rounded-xl bg-[#E11D48] text-white text-xs font-semibold cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        ) : (
          <iframe
            ref={iframeRef}
            src={targetUrl}
            title={`CineLite Player - ${movie.title}`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            onLoad={() => setIsLoading(false)}
            onError={() => {
              setIsLoading(false);
              setLoadError(true);
            }}
            className="w-full h-full border-0"
          />
        )}
      </div>
    </div>
  );
}
