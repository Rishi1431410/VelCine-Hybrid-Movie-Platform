import { useEffect, useRef, useState, useCallback } from 'react';
import Artplayer from 'artplayer';
import Hls from 'hls.js';
import shaka from 'shaka-player';
import { Download, Palette, RotateCcw, RotateCw, Sliders, Captions, Sun, Volume2 } from 'lucide-react';
import {
  CanonicalMediaItem,
  NormalizedAudioTrack,
  NormalizedQualityOption,
  NormalizedSubtitleTrack,
} from '@velcine/providers';
import { TheIntroDBOverlay, TheIntroDBSegment } from './TheIntroDBOverlay';
import { LiveSubtitleCustomizer, SubtitleStyleSettings } from './LiveSubtitleCustomizer';
import { VelCineLoader } from '../common/VelCineLoader';
import { cn } from '../../lib/utils';
import {
  deduplicateAudioTracks,
  deduplicateQualities,
  deduplicateSubtitles,
  normalizeLanguageCode,
  normalizeQualityLabel,
  resolveAudioTrackAvailability,
} from '../../utils/playbackPrefs';
import {
  enableKeepAwake,
  disableKeepAwake,
  setupMediaSession,
  updateMediaSessionState,
  setDeviceBrightness,
  getDeviceBrightness,
} from '../../native/mediaExperience';
import { hapticMedium, hapticLight } from '../../native/haptics';

export interface ArtPlayerEngineProps {
  canonicalItem: CanonicalMediaItem;
  streamUrl: string;
  season?: number;
  episode?: number;
  startSec?: number;
  audioTracks?: NormalizedAudioTrack[];
  subtitles?: NormalizedSubtitleTrack[];
  qualities?: NormalizedQualityOption[];
  preferredAudio?: string;
  preferredQuality?: string;
  supportsDownloads?: boolean;
  isLive?: boolean;
  backupStreamUrls?: string[];
  onBackupStatusChange?: (status: string | null) => void;
  onOpenSubtitleEditor?: () => void;
  onPlaybackStalled?: (reason: string) => void;
  onSelectAudioTrack?: (track: NormalizedAudioTrack) => void;
  onSelectQuality?: (qualityLabel: string) => void;
  onProgress?: (progress: {
    currentTime: number;
    duration: number;
    completed: boolean;
    season?: number;
    episode?: number;
    audioLang?: string;
    subtitleLang?: string;
  }) => void;
  onNextEpisode?: () => void;
}

/**
 * Pure WebVTT timestamp shifter for live client-side subtitle sync offset (ms)
 */
export function shiftVttContent(vttText: string, offsetMs: number): string {
  if (!offsetMs) return vttText;
  const deltaSec = offsetMs / 1000;

  const parseSec = (ts: string) => {
    const parts = ts.trim().replace(',', '.').split(':');
    if (parts.length === 3) return parseFloat(parts[0]) * 3600 + parseFloat(parts[1]) * 60 + parseFloat(parts[2]);
    if (parts.length === 2) return parseFloat(parts[0]) * 60 + parseFloat(parts[1]);
    return 0;
  };

  const formatVtt = (sec: number) => {
    const msTotal = Math.max(0, Math.round(sec * 1000));
    const h = Math.floor(msTotal / 3600000);
    const m = Math.floor((msTotal % 3600000) / 60000);
    const s = Math.floor((msTotal % 60000) / 1000);
    const ms = msTotal % 1000;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
  };

  return vttText
    .split('\n')
    .map((line) => {
      const m = line.match(/(\d{1,2}:\d{2}:\d{2}[.,]\d{3}|\d{2}:\d{2}[.,]\d{3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[.,]\d{3}|\d{2}:\d{2}[.,]\d{3})(.*)/);
      if (!m) return line;
      const start = Math.max(0, parseSec(m[1]) + deltaSec);
      const end = Math.max(start + 0.1, parseSec(m[2]) + deltaSec);
      return `${formatVtt(start)} --> ${formatVtt(end)}${m[3] || ''}`;
    })
    .join('\n');
}

/**
 * Mode 2 — Unified Direct Mode Engine
 * Single ArtPlayer.js UI shell wiring Shaka Player into customType.mpd (DASH) and hls.js/Shaka into customType.m3u8 (HLS).
 * Guarantees video.crossOrigin = "anonymous", CORS WebVTT subtitle switching, and live offset shifting.
 */
export function ArtPlayerEngine({
  canonicalItem,
  streamUrl,
  season = 1,
  episode = 1,
  startSec = 0,
  audioTracks = [],
  subtitles: initialSubtitles = [],
  qualities = [],
  preferredAudio,
  preferredQuality,
  supportsDownloads = false,
  isLive = false,
  backupStreamUrls = [],
  onBackupStatusChange,
  onOpenSubtitleEditor,
  onPlaybackStalled,
  onSelectAudioTrack,
  onSelectQuality,
  onProgress,
  onNextEpisode,
}: ArtPlayerEngineProps) {
  const artRef = useRef<HTMLDivElement>(null);
  const playerInstance = useRef<Artplayer | null>(null);
  const hlsInstanceRef = useRef<Hls | null>(null);
  const shakaInstanceRef = useRef<shaka.Player | null>(null);
  const subtitleBlobUrlRef = useRef<string | null>(null);
  const resumeTimeRef = useRef<number>(startSec);
  const startSecRef = useRef<number>(startSec);
  startSecRef.current = startSec;
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const onPlaybackStalledRef = useRef(onPlaybackStalled);
  onPlaybackStalledRef.current = onPlaybackStalled;

  const [currentTimeSec, setCurrentTimeSec] = useState<number>(startSec);
  const [selectedAudioLang, setSelectedAudioLang] = useState<string>(
    preferredAudio || audioTracks[0]?.language || 'original'
  );
  const [selectedQualityUrl, setSelectedQualityUrl] = useState<string>(() => {
    if (preferredQuality && preferredQuality !== 'Auto' && qualities.length > 0) {
      const hit = qualities.find((q) =>
        q.quality.toLowerCase().includes(preferredQuality.toLowerCase()) ||
        q.resolution.toLowerCase().includes(preferredQuality.toLowerCase())
      );
      if (hit) return hit.url;
    }
    return streamUrl;
  });
  const [selectedQualityLabel, setSelectedQualityLabel] = useState<string>(
    preferredQuality || qualities[0]?.quality || 'Auto'
  );
  const dedupedInitialSubs = deduplicateSubtitles(initialSubtitles);
  const [nativeAudioTracks, setNativeAudioTracks] = useState<NormalizedAudioTrack[]>([]);
  const [availableSubtitles, setAvailableSubtitles] = useState<NormalizedSubtitleTrack[]>(dedupedInitialSubs);
  const [activeSubUrl, setActiveSubUrl] = useState<string>(dedupedInitialSubs[0]?.url || '');
  const [subtitlesEnabled, setSubtitlesEnabled] = useState<boolean>(true);
  const [isSubtitleCustomizerOpen, setIsSubtitleCustomizerOpen] = useState<boolean>(false);
  const [autoSkipIntro, setAutoSkipIntro] = useState<boolean>(false);
  const [isSwitchingStream, setIsSwitchingStream] = useState<boolean>(false);
  const [activeBackupIndex, setActiveBackupIndex] = useState<number>(0);
  const [liveStatusBanner, setLiveStatusBanner] = useState<string | null>(null);
  const backupStreamUrlsRef = useRef<string[]>(backupStreamUrls);
  backupStreamUrlsRef.current = backupStreamUrls;
  const activeBackupIndexRef = useRef<number>(activeBackupIndex);
  activeBackupIndexRef.current = activeBackupIndex;
  const onBackupStatusChangeRef = useRef(onBackupStatusChange);
  onBackupStatusChangeRef.current = onBackupStatusChange;
  const [isVideoLoading, setIsVideoLoading] = useState<boolean>(
    !(typeof import.meta !== 'undefined' && Boolean((import.meta as any)?.env?.VITEST))
  );

  useEffect(() => {
    setActiveBackupIndex(0);
    setLiveStatusBanner(null);
    onBackupStatusChangeRef.current?.(null);
  }, [streamUrl]);
  const isSwitchingStreamRef = useRef<boolean>(false);
  const [seekFeedback, setSeekFeedback] = useState<{ direction: 'left' | 'right'; show: boolean }>({
    direction: 'left',
    show: false,
  });

  const [subtitleSettings, setSubtitleSettings] = useState<SubtitleStyleSettings>({
    fontSize: 'md',
    color: 'white',
    bgOpacity: 0.5,
    offsetMs: 0,
  });

  const isLiveStream = Boolean(
    isLive ||
      canonicalItem.canonicalKey?.startsWith('live::') ||
      streamUrl.includes('/api/live/')
  );

  const runtimeSecs = (canonicalItem.runtimeMins || 120) * 60;
  const [segments] = useState<TheIntroDBSegment[]>(() =>
    isLiveStream
      ? []
      : [
          { type: 'intro', start_sec: 15, end_sec: 95 },
          { type: 'credits', start_sec: Math.max(120, runtimeSecs - 240), end_sec: runtimeSecs },
        ]
  );
  const segmentsRef = useRef(segments);
  segmentsRef.current = segments;
  const autoSkipIntroRef = useRef(autoSkipIntro);
  autoSkipIntroRef.current = autoSkipIntro;
  const selectedAudioLangRef = useRef(selectedAudioLang);
  selectedAudioLangRef.current = selectedAudioLang;
  const subtitleSettingsRef = useRef(subtitleSettings);
  subtitleSettingsRef.current = subtitleSettings;

  useEffect(() => {
    const cleanQuals = deduplicateQualities(qualities);
    if (preferredQuality && preferredQuality !== 'Auto' && cleanQuals.length > 0) {
      const targetNorm = normalizeQualityLabel(preferredQuality).toLowerCase();
      const hit = cleanQuals.find(
        (q) =>
          q.quality.toLowerCase().includes(targetNorm) ||
          q.resolution.toLowerCase().includes(targetNorm)
      );
      if (hit) {
        setSelectedQualityUrl(hit.url);
        setSelectedQualityLabel(hit.quality);
        return;
      }
    }
    setSelectedQualityUrl(streamUrl);
    setSelectedQualityLabel(
      cleanQuals[0]?.quality || normalizeQualityLabel(preferredQuality) || 'Auto'
    );
  }, [streamUrl, preferredQuality, qualities]);

  useEffect(() => {
    if (preferredAudio) {
      setSelectedAudioLang(preferredAudio);
      // Apply matching native HLS/Shaka audio track if already initialized
      const targetCode = normalizeLanguageCode(preferredAudio);
      if (hlsInstanceRef.current && Array.isArray(hlsInstanceRef.current.audioTracks)) {
        const idx = hlsInstanceRef.current.audioTracks.findIndex(
          (t, i) =>
            normalizeLanguageCode(t.lang || t.name || `track_${i}`) === targetCode
        );
        if (idx >= 0) hlsInstanceRef.current.audioTrack = idx;
      } else if (shakaInstanceRef.current && targetCode !== 'original') {
        try {
          const langs = shakaInstanceRef.current.getAudioLanguages?.() || [];
          const hitLang = langs.find((l) => normalizeLanguageCode(l) === targetCode);
          if (hitLang) shakaInstanceRef.current.selectAudioLanguage(hitLang);
        } catch {
          // Non-fatal
        }
      }
    } else if (audioTracks[0]?.language) {
      setSelectedAudioLang(audioTracks[0].language);
    }
  }, [preferredAudio, audioTracks]);

  useEffect(() => {
    const cleanSubs = deduplicateSubtitles(initialSubtitles);
    if (cleanSubs.length > 0) {
      setAvailableSubtitles(cleanSubs);
      if (!activeSubUrl) {
        setActiveSubUrl(cleanSubs[0].url);
      }
    }
  }, [initialSubtitles, activeSubUrl]);

  // Automatic Stremio / OpenSubtitles v3 fallback when primary engine returns 0 subtitles
  useEffect(() => {
    if (initialSubtitles.length > 0) return;
    const imdbId = canonicalItem.externalIds.imdb;
    if (!imdbId) return;

    let active = true;
    fetch(
      `/api/catalog/subtitles/${canonicalItem.mediaType}/${encodeURIComponent(imdbId)}?season=${season}&episode=${episode}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !Array.isArray(data?.subtitles) || data.subtitles.length === 0) return;
        const cleanFallbackSubs = deduplicateSubtitles(data.subtitles);
        setAvailableSubtitles(cleanFallbackSubs);
        if (cleanFallbackSubs[0]?.url) {
          setActiveSubUrl(cleanFallbackSubs[0].url);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [initialSubtitles.length, canonicalItem.externalIds.imdb, canonicalItem.mediaType, season, episode]);

  const applySubtitleStyling = useCallback((settings: SubtitleStyleSettings) => {
    const art = playerInstance.current;
    if (!art || !art.subtitle) return;
    const el = (art.subtitle as any).$el as HTMLElement | undefined;
    if (el) {
      el.style.zIndex = '40';
      el.style.fontSize = settings.fontSize === 'sm' ? '16px' : settings.fontSize === 'md' ? '22px' : '28px';
      el.style.color = settings.color === 'yellow' ? '#FDE047' : settings.color === 'cyan' ? '#38BDF8' : '#F4F1EA';
      el.style.backgroundColor = `rgba(0, 0, 0, ${settings.bgOpacity})`;
      el.style.textShadow = '0 2px 6px rgba(0, 0, 0, 0.95)';
      el.style.padding = '2px 8px';
      el.style.borderRadius = '6px';
    }
  }, []);

  const switchSubtitleTrack = useCallback(
    async (trackUrl: string, label: string, offsetMs: number) => {
      const art = playerInstance.current;
      if (!art || !art.subtitle || !trackUrl) return;

      let targetUrl = trackUrl;
      if (offsetMs !== 0) {
        try {
          const resp = await fetch(trackUrl);
          if (resp.ok) {
            const rawVtt = await resp.text();
            const shifted = shiftVttContent(rawVtt, offsetMs);
            if (subtitleBlobUrlRef.current) URL.revokeObjectURL(subtitleBlobUrlRef.current);
            const blobUrl = URL.createObjectURL(new Blob([shifted], { type: 'text/vtt;charset=utf-8' }));
            subtitleBlobUrlRef.current = blobUrl;
            targetUrl = blobUrl;
          }
        } catch {
          // Keep original URL if shifting fetch fails
        }
      }

      art.subtitle.switch(targetUrl, { name: label, type: 'vtt' } as any);
      art.subtitle.show = true;
      setSubtitlesEnabled(true);
      applySubtitleStyling(subtitleSettings);
    },
    [applySubtitleStyling, subtitleSettings]
  );

  const normalizeSubProxyUrl = (rawUrl: string) => {
    if (!rawUrl || rawUrl.startsWith('/api/proxy/subtitle')) return rawUrl;
    if (rawUrl.endsWith('.ass') || rawUrl.endsWith('.ssa') || rawUrl.endsWith('.srt')) {
      return `/api/proxy/subtitle?url=${encodeURIComponent(rawUrl)}`;
    }
    return rawUrl;
  };

  const defaultSub = availableSubtitles.find((s) => s.url === activeSubUrl) || availableSubtitles[0];
  const defaultSubUrl = defaultSub ? normalizeSubProxyUrl(defaultSub.url) : '';

  // MX/VLC style touch swipe gestures (left 35% brightness, right 35% volume)
  const [hudState, setHudState] = useState<{
    type: 'brightness' | 'volume' | null;
    value: number;
    visible: boolean;
  }>({ type: null, value: 0, visible: false });
  const hudTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartRef = useRef<{
    x: number;
    y: number;
    mode: 'brightness' | 'volume' | null;
    startVal: number;
  } | null>(null);
  const currentBrightnessRef = useRef<number>(0.7);

  useEffect(() => {
    getDeviceBrightness().then((b) => {
      currentBrightnessRef.current = b;
    });
  }, []);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (touch.clientX - rect.left) / rect.width;
    if (relX <= 0.35) {
      touchStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        mode: 'brightness',
        startVal: currentBrightnessRef.current,
      };
    } else if (relX >= 0.65) {
      const vol = playerInstance.current ? playerInstance.current.volume : 0.85;
      touchStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        mode: 'volume',
        startVal: vol,
      };
    } else {
      touchStartRef.current = null;
    }
  };

  const handleTouchMove = async (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current || !touchStartRef.current.mode) return;
    const touch = e.touches[0];
    const rect = e.currentTarget.getBoundingClientRect();
    const deltaY = touchStartRef.current.y - touch.clientY;
    const sensitivity = deltaY / (rect.height * 0.75);

    if (hudTimerRef.current) clearTimeout(hudTimerRef.current);

    if (touchStartRef.current.mode === 'brightness') {
      const nextB = Math.max(0.05, Math.min(1.0, touchStartRef.current.startVal + sensitivity));
      currentBrightnessRef.current = nextB;
      await setDeviceBrightness(nextB);
      setHudState({ type: 'brightness', value: Math.round(nextB * 100), visible: true });
    } else if (touchStartRef.current.mode === 'volume') {
      const nextV = Math.max(0, Math.min(1.0, touchStartRef.current.startVal + sensitivity));
      if (playerInstance.current) {
        playerInstance.current.volume = nextV;
      }
      setHudState({ type: 'volume', value: Math.round(nextV * 100), visible: true });
    }
  };

  const handleTouchEnd = () => {
    touchStartRef.current = null;
    if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
    hudTimerRef.current = setTimeout(() => {
      setHudState((prev) => ({ ...prev, visible: false }));
    }, 1200);
  };

  const effectivePlaybackUrl =
    isLiveStream && activeBackupIndex > 0 && backupStreamUrls[activeBackupIndex - 1]
      ? backupStreamUrls[activeBackupIndex - 1]
      : selectedQualityUrl;

  useEffect(() => {
    if (!artRef.current) return;

    const isTestEnv = typeof import.meta !== 'undefined' && Boolean((import.meta as any)?.env?.VITEST);
    let stallTriggered = false;
    let metadataReady = false;
    let stallTimer: ReturnType<typeof setTimeout> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let networkRetries = 0;
    let mediaRetries = 0;
    if (resumeTimeRef.current > 0.5) {
      isSwitchingStreamRef.current = true;
      setIsSwitchingStream(true);
    }

    const handleLiveFailover = () => {
      if (stallTriggered || isTestEnv) return;
      const backups = backupStreamUrlsRef.current || [];
      const curIdx = activeBackupIndexRef.current;
      if (curIdx < backups.length) {
        stallTriggered = true;
        if (stallTimer) clearTimeout(stallTimer);
        const msg = 'Trying backup stream...';
        setLiveStatusBanner(msg);
        onBackupStatusChangeRef.current?.(msg);
        setActiveBackupIndex(curIdx + 1);
      } else {
        setIsVideoLoading(false);
        const offlineMsg = 'Live stream unavailable — pick another channel';
        setLiveStatusBanner(offlineMsg);
        onBackupStatusChangeRef.current?.(offlineMsg);
      }
    };

    const triggerWatchdogFailover = (reason: string) => {
      if (isLiveStream) {
        handleLiveFailover();
        return;
      }
      if (stallTriggered || metadataReady || isTestEnv) return;
      stallTriggered = true;
      if (stallTimer) clearTimeout(stallTimer);
      onPlaybackStalledRef.current?.(reason);
    };
    const qualitySettings =
      qualities.length > 0
        ? qualities.map((q, idx) => ({
            default: q.url === selectedQualityUrl || idx === 0,
            html: q.quality,
            url: q.url,
          }))
        : [];

    const art = new Artplayer({
      container: artRef.current,
      url: effectivePlaybackUrl,
      poster: canonicalItem.backdropUrl || canonicalItem.posterUrl || undefined,
      volume: 0.85,
      isLive: isLiveStream,
      muted: false,
      autoplay: true,
      pip: true,
      autoSize: true,
      autoMini: false,
      screenshot: true,
      setting: true,
      loop: false,
      flip: true,
      playbackRate: true,
      aspectRatio: true,
      fullscreen: true,
      fullscreenWeb: true,
      subtitleOffset: true,
      miniProgressBar: true,
      mutex: true,
      backdrop: true,
      playsInline: true,
      autoPlayback: true,
      theme: '#E11D48',
      moreVideoAttr: {
        crossOrigin: 'anonymous',
      },
      quality: qualitySettings,
      customType: {
        m3u8: function (video: HTMLMediaElement, url: string, artInstance: Artplayer) {
          video.crossOrigin = 'anonymous';
          if (Hls.isSupported()) {
            if ((artInstance as any).hls) ((artInstance as any).hls as Hls).destroy();
            const hls = new Hls({ maxBufferLength: 30, enableWorker: true });
            hlsInstanceRef.current = hls;
            hls.loadSource(url);
            hls.attachMedia(video);
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
              setLiveStatusBanner(null);
              onBackupStatusChangeRef.current?.(null);
              if (Array.isArray(hls.audioTracks) && hls.audioTracks.length > 0) {
                setNativeAudioTracks(
                  hls.audioTracks.map((t, idx) => ({
                    id: `hls_audio_${t.id ?? idx}`,
                    language: t.lang || `track_${idx}`,
                    label: t.name || t.lang || `Audio ${idx + 1}`,
                    isDefault: idx === hls.audioTrack,
                  }))
                );
              }
            });
            hls.on(Hls.Events.ERROR, (_event, data) => {
              if (!data?.fatal) return;
              if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetries < 2) {
                networkRetries += 1;
                if (isLiveStream) {
                  setLiveStatusBanner('Reconnecting live signal...');
                  onBackupStatusChangeRef.current?.('Reconnecting live signal...');
                }
                retryTimer = setTimeout(() => {
                  try {
                    hls.startLoad();
                  } catch {
                    handleLiveFailover();
                  }
                }, 400 * networkRetries);
                return;
              }
              if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetries < 1) {
                mediaRetries += 1;
                try {
                  hls.recoverMediaError();
                  return;
                } catch {
                  // Fall through to backup/failover
                }
              }
              if (isLiveStream) {
                handleLiveFailover();
              } else {
                triggerWatchdogFailover('Server stalled — switching to next server...');
              }
            });
            (artInstance as any).hls = hls;
            artInstance.on('destroy', () => {
              hls.destroy();
              if (hlsInstanceRef.current === hls) hlsInstanceRef.current = null;
            });
          } else if (shaka.Player.isBrowserSupported()) {
            shaka.polyfill.installAll();
            const shakaPlayer = new shaka.Player();
            shakaPlayer.attach(video);
            shakaInstanceRef.current = shakaPlayer;
            shakaPlayer
              .load(url)
              .then(() => {
                try {
                  const langs = shakaPlayer.getAudioLanguages();
                  if (langs.length > 0) {
                    setNativeAudioTracks(
                      langs.map((lang, idx) => ({
                        id: `shaka_audio_${lang}`,
                        language: lang,
                        label: lang.toUpperCase(),
                        isDefault: idx === 0,
                      }))
                    );
                  }
                } catch {
                  // Ignore if getAudioLanguages unsupported
                }
              })
              .catch(() => {
                artInstance.notice.show = 'HLS stream fallback failed';
                triggerWatchdogFailover('Server stalled — switching to next server...');
              });
            artInstance.on('destroy', () => {
              shakaPlayer.destroy().catch(() => {});
            });
          } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
            video.src = url;
          } else {
            artInstance.notice.show = 'Unsupported HLS format';
          }
        },
        mpd: function (video: HTMLMediaElement, url: string, artInstance: Artplayer) {
          video.crossOrigin = 'anonymous';
          if (shaka.Player.isBrowserSupported()) {
            shaka.polyfill.installAll();
            if (shakaInstanceRef.current) {
              shakaInstanceRef.current.destroy().catch(() => {});
            }
            const shakaPlayer = new shaka.Player();
            shakaPlayer.attach(video);
            shakaInstanceRef.current = shakaPlayer;
            shakaPlayer
              .load(url)
              .then(() => {
                try {
                  const langs = shakaPlayer.getAudioLanguages();
                  if (langs.length > 0) {
                    setNativeAudioTracks(
                      langs.map((lang, idx) => ({
                        id: `shaka_audio_${lang}`,
                        language: lang,
                        label: lang.toUpperCase(),
                        isDefault: idx === 0,
                      }))
                    );
                  }
                } catch {
                  // Ignore if unsupported
                }
              })
              .catch(() => {
                artInstance.notice.show = 'DASH stream failed to load';
                triggerWatchdogFailover('Server stalled — switching to next server...');
              });
            artInstance.on('destroy', () => {
              shakaPlayer.destroy().catch(() => {});
              shakaInstanceRef.current = null;
            });
          } else {
            artInstance.notice.show = 'Shaka Player DASH unsupported in this browser';
          }
        },
      },
      ...(defaultSub
        ? {
            subtitle: {
              url: defaultSubUrl,
              type: 'vtt',
              style: {
                color: '#F4F1EA',
                fontSize: '22px',
                textShadow: '0 2px 6px rgba(0,0,0,0.95)',
                fontWeight: '500',
                zIndex: '40',
              },
              encoding: 'utf-8',
            },
          }
        : {}),
    });

    // 25-second Direct-Player Playback Watchdog: allow cold 1080p/4K MP4 moov range fetches before failing over
    if (!isTestEnv && selectedQualityUrl) {
      stallTimer = setTimeout(() => {
        if (!metadataReady) {
          triggerWatchdogFailover('Server stalled — switching to next server...');
        }
      }, 25000);
    }

    // Guarantee crossOrigin="anonymous" for cross-origin WebVTT tracks
    if (art.video) {
      art.video.crossOrigin = 'anonymous';
    }

    const markReady = () => {
      metadataReady = true;
      isSwitchingStreamRef.current = false;
      setIsSwitchingStream(false);
      setIsVideoLoading(false);
      if (stallTimer) {
        clearTimeout(stallTimer);
        stallTimer = null;
      }
    };

    art.on('video:loadedmetadata', () => {
      markReady();
      const targetResume = Math.max(startSecRef.current, resumeTimeRef.current || 0);
      if (targetResume > 0.5 && Math.abs(art.currentTime - targetResume) > 1.5) {
        try {
          art.currentTime = targetResume;
        } catch {
          // Ignore seek before seekable range
        }
      }
    });
    art.on('video:canplay', markReady);
    art.on('video:playing', () => {
      markReady();
      enableKeepAwake();
      updateMediaSessionState('playing');
    });
    art.on('video:play', () => {
      enableKeepAwake();
      updateMediaSessionState('playing');
      hapticMedium();
    });
    art.on('video:pause', () => {
      disableKeepAwake();
      updateMediaSessionState('paused');
      hapticMedium();
    });
    art.on('video:error', () => {
      triggerWatchdogFailover('Server stalled — switching to next server...');
    });

    art.on('ready', () => {
      markReady();
      if (art.video) art.video.crossOrigin = 'anonymous';
      const targetResume = Math.max(startSecRef.current, resumeTimeRef.current || 0);
      if (targetResume > 0.5 && Math.abs(art.currentTime - targetResume) > 1.5) {
        try {
          art.currentTime = targetResume;
        } catch {
          // Ignore
        }
      }
      if (defaultSub && art.subtitle) {
        art.subtitle.show = true;
        applySubtitleStyling(subtitleSettingsRef.current);
      }
    });

    art.on('video:timeupdate', () => {
      if (!isSwitchingStreamRef.current && art.currentTime > 0.5) {
        resumeTimeRef.current = art.currentTime;
      }
      setCurrentTimeSec(art.currentTime);
      if (!isLiveStream && autoSkipIntroRef.current) {
        const introSeg = segmentsRef.current.find((s) => s.type === 'intro');
        if (introSeg && art.currentTime >= introSeg.start_sec && art.currentTime < introSeg.end_sec) {
          art.currentTime = introSeg.end_sec;
          art.notice.show = 'Auto-skipped intro';
        }
      }

      onProgressRef.current?.({
        currentTime: art.currentTime,
        duration: art.duration || runtimeSecs,
        completed: art.duration > 0 && art.currentTime / art.duration >= 0.92,
        season,
        episode,
        audioLang: selectedAudioLangRef.current,
        subtitleLang: defaultSub?.language || 'none',
      });
    });

    const cleanupMediaSession = setupMediaSession(
      {
        title:
          canonicalItem.mediaType === 'tv' || canonicalItem.mediaType === 'anime'
            ? `${canonicalItem.title} - S${season}E${episode}`
            : canonicalItem.title,
        artist: canonicalItem.genres?.slice(0, 2).join(', ') || 'VelCine Cinema',
        album: canonicalItem.title,
        posterUrl: canonicalItem.backdropUrl || canonicalItem.posterUrl || undefined,
      },
      {
        onPlay: () => {
          art.play();
        },
        onPause: () => {
          art.pause();
        },
        onSeekBackward: (offset = 10) => {
          art.currentTime = Math.max(0, art.currentTime - offset);
          hapticLight();
        },
        onSeekForward: (offset = 10) => {
          art.currentTime = Math.min(art.duration || 999999, art.currentTime + offset);
          hapticLight();
        },
      }
    );

    playerInstance.current = art;

    return () => {
      cleanupMediaSession();
      disableKeepAwake();
      if (stallTimer) clearTimeout(stallTimer);
      if (retryTimer) clearTimeout(retryTimer);
      if (subtitleBlobUrlRef.current) {
        URL.revokeObjectURL(subtitleBlobUrlRef.current);
        subtitleBlobUrlRef.current = null;
      }
      if (shakaInstanceRef.current) {
        shakaInstanceRef.current.destroy().catch(() => {});
        shakaInstanceRef.current = null;
      }
      if (hlsInstanceRef.current) {
        try {
          hlsInstanceRef.current.stopLoad();
          hlsInstanceRef.current.detachMedia();
          hlsInstanceRef.current.destroy();
        } catch {
          // Non-fatal cleanup guard
        }
        hlsInstanceRef.current = null;
      }
      if (art) {
        if (art.video) {
          try {
            art.video.pause();
            art.video.removeAttribute('src');
            art.video.load();
          } catch {
            // Non-fatal cleanup guard
          }
        }
        if (art.destroy) {
          art.destroy(false);
        }
      }
      if (typeof document !== 'undefined') {
        document.querySelectorAll('.art-mini').forEach((el) => el.remove());
      }
      playerInstance.current = null;
    };
  }, [
    effectivePlaybackUrl,
    canonicalItem.id,
    canonicalItem.backdropUrl,
    canonicalItem.posterUrl,
    season,
    episode,
    defaultSubUrl,
    runtimeSecs,
    applySubtitleStyling,
  ]);

  const triggerDoubleTapSeek = (direction: 'left' | 'right') => {
    if (!playerInstance.current) return;
    const delta = direction === 'left' ? -10 : 10;
    playerInstance.current.currentTime = Math.max(0, playerInstance.current.currentTime + delta);
    hapticMedium();
    setSeekFeedback({ direction, show: true });
    setTimeout(() => setSeekFeedback((prev) => ({ ...prev, show: false })), 600);
  };

  const effectiveAudioTracks: NormalizedAudioTrack[] = deduplicateAudioTracks(
    audioTracks.length > 0
      ? audioTracks
      : nativeAudioTracks.length > 0
        ? nativeAudioTracks
        : [{ id: 'original', language: 'original', label: 'Original Audio', isDefault: true }]
  );

  const audioAvailability = resolveAudioTrackAvailability(effectiveAudioTracks, selectedAudioLang);
  const actualAudioSelectValue = audioAvailability.activeTrack?.language || effectiveAudioTracks[0]?.language || 'original';

  const cleanQualities = deduplicateQualities(qualities);
  const qualityChoices: Array<{ label: string; url: string }> =
    cleanQualities.length > 0
      ? cleanQualities.map((q) => ({ label: q.quality || q.resolution, url: q.url }))
      : [{ label: selectedQualityLabel || 'Auto', url: streamUrl }];

  const handleAudioSelectChange = (val: string) => {
    const picked =
      effectiveAudioTracks.find((t) => t.id === val || t.language === val) ||
      effectiveAudioTracks[0];
    if (!picked) return;
    setSelectedAudioLang(picked.language);
    if (playerInstance.current && playerInstance.current.currentTime > 0) {
      resumeTimeRef.current = playerInstance.current.currentTime;
    }
    if (picked.id.startsWith('hls_audio_') && hlsInstanceRef.current) {
      const idx = hlsInstanceRef.current.audioTracks.findIndex(
        (t, i) => `hls_audio_${t.id ?? i}` === picked.id
      );
      if (idx >= 0) hlsInstanceRef.current.audioTrack = idx;
    } else if (picked.id.startsWith('shaka_audio_') && shakaInstanceRef.current) {
      try {
        shakaInstanceRef.current.selectAudioLanguage(picked.language);
      } catch {
        // Non-fatal
      }
    }
    if (playerInstance.current) {
      playerInstance.current.notice.show = `Audio: ${picked.label}`;
    }
    onSelectAudioTrack?.(picked);
  };

  const handleQualitySelectChange = (label: string) => {
    setSelectedQualityLabel(label);
    const matched = qualityChoices.find((q) => q.label === label);
    if (playerInstance.current && playerInstance.current.currentTime > 0) {
      resumeTimeRef.current = playerInstance.current.currentTime;
    }
    if (matched && matched.url && matched.url !== selectedQualityUrl) {
      setSelectedQualityUrl(matched.url);
    }
    if (playerInstance.current) {
      playerInstance.current.notice.show = `Quality: ${label}`;
    }
    onSelectQuality?.(label);
  };

  return (
    <div className="relative w-full h-full flex flex-col gap-2">
      {/* Direct Engine Control Strip (Audio/Dubs, Quality, Subtitles, Download) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#0D0F14]/90 border border-white/10 text-xs">
        <div className="flex items-center gap-3 flex-wrap">
          <label className="flex items-center gap-1.5 text-[11px] font-mono text-[#8E95A5]">
            <span>Audio:</span>
            <select
              data-testid="artplayer-audio-select"
              value={actualAudioSelectValue}
              onChange={(e) => handleAudioSelectChange(e.target.value)}
              className="px-2 py-0.5 rounded-md bg-black/70 border border-white/15 text-[#F4F1EA] text-[11px] font-mono focus:outline-none focus:border-[#E11D48] cursor-pointer"
            >
              {effectiveAudioTracks.map((track) => (
                <option key={track.id} value={track.language}>
                  {track.label}
                </option>
              ))}
            </select>
            {audioAvailability.missingRequestedDub && (
              <span
                data-testid="artplayer-audio-honest-note"
                className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px]"
              >
                {audioAvailability.requestedLabel} N/A · {audioAvailability.activeTrack?.label || 'Original Audio'} active
              </span>
            )}
          </label>

          <label className="flex items-center gap-1.5 text-[11px] font-mono text-[#8E95A5]">
            <span>Quality:</span>
            <select
              data-testid="artplayer-quality-select"
              value={selectedQualityLabel}
              onChange={(e) => handleQualitySelectChange(e.target.value)}
              className="px-2 py-0.5 rounded-md bg-black/70 border border-white/15 text-[#F4F1EA] text-[11px] font-mono focus:outline-none focus:border-[#F59E0B] cursor-pointer"
            >
              {qualityChoices.map((q) => (
                <option key={q.label} value={q.label}>
                  {q.label}
                </option>
              ))}
            </select>
          </label>

          {/* Subtitle Track Selector (hidden cleanly on Live TV unless real subtitle tracks exist) */}
          {(!isLiveStream || availableSubtitles.length > 0) && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-mono text-[#8E95A5] flex items-center gap-1">
                <Captions size={12} className="text-[#F59E0B]" />
                Subs:
              </span>
              {availableSubtitles.length === 0 ? (
                <span className="text-[11px] font-mono text-[#8E95A5]">No external VTT found</span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setSubtitlesEnabled(false);
                      if (playerInstance.current) {
                        playerInstance.current.subtitle.show = false;
                      }
                    }}
                    className={`px-2 py-0.5 rounded-md font-mono text-[11px] cursor-pointer ${
                      !subtitlesEnabled ? 'bg-white/20 text-white' : 'bg-white/5 text-[#8E95A5]'
                    }`}
                  >
                    Off
                  </button>
                  {availableSubtitles.slice(0, 5).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setActiveSubUrl(sub.url);
                        switchSubtitleTrack(sub.url, sub.label, subtitleSettings.offsetMs);
                      }}
                      className={`px-2 py-0.5 rounded-md font-mono text-[11px] cursor-pointer transition-colors ${
                        subtitlesEnabled && activeSubUrl === sub.url
                          ? 'bg-[#F59E0B] text-[#08090C] font-semibold'
                          : 'bg-white/5 text-[#8E95A5] hover:text-[#F4F1EA]'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {(!isLiveStream || availableSubtitles.length > 0) && (
            <button
              type="button"
              onClick={() => setIsSubtitleCustomizerOpen(!isSubtitleCustomizerOpen)}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-[#F4F1EA] transition-colors cursor-pointer"
            >
              <Palette size={12} className="text-[#F59E0B]" />
              <span>Style &amp; Offset Subs</span>
            </button>
          )}

          {onOpenSubtitleEditor && (
            <button
              type="button"
              onClick={onOpenSubtitleEditor}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-[#F4F1EA] transition-colors cursor-pointer"
            >
              <Sliders size={12} />
              <span>Sub Editor</span>
            </button>
          )}

          {supportsDownloads && (
            <a
              href={selectedQualityUrl}
              download={`${canonicalItem.title}.mp4`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/20 transition-colors"
            >
              <Download size={12} />
              <span>Download</span>
            </a>
          )}
        </div>
      </div>

      {/* Main Viewport Container */}
      <div className="relative flex-1 w-full flex items-center justify-center rounded-xl overflow-hidden bg-black">
        <div
          onDoubleClick={() => triggerDoubleTapSeek('left')}
          className="absolute inset-y-0 left-0 w-1/5 z-10 cursor-pointer"
          title="Double click to seek -10s"
        />
        <div
          onDoubleClick={() => triggerDoubleTapSeek('right')}
          className="absolute inset-y-0 right-0 w-1/5 z-10 cursor-pointer"
          title="Double click to seek +10s"
        />

        {seekFeedback.show && (
          <div
            className={`absolute z-30 top-1/2 -translate-y-1/2 p-5 rounded-full bg-black/70 backdrop-blur-md border border-white/20 text-[#F4F1EA] flex flex-col items-center justify-center animate-ping ${
              seekFeedback.direction === 'left' ? 'left-1/4' : 'right-1/4'
            }`}
          >
            {seekFeedback.direction === 'left' ? <RotateCcw size={28} /> : <RotateCw size={28} />}
            <span className="text-xs font-mono font-bold mt-1">10s</span>
          </div>
        )}

        <div
          ref={artRef}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="w-full h-full min-h-[460px] lg:min-h-[580px] aspect-video bg-black"
        />

        {hudState.visible && (
          <div
            data-testid="artplayer-hud-pill"
            className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-40 px-5 py-3 rounded-2xl bg-[#08090C]/85 border border-white/20 backdrop-blur-xl shadow-2xl flex items-center gap-3 animate-in fade-in zoom-in-95 duration-150"
          >
            {hudState.type === 'brightness' ? (
              <Sun size={20} className="text-[#F59E0B]" />
            ) : (
              <Volume2 size={20} className="text-[#E11D48]" />
            )}
            <div className="flex flex-col gap-1 w-28">
              <div className="flex justify-between text-[11px] font-mono font-bold text-[#F4F1EA]">
                <span>{hudState.type === 'brightness' ? 'Brightness' : 'Volume'}</span>
                <span>{hudState.value}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-75',
                    hudState.type === 'brightness' ? 'bg-[#F59E0B]' : 'bg-[#E11D48]'
                  )}
                  style={{ width: `${hudState.value}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {isLiveStream && liveStatusBanner && (
          <div
            data-testid="live-failover-status"
            className="pointer-events-none absolute top-4 left-4 z-30 px-3 py-1.5 rounded-full bg-black/80 border border-[#F59E0B]/40 text-[#F59E0B] text-[11px] font-mono flex items-center gap-2 shadow-xl backdrop-blur-md"
          >
            <span className="w-2 h-2 rounded-full bg-[#F59E0B] animate-pulse" />
            <span>{liveStatusBanner}</span>
          </div>
        )}

        {isVideoLoading && !isSwitchingStream && (
          <VelCineLoader
            mode="video"
            title={canonicalItem.title}
            className="pointer-events-none absolute inset-0 z-20 rounded-xl"
          />
        )}

        {isSwitchingStream && (
          <div
            data-testid="artplayer-switching-overlay"
            className="pointer-events-none absolute inset-0 z-30 bg-black/65 backdrop-blur-sm flex items-center justify-center"
          >
            <div className="px-4 py-2 rounded-full bg-[#12151C]/95 border border-white/15 text-xs font-mono text-[#F4F1EA] flex items-center gap-2 shadow-xl">
              <span className="w-2 h-2 rounded-full bg-[#E11D48] animate-ping" />
              <span>Syncing audio &amp; video stream...</span>
            </div>
          </div>
        )}

        {!isLiveStream && (
          <TheIntroDBOverlay
            currentSec={currentTimeSec}
            segments={segments}
            onSeek={(sec) => {
              if (playerInstance.current) playerInstance.current.currentTime = sec;
            }}
            onNextEpisode={() => {
              if (onNextEpisode) {
                onNextEpisode();
              } else if (playerInstance.current) {
                playerInstance.current.notice.show = 'Loading next episode...';
              }
            }}
            autoSkipIntro={autoSkipIntro}
            onToggleAutoSkip={() => setAutoSkipIntro(!autoSkipIntro)}
          />
        )}

        <LiveSubtitleCustomizer
          isOpen={isSubtitleCustomizerOpen}
          onClose={() => setIsSubtitleCustomizerOpen(false)}
          settings={subtitleSettings}
          onChangeSettings={(newSettings) => {
            const offsetChanged = newSettings.offsetMs !== subtitleSettings.offsetMs;
            setSubtitleSettings(newSettings);
            applySubtitleStyling(newSettings);
            if (offsetChanged && activeSubUrl) {
              const currentTrack = availableSubtitles.find((s) => s.url === activeSubUrl);
              switchSubtitleTrack(activeSubUrl, currentTrack?.label || 'Subtitles', newSettings.offsetMs);
            }
          }}
        />
      </div>
    </div>
  );
}
