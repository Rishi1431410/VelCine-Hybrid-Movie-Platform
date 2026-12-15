import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  ArrowLeft,
  ChevronDown,
  Users,
  ListVideo,
  Server,
  ShieldAlert,
  Captions,
  RefreshCw,
  Maximize2,
  Minimize2,
  Volume2,
  SlidersHorizontal,
  Sparkles,
  Play,
} from 'lucide-react';
import {
  CanonicalMediaItem,
  MultiEngineRegistry,
  NormalizedAudioTrack,
  PlaybackResponse,
  ProviderMetadata,
} from '@velcine/providers';
import { IVelCineLocalStore } from '@velcine/db';
import { FeaturedMovie } from '../hero/SpotlightHero';
import { InPlayerEpisodeDrawer, EpisodeItem } from './InPlayerEpisodeDrawer';
import { getApiBaseUrl, isStandaloneMode } from '../../config/runtimeConfig';
import { CatalogClient } from '../../services/catalogClient';
import { StandaloneNativeEngine } from '../../services/standaloneNativeEngine';
import { usePlaybackProgressReporter } from '../../hooks/usePlaybackProgressReporter';
import { SafeImage } from '../common/SafeImage';
import { scoreRecommendationsForTitle } from '../../utils/recommendationEngine';
import {
  deduplicateAudioTracks,
  deduplicateQualityLabels,
  formatAudioLangLabel,
  loadSavedPlaybackPrefs,
  normalizeLanguageCode,
  normalizeQualityLabel,
  resolveAudioTrackAvailability,
  savePlaybackPrefs,
} from '../../utils/playbackPrefs';
import { cn } from '../../lib/utils';
import { enableKeepAwake, disableKeepAwake, setupMediaSession } from '../../native/mediaExperience';
import { VelCineLoader } from '../common/VelCineLoader';

// Lazy-load heavy engines so initial Home chunk stays clean and fast
const LazyCinemaEmbedPlayer = React.lazy(() =>
  import('./CinemaEmbedPlayer').then((m) => ({ default: m.CinemaEmbedPlayer }))
);
const LazyArtPlayerEngine = React.lazy(() =>
  import('./ArtPlayerEngine').then((m) => ({ default: m.ArtPlayerEngine }))
);

const ENGINE_DISPLAY_LABELS: Record<string, string> = {
  'cinema-embed': 'Server 1',
  'moviebox-rust': 'Server 2 (Multi-Audio)',
  'stremio-addon': 'Server 3',
  'direct-hls-dash': 'Server 4',
  'jellyfin-server': 'Media Server',
};

function serverStatusLabel(status: 'ready' | 'checking' | 'unavailable', provider: ProviderMetadata) {
  if (status === 'unavailable') return 'Fallback';
  if (status === 'checking') return 'Loading';
  return provider.playbackMethod === 'iframe' ? 'Open player' : 'Ready';
}

export interface VelCinePlayerProps {
  movie: FeaturedMovie;
  canonicalItem?: CanonicalMediaItem;
  streamUrl?: string;
  season?: number;
  episode?: number;
  watchPartyMode?: boolean;
  isDeveloperMode?: boolean;
  defaultQuality?: string;
  defaultAudioLanguage?: string;
  initialDubId?: string;
  localStore?: IVelCineLocalStore | null;
  registry?: MultiEngineRegistry;
  seriesEpisodes?: EpisodeItem[];
  similarMovies?: FeaturedMovie[];
  onClose: () => void;
  onStartWatchParty?: (movie: FeaturedMovie) => void;
  onOpenSubtitleEditor?: (engineId: string, switchToMovieBox: () => void) => void;
  onSelectEpisode?: (season: number, episode: number) => void;
  onSelectRecommendation?: (movie: FeaturedMovie) => void;
}

export function toCanonicalMediaItem(movie: FeaturedMovie): CanonicalMediaItem {
  const normalizedType =
    movie.mediaType === 'anime'
      ? 'anime'
      : movie.mediaType === 'tv' || movie.mediaType === 'series'
        ? 'tv'
        : 'movie';

  const ext: CanonicalMediaItem['externalIds'] = {
    ...(movie.externalIds || {}),
  };
  if (ext.tmdb) ext.tmdb = String(ext.tmdb).replace(/^tmdb_(movie_|tv_)?/i, '');
  if (ext.tmdb_movie) ext.tmdb_movie = String(ext.tmdb_movie).replace(/^tmdb_(movie_)?/i, '');
  if (ext.tmdb_tv) ext.tmdb_tv = String(ext.tmdb_tv).replace(/^tmdb_(tv_)?/i, '');
  if (ext.anilist) ext.anilist = String(ext.anilist).replace(/^anilist_/i, '');
  if (movie.id.startsWith('tt') && !ext.imdb) ext.imdb = movie.id;
  if (movie.id.startsWith('anilist_') && !ext.anilist) ext.anilist = movie.id.replace(/^anilist_/i, '');
  if (movie.id.startsWith('tmdb_') && !ext.tmdb) ext.tmdb = movie.id.replace(/^tmdb_(movie_|tv_)?/i, '');
  if (!ext.tmdb && /^\d+$/.test(movie.id)) ext.tmdb = movie.id;
  const scopedTmdb = normalizedType === 'movie' ? ext.tmdb_movie || ext.tmdb : ext.tmdb_tv || ext.tmdb;
  if (scopedTmdb && /^\d+$/.test(scopedTmdb)) {
    ext.tmdb = scopedTmdb;
    if (normalizedType === 'movie') ext.tmdb_movie = scopedTmdb;
    else ext.tmdb_tv = scopedTmdb;
  }

  return {
    id: movie.id,
    mediaType: normalizedType,
    title: movie.title,
    originalTitle: movie.originalTitle,
    releaseYear: movie.releaseYear,
    posterUrl: movie.posterUrl || null,
    backdropUrl: movie.backdropUrl || null,
    overview: movie.overview,
    genres: movie.genres,
    ratingAvg: movie.rating,
    maxQuality: movie.maxQuality || movie.quality || '1080p',
    canonicalKey: movie.canonicalKey || `${normalizedType}::${movie.title.toLowerCase()}::${movie.releaseYear}`,
    externalIds: ext,
    runtimeMins: movie.runtimeMins,
    matchScore: movie.matchScore,
    seasonsCount: movie.seasonsCount,
  };
}

export function VelCinePlayer({
  movie,
  canonicalItem: providedCanonical,
  streamUrl,
  season: initialSeason = 1,
  episode: initialEpisode = 1,
  watchPartyMode = false,
  isDeveloperMode = false,
  defaultQuality = 'Auto',
  defaultAudioLanguage = 'en',
  initialDubId,
  localStore,
  registry: providedRegistry,
  seriesEpisodes,
  similarMovies = [],
  onClose,
  onStartWatchParty,
  onOpenSubtitleEditor,
  onSelectEpisode,
  onSelectRecommendation,
}: VelCinePlayerProps) {
  const canonicalItem = useMemo(
    () => providedCanonical || toCanonicalMediaItem(movie),
    [providedCanonical, movie]
  );
  const [resolvedCanonicalItem, setResolvedCanonicalItem] = useState<CanonicalMediaItem>(canonicalItem);
  const [serverAvailability, setServerAvailability] = useState<Record<string, boolean>>({});
  const [serverConfigured, setServerConfigured] = useState<Record<string, boolean>>({});
  const [serverStatus, setServerStatus] = useState<Record<string, 'ready' | 'checking' | 'unavailable'>>({});
  const [alternateCandidates, setAlternateCandidates] = useState<
    Array<{ provider: string; providerMediaId: string; title: string; year?: number; score: number }>
  >([]);
  const [selectedCandidateKey, setSelectedCandidateKey] = useState<string>('');
  const [selectedDubId, setSelectedDubId] = useState<string>(initialDubId || '');
  const [preferredAudio, setPreferredAudio] = useState<string>(() => {
    const saved = loadSavedPlaybackPrefs();
    return defaultAudioLanguage || saved.audio || 'en';
  });
  const [preferredQuality, setPreferredQuality] = useState<string>(() => {
    const saved = loadSavedPlaybackPrefs();
    return normalizeQualityLabel(defaultQuality || saved.quality || 'Auto');
  });
  const [audioHonestNote, setAudioHonestNote] = useState<string | null>(null);
  const [availableDubsList, setAvailableDubsList] = useState<NormalizedAudioTrack[]>([]);
  const [showSourcePicker, setShowSourcePicker] = useState<boolean>(false);
  const [failoverNotice, setFailoverNotice] = useState<string | null>(null);
  const [showReadinessHelper, setShowReadinessHelper] = useState<boolean>(false);
  const autoFailedProvidersRef = useRef<Set<string>>(new Set());
  const autoCandidateTriedRef = useRef<Set<string>>(new Set());
  const resumeTimeSecRef = useRef<number>(0);
  const unifiedResolveCacheRef = useRef<
    Map<string, NonNullable<Awaited<ReturnType<typeof CatalogClient.resolveProviders>>>>
  >(new Map());

  useEffect(() => {
    setResolvedCanonicalItem(canonicalItem);
    autoFailedProvidersRef.current.clear();
    autoCandidateTriedRef.current.clear();
    setSelectedCandidateKey('');
    setSelectedDubId(initialDubId || '');
    setAvailableDubsList([]);
    setAudioHonestNote(null);
    resumeTimeSecRef.current = 0;
  }, [canonicalItem, initialDubId]);

  useEffect(() => {
    if (defaultAudioLanguage) {
      setPreferredAudio(defaultAudioLanguage);
    }
  }, [defaultAudioLanguage]);

  useEffect(() => {
    if (defaultQuality) {
      setPreferredQuality(normalizeQualityLabel(defaultQuality));
    }
  }, [defaultQuality]);

  useEffect(() => {
    savePlaybackPrefs({ audio: preferredAudio, quality: preferredQuality });
  }, [preferredAudio, preferredQuality]);

  const registry = useMemo(() => providedRegistry || new MultiEngineRegistry(), [providedRegistry]);
  const [season, setSeason] = useState<number>(initialSeason);
  const [episode, setEpisode] = useState<number>(initialEpisode);
  const [customDirectUrl, setCustomDirectUrl] = useState<string>(streamUrl || '');
  const standaloneActive = isStandaloneMode();
  const [compatibleProviders, setCompatibleProviders] = useState<ProviderMetadata[]>(() =>
    registry
      .getCompatibleProviders(canonicalItem.mediaType, watchPartyMode)
      .map((p) => p.metadata)
      .filter((p) => {
        if (!standaloneActive) return true;
        if (p.id === 'moviebox-rust') return false;
        if (p.id === 'direct-hls-dash' && !streamUrl) return false;
        if (p.id === 'jellyfin-server' && !p.config?.originUrl) return false;
        if (p.id === 'stremio-addon' && String(p.config?.manifestUrl || '').includes('cinemeta')) return false;
        return true;
      })
  );
  const [selectedProviderId, setSelectedProviderId] = useState<string>(() => {
    const compat = registry
      .getCompatibleProviders(canonicalItem.mediaType, watchPartyMode)
      .filter((p) => {
        if (!standaloneActive) return true;
        if (p.metadata.id === 'moviebox-rust') return false;
        if (p.metadata.id === 'direct-hls-dash' && !streamUrl) return false;
        if (p.metadata.id === 'jellyfin-server' && !p.metadata.config?.originUrl) return false;
        if (p.metadata.id === 'stremio-addon' && String(p.metadata.config?.manifestUrl || '').includes('cinemeta')) return false;
        return true;
      });
    if (streamUrl && streamUrl.startsWith('http') && !streamUrl.includes('embed.cinelite')) {
      const mb = compat.find((p) => p.metadata.id === 'moviebox-rust' || p.metadata.playbackMethod !== 'iframe');
      if (mb) return mb.metadata.id;
    }
    if (typeof window !== 'undefined') {
      const savedServer = localStorage.getItem('velcine_pref_server');
      if (savedServer && compat.some((p) => p.metadata.id === savedServer)) {
        return savedServer;
      }
    }
    return compat[0]?.metadata.id || 'cinema-embed';
  });

  const [playbackResponse, setPlaybackResponse] = useState<PlaybackResponse | null>(null);
  const [engineBadgeText, setEngineBadgeText] = useState<string>('Ready');
  const [resolutionError, setResolutionError] = useState<string | null>(null);
  const [isResolving, setIsResolving] = useState<boolean>(false);
  const [isEpisodeDrawerOpen, setIsEpisodeDrawerOpen] = useState<boolean>(false);
  const [isUpNextDrawerOpen, setIsUpNextDrawerOpen] = useState<boolean>(false);
  const [showEndRecommendations, setShowEndRecommendations] = useState<boolean>(false);
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState<boolean>(false);
  const [fetchedEpisodes, setFetchedEpisodes] = useState<EpisodeItem[]>(seriesEpisodes || []);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const playerStageRef = useRef<HTMLDivElement>(null);

  const recommendedUpNext = useMemo(
    () => scoreRecommendationsForTitle(movie, similarMovies, { limit: 8, allowCrossFormat: true }),
    [movie, similarMovies]
  );

  useEffect(() => {
    setShowEndRecommendations(false);
    setIsUpNextDrawerOpen(false);
  }, [movie.id, season, episode]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    enableKeepAwake();
    const cleanupMedia = setupMediaSession({
      title:
        canonicalItem.mediaType === 'tv' || canonicalItem.mediaType === 'anime'
          ? `${canonicalItem.title} - S${season}E${episode}`
          : canonicalItem.title,
      artist: canonicalItem.genres?.slice(0, 2).join(', ') || 'VelCine Cinema',
      album: canonicalItem.title,
      posterUrl: canonicalItem.backdropUrl || canonicalItem.posterUrl || undefined,
    });
    return () => {
      cleanupMedia();
      disableKeepAwake();
    };
  }, [canonicalItem, season, episode]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await playerStageRef.current?.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // Non-fatal in headless/sandbox environments
    }
  };

  const { reportProgress } = usePlaybackProgressReporter(localStore);
  const isAnime = canonicalItem.mediaType === 'anime';
  const isEpisodic = isAnime || canonicalItem.mediaType === 'tv';

  // Fetch real Episode previews & stills for In-Player Episode Drawer when not preloaded
  useEffect(() => {
    if (!isEpisodic) return;
    if (seriesEpisodes && seriesEpisodes.length > 0) {
      setFetchedEpisodes(seriesEpisodes);
      return;
    }

    let active = true;
    const lookupId =
      (isAnime && canonicalItem.externalIds.anilist) ||
      canonicalItem.externalIds.imdb ||
      canonicalItem.externalIds.tmdb ||
      canonicalItem.id;

    CatalogClient.fetchEpisodes(isAnime ? 'anime' : 'tv', String(lookupId), season)
      .then((res) => {
        if (!active || !res.episodes || res.episodes.length === 0) return;
        setFetchedEpisodes(
          res.episodes.map((ep) => ({
            id: ep.id,
            seasonNumber: ep.seasonNumber || ep.season || season,
            episodeNumber: ep.episodeNumber || ep.episode || 1,
            title: ep.title,
            overview: ep.overview,
            runtimeMins: ep.runtime || ep.runtimeMins || canonicalItem.runtimeMins || 24,
            thumbnailUrl: ep.stillUrl || ep.thumbnailUrl || canonicalItem.backdropUrl || canonicalItem.posterUrl || '',
            isWatched: false,
          }))
        );
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [isEpisodic, isAnime, seriesEpisodes, canonicalItem, season]);

  // Refresh ALL enabled servers configured in Admin -> Providers & Engines (sorted strictly by admin priority)
  useEffect(() => {
    if (standaloneActive) return;
    let active = true;
    fetch(getApiBaseUrl('/api/providers'))
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.providers) return;
        const serverProviders: ProviderMetadata[] = data.providers;

        // Register custom admin servers & sync priorities onto client registry
        for (const srv of serverProviders) {
          if (!registry.getProvider(srv.id)) {
            registry.addCustomTemplateProvider(srv);
          } else {
            registry.updateProviderConfig(srv.id, {
              name: srv.name,
              priority: srv.priority,
              enabled: srv.enabled,
              supportedMediaTypes: srv.supportedMediaTypes,
              config: srv.config,
            });
          }
        }

        const filtered = serverProviders
          .filter((p) => p.enabled && (!watchPartyMode || p.capabilities.supportsWatchPartySync))
          .filter((p) => p.supportedMediaTypes.includes(canonicalItem.mediaType))
          .sort((a, b) => {
            if (watchPartyMode) {
              if (a.capabilities.supportsWatchPartySync && !b.capabilities.supportsWatchPartySync) return -1;
              if (!a.capabilities.supportsWatchPartySync && b.capabilities.supportsWatchPartySync) return 1;
            }
            return (a.priority ?? 99) - (b.priority ?? 99);
          });

        if (filtered.length > 0) {
          setCompatibleProviders(filtered);
          setSelectedProviderId((cur) => {
            if (filtered.some((p) => p.id === cur)) return cur;
            const saved = typeof window !== 'undefined' ? localStorage.getItem('velcine_pref_server') : null;
            if (saved && filtered.some((p) => p.id === saved)) return saved;
            return filtered[0].id;
          });
        }
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [registry, canonicalItem.mediaType, watchPartyMode]);

  // 20-second readiness timeout: wait for multi-dub resolution before auto-failing over to next server
  useEffect(() => {
    if (!isResolving && playbackResponse && !resolutionError) {
      setShowReadinessHelper(false);
      return;
    }
    const timer = setTimeout(() => {
      const hasUntriedServer = compatibleProviders.some(
        (p) =>
          p.id !== selectedProviderId &&
          p.id !== 'direct-hls-dash' &&
          !autoFailedProvidersRef.current.has(p.id)
      );
      if (hasUntriedServer && !autoFailedProvidersRef.current.has(selectedProviderId)) {
        const label = ENGINE_DISPLAY_LABELS[selectedProviderId] || selectedProviderId;
        handleStallFailover(`${label} timed out (>20s) — automatically switched to next server.`);
        return;
      }
      if (compatibleProviders.length > 1) {
        setShowReadinessHelper(true);
      }
    }, 20000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isResolving, playbackResponse, resolutionError, selectedProviderId, compatibleProviders.length]);

  // Resolve active engine playback with strict canonical external ID verification & smart failover
  useEffect(() => {
    let active = true;
    setIsResolving(true);
    setResolutionError(null);

    const provider = registry.getProvider(selectedProviderId);

    const run = async (): Promise<PlaybackResponse | null> => {
      if (!provider) return null;

      let verifiedItem = resolvedCanonicalItem.id === canonicalItem.id ? resolvedCanonicalItem : canonicalItem;
      const needsTmdb =
        (verifiedItem.mediaType === 'movie' || verifiedItem.mediaType === 'tv') &&
        !/^\d+$/.test((verifiedItem.externalIds[verifiedItem.mediaType === 'movie' ? 'tmdb_movie' : 'tmdb_tv'] || verifiedItem.externalIds.tmdb || '').replace(/^tmdb_(movie_|tv_)?/, ''));
      const needsAnilist =
        verifiedItem.mediaType === 'anime' &&
        !/^\d+$/.test((verifiedItem.externalIds.anilist || '').replace('anilist_', ''));

      if (standaloneActive && needsTmdb && (verifiedItem.mediaType === 'movie' || verifiedItem.mediaType === 'tv')) {
        const directTmdb = await StandaloneNativeEngine.resolveStandaloneTmdbId(
          verifiedItem.title,
          verifiedItem.mediaType,
          verifiedItem.externalIds.imdb
        );
        if (directTmdb) {
          verifiedItem = {
            ...verifiedItem,
            externalIds: {
              ...verifiedItem.externalIds,
              tmdb: directTmdb,
              ...(verifiedItem.mediaType === 'movie' ? { tmdb_movie: directTmdb } : { tmdb_tv: directTmdb }),
            },
          };
          setResolvedCanonicalItem(verifiedItem);
        }
      }

      const applyUnifiedMetadata = (
        unified: NonNullable<Awaited<ReturnType<typeof CatalogClient.resolveProviders>>>
      ) => {
        if (unified.externalIds) {
          verifiedItem = {
            ...verifiedItem,
            externalIds: {
              ...verifiedItem.externalIds,
              ...unified.externalIds,
            },
          };
        }
        if (active) {
          setResolvedCanonicalItem(verifiedItem);
          if (Array.isArray(unified.alternateCandidates)) {
            setAlternateCandidates(unified.alternateCandidates);
          }
          if (Array.isArray(unified.servers)) {
            const availMap: Record<string, boolean> = {};
            const confMap: Record<string, boolean> = {};
            const statusMap: Record<string, 'ready' | 'checking' | 'unavailable'> = {};
            for (const s of unified.servers) {
              availMap[s.id] = Boolean(s.available);
              confMap[s.id] = s.configured !== undefined ? Boolean(s.configured) : Boolean(s.available);
              statusMap[s.id] = s.available
                ? 'ready'
                : s.id === 'direct-hls-dash'
                  ? customDirectUrl
                    ? 'ready'
                    : 'unavailable'
                  : 'unavailable';
              if (s.id === 'moviebox-rust' && Array.isArray(s.availableDubs) && s.availableDubs.length > 0) {
                setAvailableDubsList(
                  s.availableDubs.map((d, idx) => ({
                    id: d.id || `dub_${idx}`,
                    language: d.language || 'original',
                    label: d.label || d.language || 'Original Audio',
                    isDefault: idx === 0,
                  }))
                );
              }
            }
            setServerAvailability(availMap);
            setServerConfigured(confMap);
            setServerStatus(statusMap);
          }
        }
      };

      const resolveCacheKey = `${verifiedItem.id}:${season}:${episode}:${selectedCandidateKey || selectedDubId || preferredAudio || 'auto'}`;
      let unified = unifiedResolveCacheRef.current.get(resolveCacheKey) || null;

      // Fast-path for Server 1 when numeric TMDB/AniList ID is already present; verify ID & populate server status in background
      if (provider.metadata.playbackMethod === 'iframe' && !needsTmdb && !needsAnilist) {
        if (!unified) {
          setServerStatus((prev) => ({
            ...prev,
            [selectedProviderId]: 'ready',
            'moviebox-rust': prev['moviebox-rust'] || 'checking',
          }));
          void CatalogClient.resolveProviders({
            id: verifiedItem.id,
            mediaType: verifiedItem.mediaType,
            title: verifiedItem.title,
            originalTitle: verifiedItem.originalTitle,
            year: verifiedItem.releaseYear,
            season,
            episode,
            imdbId: verifiedItem.externalIds.imdb,
            tmdbId: verifiedItem.externalIds.tmdb,
            anilistId: verifiedItem.externalIds.anilist,
            preferredDub: selectedDubId || preferredAudio,
          }).then((bg) => {
            if (!bg || !active) return;
            unifiedResolveCacheRef.current.set(resolveCacheKey, bg);
            applyUnifiedMetadata(bg);
          });
        } else {
          applyUnifiedMetadata(unified);
        }
        return provider.resolvePlayback({
          canonicalItem: verifiedItem,
          season,
          episode,
          startSec: resumeTimeSecRef.current || undefined,
          quality: preferredQuality !== 'Auto' ? preferredQuality : undefined,
          preferredDub: preferredAudio,
          directStreamUrl: customDirectUrl || streamUrl,
        });
      }

      if (!unified && (selectedProviderId !== 'direct-hls-dash' || needsTmdb || needsAnilist || selectedCandidateKey || selectedDubId)) {
        setServerStatus((prev) => ({ ...prev, [selectedProviderId]: 'checking' }));
        const [candProv, candId] = selectedCandidateKey
          ? selectedCandidateKey.split('::')
          : selectedDubId
            ? ['moviebox', selectedDubId]
            : [];
        unified = await CatalogClient.resolveProviders({
          id: verifiedItem.id,
          mediaType: verifiedItem.mediaType,
          title: verifiedItem.title,
          originalTitle: verifiedItem.originalTitle,
          year: verifiedItem.releaseYear,
          season,
          episode,
          imdbId: verifiedItem.externalIds.imdb,
          tmdbId: verifiedItem.externalIds.tmdb,
          anilistId: verifiedItem.externalIds.anilist,
          preferredDub: selectedDubId || preferredAudio,
          ...(candProv && candId ? { preferredCandidateProvider: candProv, preferredCandidateId: candId } : {}),
        });
        if (unified) {
          unifiedResolveCacheRef.current.set(resolveCacheKey, unified);
        }
      }

      if (unified) {
        applyUnifiedMetadata(unified);
      } else if (needsTmdb || needsAnilist) {
        const resolvedIds = await CatalogClient.resolveCanonicalId({
          mediaType: verifiedItem.mediaType,
          title: verifiedItem.title,
          year: verifiedItem.releaseYear,
          imdbId: verifiedItem.externalIds.imdb,
        });
        verifiedItem = {
          ...verifiedItem,
          externalIds: {
            ...verifiedItem.externalIds,
            ...(resolvedIds.tmdbId ? { tmdb: resolvedIds.tmdbId } : {}),
            ...(resolvedIds.imdbId ? { imdb: resolvedIds.imdbId } : {}),
            ...(resolvedIds.anilistId ? { anilist: resolvedIds.anilistId } : {}),
          },
        };
        if (active) setResolvedCanonicalItem(verifiedItem);
      }

      // Reuse Server 2 payload directly from unified resolve, or auto-probe alternate candidate if initial candidate had no stream
      if (selectedProviderId === 'moviebox-rust' && unified) {
        const srv2 = unified.servers.find((s) => s.id === 'moviebox-rust');
        if (srv2?.available && srv2.url) {
          const format = srv2.url.includes('.mpd')
            ? 'dash'
            : srv2.url.includes('.mp4')
              ? 'mp4'
              : 'hls';
          return {
            providerId: provider.metadata.id,
            providerName: provider.metadata.name,
            playbackMethod: format === 'dash' ? 'dash' : format === 'mp4' ? 'direct' : 'hls',
            url: srv2.url,
            format,
            headersProxied: true,
            audioTracks: (srv2.availableDubs || []).map((d, idx) => ({
              id: d.id || `dub_${idx}`,
              language: d.language || 'original',
              label: d.label || d.language || 'Original Audio',
              isDefault: idx === 0,
            })),
            subtitles: (srv2.subtitles || []).map((s, idx) => ({
              id: s.id || `sub_${idx}`,
              language: s.language || 'en',
              label: s.label || s.language || 'English',
              url: s.url,
              format: s.format === 'srt' ? 'srt' : s.format === 'ass' ? 'ass' : 'vtt',
            })),
            qualities: (srv2.availableQualities || []).map((q) => ({
              quality: q.quality || '1080p',
              resolution: q.resolution || '1080p',
              url: q.url || srv2.url!,
              format,
            })),
            capabilities: provider.metadata.capabilities,
          };
        }

        // If Sources (N) contains unprobed alternate sources, automatically try the next valid source BEFORE showing Unavailable
        const nextCand = (unified.alternateCandidates || []).find(
          (c) => !autoCandidateTriedRef.current.has(`${c.provider}::${c.providerMediaId}`)
        );
        if (nextCand) {
          const key = `${nextCand.provider}::${nextCand.providerMediaId}`;
          autoCandidateTriedRef.current.add(key);
          setSelectedCandidateKey(key);
          return null;
        }
        return null;
      }

      if (selectedProviderId === 'stremio-addon' && unified) {
        const srv3 = unified.servers.find((s) => s.id === 'stremio-addon');
        if (srv3?.available && srv3.url) {
          return {
            providerId: provider.metadata.id,
            providerName: provider.metadata.name,
            playbackMethod: 'hls',
            url: srv3.url,
            format: srv3.url.includes('.mp4') ? 'mp4' : 'hls',
            headersProxied: false,
            audioTracks: [{ id: 'default', language: 'en', label: 'Original Audio', isDefault: true }],
            subtitles: (srv3.subtitles || []).map((s, idx) => ({
              id: s.id || `sub3_${idx}`,
              language: s.language || 'en',
              label: s.label || s.language || 'English',
              url: s.url,
              format: s.format === 'srt' ? 'srt' : s.format === 'ass' ? 'ass' : 'vtt',
            })),
            qualities: (srv3.availableQualities || []).map((q) => ({
              quality: q.quality || '1080p',
              resolution: q.resolution || '1080p',
              url: q.url || srv3.url!,
              format: 'hls',
            })),
            capabilities: provider.metadata.capabilities,
          };
        }
      }

      return provider.resolvePlayback({
        canonicalItem: verifiedItem,
        season,
        episode,
        directStreamUrl: customDirectUrl || streamUrl,
      });
    };

    run()
      .then((res) => {
        if (!active) return;
        if (res && res.url) {
          setPlaybackResponse(res);
          setShowReadinessHelper(false);
          setServerStatus((prev) => ({ ...prev, [selectedProviderId]: 'ready' }));
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('velcine_pref_server', selectedProviderId);
            } catch {
              // Ignore quota errors
            }
          }
          if (selectedProviderId === 'moviebox-rust') {
            const dubCount = res.audioTracks.length;
            setEngineBadgeText(dubCount > 0 ? `${dubCount} Dubs • ${res.subtitles.length} Subs` : 'Stream Ready');
          } else if (res.playbackMethod === 'iframe') {
            setEngineBadgeText(res.providerName);
          } else {
            setEngineBadgeText(`${res.qualities.length || 1} Stream(s) Ready`);
          }
        } else {
          setPlaybackResponse(null);
          setServerStatus((prev) => ({ ...prev, [selectedProviderId]: 'unavailable' }));
          const hasUntriedFallback = compatibleProviders.some(
            (p) =>
              p.id !== selectedProviderId &&
              p.id !== 'direct-hls-dash' &&
              p.id !== 'stremio-addon' &&
              !autoFailedProvidersRef.current.has(p.id)
          );
          if (hasUntriedFallback && !autoFailedProvidersRef.current.has(selectedProviderId)) {
            const label = ENGINE_DISPLAY_LABELS[selectedProviderId] || selectedProviderId;
            handleStallFailover(`${label} unavailable — automatically switched to next healthy server.`);
            return;
          }
          if (selectedProviderId === 'stremio-addon') {
            setEngineBadgeText('Addon Unconfigured');
            setResolutionError(
              'No addon stream configured for this title. Try Server 1 or Server 2 (Multi-Audio).'
            );
          } else if (selectedProviderId === 'direct-hls-dash') {
            setEngineBadgeText('Enter Stream URL');
            setResolutionError('Paste a direct .m3u8, .mpd, or .mp4 URL below or switch server.');
          } else {
            setEngineBadgeText('Unavailable');
            setResolutionError(
              `${ENGINE_DISPLAY_LABELS[selectedProviderId] || 'Selected Server'} has no verified stream for this title right now. Please try another server.`
            );
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        setPlaybackResponse(null);
        setServerStatus((prev) => ({ ...prev, [selectedProviderId]: 'unavailable' }));
        const hasUntriedFallback = compatibleProviders.some(
          (p) =>
            p.id !== selectedProviderId &&
            p.id !== 'direct-hls-dash' &&
            p.id !== 'stremio-addon' &&
            !autoFailedProvidersRef.current.has(p.id)
        );
        if (hasUntriedFallback && !autoFailedProvidersRef.current.has(selectedProviderId)) {
          const label = ENGINE_DISPLAY_LABELS[selectedProviderId] || selectedProviderId;
          handleStallFailover(`${label} failed — automatically switched to next server.`);
          return;
        }
        setEngineBadgeText('Engine Error');
        setResolutionError(err instanceof Error ? err.message : 'Upstream resolution error');
      })
      .finally(() => {
        if (active) setIsResolving(false);
      });

    return () => {
      active = false;
    };
  }, [registry, canonicalItem, season, episode, customDirectUrl, streamUrl, selectedProviderId, selectedCandidateKey, selectedDubId]);

  const activeEpIdx = fetchedEpisodes.findIndex(
    (e) => e.seasonNumber === season && e.episodeNumber === episode
  );

  const handleEpisodeStep = (nextSeason: number, nextEp: number) => {
    setSeason(nextSeason);
    setEpisode(nextEp);
    onSelectEpisode?.(nextSeason, nextEp);
  };

  const triggerFailover = (preferCycle = false, skipFailed = false) => {
    const others = compatibleProviders.filter((p) => p.id !== selectedProviderId);
    if (others.length === 0) return;

    if (preferCycle) {
      const idx = compatibleProviders.findIndex((p) => p.id === selectedProviderId);
      const rotated = [...compatibleProviders.slice(idx + 1), ...compatibleProviders.slice(0, idx)]
        .filter((p) => !skipFailed || !autoFailedProvidersRef.current.has(p.id));
      const nextReady = rotated.find((p) => p.playbackMethod === 'iframe' || (serverAvailability[p.id] === true && p.id !== 'direct-hls-dash'));
      // If user clicked Switch Server on Server 1, cycle cleanly between Server 1 <-> Server 2 / next server
      if (nextReady) {
        setSelectedProviderId(nextReady.id);
        return;
      }
      const nextAlt = rotated.find((p) => p.id === 'moviebox-rust' || p.id === 'cinema-embed') || rotated[0];
      if (nextAlt) setSelectedProviderId(nextAlt.id);
      return;
    }

    const knownWorking = others.find((p) => serverAvailability[p.id] === true);
    if (knownWorking) {
      setSelectedProviderId(knownWorking.id);
      return;
    }
    const skipUnconfigured = others.find(
      (p) =>
        p.id !== 'direct-hls-dash' &&
        (p.id !== 'stremio-addon' || Boolean(customDirectUrl))
    );
    const next = skipUnconfigured || others[0];
    if (next) setSelectedProviderId(next.id);
  };

  const handleStallFailover = (reason: string) => {
    if (autoFailedProvidersRef.current.has(selectedProviderId)) return;
    autoFailedProvidersRef.current.add(selectedProviderId);
    setServerStatus((prev) => ({ ...prev, [selectedProviderId]: 'unavailable' }));
    if (typeof fetch === 'function') {
      void fetch(`/api/providers/${encodeURIComponent(selectedProviderId)}/report-health`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ok: false, error: reason }),
      }).catch(() => {});
    }
    setFailoverNotice(reason);
    setTimeout(() => setFailoverNotice(null), 4500);
    triggerFailover(true, true);
  };

  const switchToMovieBox = () => setSelectedProviderId('moviebox-rust');

  // List verified playable audio options (deduplicated) + explicit non-faked preference status
  const externalEmbed = selectedProviderId !== 'cinema-embed' &&
    registry.getProvider(selectedProviderId)?.metadata.playbackMethod === 'iframe';
  const verifiedAudioOptions = useMemo(() => {
    if (externalEmbed) return [{ id: 'embed-menu', language: 'embed-menu', label: 'Use Player Menu', isDefault: true }];
    const sources = [
      ...availableDubsList,
      ...(selectedProviderId !== 'cinema-embed' && playbackResponse?.audioTracks
        ? playbackResponse.audioTracks
        : []),
    ];
    const merged = deduplicateAudioTracks(sources);
    if (selectedProviderId === 'cinema-embed') {
      return [
        { id: 'embed-menu', language: 'embed-menu', label: 'Use Player Menu', isDefault: true },
        ...merged,
      ];
    }
    const baseTracks =
      merged.length > 0
        ? merged
        : [{ id: 'original', language: 'original', label: 'Original Audio', isDefault: true }];
    // Ensure a non-English/user-requested preference (e.g. Hindi chosen on Detail Page) remains selectable
    // while honestAvailability explicitly indicates whether the source actually carries that dub.
    const prefNorm = normalizeLanguageCode(preferredAudio);
    if (
      prefNorm !== 'original' &&
      prefNorm !== 'embed-menu' &&
      !baseTracks.some((t) => normalizeLanguageCode(t.language || t.label) === prefNorm)
    ) {
      return [
        ...baseTracks,
        {
          id: `req_${prefNorm}`,
          language: prefNorm,
          label: `${formatAudioLangLabel(prefNorm)} (N/A · Original Active)`,
          isDefault: false,
        },
      ];
    }
    return baseTracks;
  }, [availableDubsList, playbackResponse?.audioTracks, selectedProviderId, preferredAudio, externalEmbed]);

  const audioAvailability = useMemo(() => {
    const sourceTracks = deduplicateAudioTracks([
      ...availableDubsList,
      ...(playbackResponse?.audioTracks || []),
    ]);
    return resolveAudioTrackAvailability(sourceTracks, preferredAudio);
  }, [availableDubsList, playbackResponse?.audioTracks, preferredAudio]);

  useEffect(() => {
    if (selectedProviderId === 'cinema-embed' || externalEmbed) {
      setAudioHonestNote(null);
      return;
    }
    if (audioAvailability.missingRequestedDub && !isResolving) {
      setAudioHonestNote(
        `${audioAvailability.requestedLabel} audio unavailable on this source — playing ${
          audioAvailability.activeTrack?.label || 'Original / English'
        }`
      );
    } else {
      setAudioHonestNote(null);
    }
  }, [audioAvailability, selectedProviderId, isResolving, externalEmbed]);

  const activeAudioSelectValue = useMemo(() => {
    if (selectedProviderId === 'cinema-embed' || externalEmbed) {
      return 'embed-menu';
    }
    const prefNorm = normalizeLanguageCode(preferredAudio);
    const exactMatch = verifiedAudioOptions.find(
      (o) => normalizeLanguageCode(o.language || o.label) === prefNorm || o.language === preferredAudio
    );
    if (exactMatch) return exactMatch.language;
    return verifiedAudioOptions[0]?.language || 'original';
  }, [selectedProviderId, verifiedAudioOptions, preferredAudio, externalEmbed]);

  const deduplicatedQualities = useMemo(
    () =>
      deduplicateQualityLabels([
        'Auto',
        ...(playbackResponse?.qualities || []).map((q) => q.quality),
        '4K UHD',
        '1080p',
        '720p',
        '480p',
        '360p',
      ]),
    [playbackResponse?.qualities]
  );

  const handleAudioSelectionChange = (val: string) => {
    if (val === 'embed-menu') return;
    setPreferredAudio(val);
    const normVal = normalizeLanguageCode(val);
    const allKnownTracks = deduplicateAudioTracks([
      ...availableDubsList,
      ...(playbackResponse?.audioTracks || []),
    ]);
    const matchedDub = allKnownTracks.find(
      (d) => d.id === val || normalizeLanguageCode(d.language || d.label) === normVal
    );
    if (matchedDub) {
      setSelectedDubId(matchedDub.id);
      setAudioHonestNote(null);
      if (selectedProviderId === 'cinema-embed') {
        setSelectedProviderId('moviebox-rust');
        setFailoverNotice(`Switched to Multi-Audio Server for ${matchedDub.label}`);
        setTimeout(() => setFailoverNotice(null), 4500);
      }
    } else {
      if (selectedProviderId === 'cinema-embed' && serverStatus['moviebox-rust'] !== 'unavailable') {
        setSelectedProviderId('moviebox-rust');
        setFailoverNotice(
          `Switched to Multi-Audio Server to check ${formatAudioLangLabel(val)} track`
        );
        setTimeout(() => setFailoverNotice(null), 4500);
      } else {
        setAudioHonestNote(
          `${formatAudioLangLabel(val)} audio unavailable on this source — playing Original / English`
        );
      }
    }
    savePlaybackPrefs({ audio: val, quality: preferredQuality });
  };

  return (
    <div
      data-testid="velcine-player-root"
      className={cn(
        'bg-[#08090C] flex flex-col select-none',
        watchPartyMode
          ? 'relative w-full h-full min-h-0 overflow-hidden'
          : 'fixed inset-0 z-50 h-[100dvh] w-screen overflow-y-auto overflow-x-hidden'
      )}
    >
      {/* Slim Mobile/Tablet Header (< 1024px) & Preserved Single-Row Desktop Bar (>= 1024px) */}
      <div
        data-testid="watch-player-header"
        className={cn(
          'relative z-20 w-full shrink-0 glass-panel border-b border-white/10 overflow-hidden',
          watchPartyMode ? 'h-11 lg:h-14 px-3 lg:px-5' : 'min-h-[52px] lg:h-14 px-3 lg:px-5 pt-safe'
        )}
      >
        {/* MOBILE & TABLET SLIM BAR (< 1024px) */}
        <div className="lg:hidden w-full h-12 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            {!watchPartyMode && (
              <button
                type="button"
                data-testid="mobile-player-back-btn"
                onClick={onClose}
                aria-label="Close Player"
                className="w-11 h-11 -ml-1 rounded-full hover:bg-white/10 text-[#F4F1EA] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft size={20} />
              </button>
            )}
            {!watchPartyMode && (
              <h2 className="font-editorial text-sm font-bold text-[#F4F1EA] truncate flex-1 min-w-0">
                {canonicalItem.title}
              </h2>
            )}

          {isEpisodic && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-[#F4F1EA] shrink-0">
                {isAnime ? `Ep ${episode}` : `S${season}:E${episode}`}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="mobile-player-server-btn"
              onClick={() => setIsMobileSheetOpen(true)}
              aria-label="Switch Server or Quality"
              className="min-h-[38px] px-2.5 rounded-full bg-black/60 border border-white/15 text-xs font-mono font-semibold text-[#F4F1EA] flex items-center gap-1.5 cursor-pointer"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'w-1.5 h-1.5 rounded-full shrink-0',
                  (serverStatus[selectedProviderId] || (selectedProviderId === 'cinema-embed' ? 'ready' : 'checking')) === 'ready'
                    ? 'bg-emerald-400'
                    : serverStatus[selectedProviderId] === 'unavailable'
                      ? 'bg-rose-500'
                      : 'bg-amber-400 animate-pulse'
                )}
              />
              <span>
                {selectedProviderId === 'cinema-embed'
                  ? 'S1'
                  : selectedProviderId === 'moviebox-rust'
                    ? 'S2'
                    : selectedProviderId === 'stremio-addon' || selectedProviderId.startsWith('stremio_')
                      ? 'S3'
                      : registry.getProvider(selectedProviderId)?.metadata.name || 'Server'}
              </span>
              <ChevronDown size={12} className="text-[#8E95A5]" />
            </button>

            {onStartWatchParty && !watchPartyMode && (
              <button
                type="button"
                data-testid="mobile-player-party-btn"
                onClick={() => onStartWatchParty(movie)}
                aria-label="Start Watch Party"
                className="w-10 h-10 rounded-full bg-[#E11D48] hover:bg-[#be123c] text-white flex items-center justify-center cursor-pointer shadow-lg shadow-rose-900/40 shrink-0"
              >
                <Users size={15} />
              </button>
            )}

            <button
              type="button"
              data-testid="mobile-player-controls-btn"
              onClick={() => setIsMobileSheetOpen(true)}
              aria-label="Player Controls"
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-[#F4F1EA] flex items-center justify-center cursor-pointer shrink-0"
            >
              <SlidersHorizontal size={16} />
            </button>
          </div>
        </div>

        {/* DESKTOP BAR (>= 1024px — Zero Overflow, Clean Hierarchy) */}
        <div
          data-testid="desktop-player-topbar"
          className="hidden lg:flex w-full h-14 items-center justify-between gap-2 overflow-hidden"
        >
        <div className="flex items-center gap-2 min-w-0 shrink">
          {!watchPartyMode && (
            <button
              type="button"
              data-testid="desktop-player-close-btn"
              onClick={onClose}
              aria-label="Close Player"
              className="p-1.5 rounded-full hover:bg-white/10 text-[#F4F1EA] transition-colors cursor-pointer shrink-0"
            >
              <X size={18} />
            </button>
          )}
          <div className="min-w-0">
            <h2 className="font-editorial text-sm sm:text-base font-bold text-[#F4F1EA] flex items-center gap-1.5 whitespace-nowrap">
              {!watchPartyMode && (
                <span className="truncate max-w-[105px] xl:max-w-[155px] 2xl:max-w-[200px]">{canonicalItem.title}</span>
              )}
              <span className="hidden 2xl:inline text-[10px] font-mono-numbers px-1.5 py-0.5 rounded bg-[#E11D48]/30 text-[#E11D48] border border-[#E11D48]/40">
                {canonicalItem.maxQuality}
              </span>

              {isEpisodic && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-[#F4F1EA]">
                  {isAnime ? `Ep ${episode}` : `S${season}:E${episode}`}
                </span>
              )}
              {watchPartyMode && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/20 text-[#F59E0B] border border-amber-500/30">
                  PARTY
                </span>
              )}
            </h2>
          </div>
        </div>

        {/* White-Label Multi-Server Switcher Pills + Per-Server Status Dots + Audio/Quality + Switch Server */}
        <div className="flex items-center gap-1.5 min-w-0 shrink overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 p-0.5 rounded-full bg-black/60 border border-white/10 text-[11px] font-mono shrink-0">
            <Server size={11} className="hidden 2xl:inline ml-1.5 text-[#E11D48]" />
            {compatibleProviders
              .filter((p) => {
                if (p.id === 'direct-hls-dash') return Boolean(isDeveloperMode || customDirectUrl || streamUrl);
                if (p.id === 'stremio-addon') {
                  return Boolean(serverConfigured[p.id] || serverAvailability[p.id]);
                }
                return p.enabled;
              })
              .map((provider) => {
                const st =
                  serverStatus[provider.id] ||
                  (provider.id === 'cinema-embed' || provider.playbackMethod === 'iframe' ? 'ready' : 'checking');
                const statusWord = serverStatusLabel(st, provider);
                const dotClass =
                  st === 'ready'
                    ? 'bg-emerald-400'
                    : st === 'unavailable'
                      ? 'bg-rose-500'
                      : 'bg-amber-400 animate-pulse';
                return (
                  <button
                    key={provider.id}
                    type="button"
                    data-testid={`server-pill-${provider.id}`}
                    onClick={() => setSelectedProviderId(provider.id)}
                    title={`${ENGINE_DISPLAY_LABELS[provider.id] || provider.name} • Status: ${statusWord}`}
                    className={cn(
                      'flex items-center gap-1.5 px-2.5 py-1 rounded-full transition-all cursor-pointer font-medium whitespace-nowrap active:scale-[0.97]',
                      selectedProviderId === provider.id
                        ? 'bg-[#E11D48] text-white shadow-md'
                        : 'text-[#8E95A5] hover:text-[#F4F1EA]'
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn('w-1.5 h-1.5 rounded-full shrink-0', dotClass)}
                    />
                    <span>
                      {provider.id === 'moviebox-rust' ? (
                        <>
                          Server 2<span className="hidden 2xl:inline"> (Multi-Audio)</span>
                        </>
                      ) : (
                        ENGINE_DISPLAY_LABELS[provider.id] || provider.name
                      )}
                    </span>
                  </button>
                );
              })}
          </div>

          <button
            type="button"
            data-testid="switch-server-btn"
            onClick={() => triggerFailover(true)}
            title="Switch Server / Report Wrong Video"
            className="flex items-center gap-1 px-2 py-1 rounded-full bg-white/10 hover:bg-[#E11D48] text-[#F4F1EA] border border-white/10 text-[11px] font-mono font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw size={11} />
            <span className="hidden 2xl:inline">Switch Server</span>
          </button>

          {/* Compact In-Player Audio Language & Quality Selectors */}
          <div className="hidden md:flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/60 border border-white/10 text-[11px] font-mono max-w-[125px] shrink-0">
            <Volume2 size={11} className="text-[#E11D48] shrink-0" />
            <select
              aria-label="Audio Language"
              data-testid="player-audio-select"
              value={activeAudioSelectValue}
              onChange={(e) => handleAudioSelectionChange(e.target.value)}
              className="bg-transparent text-[#F4F1EA] text-[11px] font-mono focus:outline-none cursor-pointer pr-1 truncate max-w-[96px]"
            >
              {verifiedAudioOptions.map((track) => (
                <option key={track.id} value={track.language} className="bg-[#0D0F14] text-[#F4F1EA]">
                  {track.label}
                </option>
              ))}
            </select>
          </div>

          <div className="hidden md:flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/60 border border-white/10 text-[11px] font-mono shrink-0">
            <SlidersHorizontal size={11} className="text-[#F59E0B] shrink-0" />
            <select
              aria-label="Video Quality"
              data-testid="player-quality-select"
              disabled={externalEmbed}
              value={externalEmbed ? 'Player menu' : preferredQuality}
              onChange={(e) => {
                const nextQ = normalizeQualityLabel(e.target.value);
                setPreferredQuality(nextQ);
                savePlaybackPrefs({ audio: preferredAudio, quality: nextQ });
              }}
              className="bg-transparent text-[#F4F1EA] text-[11px] font-mono focus:outline-none cursor-pointer pr-1"
            >
              {(externalEmbed ? ['Player menu'] : deduplicatedQualities).map((q) => (
                <option key={q} value={q} className="bg-[#0D0F14] text-[#F4F1EA]">
                  {q}
                </option>
              ))}
            </select>
          </div>

          {alternateCandidates.length > 1 && (
            <button
              type="button"
              onClick={() => setShowSourcePicker((v) => !v)}
              className="hidden 2xl:flex items-center gap-1 px-2 py-1 rounded-full bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[10px] font-mono cursor-pointer whitespace-nowrap"
            >
              <span>Sources ({alternateCandidates.length})</span>
            </button>
          )}
        </div>

        {/* Right Controls: Subtitles, Episodes, Party, Native Fullscreen */}
        <div className="flex items-center gap-1.5 text-xs shrink-0">
          {onOpenSubtitleEditor && (
            <button
              type="button"
              data-testid="player-subtitles-btn"
              onClick={() => onOpenSubtitleEditor(selectedProviderId, switchToMovieBox)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[#F4F1EA] transition-colors cursor-pointer"
              title="Subtitle Editor"
            >
              <Captions size={13} className="text-[#F59E0B]" />
              <span className="hidden 2xl:inline">Subtitles</span>
            </button>
          )}

          {recommendedUpNext.length > 0 && onSelectRecommendation && (
            <button
              type="button"
              data-testid="player-up-next-btn"
              onClick={() => setIsUpNextDrawerOpen((prev) => !prev)}
              className={cn(
                'flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[#F4F1EA] transition-colors cursor-pointer',
                isUpNextDrawerOpen ? 'bg-[#F59E0B] text-[#08090C] font-semibold' : 'bg-white/10 hover:bg-white/20'
              )}
              title="Up Next & Similar Titles"
            >
              <Sparkles size={13} className={isUpNextDrawerOpen ? 'text-[#08090C]' : 'text-[#F59E0B]'} />
              <span className="hidden 2xl:inline">Up Next</span>
            </button>
          )}

          {isEpisodic && (
            <button
              type="button"
              data-testid="player-episodes-btn"
              onClick={() => setIsEpisodeDrawerOpen(!isEpisodeDrawerOpen)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[#F4F1EA] transition-colors cursor-pointer"
              title="Episodes"
            >
              <ListVideo size={13} />
              <span className="hidden 2xl:inline">Episodes</span>
            </button>
          )}

          {onStartWatchParty && !watchPartyMode && (
            <button
              type="button"
              data-testid="player-party-btn"
              onClick={() => onStartWatchParty(movie)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#E11D48] hover:bg-[#be123c] text-white font-semibold transition-colors cursor-pointer shadow-lg shadow-rose-900/40 whitespace-nowrap"
            >
              <Users size={13} />
              <span>Party</span>
            </button>
          )}

          <button
            type="button"
            data-testid="player-fullscreen-btn"
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            onClick={toggleFullscreen}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[#F4F1EA] transition-colors cursor-pointer shrink-0"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
        </div>
      </div>

      {/* Main Responsive Stage: strictly bounded within remaining 100dvh so seekbar & fullscreen NEVER clip */}
      <div className="relative flex-1 min-h-0 w-full flex items-center justify-center p-2 sm:p-4 bg-black/50">
        <div
          ref={playerStageRef}
          data-testid="player-stage"
          className="w-full h-full max-w-6xl max-h-[calc(100dvh-76px)] flex flex-col gap-2"
        >
          {audioHonestNote && (
            <div
              data-testid="player-audio-availability-note"
              className="px-3 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-200 text-[11px] font-mono flex items-center justify-between gap-2 shrink-0"
            >
              <span>{audioHonestNote}</span>
              <button
                type="button"
                onClick={() => setAudioHonestNote(null)}
                className="text-amber-300 hover:text-white cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {failoverNotice && (
            <div
              data-testid="player-failover-toast"
              className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs font-mono flex items-center justify-between gap-2 shrink-0 velcine-modal-in"
            >
              <span>{failoverNotice}</span>
              <button
                type="button"
                onClick={() => setFailoverNotice(null)}
                className="text-amber-300 hover:text-white cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {showReadinessHelper && (
            <div
              data-testid="player-readiness-helper-toast"
              className="px-3.5 py-2 rounded-xl bg-[#12151C] border border-[#F59E0B]/40 text-[#F4F1EA] text-xs font-mono flex items-center justify-between gap-3 shrink-0 shadow-lg velcine-modal-in"
            >
              <span className="text-[#F59E0B] font-semibold">Server Issue? Switch to Next</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="player-helper-switch-btn"
                  onClick={() => {
                    setShowReadinessHelper(false);
                    triggerFailover(true);
                  }}
                  className="px-3 py-1 rounded-lg bg-[#E11D48] hover:bg-rose-600 text-white text-[11px] font-semibold cursor-pointer active:scale-[0.97]"
                >
                  Switch Server
                </button>
                <button
                  type="button"
                  onClick={() => setShowReadinessHelper(false)}
                  className="text-[#8E95A5] hover:text-white cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {showSourcePicker && alternateCandidates.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D0F14] border border-white/10 text-xs shrink-0">
              <span className="font-mono text-[10px] text-[#8E95A5] uppercase">Pick Source:</span>
              {alternateCandidates.map((cand) => {
                const key = `${cand.provider}::${cand.providerMediaId}`;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setSelectedCandidateKey(key);
                      setSelectedProviderId('moviebox-rust');
                      setShowSourcePicker(false);
                    }}
                    className={cn(
                      'px-2.5 py-1 rounded-lg font-mono text-[11px] border cursor-pointer transition-colors',
                      selectedCandidateKey === key
                        ? 'bg-[#E11D48] text-white border-[#E11D48]'
                        : 'bg-white/5 text-[#F4F1EA] border-white/10 hover:bg-white/10'
                    )}
                  >
                    {cand.title} {cand.year ? `(${cand.year})` : ''} • {Math.round(cand.score * 100)}%
                  </button>
                );
              })}
            </div>
          )}
          {/* Custom Direct Stream URL input strictly shown in Developer Mode */}
          {selectedProviderId === 'direct-hls-dash' && (isDeveloperMode || Boolean(streamUrl)) && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0D0F14] border border-white/10 text-xs shrink-0">
              <span className="font-mono text-[#8E95A5] shrink-0">Stream URL:</span>
              <input
                type="text"
                value={customDirectUrl}
                onChange={(e) => setCustomDirectUrl(e.target.value)}
                placeholder="https://example.com/master.m3u8 or .mpd or .mp4"
                className="flex-1 px-2.5 py-1 rounded bg-black/60 border border-white/10 text-[#F4F1EA] font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => setCustomDirectUrl('https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8')}
                className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[#F59E0B] font-mono cursor-pointer shrink-0"
              >
                Load Test Stream
              </button>
            </div>
          )}

          {isResolving ? (
            <VelCineLoader
              mode="choosing-server"
              serverName={ENGINE_DISPLAY_LABELS[selectedProviderId] || 'Best Server'}
              className="border border-white/10"
            />
          ) : resolutionError || !playbackResponse ? (
            <div className="w-full flex-1 min-h-0 rounded-2xl bg-[#12151C] border border-white/10 flex flex-col items-center justify-center gap-4 p-6 text-center">
              <ShieldAlert size={32} className="text-[#F59E0B]" />
              <div className="max-w-md space-y-1">
                <h4 className="font-editorial text-lg font-bold text-[#F4F1EA]">
                  {ENGINE_DISPLAY_LABELS[selectedProviderId] || 'Server'}: {engineBadgeText}
                </h4>
                <p className="text-xs text-[#8E95A5]">{resolutionError}</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => triggerFailover(true)}
                  className="px-4 py-2 rounded-xl bg-[#E11D48] hover:bg-[#be123c] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={13} />
                  <span>Try Next Server</span>
                </button>
                {selectedProviderId !== 'moviebox-rust' && (
                  <button
                    type="button"
                    onClick={switchToMovieBox}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[#F4F1EA] text-xs font-semibold cursor-pointer"
                  >
                    Try Server 2 (Multi-Audio)
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col">
              <Suspense fallback={<VelCineLoader mode="video" title={canonicalItem.title} />}>
                {playbackResponse.playbackMethod === 'iframe' && playbackResponse.providerId !== 'cinema-embed' ? (
                  <iframe
                    key={playbackResponse.url}
                    src={playbackResponse.url}
                    title={playbackResponse.providerName + ' — ' + resolvedCanonicalItem.title}
                    sandbox="allow-scripts allow-same-origin allow-forms allow-presentation"
                    allow="autoplay; fullscreen; encrypted-media; picture-in-picture; presentation"
                    allowFullScreen
                    className="w-full h-full flex-1 min-h-[280px] border-0 bg-black"
                  />
                ) : playbackResponse.playbackMethod === 'iframe' ? (
                  <LazyCinemaEmbedPlayer
                    canonicalItem={resolvedCanonicalItem}
                    providerConfig={registry.getProvider(playbackResponse.providerId)?.metadata.config}
                    season={season}
                    episode={episode}
                    startSec={resumeTimeSecRef.current || undefined}
                    preferredQuality={preferredQuality}
                    preferredAudio={preferredAudio}
                    onClose={onClose}
                    hasPrevEpisode={activeEpIdx > 0}
                    hasNextEpisode={activeEpIdx >= 0 && activeEpIdx < fetchedEpisodes.length - 1}
                    onPrevEpisode={() => {
                      if (activeEpIdx > 0) {
                        const prev = fetchedEpisodes[activeEpIdx - 1];
                        handleEpisodeStep(prev.seasonNumber, prev.episodeNumber);
                      }
                    }}
                    onNextEpisode={() => {
                      if (activeEpIdx >= 0 && activeEpIdx < fetchedEpisodes.length - 1) {
                        const next = fetchedEpisodes[activeEpIdx + 1];
                        handleEpisodeStep(next.seasonNumber, next.episodeNumber);
                      }
                    }}
                    onProgress={(prog) => {
                      if (prog.currentTime > 0) {
                        resumeTimeSecRef.current = prog.currentTime;
                      }
                      if (prog.completed && recommendedUpNext.length > 0 && onSelectRecommendation) {
                        setShowEndRecommendations(true);
                      }
                      reportProgress({
                        userId: 'usr_cinema_member_1',
                        mediaItemId: resolvedCanonicalItem.id,
                        season: prog.season ?? season,
                        episode: prog.episode ?? episode,
                        currentTime: prog.currentTime,
                        duration: prog.duration,
                        completed: prog.completed,
                      });
                    }}
                  />
                ) : (
                  <LazyArtPlayerEngine
                    canonicalItem={resolvedCanonicalItem}
                    streamUrl={playbackResponse.url}
                    season={season}
                    episode={episode}
                    startSec={resumeTimeSecRef.current}
                    preferredAudio={preferredAudio}
                    preferredQuality={preferredQuality}
                    audioTracks={playbackResponse.audioTracks}
                    subtitles={playbackResponse.subtitles}
                    qualities={playbackResponse.qualities}
                    supportsDownloads={playbackResponse.capabilities.supportsDownloads}
                    onPlaybackStalled={handleStallFailover}
                    onSelectAudioTrack={(track: NormalizedAudioTrack) => {
                      setPreferredAudio(track.language);
                      if (track.id && !track.id.startsWith('hls_') && !track.id.startsWith('shaka_') && track.id !== 'original') {
                        setSelectedDubId(track.id);
                      }
                    }}
                    onSelectQuality={(qLabel: string) => setPreferredQuality(qLabel)}
                    onOpenSubtitleEditor={() =>
                      onOpenSubtitleEditor?.(selectedProviderId, switchToMovieBox)
                    }
                    onNextEpisode={() => {
                      if (activeEpIdx >= 0 && activeEpIdx < fetchedEpisodes.length - 1) {
                        const next = fetchedEpisodes[activeEpIdx + 1];
                        handleEpisodeStep(next.seasonNumber, next.episodeNumber);
                      }
                    }}
                    onProgress={(prog) => {
                      if (prog.currentTime > 0) {
                        resumeTimeSecRef.current = prog.currentTime;
                      }
                      if (prog.completed && recommendedUpNext.length > 0 && onSelectRecommendation) {
                        setShowEndRecommendations(true);
                      }
                      reportProgress({
                        userId: 'usr_cinema_member_1',
                        mediaItemId: resolvedCanonicalItem.id,
                        season: prog.season ?? season,
                        episode: prog.episode ?? episode,
                        currentTime: prog.currentTime,
                        duration: prog.duration,
                        completed: prog.completed,
                        audioLang: prog.audioLang,
                        subtitleLang: prog.subtitleLang,
                      });
                      if (prog.completed && recommendedUpNext.length > 0 && onSelectRecommendation) {
                        setShowEndRecommendations(true);
                      }
                    }}
                  />
                )}
              </Suspense>
            </div>
          )}

          {/* End-of-Playback Up Next Overlay */}
          {showEndRecommendations && recommendedUpNext.length > 0 && onSelectRecommendation && (
            <div
              data-testid="player-ended-up-next"
              className="absolute inset-0 z-30 bg-[#08090C]/92 backdrop-blur-md flex flex-col items-center justify-center p-6 animate-fade-in"
            >
              <div className="w-full max-w-2xl rounded-3xl bg-[#12151C] border border-white/15 p-6 space-y-4 shadow-2xl">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-widest text-[#F59E0B]">
                      Up Next · Taste-Matched
                    </span>
                    <h4 className="font-editorial text-xl font-bold text-[#F4F1EA]">
                      Continue Watching Similar Titles
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowEndRecommendations(false)}
                    className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-[#F4F1EA] cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {recommendedUpNext.slice(0, 3).map(({ movie: rec, fitReason }) => (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => onSelectRecommendation(rec)}
                      className="text-left rounded-2xl bg-[#08090C] border border-white/10 hover:border-[#E11D48] overflow-hidden cursor-pointer transition-all group"
                    >
                      <div className="aspect-video w-full overflow-hidden relative">
                        <SafeImage
                          src={rec.backdropUrl || rec.posterUrl}
                          fallbackTitle={rec.title}
                          alt={rec.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-2.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E11D48] text-white text-[10px] font-bold">
                            <Play size={10} fill="currentColor" /> Play
                          </span>
                        </div>
                      </div>
                      <div className="p-2.5 space-y-0.5">
                        <p className="text-xs font-semibold text-[#F4F1EA] truncate">{rec.title}</p>
                        <p className="text-[10px] text-[#8E95A5] truncate">{fitReason}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Slide-Over Up Next & Similar Titles Drawer */}
          {isUpNextDrawerOpen && recommendedUpNext.length > 0 && onSelectRecommendation && (
            <div
              data-testid="player-up-next-drawer"
              className="absolute top-2 right-2 bottom-2 z-30 w-80 max-w-[calc(100vw-16px)] rounded-2xl bg-[#0D0F14]/95 backdrop-blur-xl border border-white/15 shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#F59E0B]">
                    Taste &amp; Mood Matched
                  </span>
                  <h4 className="font-editorial text-sm font-bold text-[#F4F1EA]">Up Next &amp; Similar</h4>
                </div>
                <button
                  type="button"
                  onClick={() => setIsUpNextDrawerOpen(false)}
                  className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[#F4F1EA] cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {recommendedUpNext.map(({ movie: rec, fitReason }) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => {
                      setIsUpNextDrawerOpen(false);
                      onSelectRecommendation(rec);
                    }}
                    className="w-full flex items-center gap-3 p-2 rounded-xl bg-white/[0.03] hover:bg-white/10 border border-white/5 hover:border-[#E11D48]/50 text-left transition-all cursor-pointer group"
                  >
                    <div className="w-12 aspect-[2/3] rounded-lg overflow-hidden shrink-0 bg-white/5">
                      <SafeImage
                        src={rec.posterUrl || rec.backdropUrl}
                        fallbackTitle={rec.title}
                        alt={rec.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-xs font-semibold text-[#F4F1EA] group-hover:text-[#F59E0B] truncate">
                        {rec.title}
                      </p>
                      <p className="text-[10px] font-mono text-[#8E95A5]">
                        {rec.releaseYear} · {rec.matchScore}% Match
                      </p>
                      <p className="text-[10px] text-[#8E95A5] truncate">{fitReason}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Mobile & Tablet Thumb-Friendly Controls Bottom Sheet (< 1024px) */}
        {isMobileSheetOpen && (
          <div
            data-testid="mobile-player-sheet"
            onClick={() => setIsMobileSheetOpen(false)}
            className="lg:hidden fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end justify-center animate-fade-in"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-t-3xl bg-[#0D0F14] border-t border-white/15 p-5 pb-8 space-y-5 max-h-[82vh] overflow-y-auto shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#F59E0B]">
                    Playback Controls
                  </span>
                  <h3 className="font-editorial text-base font-bold text-[#F4F1EA] truncate">
                    {canonicalItem.title}
                  </h3>
                </div>
                <button
                  type="button"
                  data-testid="mobile-player-sheet-close"
                  onClick={() => setIsMobileSheetOpen(false)}
                  aria-label="Close Controls Sheet"
                  className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-[#F4F1EA] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Server Switcher */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase text-[#8E95A5]">Playback Server</span>
                  <button
                    type="button"
                    onClick={() => {
                      triggerFailover(true);
                      setIsMobileSheetOpen(false);
                    }}
                    className="min-h-[36px] px-3 py-1 rounded-full bg-white/10 text-xs font-mono text-[#F59E0B] flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw size={12} />
                    <span>Switch Server</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {compatibleProviders
                    .filter((p) => {
                      if (p.id === 'direct-hls-dash') return Boolean(isDeveloperMode || customDirectUrl || streamUrl);
                      if (p.id === 'stremio-addon') {
                        return Boolean(serverConfigured[p.id] || serverAvailability[p.id]);
                      }
                      return p.enabled;
                    })
                    .map((provider) => {
                      const st =
                        serverStatus[provider.id] ||
                        (provider.id === 'cinema-embed' || provider.playbackMethod === 'iframe' ? 'ready' : 'checking');
                      const statusLabel = serverStatusLabel(st, provider);
                      const isSel = selectedProviderId === provider.id;
                      return (
                        <button
                          key={`mob-${provider.id}`}
                          type="button"
                          onClick={() => {
                            setSelectedProviderId(provider.id);
                            setIsMobileSheetOpen(false);
                          }}
                          className={cn(
                            'min-h-[44px] w-full flex items-center justify-between px-4 py-2.5 rounded-2xl border text-xs font-semibold cursor-pointer active:scale-[0.98]',
                            isSel
                              ? 'bg-[#E11D48] border-[#E11D48] text-white'
                              : 'bg-[#12151C] border-white/10 text-[#F4F1EA]'
                          )}
                        >
                          <span className="flex items-center gap-2">
                            <span
                              className={cn(
                                'w-2 h-2 rounded-full',
                                st === 'ready'
                                  ? 'bg-emerald-400'
                                  : st === 'unavailable'
                                    ? 'bg-rose-400'
                                    : 'bg-amber-400 animate-pulse'
                              )}
                            />
                            <span>
                      {provider.id === 'moviebox-rust' ? (
                        <>
                          Server 2<span className="hidden 2xl:inline"> (Multi-Audio)</span>
                        </>
                      ) : (
                        ENGINE_DISPLAY_LABELS[provider.id] || provider.name
                      )}
                    </span>
                          </span>
                          <span className="text-[10px] font-mono uppercase">{statusLabel}</span>
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Audio & Quality */}
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1.5 text-xs">
                  <span className="font-mono text-[#8E95A5]">Audio Track</span>
                  <select
                    value={activeAudioSelectValue}
                    onChange={(e) => handleAudioSelectionChange(e.target.value)}
                    className="min-h-[44px] w-full px-3 rounded-xl bg-[#12151C] border border-white/10 text-[#F4F1EA] text-xs"
                  >
                    {verifiedAudioOptions.map((track) => (
                      <option key={`mob-aud-${track.id}`} value={track.language}>
                        {track.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1.5 text-xs">
                  <span className="font-mono text-[#8E95A5]">Video Quality</span>
                  <select
                    disabled={externalEmbed}
                    value={externalEmbed ? 'Player menu' : preferredQuality}
                    onChange={(e) => {
                      const nextQ = normalizeQualityLabel(e.target.value);
                      setPreferredQuality(nextQ);
                      savePlaybackPrefs({ audio: preferredAudio, quality: nextQ });
                    }}
                    className="min-h-[44px] w-full px-3 rounded-xl bg-[#12151C] border border-white/10 text-[#F4F1EA] text-xs"
                  >
                    {(externalEmbed ? ['Player menu'] : deduplicatedQualities).map((q) => (
                      <option key={`mob-q-${q}`} value={q}>
                        {q}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Quick Actions */}
              <div className="grid grid-cols-2 gap-2.5">
                {onOpenSubtitleEditor && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileSheetOpen(false);
                      onOpenSubtitleEditor(selectedProviderId, switchToMovieBox);
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-white/10 text-[#F4F1EA] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Captions size={15} className="text-[#F59E0B]" />
                    <span>Subtitles</span>
                  </button>
                )}

                {recommendedUpNext.length > 0 && onSelectRecommendation && (
            <button
              type="button"
              data-testid="player-up-next-btn"
              onClick={() => setIsUpNextDrawerOpen((prev) => !prev)}
              className={cn(
                'flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[#F4F1EA] transition-colors cursor-pointer',
                isUpNextDrawerOpen ? 'bg-[#F59E0B] text-[#08090C] font-semibold' : 'bg-white/10 hover:bg-white/20'
              )}
              title="Up Next & Similar Titles"
            >
              <Sparkles size={13} className={isUpNextDrawerOpen ? 'text-[#08090C]' : 'text-[#F59E0B]'} />
              <span className="hidden xl:inline">Up Next</span>
            </button>
          )}

          {isEpisodic && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileSheetOpen(false);
                      setIsEpisodeDrawerOpen(true);
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-white/10 text-[#F4F1EA] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ListVideo size={15} />
                    <span>Episodes</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    const videoEl = document.querySelector('video') as any;
                    if (videoEl?.requestPictureInPicture) {
                      try {
                        await videoEl.requestPictureInPicture();
                      } catch {
                        // Ignore PiP error when iframe active
                      }
                    }
                    setIsMobileSheetOpen(false);
                  }}
                  className="min-h-[44px] px-3 rounded-xl bg-white/10 text-[#F4F1EA] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Picture-in-Picture</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsMobileSheetOpen(false);
                    toggleFullscreen();
                  }}
                  className="min-h-[44px] px-3 rounded-xl bg-[#F59E0B] text-[#08090C] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                  <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Season / Episode In-Player Slide-Over Drawer with 16:9 Thumbnail Stills */}
        <InPlayerEpisodeDrawer
          isOpen={isEpisodeDrawerOpen}
          onClose={() => setIsEpisodeDrawerOpen(false)}
          seriesTitle={canonicalItem.title}
          isAnime={isAnime}
          episodes={fetchedEpisodes}
          activeEpisodeId={fetchedEpisodes[activeEpIdx]?.id || fetchedEpisodes[0]?.id}
          onSelectEpisode={(ep) => {
            handleEpisodeStep(ep.seasonNumber, ep.episodeNumber);
          }}
          onToggleWatched={(id) => {
            setFetchedEpisodes((prev) =>
              prev.map((e) => (e.id === id ? { ...e, isWatched: !e.isWatched } : e))
            );
          }}
        />
      </div>
    </div>
  );
}
