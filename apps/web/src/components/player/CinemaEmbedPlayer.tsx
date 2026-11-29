import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { AlertCircle } from 'lucide-react';
import { VelCineLoader } from '../common/VelCineLoader';
import {
  CanonicalMediaItem,
  CinemaEmbedAdapter,
  parseCinemaEmbedMessage,
  sendCinemaEmbedPostMessage,
} from '@velcine/providers';

export interface CinemaEmbedPlayerProps {
  canonicalItem: CanonicalMediaItem;
  providerConfig?: {
    originUrl?: string;
    movieTemplate?: string;
    tvTemplate?: string;
    animeTemplate?: string;
  };
  season?: number;
  episode?: number;
  startSec?: number;
  colorHex?: string;
  preferredQuality?: string;
  preferredAudio?: string;
  febboxToken?: string | null;
  onClose?: () => void;
  onPrevEpisode?: () => void;
  onNextEpisode?: () => void;
  hasPrevEpisode?: boolean;
  hasNextEpisode?: boolean;
  onProgress?: (progress: {
    currentTime: number;
    duration: number;
    completed: boolean;
    season?: number;
    episode?: number;
  }) => void;
}

export function CinemaEmbedPlayer({
  canonicalItem,
  providerConfig,
  season = 1,
  episode = 1,
  startSec,
  colorHex = 'E11D48',
  preferredQuality,
  preferredAudio,
  febboxToken,
  onClose,
  onProgress,
}: CinemaEmbedPlayerProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const adapter = useMemo(
    () =>
      new CinemaEmbedAdapter(
        providerConfig
          ? {
            config: {
              originUrl: providerConfig.originUrl || 'https://embed.cinelite.xyz',
              movieTemplate: providerConfig.movieTemplate || '/movie/{tmdbId}',
              tvTemplate: providerConfig.tvTemplate || '/tv/{tmdbId}/{season}/{episode}',
              animeTemplate: providerConfig.animeTemplate || '/anime/{anilistId}/{episode}',
            },
          }
          : undefined
      ),
    [providerConfig]
  );

  const allowedOrigin = useMemo(() => {
    const raw = adapter.metadata.config.originUrl || 'https://embed.cinelite.xyz';
    try {
      return new URL(raw).origin;
    } catch {
      return 'https://embed.cinelite.xyz';
    }
  }, [adapter]);

  const targetUrl = useMemo(() => {
    return (
      adapter.buildUrl({
        canonicalItem,
        season,
        episode,
        startSec,
        quality: preferredQuality && preferredQuality !== 'Auto' ? preferredQuality : undefined,
        colorHex,
        suggestionUi: false,
      }) || ''
    );
  }, [adapter, canonicalItem, season, episode, startSec, preferredQuality, colorHex]);

  // Hardened bidirectional postMessage bridge (strict origin + sourceWindow + Zod schema validation)
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const parsed = parseCinemaEmbedMessage(
        event.origin,
        allowedOrigin,
        event.source,
        iframeRef.current?.contentWindow,
        event.data
      );
      if (!parsed) return;

      if (parsed.type === 'CINELITE_EXIT_PLAYER') {
        onClose?.();
        return;
      }

      if (parsed.type === 'CINELITE_PLAYBACK_PROGRESS') {
        onProgress?.({
          currentTime: parsed.currentTime,
          duration: parsed.duration,
          completed: Boolean(parsed.completed),
          season: parsed.season ?? season,
          episode: parsed.episode ?? episode,
        });
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [allowedOrigin, episode, onClose, onProgress, season]);

  const handleIframeLoad = useCallback(() => {
    setIsLoading(false);
    const targetWin = iframeRef.current?.contentWindow;
    if (!targetWin) return;

    // Sync VelCine UI preferences strictly to allowedOrigin (NEVER '*')
    sendCinemaEmbedPostMessage(targetWin, allowedOrigin, {
      type: 'CINELITE_SYNC_SETTINGS',
      settings: {
        autoplay: true,
        themeColor: `#${colorHex.replace(/^#/, '')}`,
        subtitleSize: 'md',
        ...(preferredQuality ? { preferredQuality } : {}),
        ...(preferredAudio ? { preferredAudio } : {}),
      },
    });

    // Optional encrypted local-vault FebBox token forwarded strictly to allowedOrigin (never logged)
    if (febboxToken) {
      sendCinemaEmbedPostMessage(targetWin, allowedOrigin, {
        type: 'CINELITE_SYNC_FEBBOX_TOKEN',
        token: febboxToken,
      });
    }
  }, [allowedOrigin, colorHex, febboxToken, preferredQuality, preferredAudio]);

  useEffect(() => {
    const targetWin = iframeRef.current?.contentWindow;
    if (!targetWin || isLoading) return;
    sendCinemaEmbedPostMessage(targetWin, allowedOrigin, {
      type: 'CINELITE_SYNC_SETTINGS',
      settings: {
        autoplay: true,
        themeColor: `#${colorHex.replace(/^#/, '')}`,
        subtitleSize: 'md',
        ...(preferredQuality ? { preferredQuality } : {}),
        ...(preferredAudio ? { preferredAudio } : {}),
      },
    });
  }, [allowedOrigin, colorHex, preferredQuality, preferredAudio, isLoading]);

  const handleReload = useCallback(() => {
    setIsLoading(true);
    setLoadError(false);
    if (iframeRef.current && targetUrl) {
      iframeRef.current.src = targetUrl;
    }
  }, [targetUrl]);

  return (
    <div className="relative w-full h-full bg-black rounded-2xl overflow-hidden shadow-2xl flex flex-col select-none">
      {/* Main Iframe Viewport (Zero redundant inner header bars — outer top bar manages title, servers & fullscreen) */}
      <div className="relative flex-1 w-full h-full min-h-[280px] bg-black">
        {isLoading && (
          <VelCineLoader
            mode="video"
            title={canonicalItem.title}
            className="absolute inset-0 z-10 rounded-none"
          />
        )}

        {loadError || !targetUrl ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 p-6 text-center bg-[#08090C]">
            <AlertCircle size={32} className="text-[#E11D48]" />
            <div>
              <h4 className="font-editorial text-lg font-bold text-[#F4F1EA]">Stream Unavailable</h4>
              <p className="text-xs text-[#8E95A5] mt-1 max-w-sm">
                Please switch to Server 2 (Multi-Audio) or Direct Stream in the top bar for adaptive playback.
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
            data-testid="cinema-embed-iframe"
            src={targetUrl}
            title={`VelCine Player - ${canonicalItem.title}`}
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
            onLoad={handleIframeLoad}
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
