import { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Pause, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { loadYouTubeIframeApi, YTPlayerInstance } from '../../utils/youtubeApi';

interface FullTrailerModalProps {
  isOpen: boolean;
  youtubeId?: string | null;
  title: string;
  onClose: () => void;
}

const YOUTUBE_NOCOOKIE_HOST = 'https://www.youtube-nocookie.com';

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function FullTrailerModal({ isOpen, youtubeId, title, onClose }: FullTrailerModalProps) {
  const modalBoxRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isEnded, setIsEnded] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [onClose]);

  useEffect(() => {
    if (!isOpen || !youtubeId || !mountRef.current) return;
    let cancelled = false;
    setIsPlaying(true);
    setIsEnded(false);
    setCurrentTime(0);
    setDuration(0);

    let pollTimer: ReturnType<typeof setInterval> | null = null;

    void loadYouTubeIframeApi(4000).then((YT) => {
      if (cancelled || !YT?.Player || !mountRef.current) return;
      const target = document.createElement('div');
      target.className = 'w-full h-full pointer-events-none';
      mountRef.current.innerHTML = '';
      mountRef.current.appendChild(target);

      const clientOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      const clientHref = typeof window !== 'undefined' ? window.location.href : '';

      const p = new YT.Player(target, {
        host: YOUTUBE_NOCOOKIE_HOST,
        videoId: youtubeId,
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1,
          mute: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          ...(clientOrigin ? { origin: clientOrigin, widget_referrer: clientHref } : {}),
        },
        events: {
          onReady: (evt) => {
            if (cancelled) return;
            readyRef.current = true;
            try {
              const iframe = evt.target.getIframe?.();
              if (iframe) {
                iframe.className = 'w-full h-full pointer-events-none border-0';
                iframe.setAttribute('title', `${title} Official Trailer`);
              }
              evt.target.playVideo();
              const d = (evt.target as any).getDuration?.();
              if (typeof d === 'number' && d > 0) setDuration(d);
            } catch {
              // ignore
            }
            pollTimer = setInterval(() => {
              if (!readyRef.current || !playerRef.current) return;
              try {
                const ct = (playerRef.current as any).getCurrentTime?.();
                const d = (playerRef.current as any).getDuration?.();
                if (typeof ct === 'number') setCurrentTime(ct);
                if (typeof d === 'number' && d > 0) setDuration(d);
              } catch {
                // ignore
              }
            }, 350);
          },
          onStateChange: (evt) => {
            if (cancelled) return;
            if (evt.data === 1) {
              setIsPlaying(true);
              setIsEnded(false);
            } else if (evt.data === 2) {
              setIsPlaying(false);
            } else if (evt.data === 0) {
              setIsPlaying(false);
              setIsEnded(true);
            }
          },
        },
      });

      playerRef.current = p;
    });

    return () => {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
      const p = playerRef.current;
      const wasReady = readyRef.current;
      playerRef.current = null;
      readyRef.current = false;
      if (p) {
        if (wasReady) {
          try {
            p.mute();
            p.pauseVideo();
          } catch {
            // ignore
          }
        }
        try {
          p.destroy();
        } catch {
          // ignore
        }
      }
      if (mountRef.current) mountRef.current.innerHTML = '';
    };
  }, [isOpen, youtubeId, title]);

  if (!isOpen || !youtubeId) return null;

  const togglePlay = () => {
    if (!playerRef.current || !readyRef.current) return;
    try {
      if (isEnded) {
        playerRef.current.seekTo(0, true);
        playerRef.current.playVideo();
        setIsEnded(false);
        setIsPlaying(true);
      } else if (isPlaying) {
        playerRef.current.pauseVideo();
        setIsPlaying(false);
      } else {
        playerRef.current.playVideo();
        setIsPlaying(true);
      }
    } catch {
      // ignore
    }
  };

  const toggleMute = () => {
    if (!playerRef.current || !readyRef.current) return;
    try {
      if (isMuted) {
        playerRef.current.unMute();
        setIsMuted(false);
      } else {
        playerRef.current.mute();
        setIsMuted(true);
      }
    } catch {
      // ignore
    }
  };

  const handleSeek = (val: number) => {
    if (!playerRef.current || !readyRef.current) return;
    try {
      playerRef.current.seekTo(val, true);
      setCurrentTime(val);
    } catch {
      // ignore
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && modalBoxRef.current) {
        await modalBoxRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      data-testid="full-trailer-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 sm:p-8"
    >
      <div
        ref={modalBoxRef}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl aspect-video rounded-2xl overflow-hidden bg-black border border-white/15 shadow-2xl flex flex-col justify-between"
      >
        {/* Top Bar Overlay */}
        <div className="relative z-20 flex items-center justify-between px-4 py-3 bg-gradient-to-b from-black/85 to-transparent">
          <span className="text-xs sm:text-sm font-editorial font-bold text-[#F4F1EA] truncate pr-4">
            {title} — Official Trailer
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Trailer"
            className="p-2 rounded-full bg-black/75 hover:bg-[#E11D48] text-white cursor-pointer transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Custom VelCine Cropped Cinema Frame (overflow-hidden + scale-[1.18] hides YouTube chrome & watermark) */}
        <div
          onClick={togglePlay}
          className="absolute inset-0 overflow-hidden cursor-pointer"
        >
          <div ref={mountRef} className="w-full h-full scale-[1.18] pointer-events-none" />
        </div>

        {/* Custom Bottom Transport Controls */}
        <div className="relative z-20 px-4 py-3 bg-gradient-to-t from-black/95 via-black/70 to-transparent space-y-2">
          <div className="relative w-full flex items-center gap-3">
            <input
              type="range"
              aria-label="Seek Trailer"
              min={0}
              max={duration || 100}
              step={0.5}
              value={Math.min(currentTime, duration || 100)}
              onChange={(e) => handleSeek(Number(e.target.value))}
              className="w-full h-1.5 accent-[#E11D48] bg-white/20 rounded-full cursor-pointer"
              style={{
                background: `linear-gradient(to right, #E11D48 ${progressPct}%, rgba(255,255,255,0.2) ${progressPct}%)`,
              }}
            />
          </div>

          <div className="flex items-center justify-between gap-3 text-xs text-[#F4F1EA]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isEnded ? 'Replay Trailer' : isPlaying ? 'Pause Trailer' : 'Play Trailer'}
                className="p-2 rounded-full bg-white/10 hover:bg-[#E11D48] text-white cursor-pointer transition-colors"
              >
                {isEnded ? <RotateCcw size={15} /> : isPlaying ? <Pause size={15} /> : <Play size={15} fill="currentColor" />}
              </button>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute Trailer' : 'Mute Trailer'}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors"
              >
                {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} className="text-[#F59E0B]" />}
              </button>
              <span className="font-mono-numbers text-[11px] text-[#F4F1EA]/85">
                {formatClock(currentTime)} / {formatClock(duration)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Trailer'}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors"
            >
              {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
