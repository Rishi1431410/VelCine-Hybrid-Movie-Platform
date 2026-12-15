import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Clock,
  Layers,
  Loader2,
  Pause,
  Play,
  Scale,
  Server,
  Sparkles,
  Tv,
  Users,
  Volume2,
  VolumeX,
  Compass,
  Share2,
  Bell,
  RotateCcw,
  Maximize2,
  GitMerge,
} from 'lucide-react';
import { IVelCineLocalStore, WatchProgress } from '@velcine/db';
import { shareContent, scheduleTitleReminder } from '../../native/nativeActions';
import { hapticLight, hapticSuccess } from '../../native/haptics';
import { FeaturedMovie } from '../hero/SpotlightHero';
import { SafeImage } from '../common/SafeImage';
import { RatingBadges } from '../common/RatingBadges';
import { AmbientTrailerBackdrop, TrailerPlaybackState } from '../AmbientTrailerBackdrop';
import { FullTrailerModal } from '../common/FullTrailerModal';
import { OfficialWatchStrip } from './OfficialWatchStrip';
import { EpisodeNavigator, NavigatorEpisode } from '../episodes/EpisodeNavigator';
import { useAmbientPosterColor } from '../../context/AmbientColorContext';
import { CatalogClient, CatalogEpisode, ResolvedPlayData } from '../../services/catalogClient';
import { EpisodeItem } from '../player/InPlayerEpisodeDrawer';
import {
  pickBestComplementaryPair,
  pickClosestCompareAlternative,
  scoreRecommendationsForTitle,
} from '../../utils/recommendationEngine';
import {
  deduplicateQualities,
  formatAudioLangLabel,
  loadSavedPlaybackPrefs,
  normalizeLanguageCode,
  normalizeQualityLabel,
  savePlaybackPrefs,
} from '../../utils/playbackPrefs';
import { cn } from '../../lib/utils';

export interface PlaybackLaunchOptions {
  preferredAudio?: string;
  preferredQuality?: string;
  preferredDubId?: string;
}

interface MediaDetailPageProps {
  movie: FeaturedMovie;
  similarMovies?: FeaturedMovie[];
  inWatchlist: boolean;
  localStore?: IVelCineLocalStore | null;
  onBack: () => void;
  onPlayMovie: (
    movie: FeaturedMovie,
    sourceUrl?: string,
    season?: number,
    episode?: number,
    episodes?: EpisodeItem[],
    options?: PlaybackLaunchOptions
  ) => void;
  onStartWatchParty: (movie: FeaturedMovie) => void;
  onToggleWatchlist: (movie: FeaturedMovie) => void;
  onSelectSimilar: (movie: FeaturedMovie) => void;
  onOpenPerson?: (personId: number) => void;
  onOpenCollection?: (collectionId: number) => void;
  onSelectGenre?: (mediaType: 'movie' | 'tv' | 'anime', genreLabel: string) => void;
  onQuickCompare?: (movie: FeaturedMovie) => void;
  onAutoCompare?: (pickA: FeaturedMovie, pickB: FeaturedMovie | null) => void;
  onAutoBlend?: (pickA: FeaturedMovie, pickB: FeaturedMovie | null) => void;
  onOpenMovieMap?: (movie: FeaturedMovie) => void;
}

export function MediaDetailPage({
  movie,
  similarMovies = [],
  inWatchlist,
  localStore,
  onBack,
  onPlayMovie,
  onStartWatchParty,
  onToggleWatchlist,
  onSelectSimilar,
  onOpenPerson,
  onOpenCollection,
  onSelectGenre,
  onQuickCompare,
  onAutoCompare,
  onAutoBlend,
  onOpenMovieMap,
}: MediaDetailPageProps) {
  const [resolvedStream, setResolvedStream] = useState<ResolvedPlayData | null>(null);
  const [isResolving, setIsResolving] = useState<boolean>(false);
  const [selectedQuality, setSelectedQuality] = useState<string>(() => {
    const saved = loadSavedPlaybackPrefs().quality;
    return saved && saved !== 'Auto'
      ? saved
      : normalizeQualityLabel(movie.maxQuality || movie.quality || '1080p');
  });
  const [selectedAudioLang, setSelectedAudioLang] = useState<string>(() => loadSavedPlaybackPrefs().audio || 'en');
  const [selectedDubId, setSelectedDubId] = useState<string | undefined>(undefined);
  const [episodes, setEpisodes] = useState<CatalogEpisode[]>([]);
  const [seasons, setSeasons] = useState<number[]>([1]);
  const [loadingEpisodes, setLoadingEpisodes] = useState<boolean>(false);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [progressMap, setProgressMap] = useState<Record<string, WatchProgress>>({});
  const [enrichedExternalIds, setEnrichedExternalIds] = useState(movie.externalIds || {});
  const [detailMeta, setDetailMeta] = useState<FeaturedMovie>(movie);
  const [logoFailed, setLogoFailed] = useState(false);
  const [isTrailerPlaying, setIsTrailerPlaying] = useState(true);
  const [isTrailerMuted, setIsTrailerMuted] = useState(true);
  const [trailerState, setTrailerState] = useState<TrailerPlaybackState>('idle');
  const [replaySignal, setReplaySignal] = useState(0);
  const [isFullTrailerOpen, setIsFullTrailerOpen] = useState(false);
  const [shareFeedback, setShareFeedback] = useState(false);
  const [reminderSet, setReminderSet] = useState(false);
  const [trailerAvailable, setTrailerAvailable] = useState<boolean>(Boolean(movie.trailerYoutubeId));
  const [apiSimilarMovies, setApiSimilarMovies] = useState<FeaturedMovie[]>([]);
  const [loadingSimilar, setLoadingSimilar] = useState(false);
  const [watchlistPopKey, setWatchlistPopKey] = useState(0);
  const { setHeroAccent, rimCssColor } = useAmbientPosterColor();

  const activeMovie = detailMeta;
  const isAnime = activeMovie.mediaType === 'anime';
  const isEpisodic =
    activeMovie.mediaType === 'tv' ||
    activeMovie.mediaType === 'series' ||
    isAnime ||
    Boolean(activeMovie.seasonsCount && activeMovie.seasonsCount > 0);

  useEffect(() => {
    setDetailMeta(movie);
    setEnrichedExternalIds(movie.externalIds || {});
    setLogoFailed(false);
    setTrailerAvailable(Boolean(movie.trailerYoutubeId));
    setApiSimilarMovies([]);
    setHeroAccent(movie.posterUrl || movie.backdropUrl, movie.genres, movie.dominantColor);

    let active = true;
    const kind =
      movie.mediaType === 'anime'
        ? 'anime'
        : movie.mediaType === 'tv' || movie.mediaType === 'series'
          ? 'tv'
          : 'movie';
    const fetchId =
      (kind === 'movie' || kind === 'tv') && movie.externalIds?.tmdb
        ? `tmdb_${movie.externalIds.tmdb}`
        : movie.id;

    setLoadingSimilar(true);
    CatalogClient.fetchDetails(kind, fetchId)
      .then((full) => {
        if (!active || !full) return;
        if (full.trailerYoutubeId) {
          setTrailerAvailable(true);
        }
        setDetailMeta((prev) => ({
          ...prev,
          ...full,
          externalIds: { ...prev.externalIds, ...full.externalIds },
        }));
        setHeroAccent(full.posterUrl || full.backdropUrl, full.genres, full.dominantColor);
        if (full.externalIds) {
          setEnrichedExternalIds((prev) => ({ ...prev, ...full.externalIds }));
        }
      })
      .catch(() => { });

    CatalogClient.fetchSimilar(kind, fetchId, 12)
      .then((items) => {
        if (active) setApiSimilarMovies(items);
      })
      .catch(() => { })
      .finally(() => {
        if (active) setLoadingSimilar(false);
      });

    return () => {
      active = false;
    };
  }, [movie, setHeroAccent]);

  // Resolve real multi-audio streams & quality options
  useEffect(() => {
    let active = true;
    setIsResolving(true);
    CatalogClient.resolvePlay(
      movie.title,
      movie.releaseYear,
      selectedSeason,
      1,
      selectedDubId,
      enrichedExternalIds.imdb,
      isAnime ? 'anime' : isEpisodic ? 'tv' : 'movie'
    )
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
  }, [movie.title, movie.releaseYear, selectedSeason, selectedDubId, enrichedExternalIds.imdb, isAnime, isEpisodic]);

  // Fetch real Episode Metadata & Still Thumbnails via /api/catalog/:mediaType/:id/episodes
  useEffect(() => {
    if (!isEpisodic) {
      setEpisodes([]);
      return;
    }

    let active = true;
    setLoadingEpisodes(true);
    const metaType = isAnime ? 'anime' : 'tv';
    const lookupId =
      (isAnime && movie.externalIds?.anilist) ||
      movie.externalIds?.imdb ||
      movie.externalIds?.tmdb ||
      movie.id;

    CatalogClient.fetchEpisodes(metaType, String(lookupId), selectedSeason)
      .then((res) => {
        if (!active) return;
        if (res.mappings) {
          setEnrichedExternalIds((prev) => ({
            ...prev,
            ...(res.mappings?.tmdbId ? { tmdb: res.mappings.tmdbId } : {}),
            ...(res.mappings?.imdbId ? { imdb: res.mappings.imdbId } : {}),
            ...(res.mappings?.anilistId ? { anilist: res.mappings.anilistId } : {}),
          }));
        }
        if (Array.isArray(res.seasons) && res.seasons.length > 0) {
          setSeasons(res.seasons);
        }
        if (Array.isArray(res.episodes) && res.episodes.length > 0) {
          setEpisodes(res.episodes);
        } else {
          const count = isAnime ? 12 : 8;
          setEpisodes(
            Array.from({ length: count }, (_, idx) => ({
              id: `${movie.id}_s${selectedSeason}e${idx + 1}`,
              season: selectedSeason,
              episode: idx + 1,
              seasonNumber: selectedSeason,
              episodeNumber: idx + 1,
              title: `Episode ${idx + 1}`,
              overview: movie.overview,
              stillUrl: movie.backdropUrl || movie.posterUrl,
              thumbnailUrl: movie.backdropUrl || movie.posterUrl,
              airDate: `${movie.releaseYear}-01-${String((idx % 28) + 1).padStart(2, '0')}`,
              runtime: movie.runtimeMins || 45,
              runtimeMins: movie.runtimeMins || 45,
            }))
          );
        }
      })
      .finally(() => {
        if (active) setLoadingEpisodes(false);
      });

    return () => {
      active = false;
    };
  }, [isEpisodic, isAnime, movie, selectedSeason]);

  // Load per-episode watch progress from hybrid store
  useEffect(() => {
    if (!localStore) return;
    let active = true;
    localStore.watchProgress
      .getAllProgressForUser('usr_cinema_member_1')
      .then((rows) => {
        if (!active) return;
        const next: Record<string, WatchProgress> = {};
        for (const row of rows) {
          if (row.catalog_item_id === movie.id) {
            next[`${row.season_num}:${row.episode_num}`] = row;
          }
        }
        setProgressMap(next);
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [localStore, movie.id]);

  const seasonEpisodes = useMemo(
    () =>
      episodes
        .filter((e) => e.seasonNumber === selectedSeason || e.season === selectedSeason)
        .sort((a, b) => (a.episodeNumber || a.episode) - (b.episodeNumber || b.episode)),
    [episodes, selectedSeason]
  );

  const playerEpisodes: EpisodeItem[] = useMemo(
    () =>
      episodes.map((ep) => {
        const sNum = ep.seasonNumber || ep.season || selectedSeason;
        const eNum = ep.episodeNumber || ep.episode || 1;
        const prog = progressMap[`${sNum}:${eNum}`];
        const progressPercent =
          prog && prog.duration_seconds > 0
            ? Math.min(100, Math.round((prog.position_seconds / prog.duration_seconds) * 100))
            : 0;
        return {
          id: ep.id,
          seasonNumber: sNum,
          episodeNumber: eNum,
          title: ep.title,
          overview: ep.overview,
          runtimeMins: ep.runtime || ep.runtimeMins || movie.runtimeMins || 45,
          thumbnailUrl: ep.stillUrl || ep.thumbnailUrl || movie.backdropUrl || movie.posterUrl,
          isWatched: Boolean(prog?.completed),
          progressPercent,
        };
      }),
    [episodes, progressMap, movie, selectedSeason]
  );

  const enrichedMovie: FeaturedMovie = useMemo(
    () => ({
      ...movie,
      externalIds: enrichedExternalIds,
    }),
    [movie, enrichedExternalIds]
  );

  const activeQualityLabel = normalizeQualityLabel(selectedQuality || movie.maxQuality || movie.quality || '1080p');
  const currentStreamUrl =
    resolvedStream?.availableQualities.find(
      (q) => normalizeQualityLabel(q.quality).toLowerCase() === activeQualityLabel.toLowerCase()
    )?.url ||
    resolvedStream?.streamUrl ||
    movie.streamUrl;

  const launchWithSelection = (overrides?: { audio?: string; dubId?: string; quality?: string }) => {
    const nextAudio = overrides?.audio ?? selectedAudioLang;
    const nextQuality = normalizeQualityLabel(overrides?.quality ?? selectedQuality);
    const nextDubId = overrides?.dubId ?? selectedDubId;
    savePlaybackPrefs({ audio: nextAudio, quality: nextQuality });
    const targetUrl =
      resolvedStream?.availableQualities.find(
        (q) => normalizeQualityLabel(q.quality).toLowerCase() === nextQuality.toLowerCase()
      )?.url || currentStreamUrl;
    onPlayMovie(enrichedMovie, targetUrl, selectedSeason, 1, playerEpisodes, {
      preferredAudio: nextAudio,
      preferredQuality: nextQuality,
      preferredDubId: nextDubId,
    });
  };

  const watchButtonLabel = isAnime
    ? `Watch Episode 1 (${activeQualityLabel})`
    : isEpisodic
      ? `Watch S${selectedSeason}:E1 (${activeQualityLabel})`
      : `Watch (${activeQualityLabel})`;

  return (
    <div className="w-full min-h-screen bg-[#08090C] text-[#F4F1EA] pb-24 lg:pb-20 animate-fade-in">
      {/* Full-Bleed Cinema Backdrop Hero w/ Custom VelCine Trailer Frame & Ambient Artwork Aura */}
      <div className="relative w-full min-h-[460px] lg:min-h-[540px] flex items-end pt-24 pb-10 px-6 sm:px-12 lg:px-20 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-16 w-[62vw] h-[420px] rounded-full opacity-35 blur-3xl z-[1]"
          style={{ background: `radial-gradient(circle, ${rimCssColor || 'rgba(225,29,72,0.28)'}, transparent 70%)` }}
        />
        <AmbientTrailerBackdrop
          key={`detail-bg-${activeMovie.id}`}
          trailerYoutubeId={isFullTrailerOpen ? null : activeMovie.trailerYoutubeId}
          backdropUrl={activeMovie.backdropUrl || movie.backdropUrl}
          isPlaying={isTrailerPlaying && !isFullTrailerOpen}
          isMuted={isTrailerMuted}
          replaySignal={replaySignal}
          isPrimaryHero
          onAvailabilityChange={setTrailerAvailable}
          onStateChange={setTrailerState}
        />

        <button
          type="button"
          onClick={onBack}
          className="absolute top-24 left-6 sm:left-12 lg:left-20 z-20 flex items-center gap-2 px-3.5 py-2 rounded-full bg-black/60 hover:bg-black/80 border border-white/10 text-xs font-medium text-[#F4F1EA] transition-all cursor-pointer backdrop-blur-md"
        >
          <ArrowLeft size={14} />
          <span>Back to Catalog</span>
        </button>

        {/* Top-Right VelCine Corner Control Pill */}
        {trailerAvailable && activeMovie.trailerYoutubeId && (
          <div className="absolute top-24 right-6 sm:right-12 lg:right-20 z-20 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/65 border border-white/10 backdrop-blur-md shadow-lg">
            <button
              type="button"
              data-testid="detail-trailer-play-btn"
              onClick={() => {
                if (trailerState === 'ended') {
                  setIsTrailerPlaying(true);
                  setReplaySignal((n) => n + 1);
                } else {
                  setIsTrailerPlaying((p) => !p);
                }
              }}
              aria-label={trailerState === 'ended' ? 'Replay Ambient Trailer' : isTrailerPlaying ? 'Pause Ambient Trailer' : 'Play Ambient Trailer'}
              title={trailerState === 'ended' ? 'Replay Trailer' : isTrailerPlaying ? 'Pause Trailer' : 'Play Trailer'}
              className="p-1.5 rounded-full hover:bg-white/15 text-[#F4F1EA] transition-colors cursor-pointer"
            >
              {trailerState === 'ended' ? (
                <RotateCcw size={18} />
              ) : isTrailerPlaying ? (
                <Pause size={18} />
              ) : (
                <Play size={18} fill="currentColor" />
              )}
            </button>
            <button
              type="button"
              data-testid="detail-trailer-mute-btn"
              onClick={() => setIsTrailerMuted((m) => !m)}
              aria-label={isTrailerMuted ? 'Unmute Ambient Trailer' : 'Mute Ambient Trailer'}
              title={isTrailerMuted ? 'Unmute Trailer' : 'Mute Trailer'}
              className="p-1.5 rounded-full hover:bg-white/15 text-[#F4F1EA] transition-colors cursor-pointer"
            >
              {isTrailerMuted ? <VolumeX size={18} /> : <Volume2 size={18} className="text-[#F59E0B]" />}
            </button>
            <button
              type="button"
              data-testid="detail-full-trailer-btn"
              onClick={() => setIsFullTrailerOpen(true)}
              aria-label="Watch Full Trailer"
              title="Watch Full Trailer"
              className="p-1.5 rounded-full hover:bg-white/15 text-[#F4F1EA] transition-colors cursor-pointer"
            >
              <Maximize2 size={18} />
            </button>
          </div>
        )}

        <div className="relative z-10 w-full max-w-6xl mx-auto flex flex-col md:flex-row gap-8 items-start md:items-end pt-14">
          <div className="hidden sm:block w-44 lg:w-52 aspect-[2/3] rounded-2xl overflow-hidden border border-white/15 shadow-2xl shrink-0">
            <SafeImage
              src={movie.posterUrl}
              alt={movie.title}
              fallbackTitle={movie.title}
              aspectRatioClass="w-full h-full"
            />
          </div>

          <div className="flex-1 flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono-numbers">
              <RatingBadges
                rating={activeMovie.rating}
                imdbRating={activeMovie.imdbRating}
                rtCriticsScore={activeMovie.rtCriticsScore}
                rtAudienceScore={activeMovie.rtAudienceScore}
                quality={activeMovie.maxQuality || activeMovie.quality}
              />
              <span className="px-2 py-0.5 rounded bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 font-bold flex items-center gap-1">
                <Sparkles size={11} />
                {activeMovie.matchScore}% Match
              </span>
              <span className="text-[#8E95A5]">{activeMovie.releaseYear}</span>
              <span className="text-[#8E95A5]">•</span>
              <span className="text-[#8E95A5] flex items-center gap-1">
                <Clock size={12} />
                {activeMovie.runtimeMins}m
              </span>
            </div>

            {activeMovie.logoUrl && !logoFailed ? (
              <img
                src={activeMovie.logoUrl}
                alt={activeMovie.title}
                onError={() => setLogoFailed(true)}
                className="max-h-20 sm:max-h-28 w-auto max-w-[80%] object-contain object-left drop-shadow-2xl"
              />
            ) : (
              <h1 className="font-editorial text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#F4F1EA]">
                {activeMovie.title}
              </h1>
            )}

            <p className="text-xs sm:text-sm text-[#F4F1EA]/85 max-w-2xl leading-relaxed">
              {activeMovie.overview}
            </p>

            {/* Clickable Genre Pills */}
            {activeMovie.genres.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {activeMovie.genres.slice(0, 5).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() =>
                      onSelectGenre?.(isAnime ? 'anime' : isEpisodic ? 'tv' : 'movie', g)
                    }
                    className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-[#E11D48] text-[11px] font-medium text-[#F4F1EA] transition-colors cursor-pointer"
                  >
                    {g}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                data-testid="detail-watch-btn"
                onClick={() => launchWithSelection()}
                className="px-6 py-3 rounded-full bg-[#F4F1EA] hover:bg-white text-[#08090C] text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center gap-2 shadow-xl active:scale-95"
              >
                {isResolving ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} fill="currentColor" />}
                <span>{watchButtonLabel}</span>
              </button>

              {activeMovie.trailerYoutubeId && (
                <button
                  type="button"
                  onClick={() => setIsFullTrailerOpen(true)}
                  className="px-5 py-3 rounded-full bg-white/10 hover:bg-white/20 text-[#F4F1EA] text-xs sm:text-sm font-semibold border border-white/15 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Play size={14} />
                  <span>Trailer</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onStartWatchParty(enrichedMovie)}
                className="px-5 py-3 rounded-full glass-panel hover:bg-white/15 text-[#F4F1EA] text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center gap-2"
              >
                <Users size={15} className="text-[#F59E0B]" />
                <span>Start Watch Party</span>
              </button>

              <button
                key={`wl-btn-${watchlistPopKey}`}
                type="button"
                onClick={async () => {
                  setWatchlistPopKey((k) => k + 1);
                  await hapticSuccess();
                  onToggleWatchlist(enrichedMovie);
                }}
                className={cn(
                  'px-4 py-3 rounded-full border text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center gap-2 active:scale-[0.97]',
                  watchlistPopKey > 0 && 'velcine-star-pop',
                  inWatchlist
                    ? 'bg-[#E11D48]/20 text-[#E11D48] border-[#E11D48]/40'
                    : 'bg-white/5 hover:bg-white/15 text-[#F4F1EA] border-white/10'
                )}
              >
                <Bookmark size={15} fill={inWatchlist ? 'currentColor' : 'none'} />
                <span>{inWatchlist ? 'In Watchlist' : 'Add to Watchlist'}</span>
              </button>

              {(onAutoCompare || onQuickCompare) && (
                <button
                  type="button"
                  data-testid="detail-auto-compare-btn"
                  onClick={() => {
                    const pool = [...apiSimilarMovies, ...similarMovies];
                    if (onAutoCompare) {
                      const alt = pickClosestCompareAlternative(enrichedMovie, pool);
                      onAutoCompare(enrichedMovie, alt);
                    } else if (onQuickCompare) {
                      onQuickCompare(enrichedMovie);
                    }
                  }}
                  className="px-4 py-3 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-xs sm:text-sm font-semibold text-[#F4F1EA] cursor-pointer flex items-center gap-2"
                >
                  <Scale size={15} className="text-[#F59E0B]" />
                  <span>Auto-Compare</span>
                </button>
              )}

              {onAutoBlend && (
                <button
                  type="button"
                  data-testid="detail-auto-blend-btn"
                  onClick={() => {
                    const pool = [...apiSimilarMovies, ...similarMovies];
                    const bestPartner = pickBestComplementaryPair(enrichedMovie, pool);
                    onAutoBlend(enrichedMovie, bestPartner);
                  }}
                  className="px-4 py-3 rounded-full bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 border border-[#F59E0B]/35 text-xs sm:text-sm font-semibold text-[#F59E0B] cursor-pointer flex items-center gap-2 transition-colors"
                >
                  <GitMerge size={15} />
                  <span>Auto-Blend</span>
                </button>
              )}

              {onOpenMovieMap && (
                <button
                  type="button"
                  data-testid="detail-map-it-btn"
                  onClick={() => onOpenMovieMap(activeMovie)}
                  className="px-4 py-3 rounded-full bg-white/5 hover:bg-[#F59E0B]/15 border border-white/10 hover:border-[#F59E0B]/40 text-xs sm:text-sm font-semibold text-[#F4F1EA] hover:text-[#F59E0B] cursor-pointer flex items-center gap-2 transition-colors"
                >
                  <Compass size={15} className="text-[#F59E0B]" />
                  <span>Map It</span>
                </button>
              )}

              <button
                type="button"
                data-testid="detail-share-btn"
                onClick={async () => {
                  await hapticLight();
                  const url = typeof window !== 'undefined' ? window.location.href : `https://velcine.app/movie/${activeMovie.id}`;
                  const res = await shareContent({
                    title: activeMovie.title,
                    text: `Watch ${activeMovie.title} on VelCine`,
                    url,
                    dialogTitle: `Share ${activeMovie.title}`,
                  });
                  if (res.method === 'clipboard') {
                    setShareFeedback(true);
                    setTimeout(() => setShareFeedback(false), 2000);
                  }
                }}
                className="px-4 py-3 rounded-full bg-white/5 hover:bg-white/15 border border-white/10 text-xs sm:text-sm font-semibold text-[#F4F1EA] cursor-pointer flex items-center gap-2 transition-colors"
                title="Share title"
              >
                <Share2 size={15} className="text-[#E11D48]" />
                <span>{shareFeedback ? 'Copied Link!' : 'Share'}</span>
              </button>

              {activeMovie.nextEpisodeAirDate && (
                <button
                  type="button"
                  data-testid="detail-remind-me-btn"
                  onClick={async () => {
                    const scheduled = await scheduleTitleReminder(activeMovie.id, activeMovie.title, activeMovie.nextEpisodeAirDate!);
                    if (scheduled) {
                      setReminderSet(true);
                    }
                  }}
                  className="px-4 py-3 rounded-full bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 border border-[#F59E0B]/30 text-xs sm:text-sm font-semibold text-[#F59E0B] cursor-pointer flex items-center gap-2 transition-colors"
                >
                  <Bell size={15} />
                  <span>{reminderSet ? 'Reminder Set!' : 'Remind Me'}</span>
                </button>
              )}
            </div>

            {/* Place 3: Official Platforms (TMDB/JustWatch IN + AniList links) & Full Trailer button */}
            <OfficialWatchStrip
              movie={activeMovie}
              onOpenFullTrailer={() => setIsFullTrailerOpen(true)}
            />
          </div>
        </div>
      </div>

      <FullTrailerModal
        isOpen={isFullTrailerOpen}
        youtubeId={activeMovie.trailerYoutubeId}
        title={activeMovie.title}
        onClose={() => setIsFullTrailerOpen(false)}
      />

      {/* Body Container */}
      <div className="max-w-6xl mx-auto px-6 sm:px-12 lg:px-8 mt-8 space-y-10">
        {isEpisodic && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Tv size={18} className="text-[#E11D48]" />
                <h2 className="font-editorial text-2xl font-bold text-[#F4F1EA]">
                  {isAnime ? 'Episodes' : 'Seasons & Episodes'}
                </h2>
              </div>

              {!isAnime && (
                <div className="flex items-center gap-2 flex-wrap">
                  {seasons.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSelectedSeason(s)}
                      className={cn(
                        'px-3.5 py-1.5 rounded-full text-xs font-mono font-semibold transition-all cursor-pointer border',
                        selectedSeason === s
                          ? 'bg-[#E11D48] text-white border-[#E11D48] shadow-md'
                          : 'bg-white/5 text-[#8E95A5] border-white/10 hover:text-[#F4F1EA]'
                      )}
                    >
                      {`Season ${s}`}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {loadingEpisodes ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs font-mono text-[#8E95A5]">
                <Loader2 size={16} className="animate-spin text-[#E11D48]" />
                <span>Loading episode previews & stills...</span>
              </div>
            ) : (
              <EpisodeNavigator
                isAnime={isAnime}
                activeSeasonNumber={selectedSeason}
                defaultRuntimeMins={movie.runtimeMins || 45}
                episodes={seasonEpisodes.map((ep): NavigatorEpisode => {
                  const sNum = ep.seasonNumber || ep.season || selectedSeason;
                  const eNum = ep.episodeNumber || ep.episode || 1;
                  const prog = progressMap[`${sNum}:${eNum}`];
                  const pct =
                    prog && prog.duration_seconds > 0
                      ? Math.min(100, Math.round((prog.position_seconds / prog.duration_seconds) * 100))
                      : 0;
                  return {
                    id: ep.id,
                    seasonNumber: sNum,
                    episodeNumber: eNum,
                    title: ep.title,
                    overview: ep.overview,
                    thumbnailUrl: ep.stillUrl || ep.thumbnailUrl || movie.backdropUrl || movie.posterUrl,
                    airDate: ep.airDate || String(movie.releaseYear),
                    runtimeMins: ep.runtime || ep.runtimeMins || movie.runtimeMins || 45,
                    isWatched: Boolean(prog?.completed),
                    progressPercent: pct,
                  };
                })}
                onSelectEpisode={(ep) =>
                  onPlayMovie(enrichedMovie, currentStreamUrl, ep.seasonNumber, ep.episodeNumber, playerEpisodes)
                }
              />
            )}
          </section>
        )}

        {/* Part of Franchise Collection Banner */}
        {activeMovie.collection && (
          <div
            onClick={() => onOpenCollection?.(activeMovie.collection!.id)}
            className="relative rounded-2xl overflow-hidden cinema-surface hover:border-[#F59E0B]/50 transition-all cursor-pointer p-5 flex items-center justify-between gap-4 group"
          >
            <div className="flex items-center gap-4 min-w-0">
              {activeMovie.collection.posterUrl && (
                <img
                  src={activeMovie.collection.posterUrl}
                  alt={activeMovie.collection.name}
                  className="w-12 h-16 rounded-lg object-cover border border-white/10 shrink-0"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-[#F59E0B]">
                  <Layers size={11} />
                  Franchise Collection
                </span>
                <h3 className="font-editorial text-lg font-bold text-[#F4F1EA] group-hover:text-[#F59E0B] truncate">
                  Part of {activeMovie.collection.name}
                </h3>
              </div>
            </div>
            <span className="flex items-center gap-1 px-4 py-2 rounded-full bg-white/10 text-xs font-semibold text-[#F4F1EA] shrink-0">
              <span>Explore Saga</span>
              <ArrowRight size={13} />
            </span>
          </div>
        )}

        {/* Crew & Cast (Rivo-inspired clickable circular portraits) */}
        {activeMovie.castProfiles && activeMovie.castProfiles.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-editorial text-xl sm:text-2xl font-bold text-[#F4F1EA]">
              Crew &amp; Cast
            </h2>
            <div className="flex items-start gap-5 overflow-x-auto pb-2 scrollbar-none no-scrollbar">
              {activeMovie.castProfiles.map((person, idx) => (
                <button
                  key={`${person.name}_${idx}`}
                  type="button"
                  onClick={() => person.id && onOpenPerson?.(person.id)}
                  className="flex flex-col items-center text-center w-24 shrink-0 gap-2 group cursor-pointer"
                >
                  <div className="w-20 h-20 rounded-full overflow-hidden bg-[#12151C] border border-white/15 group-hover:border-[#E11D48] transition-colors shadow-lg">
                    {person.profileUrl ? (
                      <img
                        src={person.profileUrl}
                        alt={person.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-sm font-bold text-[#8E95A5]">
                        {person.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="w-full">
                    <p className="text-xs font-semibold text-[#F4F1EA] group-hover:text-[#E11D48] truncate">{person.name}</p>
                    <p className="text-[10px] text-[#8E95A5] truncate">
                      {person.job || person.character || 'Cast'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Audio Dubs & Stream Options — click any option to apply & launch immediately */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-2xl bg-[#12151C] border border-white/5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Volume2 size={15} className="text-[#F59E0B]" />
                <h3 className="text-xs font-mono uppercase tracking-wider font-semibold text-[#F4F1EA]">
                  Audio &amp; Dub Language Tracks
                </h3>
              </div>
              <span className="text-[11px] font-mono text-emerald-400">
                {resolvedStream?.availableDubs && resolvedStream.availableDubs.length > 1
                  ? 'Click to Play Track'
                  : 'Preferred Audio · Instant Launch'}
              </span>
            </div>

            {(() => {
              const verifiedDubs =
                resolvedStream?.availableDubs && resolvedStream.availableDubs.length > 0
                  ? resolvedStream.availableDubs
                  : [
                    { id: 'pref_en', language: 'en', label: 'English (Original)' },
                    { id: 'pref_hi', language: 'hi', label: 'Hindi' },
                    { id: 'pref_es', language: 'es', label: 'Spanish' },
                    { id: 'pref_ja', language: 'ja', label: 'Japanese' },
                  ];
              return (
                <div className="flex flex-wrap gap-2" data-testid="detail-audio-tracks-grid">
                  {verifiedDubs.map((dub) => {
                    const normDub = normalizeLanguageCode(dub.language || dub.label);
                    const isSelected =
                      selectedDubId === dub.id ||
                      normalizeLanguageCode(selectedAudioLang) === normDub;
                    const verifiedTag = Boolean(resolvedStream?.availableDubs?.some((d) => d.id === dub.id));
                    return (
                      <button
                        key={dub.id}
                        type="button"
                        data-testid={`detail-audio-track-${normDub}`}
                        onClick={() => {
                          setSelectedDubId(verifiedTag ? dub.id : undefined);
                          setSelectedAudioLang(normDub);
                          launchWithSelection({
                            audio: normDub,
                            dubId: verifiedTag ? dub.id : undefined,
                          });
                        }}
                        title={`Watch immediately with ${dub.label} audio`}
                        className={cn(
                          'px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-all inline-flex items-center gap-1.5',
                          isSelected
                            ? 'bg-[#E11D48]/20 border-[#E11D48] text-[#F4F1EA]'
                            : 'bg-white/5 border-white/5 text-[#8E95A5] hover:text-[#F4F1EA] hover:border-white/20'
                        )}
                      >
                        <Play size={10} fill="currentColor" className={isSelected ? 'text-[#E11D48]' : 'text-[#F59E0B]'} />
                        <span>{dub.label || formatAudioLangLabel(dub.language)}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          <div className="p-5 rounded-2xl bg-[#12151C] border border-white/5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Server size={15} className="text-[#E11D48]" />
                <h3 className="text-xs font-mono uppercase tracking-wider font-semibold text-[#F4F1EA]">
                  Quality &amp; Playback Options
                </h3>
              </div>
              <span className="text-[11px] font-mono text-emerald-400">Click Quality to Watch</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid="detail-quality-grid">
              {deduplicateQualities(
                resolvedStream?.availableQualities && resolvedStream.availableQualities.length > 0
                  ? resolvedStream.availableQualities
                  : [
                    { quality: '4K UHD', resolution: '2160p', url: '', directUrl: '' },
                    { quality: '1080p', resolution: '1080p', url: '', directUrl: '' },
                    { quality: '720p', resolution: '720p', url: '', directUrl: '' },
                    { quality: '480p', resolution: '480p', url: '', directUrl: '' },
                  ]
              ).map((q) => {
                const isSelected =
                  normalizeQualityLabel(selectedQuality).toLowerCase() === q.quality.toLowerCase();
                return (
                  <button
                    key={q.quality}
                    type="button"
                    data-testid={`detail-quality-${q.quality.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
                    onClick={() => {
                      setSelectedQuality(q.quality);
                      launchWithSelection({ quality: q.quality });
                    }}
                    title={`Watch immediately in ${q.quality}`}
                    className={cn(
                      'p-2.5 rounded-xl border text-left cursor-pointer transition-all hover:border-[#E11D48]/60',
                      isSelected
                        ? 'bg-[#181B24] border-[#E11D48] text-[#F4F1EA]'
                        : 'bg-white/[0.02] border-white/5 text-[#8E95A5] hover:text-[#F4F1EA]'
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-mono-numbers font-bold text-[#F4F1EA]">{q.quality}</span>
                      <Play size={10} fill="currentColor" className={isSelected ? 'text-[#E11D48]' : 'text-[#8E95A5]'} />
                    </div>
                    <div className="text-[10px] text-[#8E95A5] font-mono">{q.resolution}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Strictly Filtered More Like This */}
        {(loadingSimilar || apiSimilarMovies.length > 0 || similarMovies.length > 0) && (
          <section data-testid="more-like-this-section" className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-xl font-bold text-[#F4F1EA]">
                More Like This
              </h3>
              {loadingSimilar && (
                <span className="text-[11px] font-mono text-[#8E95A5] flex items-center gap-1.5">
                  <Loader2 size={12} className="animate-spin text-[#F59E0B]" />
                  Finding closely matched titles...
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
              {(loadingSimilar && apiSimilarMovies.length === 0
                ? []
                : scoreRecommendationsForTitle(
                  activeMovie,
                  apiSimilarMovies.length > 0 ? [...apiSimilarMovies, ...similarMovies] : similarMovies,
                  { limit: 12, allowCrossFormat: true }
                )
              ).map(({ movie: sim, fitReason }) => (
                <div
                  key={sim.id}
                  data-testid="similar-media-card"
                  data-media-type={sim.mediaType || 'movie'}
                  data-genres={(sim.genres || []).join(',')}
                  title={fitReason}
                  onClick={() => onSelectSimilar(sim)}
                  className="group relative aspect-[2/3] rounded-xl overflow-hidden bg-[#12151C] border border-white/5 hover:border-[#E11D48]/50 cursor-pointer transition-all"
                >
                  <SafeImage
                    src={sim.posterUrl}
                    alt={sim.title}
                    fallbackTitle={sim.title}
                    aspectRatioClass="w-full h-full"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/20 to-transparent" />
                  <div className="absolute bottom-2.5 inset-x-2.5 space-y-0.5">
                    <p className="text-xs font-semibold text-[#F4F1EA] truncate">{sim.title}</p>
                    <span className="block text-[10px] font-mono-numbers text-[#F59E0B]">
                      {sim.matchScore}% Match
                    </span>
                    <span className="block text-[9px] text-[#8E95A5] truncate">{fitReason}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
