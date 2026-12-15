import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { createVelCineLocalStore, IVelCineLocalStore } from '@velcine/db';
import { deduplicateDisplayItems } from '@velcine/providers';
import { TubelightNavbar, NavTabId } from './components/navbar/TubelightNavbar';
import { FeaturedMovie } from './components/hero/SpotlightHero';
import { SectionHeroRotator } from './components/hero/HeroRotator';
import { MLMovieRail } from './components/movies/MLMovieRail';
import { VelCinePlayer } from './components/player/VelCinePlayer';
import { EpisodeItem } from './components/player/InPlayerEpisodeDrawer';
import { SubtitleEditorModal } from './components/subtitles/SubtitleEditorModal';
import { WatchPartyTheater } from './components/party/WatchPartyTheater';
import { DevicePairingModal } from './components/pairing/DevicePairingModal';
import { SyncChatDrawer, SyncAssistantView } from './components/sync/SyncChatDrawer';
import {
  SyncCompanionPet,
  loadSyncPetEnabled,
  saveSyncPetEnabled,
} from './components/sync/SyncCompanionPet';
import {
  loadActiveCodexPetId,
  loadCodexPetSize,
  saveActiveCodexPetId,
  saveCodexPetSize,
} from './utils/codexPets';
import { ExploreCatalogView } from './components/explore/ExploreCatalogView';
import { WatchPartyLobbyView } from './components/party/WatchPartyLobbyView';
import { PersonalLibraryView } from './components/library/PersonalLibraryView';
import { MediaDetailPage, PlaybackLaunchOptions } from './components/details/MediaDetailPage';
import { savePlaybackPrefs } from './utils/playbackPrefs';
import { GenrePage, MOVIE_GENRES, TV_GENRES } from './pages/GenrePage';
import { TrendingPage } from './pages/TrendingPage';
import { CollectionsPage } from './pages/CollectionsPage';
import { ComparePage } from './pages/ComparePage';
import { PeoplePage } from './pages/PeoplePage';
import { PlaylistsPage } from './pages/PlaylistsPage';
import { SearchPage } from './pages/SearchPage';
import { DownloadPage } from './pages/DownloadPage';
import { DonghuaPage } from './pages/DonghuaPage';
import { LiveTvPage } from './pages/LiveTvPage';
import { MovieMapPage } from './pages/MovieMapPage';
import { BlendPage } from './pages/BlendPage';
import { AmbientColorProvider } from './context/AmbientColorContext';
import { ThemeProvider } from './context/ThemeContext';
import { BrandProvider } from './context/BrandContext';
import { VelCineLoader } from './components/common/VelCineLoader';
import { WelcomeGuideTour } from './components/onboarding/WelcomeGuideTour';
import { Footer } from './components/layout/Footer';
import { AboutPage } from './pages/legal/AboutPage';
import { DmcaPage } from './pages/legal/DmcaPage';
import { PrivacyPage } from './pages/legal/PrivacyPage';
import { TermsPage } from './pages/legal/TermsPage';
import { ContactPage } from './pages/legal/ContactPage';
import { FaqPage } from './pages/legal/FaqPage';
import { AuthPage } from './pages/auth/AuthPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminDashboardPage, SiteSettingsState } from './pages/admin/AdminDashboardPage';
import { AuthClient, AuthUserProfile } from './services/authClient';
import {
  getApiBaseUrl,
  getServerOrigin,
  isNativeApp,
  isStandaloneMode,
  setServerOrigin,
  setStandaloneMode,
  testServerConnection,
} from './config/runtimeConfig';
import { TvSidebarRail } from './components/navbar/TvSidebarRail';
import { TvSpatialNavProvider } from './tv/TvSpatialNavProvider';
import { syncTvDocumentAttribute } from './tv/tvMode';
import { VelCineSplashIntro } from './components/VelCineSplashIntro';
import { UserVaultModal } from './components/modals/UserVaultModal';
import { TasteTunerModal } from './components/modals/TasteTunerModal';
import { computePersonalizedMatchScore, loadTasteProfileSettings } from './utils/tasteProfile';
import { KeyboardShortcutsModal } from './components/modals/KeyboardShortcutsModal';
import { GlobalSearchModal } from './components/search/GlobalSearchModal';
import { ToastNotifications, ToastMessage } from './components/common/ToastNotifications';
import { BackToTopButton } from './components/common/BackToTopButton';
import { CatalogClient, CatalogHomeRails } from './services/catalogClient';
import { otaUpdater, OtaUpdateInfo } from './native/otaUpdater';
import { nativeAppBridge } from './native/nativeAppBridge';
import './styles/theme.css';

// Curated guaranteed real theatrical titles with verified TMDB artwork (zero Metahub placeholders)
const FALLBACK_THEATRICAL_MOVIES: FeaturedMovie[] = [
  {
    id: 'tmdb_157336',
    title: 'Interstellar',
    subtitle: 'Mankind was born on Earth. It was never meant to die here.',
    overview: 'A team of explorers travel through a wormhole in space in an attempt to ensure humanity\'s survival.',
    backdropUrl: 'https://image.tmdb.org/t/p/w1280/xJHokMbljvjADYdit5fK5VQsXEG.jpg',
    posterUrl: 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
    matchScore: 99,
    rating: 8.7,
    releaseYear: 2014,
    runtimeMins: 169,
    genres: ['Sci-Fi', 'Adventure', 'Drama'],
    quality: '4K UHD',
    maxQuality: '4K UHD',
    mediaType: 'movie',
    externalIds: { imdb: 'tt0816692', tmdb: '157336' },
  },
  {
    id: 'tmdb_27205',
    title: 'Inception',
    subtitle: 'Your mind is the scene of the crime.',
    overview: 'A thief who steals corporate secrets through the use of dream-sharing technology is given the inverse task of planting an idea.',
    backdropUrl: 'https://image.tmdb.org/t/p/w1280/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg',
    posterUrl: 'https://image.tmdb.org/t/p/w500/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg',
    matchScore: 96,
    rating: 8.8,
    releaseYear: 2010,
    runtimeMins: 148,
    genres: ['Action', 'Sci-Fi', 'Thriller'],
    quality: '4K UHD',
    maxQuality: '4K UHD',
    mediaType: 'movie',
    externalIds: { imdb: 'tt1375666', tmdb: '27205' },
  },
  {
    id: 'tmdb_155',
    title: 'The Dark Knight',
    subtitle: 'Why so serious?',
    overview: 'When the menace known as the Joker wreaks havoc and chaos on the people of Gotham, Batman must accept one of the greatest psychological and physical tests of his ability to fight injustice.',
    backdropUrl: 'https://image.tmdb.org/t/p/w1280/dqK9Hag1054tghRQSqLSfrkvQnA.jpg',
    posterUrl: 'https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg',
    matchScore: 97,
    rating: 9.0,
    releaseYear: 2008,
    runtimeMins: 152,
    genres: ['Action', 'Crime', 'Drama'],
    quality: '4K UHD',
    maxQuality: '4K UHD',
    mediaType: 'movie',
    externalIds: { imdb: 'tt0468569', tmdb: '155' },
  },
  {
    id: 'tmdb_693134',
    title: 'Dune: Part Two',
    subtitle: 'Long live the fighters.',
    overview: 'Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family.',
    backdropUrl: 'https://image.tmdb.org/t/p/w1280/xOMo8BRK7PfcJv9JCnx7s5hj0PX.jpg',
    posterUrl: 'https://image.tmdb.org/t/p/w500/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg',
    matchScore: 98,
    rating: 8.5,
    releaseYear: 2024,
    runtimeMins: 166,
    genres: ['Sci-Fi', 'Adventure', 'Action'],
    quality: '4K UHD',
    maxQuality: '4K UHD',
    mediaType: 'movie',
    externalIds: { imdb: 'tt15239678', tmdb: '693134' },
  },
  {
    id: 'tmdb_335984',
    title: 'Blade Runner 2049',
    subtitle: 'The key to the future is finally unearthed.',
    overview: 'Young Blade Runner K\'s discovery of a long-buried secret leads him to track down former Blade Runner Rick Deckard, who\'s been missing for thirty years.',
    backdropUrl: 'https://image.tmdb.org/t/p/w1280/ilRyazdMJwN05exqhwK4tMKBYZs.jpg',
    posterUrl: 'https://image.tmdb.org/t/p/w500/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg',
    matchScore: 94,
    rating: 8.0,
    releaseYear: 2017,
    runtimeMins: 164,
    genres: ['Sci-Fi', 'Mystery', 'Drama'],
    quality: '4K UHD',
    maxQuality: '4K UHD',
    mediaType: 'movie',
    externalIds: { imdb: 'tt1856101', tmdb: '335984' },
  },
  {
    id: 'tmdb_872585',
    title: 'Oppenheimer',
    subtitle: 'The world forever changes.',
    overview: 'The story of American scientist J. Robert Oppenheimer and his role in the development of the atomic bomb.',
    backdropUrl: 'https://image.tmdb.org/t/p/w1280/nb3xI8XI3w4pMVZ38VijbsyBqP4.jpg',
    posterUrl: 'https://image.tmdb.org/t/p/w500/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg',
    matchScore: 95,
    rating: 8.9,
    releaseYear: 2023,
    runtimeMins: 180,
    genres: ['Biography', 'Drama', 'History'],
    quality: '4K UHD',
    maxQuality: '4K UHD',
    mediaType: 'movie',
    externalIds: { imdb: 'tt15398776', tmdb: '872585' },
  },
];

function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

function toDetailSlugPath(movie: FeaturedMovie): string {
  const seg = movie.mediaType === 'anime' ? 'anime' : movie.mediaType === 'tv' || movie.mediaType === 'series' ? 'tv' : 'movie';
  const rawId =
    seg === 'anime' && movie.externalIds?.anilist
      ? `anilist_${movie.externalIds.anilist}`
      : (seg === 'movie' || seg === 'tv') && movie.externalIds?.tmdb
        ? movie.externalIds.tmdb
        : movie.id;
  const slug = slugifyTitle(movie.title || '');
  return `/${seg}/${encodeURIComponent(rawId)}${slug ? `-${slug}` : ''}`;
}

function resolveGenreSlug(mediaType: 'movie' | 'tv' | 'anime', label: string): string {
  const clean = label.toLowerCase().trim();
  if (mediaType === 'anime') return clean.replace(/[^a-z0-9]+/g, '-') || 'action';
  const list = mediaType === 'tv' ? TV_GENRES : MOVIE_GENRES;
  const found = list.find(
    (g) => g.label.toLowerCase() === clean || g.slug.includes(clean.replace(/\s+/g, '-'))
  );
  return found?.slug || (mediaType === 'tv' ? '10759-action-and-adventure' : '28-action');
}

function getInitialRouteState(): {
  tab: NavTabId;
  genreType: 'movie' | 'tv' | 'anime';
  genreSlug: string;
  collectionId: string | null;
  personId: string | null;
  playlistId: string | null;
  searchQuery: string;
  exploreCategory: string;
  exploreGenre: string;
  exploreOrigin: 'all' | 'JP' | 'CN';
  animeOrigin: 'all' | 'JP' | 'CN';
  moviesRegion: 'all' | 'pan-india' | 'bollywood' | 'south-indian' | 'hollywood';
  watchRoute: { mediaType: 'movie' | 'tv' | 'anime'; id: string; season: number; episode: number } | null;
  partyRoomCode: string | null;
} {
  const fallback = {
    tab: 'home' as NavTabId,
    genreType: 'movie' as const,
    genreSlug: '28-action',
    collectionId: null,
    personId: null,
    playlistId: null,
    searchQuery: '',
    exploreCategory: 'all',
    exploreGenre: 'All',
    exploreOrigin: 'all' as const,
    animeOrigin: 'all' as const,
    moviesRegion: 'all' as const,
    watchRoute: null,
    partyRoomCode: null,
  };
  if (typeof window === 'undefined') return fallback;
  const p = window.location.pathname;
  const lower = p.toLowerCase();
  const qs = new URLSearchParams(window.location.search);

  const watchMatch = p.match(/^\/watch\/(movie|tv|anime)\/([^/]+)(?:\/(\d+)\/(\d+))?/i);
  if (watchMatch) {
    return {
      ...fallback,
      watchRoute: {
        mediaType: watchMatch[1].toLowerCase() as 'movie' | 'tv' | 'anime',
        id: decodeURIComponent(watchMatch[2]),
        season: watchMatch[3] ? Math.max(1, parseInt(watchMatch[3], 10)) : 1,
        episode: watchMatch[4] ? Math.max(1, parseInt(watchMatch[4], 10)) : 1,
      },
    };
  }
  if (lower.startsWith('/movies')) {
    const reg = qs.get('region')?.toLowerCase();
    const moviesRegion =
      reg === 'pan-india' || reg === 'bollywood' || reg === 'south-indian' || reg === 'hollywood' ? reg : 'all';
    return { ...fallback, tab: 'movies', moviesRegion };
  }
  if (lower.startsWith('/tv')) return { ...fallback, tab: 'tv' };
  if (lower.startsWith('/anime')) {
    const orig = qs.get('origin')?.toUpperCase();
    const animeOrigin = orig === 'CN' ? 'CN' : orig === 'JP' ? 'JP' : 'all';
    return { ...fallback, tab: 'anime', animeOrigin };
  }
  if (lower.startsWith('/trending')) return { ...fallback, tab: 'trending' };
  if (lower.startsWith('/collections')) return { ...fallback, tab: 'collections' };
  if (lower.startsWith('/collection/')) {
    return { ...fallback, tab: 'collections', collectionId: p.split('/')[2] || null };
  }
  if (lower.startsWith('/compare')) return { ...fallback, tab: 'compare' };
  if (lower.startsWith('/people')) return { ...fallback, tab: 'people' };
  if (lower.startsWith('/person/')) {
    return { ...fallback, tab: 'people', personId: p.split('/')[2] || null };
  }
  if (lower.startsWith('/playlists')) return { ...fallback, tab: 'playlists' };
  if (lower.startsWith('/playlist/')) {
    return { ...fallback, tab: 'playlists', playlistId: p.split('/')[2] || null };
  }
  if (lower.startsWith('/search')) {
    return { ...fallback, tab: 'search-page', searchQuery: qs.get('q') || '' };
  }
  if (lower.startsWith('/download')) return { ...fallback, tab: 'download' };
  if (lower.startsWith('/genre/')) {
    const parts = p.split('/').filter(Boolean);
    const gt = parts[1] === 'tv' ? 'tv' : parts[1] === 'anime' ? 'anime' : 'movie';
    return { ...fallback, tab: 'genre', genreType: gt, genreSlug: parts[2] || '28-action' };
  }
  if (lower.startsWith('/donghua')) return { ...fallback, tab: 'donghua' };
  if (lower.startsWith('/live')) return { ...fallback, tab: 'live' };
  if (lower.startsWith('/movie-map')) return { ...fallback, tab: 'movie-map' };
  if (lower === '/map' || lower.startsWith('/movie-map')) return { ...fallback, tab: 'movie-map' };
  if (lower.startsWith('/blend')) return { ...fallback, tab: 'blend' };
  if (lower.startsWith('/explore') || lower.startsWith('/browse')) {
    const qOrigin = qs.get('origin')?.toUpperCase();
    const exploreOrigin = qOrigin === 'CN' ? 'CN' : qOrigin === 'JP' ? 'JP' : 'all';
    const qType = qs.get('type')?.toLowerCase();
    const qCat = qs.get('category');
    const exploreCategory =
      qCat ||
      (exploreOrigin === 'CN'
        ? 'donghua'
        : qType === 'tv' || qType === 'series'
          ? 'series'
          : qType === 'anime'
            ? 'anime'
            : qType === 'movie'
              ? 'movies'
              : 'all');
    const exploreGenre = qs.get('genre') || 'All';
    return { ...fallback, tab: 'browse', exploreCategory, exploreGenre, exploreOrigin };
  }
  if (lower.startsWith('/party') || lower.startsWith('/watch-party')) {
    const partyMatch = p.match(/^\/(?:watch-)?party(?:\/([A-Za-z0-9_-]+))?/i);
    return {
      ...fallback,
      tab: 'party',
      partyRoomCode: partyMatch && partyMatch[1] ? partyMatch[1].toUpperCase() : null,
    };
  }
  if (lower.startsWith('/library')) return { ...fallback, tab: 'library' };
  if (lower === '/about') return { ...fallback, tab: 'about' };
  if (lower === '/dmca') return { ...fallback, tab: 'dmca' };
  if (lower === '/privacy') return { ...fallback, tab: 'privacy' };
  if (lower === '/terms') return { ...fallback, tab: 'terms' };
  if (lower === '/contact') return { ...fallback, tab: 'contact' };
  if (lower === '/faq') return { ...fallback, tab: 'faq' };
  if (lower === '/login') return { ...fallback, tab: 'login' };
  if (lower === '/signup') return { ...fallback, tab: 'signup' };
  if (lower === '/admin/login') return { ...fallback, tab: 'admin-login' };
  if (lower.startsWith('/admin')) return { ...fallback, tab: 'admin' };
  return fallback;
}

interface PlayingSession {
  movie: FeaturedMovie;
  streamUrl?: string;
  season: number;
  episode: number;
  episodes?: EpisodeItem[];
  preferredAudio?: string;
  preferredQuality?: string;
  preferredDubId?: string;
}

export default function App() {
  const initialRoute = useMemo(() => getInitialRouteState(), []);
  const [activeTab, setActiveTab] = useState<NavTabId>(initialRoute.tab);
  const [playingSession, setPlayingSession] = useState<PlayingSession | null>(null);
  const [activeWatchPartyMovie, setActiveWatchPartyMovie] = useState<FeaturedMovie | null>(null);
  const [activePartyRoomCode, setActivePartyRoomCode] = useState<string>(initialRoute.partyRoomCode || 'V7K-9X2');
  const [isPartyHost, setIsPartyHost] = useState<boolean>(false);
  const [activeDetailMovie, setActiveDetailMovie] = useState<FeaturedMovie | null>(null);

  // Discovery Sub-Route States
  const [activeGenre, setActiveGenre] = useState<{ mediaType: 'movie' | 'tv' | 'anime'; slug: string }>({
    mediaType: initialRoute.genreType,
    slug: initialRoute.genreSlug,
  });
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(initialRoute.collectionId);
  const [activePersonId, setActivePersonId] = useState<string | null>(initialRoute.personId);
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(initialRoute.playlistId);
  const [fullSearchQuery, setFullSearchQuery] = useState<string>(initialRoute.searchQuery);
  const [compareItems, setCompareItems] = useState<FeaturedMovie[]>([]);
  const [movieMapFocusMovie, setMovieMapFocusMovie] = useState<FeaturedMovie | null>(null);
  const [blendInitialPick, setBlendInitialPick] = useState<FeaturedMovie | null>(null);
  const [blendSecondPick, setBlendSecondPick] = useState<FeaturedMovie | null>(null);
  const [blendAutoRun, setBlendAutoRun] = useState<boolean>(false);

  // Live Catalog & Store State
  const [catalogRails, setCatalogRails] = useState<CatalogHomeRails | null>(null);
  const [moviesHub, setMoviesHub] = useState<Awaited<ReturnType<typeof CatalogClient.fetchMoviesHub>>>(null);
  const [tvHub, setTvHub] = useState<Awaited<ReturnType<typeof CatalogClient.fetchTvHub>>>(null);
  const [animeHub, setAnimeHub] = useState<Awaited<ReturnType<typeof CatalogClient.fetchAnimeHub>>>(null);
  const [donghuaLatest, setDonghuaLatest] = useState<FeaturedMovie[]>([]);
  const [localStore, setLocalStore] = useState<IVelCineLocalStore | null>(null);
  const [hasByokKey, setHasByokKey] = useState<boolean>(false);
  const [selectedExploreCategory, setSelectedExploreCategory] = useState<string>(initialRoute.exploreCategory);
  const [selectedExploreGenre, setSelectedExploreGenre] = useState<string>(initialRoute.exploreGenre);
  const [selectedExploreOrigin, setSelectedExploreOrigin] = useState<'all' | 'JP' | 'CN'>(initialRoute.exploreOrigin);
  const [animeOriginFilter, setAnimeOriginFilter] = useState<'all' | 'JP' | 'CN'>(initialRoute.animeOrigin);
  const [moviesRegionFilter, setMoviesRegionFilter] = useState<'all' | 'pan-india' | 'bollywood' | 'south-indian' | 'hollywood'>(initialRoute.moviesRegion);
  const [subtitleContext, setSubtitleContext] = useState<{ engineId?: string; switchToMovieBox?: () => void }>({});

  // Modals
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [isPairingOpen, setIsPairingOpen] = useState<boolean>(false);
  const [isSyncOpen, setIsSyncOpen] = useState<boolean>(false);
  const [syncInitialView, setSyncInitialView] = useState<SyncAssistantView | undefined>(undefined);
  const [syncInitialPrompt, setSyncInitialPrompt] = useState<string | null>(null);
  const [isSyncPetEnabled, setIsSyncPetEnabled] = useState<boolean>(() => loadSyncPetEnabled());
  const [activeCodexPetId, setActiveCodexPetId] = useState<string>(() => loadActiveCodexPetId());
  const [codexPetSizePx, setCodexPetSizePx] = useState<number>(() => loadCodexPetSize());
  const [isSubtitleEditorOpen, setIsSubtitleEditorOpen] = useState<boolean>(false);
  const [isVaultOpen, setIsVaultOpen] = useState<boolean>(false);
  const [isTasteTunerOpen, setIsTasteTunerOpen] = useState<boolean>(false);
  const [tasteVersion, setTasteVersion] = useState<number>(0);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [isTvDevice, setIsTvDevice] = useState<boolean>(() => syncTvDocumentAttribute());
  const [isTvSettingsOpen, setIsTvSettingsOpen] = useState<boolean>(false);
  const [tvBridgeInput, setTvBridgeInput] = useState<string>(() => getServerOrigin());
  const [tvBridgeFeedback, setTvBridgeFeedback] = useState<string | null>(null);
  const [tvTmdbKeyInput, setTvTmdbKeyInput] = useState<string>(() =>
    typeof window !== 'undefined' ? window.localStorage.getItem('velcine_tmdb_api_key') || '' : ''
  );

  // Watchlist Deduplicated IDs + Snapshots + Active User Auth + Live Site Settings
  const authEpochRef = useRef<number>(0);
  const [currentUser, setCurrentUser] = useState<AuthUserProfile | null>(() => AuthClient.getStoredUser());
  const activeUserId = currentUser?.id || 'usr_cinema_member_1';
  const [siteSettings, setSiteSettings] = useState<SiteSettingsState>({
    announcementEnabled: false,
    announcementText: '',
    maintenanceMode: false,
    allowGuestBrowsing: true,
    defaultQuality: '1080p',
    defaultAudioLanguage: 'en',
    featureFlags: { watchParty: true, syncAi: true, downloads: true },
  });
  const [announcementDismissed, setAnnouncementDismissed] = useState<boolean>(false);
  const [whatsNewDismissedVersion, setWhatsNewDismissedVersion] = useState<string | null>(() =>
    typeof window !== 'undefined' ? window.localStorage.getItem('velcine_whats_new_dismissed_v1') : null
  );
  const [watchlistIds, setWatchlistIds] = useState<string[]>(['tmdb_157336', 'tmdb_27205']);
  const [watchlistSnapshots, setWatchlistSnapshots] = useState<Record<string, FeaturedMovie>>({});
  const [localStoreStatus, setLocalStoreStatus] = useState<string>('Guest Mode Active');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [otaPendingUpdate, setOtaPendingUpdate] = useState<{
    info: OtaUpdateInfo;
    applyNow: () => Promise<void>;
  } | null>(null);

  const addToast = useCallback(
    (title: string, description?: string, type: 'success' | 'error' | 'info' = 'info') => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`;
      setToasts((prev) => [...prev, { id, title, description, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  // Sync clean URL path for IA views & Detail/Watch pages
  const updateRoutePath = useCallback((path: string) => {
    if (typeof window !== 'undefined' && window.history?.pushState) {
      window.history.pushState({}, '', path);
    }
  }, []);

  const refreshCatalogs = useCallback(() => {
    CatalogClient.fetchHomeRails().then((rails) => {
      if (rails) setCatalogRails(rails);
    });
    CatalogClient.fetchMoviesHub().then((hub) => {
      if (hub) setMoviesHub(hub);
    });
    CatalogClient.fetchTvHub().then((hub) => {
      if (hub) setTvHub(hub);
    });
    CatalogClient.fetchAnimeHub().then((hub) => {
      if (hub) setAnimeHub(hub);
    });
    CatalogClient.fetchLatestPillar('donghua', 1, 20).then((res) => {
      if (res.items.length > 0) setDonghuaLatest(res.items);
    });
  }, []);

  // Fetch real catalog rails and dedicated hub feeds cleanly (zero internal leaks)
  useEffect(() => {
    refreshCatalogs();
  }, [refreshCatalogs]);

  // Verify persisted user/admin session + init local-first store + load live site settings
  useEffect(() => {
    // Native OTA updater and deep-link lifecycle
    void otaUpdater.init(
      (info, applyNow) => {
        setOtaPendingUpdate({ info, applyNow });
        addToast(
          `Update Ready (v${info.version})`,
          'New version downloaded in background. Click to apply.',
          'info'
        );
      },
      (minVer) => {
        addToast(
          'Base App Update Recommended',
          `Native Android APK v${minVer} is available. Visit Downloads to get the latest APK.`,
          'info'
        );
      },
      (info, applyNow) => {
        setOtaPendingUpdate({ info, applyNow });
        void applyNow();
      }
    );

    void nativeAppBridge.init(
      (path) => {
        if (typeof window !== 'undefined') {
          window.history.pushState({}, '', path);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }
      },
      (msg) => addToast('Notice', msg, 'info')
    );

    let mounted = true;
    const authEpochAtStart = authEpochRef.current;
    async function initStore() {
      try {
        setIsTvDevice(syncTvDocumentAttribute());
        const skipRemoteSettings = isStandaloneMode() && !getServerOrigin();
        const [verifiedUser, settingsData] = await Promise.all([
          AuthClient.fetchMe(),
          skipRemoteSettings
            ? Promise.resolve(null)
            : fetch(getApiBaseUrl('/api/settings/public'))
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null),
        ]);
        const authUnchanged = authEpochRef.current === authEpochAtStart;
        if (mounted) {
          if (settingsData?.settings) {
            setSiteSettings(settingsData.settings);
          }
          if (authUnchanged) {
            if (verifiedUser || !AuthClient.getToken()) {
              setCurrentUser(verifiedUser);
            }
            if (
              typeof window !== 'undefined' &&
              window.location.pathname.toLowerCase().startsWith('/admin') &&
              !window.location.pathname.toLowerCase().startsWith('/admin/login') &&
              verifiedUser?.role !== 'admin'
            ) {
              setActiveTab('admin-login');
              updateRoutePath('/admin/login');
            }
          }
        }
        const activeSnapshotUser = authUnchanged ? verifiedUser : AuthClient.getStoredUser();
        const effectiveUid = activeSnapshotUser?.id || 'usr_cinema_member_1';
        const store = createVelCineLocalStore();
        await store.init();
        if (!mounted) return;
        setLocalStore(store);
        if (authEpochRef.current === authEpochAtStart) {
          setLocalStoreStatus(verifiedUser ? `Signed in (${verifiedUser.username})` : 'Cloud & Offline Ready');
        }

        const savedWatchlist = await store.interactions.getWatchlist(effectiveUid);
        if (mounted && savedWatchlist.length > 0) {
          const uniqueIds = Array.from(new Set(savedWatchlist.map((w) => w.catalog_item_id)));
          setWatchlistIds(uniqueIds);
        }

        const providers = await store.vault.listConfiguredProviders();
        if (mounted && providers.length > 0) {
          setHasByokKey(true);
        }
      } catch {
        if (mounted) {
          setLocalStoreStatus('Guest Mode Active');
        }
      }
    }
    initStore();
    return () => {
      mounted = false;
    };
  }, []);

  const mergeGuestDataIntoUser = useCallback(
    async (newUser: AuthUserProfile) => {
      if (!localStore || newUser.id === 'usr_cinema_member_1') return;
      try {
        const guestInteractions = await localStore.interactions.getAllForUser('usr_cinema_member_1');
        const userInteractions = await localStore.interactions.getAllForUser(newUser.id);
        const userCatalogSet = new Set(userInteractions.map((i) => i.catalog_item_id));
        for (const item of guestInteractions) {
          if (!userCatalogSet.has(item.catalog_item_id)) {
            await localStore.interactions.saveInteraction({
              user_id: newUser.id,
              catalog_item_id: item.catalog_item_id,
              rating: item.rating,
              liked: item.liked,
              in_watchlist: item.in_watchlist,
              watch_count: item.watch_count,
              created_at: item.created_at,
              deleted_at: null,
            });
          }
        }

        const guestProgress = await localStore.watchProgress.getAllProgressForUser('usr_cinema_member_1');
        const userProgress = await localStore.watchProgress.getAllProgressForUser(newUser.id);
        const progressMap = new Map(
          userProgress.map((p) => [`${p.catalog_item_id}:${p.season_num}:${p.episode_num}`, p])
        );
        for (const gp of guestProgress) {
          const k = `${gp.catalog_item_id}:${gp.season_num}:${gp.episode_num}`;
          const existing = progressMap.get(k);
          if (!existing || gp.position_seconds > existing.position_seconds) {
            await localStore.watchProgress.saveProgress({
              user_id: newUser.id,
              catalog_item_id: gp.catalog_item_id,
              season_num: gp.season_num,
              episode_num: gp.episode_num,
              position_seconds: gp.position_seconds,
              duration_seconds: gp.duration_seconds,
              completed: gp.completed || Boolean(existing?.completed),
              audio_lang: gp.audio_lang,
              subtitle_lang: gp.subtitle_lang,
              created_at: gp.created_at,
              deleted_at: null,
            });
          }
        }

        const mergedWatchlist = await localStore.interactions.getWatchlist(newUser.id);
        if (mergedWatchlist.length > 0) {
          setWatchlistIds((prev) =>
            Array.from(new Set([...prev, ...mergedWatchlist.map((w) => w.catalog_item_id)]))
          );
        }
      } catch {
        // Non-fatal local merge failure
      }
    },
    [localStore]
  );

  const handleAuthSuccess = useCallback(
    async (user: AuthUserProfile, _token: string) => {
      authEpochRef.current += 1;
      setCurrentUser(user);
      setLocalStoreStatus(`Signed in (${user.username})`);
      await mergeGuestDataIntoUser(user);
      addToast('Signed In', `Welcome, ${user.username}`, 'success');
      if (user.role === 'admin' && typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
        setActiveTab('admin');
        updateRoutePath('/admin');
      } else {
        setActiveTab('home');
        updateRoutePath('/');
      }
    },
    [mergeGuestDataIntoUser, addToast, updateRoutePath]
  );

  const handleLogout = useCallback(async () => {
    authEpochRef.current += 1;
    await AuthClient.logout();
    setCurrentUser(null);
    setLocalStoreStatus('Guest Mode Active');
    addToast('Signed Out', 'Switched cleanly back to Guest Mode', 'info');
    if (activeTab === 'admin') {
      setActiveTab('admin-login');
      updateRoutePath('/admin/login');
    }
  }, [activeTab, addToast, updateRoutePath]);

  // Global Keyboard Shortcuts (Ctrl+K for search, ? for shortcuts sheet)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
        return;
      }

      if (e.key === '?' && !['input', 'textarea'].includes((e.target as HTMLElement)?.tagName?.toLowerCase())) {
        e.preventDefault();
        setIsShortcutsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Globally deduplicated catalog items (Canonical UUID + Normalized Title+Year) scored with Taste Profile
  const allMovies = useMemo(() => {
    const tasteSettings = loadTasteProfileSettings();
    const rawPool = catalogRails
      ? deduplicateDisplayItems([
        ...catalogRails.heroSpotlight,
        ...catalogRails.latestReleases,
        ...catalogRails.trending,
        ...catalogRails.top10,
        ...(catalogRails.hybridMatches || []),
        ...catalogRails.hollywood,
        ...catalogRails.bollywood,
        ...catalogRails.southIndian,
        ...catalogRails.anime,
        ...(catalogRails.donghua || []),
        ...catalogRails.genres.action,
        ...catalogRails.genres.comedy,
        ...catalogRails.genres.scifi,
        ...catalogRails.genres.thriller,
        ...catalogRails.genres.horror,
        ...(catalogRails.genres.romanceDrama || catalogRails.genres.drama),
        ...(catalogRails.classics || []),
        ...catalogRails.kdrama,
        ...(catalogRails.upcoming || []),
      ])
      : FALLBACK_THEATRICAL_MOVIES;

    return rawPool.map((item) => ({
      ...item,
      matchScore: computePersonalizedMatchScore(item, tasteSettings),
    }));
  }, [catalogRails, tasteVersion]);

  // Strictly filter Hero Spotlight so NO item with missing backdrop or poster can enter Hero slides
  const heroMovies = useMemo(() => {
    const source = catalogRails?.heroSpotlight || FALLBACK_THEATRICAL_MOVIES;
    const valid = deduplicateDisplayItems(source).filter(
      (m) => Boolean(m.backdropUrl && m.posterUrl && !m.backdropUrl.includes('null') && !m.posterUrl.includes('null'))
    );
    return valid.length > 0 ? valid : FALLBACK_THEATRICAL_MOVIES;
  }, [catalogRails]);

  const matchesWatchlistKey = useCallback((movie: FeaturedMovie, idSet: Set<string>): boolean => {
    if (idSet.has(movie.id)) return true;
    if (movie.externalIds?.tmdb && (idSet.has(movie.externalIds.tmdb) || idSet.has(`tmdb_${movie.externalIds.tmdb}`))) {
      return true;
    }
    if (movie.externalIds?.imdb && idSet.has(movie.externalIds.imdb)) return true;
    if (movie.externalIds?.anilist && idSet.has(`anilist_${movie.externalIds.anilist}`)) return true;
    return false;
  }, []);

  const watchlistMovies = useMemo(() => {
    const uniqueSet = new Set(watchlistIds);
    const combinedPool = deduplicateDisplayItems([
      ...Object.values(watchlistSnapshots),
      ...allMovies,
      ...FALLBACK_THEATRICAL_MOVIES,
    ]);
    return deduplicateDisplayItems(combinedPool.filter((m) => matchesWatchlistKey(m, uniqueSet)));
  }, [allMovies, watchlistIds, watchlistSnapshots, matchesWatchlistKey]);

  // Hydrate initial Watch Party room code from URL
  useEffect(() => {
    if (initialRoute.partyRoomCode) {
      const code = initialRoute.partyRoomCode;
      setActivePartyRoomCode(code);
      setIsPartyHost(false);
      fetch(`/api/parties/${encodeURIComponent(code)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.party) {
            if (data.party.mediaItem && typeof data.party.mediaItem === 'object') {
              setActiveWatchPartyMovie(data.party.mediaItem as FeaturedMovie);
              return;
            }
            const hit = allMovies.find((m) => m.id === data.party.mediaId || m.title === data.party.movieTitle);
            if (hit) {
              setActiveWatchPartyMovie(hit);
              return;
            }
            if (data.party.movieTitle) {
              setActiveWatchPartyMovie({
                id: data.party.mediaId || `m_${Date.now()}`,
                title: data.party.movieTitle,
                overview: `Live Watch Party for ${data.party.movieTitle}. Synchronized cinema room ${code}.`,
                posterUrl: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=600&auto=format&fit=crop&q=80',
                backdropUrl: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=1280&auto=format&fit=crop&q=80',
                rating: 8.5,
                releaseYear: new Date().getFullYear(),
                runtimeMins: 110,
                quality: '4K UHD',
                genres: ['Cinema', 'Party'],
                matchScore: 99,
                mediaType: 'movie',
              });
              return;
            }
          }
          setActiveWatchPartyMovie(allMovies[0] || FALLBACK_THEATRICAL_MOVIES[0]);
        })
        .catch(() => {
          setActiveWatchPartyMovie(allMovies[0] || FALLBACK_THEATRICAL_MOVIES[0]);
        });
    }
  }, [initialRoute.partyRoomCode]);

  // SPA Browser History and Navigation Link Interceptor
  useEffect(() => {
    const handlePopState = () => {
      const next = getInitialRouteState();
      setActiveTab(next.tab);
      if (next.tab === 'genre') {
        setActiveGenre({ mediaType: next.genreType, slug: next.genreSlug });
      } else if (next.tab === 'collections') {
        setActiveCollectionId(next.collectionId);
      } else if (next.tab === 'people') {
        setActivePersonId(next.personId);
      } else if (next.tab === 'playlists') {
        setActivePlaylistId(next.playlistId);
      } else if (next.tab === 'search-page') {
        setFullSearchQuery(next.searchQuery);
      } else if (next.tab === 'browse') {
        setSelectedExploreCategory(next.exploreCategory);
        setSelectedExploreGenre(next.exploreGenre);
        setSelectedExploreOrigin(next.exploreOrigin);
      } else if (next.tab === 'anime') {
        setAnimeOriginFilter(next.animeOrigin);
      } else if (next.tab === 'movies') {
        setMoviesRegionFilter(next.moviesRegion);
      }
      const p = window.location.pathname;
      const partyMatch = p.match(/^\/(?:watch-)?party(?:\/([A-Za-z0-9_-]+))?/i);
      if (partyMatch && partyMatch[1]) {
        const code = partyMatch[1].toUpperCase();
        setActivePartyRoomCode(code);
        setIsPartyHost(false);
        fetch(`/api/parties/${encodeURIComponent(code)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data?.party) {
              if (data.party.mediaItem && typeof data.party.mediaItem === 'object') {
                setActiveWatchPartyMovie(data.party.mediaItem as FeaturedMovie);
                return;
              }
              const hit = allMovies.find((m) => m.id === data.party.mediaId || m.title === data.party.movieTitle);
              if (hit) {
                setActiveWatchPartyMovie(hit);
                return;
              }
              if (data.party.movieTitle) {
                setActiveWatchPartyMovie({
                  id: data.party.mediaId || `m_${Date.now()}`,
                  title: data.party.movieTitle,
                  overview: `Live Watch Party for ${data.party.movieTitle}. Synchronized cinema room ${code}.`,
                  posterUrl: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=600&auto=format&fit=crop&q=80',
                  backdropUrl: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=1280&auto=format&fit=crop&q=80',
                  rating: 8.5,
                  releaseYear: new Date().getFullYear(),
                  runtimeMins: 110,
                  quality: '4K UHD',
                  genres: ['Cinema', 'Party'],
                  matchScore: 99,
                  mediaType: 'movie',
                });
                return;
              }
            }
            setActiveWatchPartyMovie(allMovies[0] || FALLBACK_THEATRICAL_MOVIES[0]);
          })
          .catch(() => {
            setActiveWatchPartyMovie(allMovies[0] || FALLBACK_THEATRICAL_MOVIES[0]);
          });
      } else if (!partyMatch && activeWatchPartyMovie) {
        setActiveWatchPartyMovie(null);
      }
    };

    const handleAnchorClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const target = (e.target as HTMLElement)?.closest('a');
      if (!target) return;
      const href = target.getAttribute('href');
      if (
        !href ||
        href.startsWith('http://') ||
        href.startsWith('https://') ||
        href.startsWith('//') ||
        href.startsWith('mailto:') ||
        href.startsWith('tel:') ||
        target.getAttribute('target') === '_blank' ||
        target.getAttribute('download')
      ) {
        return;
      }
      if (href.startsWith('/')) {
        e.preventDefault();
        window.history.pushState({}, '', href);
        handlePopState();
      }
    };

    window.addEventListener('popstate', handlePopState);
    document.addEventListener('click', handleAnchorClick);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      document.removeEventListener('click', handleAnchorClick);
    };
  }, [allMovies, activeWatchPartyMovie]);

  const handleToggleWatchlist = async (movie: FeaturedMovie) => {
    const idSet = new Set(watchlistIds);
    const inList = matchesWatchlistKey(movie, idSet);
    const candidateKeys = new Set(
      [
        movie.id,
        movie.externalIds?.tmdb,
        movie.externalIds?.tmdb ? `tmdb_${movie.externalIds.tmdb}` : undefined,
        movie.externalIds?.imdb,
        movie.externalIds?.anilist ? `anilist_${movie.externalIds.anilist}` : undefined,
      ].filter((x): x is string => Boolean(x))
    );
    setWatchlistIds((prev) => {
      const next = inList ? prev.filter((id) => !candidateKeys.has(id)) : [...prev, movie.id];
      return Array.from(new Set(next));
    });
    if (!inList) {
      setWatchlistSnapshots((prev) => ({ ...prev, [movie.id]: movie }));
    }

    if (localStore) {
      try {
        await localStore.interactions.saveInteraction({
          user_id: activeUserId,
          catalog_item_id: movie.id,
          rating: null,
          liked: false,
          in_watchlist: !inList,
          watch_count: 0,
          created_at: new Date().toISOString(),
          deleted_at: null,
        });
      } catch {
        // Non-fatal fallback
      }
    }

    addToast(
      inList ? 'Removed from Watchlist' : 'Added to Watchlist',
      movie.title,
      inList ? 'info' : 'success'
    );
  };

  // Hydrate direct /movie/:id-slug, /tv/:id-slug, /anime/:id-slug AND /watch/:type/:id/:s?/:e? on load/reload
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const p = window.location.pathname;

    if (initialRoute.watchRoute) {
      const wr = initialRoute.watchRoute;
      let cachedMovie: FeaturedMovie | null = null;
      try {
        const stored = sessionStorage.getItem(`velcine_watch_${wr.id}`);
        if (stored) cachedMovie = JSON.parse(stored) as FeaturedMovie;
      } catch {
        // Ignore storage error
      }
      if (!cachedMovie) {
        cachedMovie =
          FALLBACK_THEATRICAL_MOVIES.find(
            (m) => m.id === wr.id || m.externalIds?.tmdb === wr.id.replace(/^tmdb_/i, '')
          ) || null;
      }
      if (cachedMovie) {
        setPlayingSession({
          movie: cachedMovie,
          streamUrl: cachedMovie.streamUrl,
          season: wr.season,
          episode: wr.episode,
        });
      }

      CatalogClient.fetchItemById(wr.id, wr.mediaType)
        .then((item) => item || CatalogClient.fetchDetails(wr.mediaType, wr.id))
        .then((resolved) => {
          if (resolved) {
            setPlayingSession((prev) => ({
              movie: resolved,
              streamUrl: prev?.streamUrl || resolved.streamUrl,
              season: prev?.season || wr.season,
              episode: prev?.episode || wr.episode,
              episodes: prev?.episodes,
            }));
          }
        })
        .catch(() => { });
      return;
    }

    const m = p.match(/^\/(movie|tv|anime)\/([^/]+)/i);
    if (!m) return;
    const kind = m[1].toLowerCase() as 'movie' | 'tv' | 'anime';
    const segment = decodeURIComponent(m[2]);
    const idOnly = segment.startsWith('anilist_')
      ? segment.split('-')[0]
      : /^\d+/.test(segment)
        ? `tmdb_${segment.match(/^\d+/)?.[0]}`
        : segment.startsWith('tt')
          ? segment.split('-')[0]
          : segment;
    CatalogClient.fetchItemById(idOnly, kind)
      .then((item) => item || CatalogClient.fetchDetails(kind, idOnly))
      .then((item) => {
        if (item) setActiveDetailMovie(item);
      })
      .catch(() => { });
  }, [initialRoute]);

  const handleOpenDetail = (movie: FeaturedMovie) => {
    setActiveDetailMovie(movie);
    updateRoutePath(toDetailSlugPath(movie));
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenGenre = (mediaType: 'movie' | 'tv' | 'anime', slugOrLabel: string) => {
    const slug = /^\d+-/.test(slugOrLabel) ? slugOrLabel : resolveGenreSlug(mediaType, slugOrLabel);
    setActiveDetailMovie(null);
    setActiveGenre({ mediaType, slug });
    setActiveTab('genre');
    updateRoutePath(`/genre/${mediaType}/${slug}`);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPerson = (personId: number | string) => {
    setActiveDetailMovie(null);
    setActivePersonId(String(personId));
    setActiveTab('people');
    updateRoutePath(`/person/${personId}`);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenCollection = (collectionId: number | string) => {
    setActiveDetailMovie(null);
    setActiveCollectionId(String(collectionId));
    setActiveTab('collections');
    updateRoutePath(`/collection/${collectionId}`);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPlaylist = (playlistId: string) => {
    setActiveDetailMovie(null);
    setActivePlaylistId(playlistId);
    setActiveTab('playlists');
    updateRoutePath(`/playlist/${encodeURIComponent(playlistId)}`);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickCompare = (movie: FeaturedMovie) => {
    setActiveDetailMovie(null);
    setIsSyncOpen(false);
    setCompareItems((prev) => {
      const filtered = prev.filter((p) => p.id !== movie.id);
      return [movie, ...filtered].slice(0, 3);
    });
    setActiveTab('compare');
    updateRoutePath('/compare');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAutoCompare = (pickA: FeaturedMovie, pickB: FeaturedMovie | null) => {
    setActiveDetailMovie(null);
    setIsSyncOpen(false);
    setCompareItems(pickB ? [pickA, pickB] : [pickA]);
    setActiveTab('compare');
    updateRoutePath('/compare');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenMovieMap = (movie: FeaturedMovie) => {
    setActiveDetailMovie(null);
    setIsSyncOpen(false);
    setMovieMapFocusMovie(movie);
    setActiveTab('movie-map');
    updateRoutePath('/movie-map');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenBlend = (movie: FeaturedMovie) => {
    setActiveDetailMovie(null);
    setIsSyncOpen(false);
    setBlendInitialPick(movie);
    setBlendSecondPick(null);
    setBlendAutoRun(false);
    setActiveTab('blend');
    updateRoutePath('/blend');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAutoBlend = (pickA: FeaturedMovie, pickB: FeaturedMovie | null) => {
    setActiveDetailMovie(null);
    setIsSyncOpen(false);
    setBlendInitialPick(pickA);
    setBlendSecondPick(pickB);
    setBlendAutoRun(Boolean(pickB));
    setActiveTab('blend');
    updateRoutePath('/blend');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const trackAnalytics = useCallback(
    (eventType: 'page_view' | 'play_start' | 'search', payload: { path: string; mediaItemId?: string; mediaTitle?: string; metaJson?: Record<string, unknown> }) => {
      if (typeof window === 'undefined') return;
      if (isStandaloneMode() && !getServerOrigin()) return;
      try {
        let sid = sessionStorage.getItem('velcine_session_id');
        if (!sid) {
          sid = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
          sessionStorage.setItem('velcine_session_id', sid);
        }
        void fetch(getApiBaseUrl('/api/analytics/track'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...AuthClient.getAuthHeaders() },
          credentials: 'include',
          body: JSON.stringify({ eventType, sessionId: sid, ...payload }),
        }).catch(() => null);
      } catch {
        // Non-fatal
      }
    },
    []
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    trackAnalytics('page_view', { path: window.location.pathname || '/' });
  }, [activeTab, playingSession, trackAnalytics]);

  const handleOpenSearchPage = (q: string) => {
    setActiveDetailMovie(null);
    setFullSearchQuery(q);
    setActiveTab('search-page');
    updateRoutePath(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
    if (q.trim()) {
      trackAnalytics('search', { path: '/search', metaJson: { query: q.trim() } });
    }
  };

  const handleTabChange = (tab: NavTabId) => {
    setIsSearchOpen(false);
    if (tab === 'sync') {
      setIsSyncOpen(true);
      return;
    }
    if (tab === 'admin') {
      setActiveDetailMovie(null);
      if (currentUser?.role === 'admin') {
        setActiveTab('admin');
        updateRoutePath('/admin');
      } else {
        setActiveTab('admin-login');
        updateRoutePath('/admin/login');
      }
      return;
    }
    if (tab === 'admin-login') {
      setActiveDetailMovie(null);
      setActiveTab('admin-login');
      updateRoutePath('/admin/login');
      return;
    }
    setActiveDetailMovie(null);
    if (tab === 'collections') setActiveCollectionId(null);
    if (tab === 'people') setActivePersonId(null);
    if (tab === 'playlists') setActivePlaylistId(null);
    setActiveTab(tab);
    if (tab === 'movies') {
      setSelectedExploreCategory('movies');
      setMoviesRegionFilter('all');
    } else if (tab === 'tv') setSelectedExploreCategory('series');
    else if (tab === 'anime') {
      setSelectedExploreCategory('anime');
      setAnimeOriginFilter('all');
    } else if (tab === 'donghua') {
      setSelectedExploreCategory('donghua');
      setAnimeOriginFilter('CN');
    } else if (tab === 'browse') {
      setSelectedExploreCategory('all');
      setSelectedExploreOrigin('all');
    }
    setSelectedExploreGenre('All');
    updateRoutePath(
      tab === 'home'
        ? '/'
        : tab === 'search-page'
          ? '/search'
          : tab === 'browse'
            ? '/explore'
            : `/${tab}`
    );
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToAnime = (opts: { origin?: 'all' | 'JP' | 'CN'; sort?: 'latest' | 'popular' } = {}) => {
    setActiveDetailMovie(null);
    const nextOrigin = opts.origin || 'all';
    setAnimeOriginFilter(nextOrigin);
    setActiveTab('anime');
    const qs = new URLSearchParams();
    if (nextOrigin !== 'all') qs.set('origin', nextOrigin);
    if (opts.sort) qs.set('sort', opts.sort);
    const q = qs.toString();
    updateRoutePath(q ? `/anime?${q}` : '/anime');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToMovies = (region: 'all' | 'pan-india' | 'bollywood' | 'south-indian' | 'hollywood' = 'all') => {
    setActiveDetailMovie(null);
    setMoviesRegionFilter(region);
    setActiveTab('movies');
    updateRoutePath(region === 'all' ? '/movies' : `/movies?region=${encodeURIComponent(region)}`);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToTvLatest = () => {
    setActiveDetailMovie(null);
    setActiveTab('tv');
    updateRoutePath('/tv?sort=latest');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToExplore = (category: string, genre = 'All', origin: 'all' | 'JP' | 'CN' = 'all') => {
    setActiveDetailMovie(null);
    setSelectedExploreCategory(category);
    setSelectedExploreGenre(genre);
    setSelectedExploreOrigin(origin);
    setActiveTab('browse');
    const qs = new URLSearchParams();
    if (category && category !== 'all') qs.set('category', category);
    if (genre && genre !== 'All') qs.set('genre', genre);
    if (origin && origin !== 'all') qs.set('origin', origin);
    const queryStr = qs.toString();
    updateRoutePath(queryStr ? `/explore?${queryStr}` : '/explore');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePlayMovie = (
    movie: FeaturedMovie,
    sourceUrl?: string,
    season = 1,
    episode = 1,
    episodes?: EpisodeItem[],
    options?: PlaybackLaunchOptions
  ) => {
    if (options?.preferredAudio || options?.preferredQuality) {
      savePlaybackPrefs({
        audio: options.preferredAudio,
        quality: options.preferredQuality,
      });
    }
    const routeSegment = movie.mediaType === 'anime' ? 'anime' : movie.mediaType === 'tv' || movie.mediaType === 'series' ? 'tv' : 'movie';
    try {
      sessionStorage.setItem(`velcine_watch_${movie.id}`, JSON.stringify(movie));
      if (movie.externalIds?.tmdb) {
        sessionStorage.setItem(`velcine_watch_tmdb_${movie.externalIds.tmdb}`, JSON.stringify(movie));
      }
    } catch {
      // Non-fatal
    }
    updateRoutePath(
      routeSegment === 'movie'
        ? `/watch/movie/${encodeURIComponent(movie.id)}`
        : `/watch/${routeSegment}/${encodeURIComponent(movie.id)}/${season}/${episode}`
    );
    trackAnalytics('play_start', {
      path: `/watch/${routeSegment}/${movie.id}`,
      mediaItemId: movie.id,
      mediaTitle: movie.title,
    });
    setPlayingSession({
      movie,
      streamUrl: sourceUrl || movie.streamUrl,
      season,
      episode,
      episodes,
      preferredAudio: options?.preferredAudio,
      preferredQuality: options?.preferredQuality,
      preferredDubId: options?.preferredDubId,
    });
  };

  const handleHostWatchParty = async (movie?: FeaturedMovie, isPrivate = false) => {
    const targetMovie = movie || allMovies[0] || FALLBACK_THEATRICAL_MOVIES[0];
    const code = `VP-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    await fetch('/api/parties', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roomCode: code,
        hostName: currentUser?.username || 'VelCine Member',
        movieTitle: targetMovie.title,
        mediaId: targetMovie.id,
        mediaItem: targetMovie,
        isPrivate,
        viewers: 1,
      }),
    }).catch(() => null);
    setActivePartyRoomCode(code);
    setIsPartyHost(true);
    setActiveWatchPartyMovie(targetMovie);
    updateRoutePath(`/party/${code}`);
    addToast('Watch Party Hosted', `Room Code: ${code}`, 'success');
  };

  const handleSurpriseMe = () => {
    const pool = allMovies.filter((m) => m.id !== playingSession?.movie.id);
    const chosen = pool[Math.floor(Math.random() * pool.length)] || FALLBACK_THEATRICAL_MOVIES[0];
    addToast('Surprise Pick Ready', `Launching "${chosen.title}"`, 'info');
    handlePlayMovie(chosen);
  };

  return (
    <ThemeProvider>
      <BrandProvider
        logoPreset={siteSettings.brandLogoPreset || 'vanguard-blade'}
        customLogoUrl={siteSettings.brandCustomLogoUrl || ''}
      >
        <AmbientColorProvider>
          <TvSpatialNavProvider
            enabled={isTvDevice}
            onShowToast={(t, d) => addToast(t, d, 'info')}
            onExitPlayerOrRoute={() => {
              if (playingSession) {
                setPlayingSession(null);
                updateRoutePath(activeDetailMovie ? `/movie/${encodeURIComponent(activeDetailMovie.id)}` : '/');
                return true;
              }
              if (activeWatchPartyMovie) {
                setActiveWatchPartyMovie(null);
                updateRoutePath('/party');
                return true;
              }
              if (activeDetailMovie) {
                setActiveDetailMovie(null);
                updateRoutePath(activeTab === 'home' ? '/' : `/${activeTab}`);
                return true;
              }
              return false;
            }}
          >
          <div className="relative min-h-screen bg-[var(--bg-canvas,#08090C)] text-[var(--text-primary,#F4F1EA)] flex flex-col justify-between selection:bg-[#E11D48] selection:text-white">
            {/* Netflix-style Animated VC Splash Intro on native cold launch or ?splash=1 */}
            <VelCineSplashIntro />

            {/* Subtle Film-Grain Dark Projection Overlay */}
            <div className="film-grain-overlay pointer-events-none fixed inset-0 z-[1] opacity-[0.025]" aria-hidden="true" />

            {/* Left Collapsible Android TV Sidebar Rail (strictly visible on Android TV / ?tv=1) */}
            {isTvDevice && !playingSession && (
              <TvSidebarRail
                activeTab={activeTab}
                onTabChange={handleTabChange}
                onOpenSearch={() => setIsSearchOpen(true)}
                onOpenSettings={() => setIsTvSettingsOpen(true)}
              />
            )}

            {/* 1. Single-Line Full-Width SmartNavbar (hidden when fullscreen player active) */}
            {!playingSession && (
              <TubelightNavbar
                activeTab={activeTab}
                onTabChange={handleTabChange}
                onOpenPairing={() => setIsPairingOpen(true)}
                onOpenSearch={() => setIsSearchOpen(true)}
                onOpenVault={() => setIsVaultOpen(true)}
                onOpenTasteTuner={() => setIsTasteTunerOpen(true)}
                onOpenShortcuts={() => setIsShortcutsOpen(true)}
                currentUser={currentUser}
                onLogout={handleLogout}
                syncPetEnabled={isSyncPetEnabled}
                onToggleSyncPet={() => {
                  setIsSyncPetEnabled((prev) => {
                    const next = !prev;
                    saveSyncPetEnabled(next);
                    return next;
                  });
                }}
                activeCodexPetId={activeCodexPetId}
                onSelectCodexPet={(petId) => {
                  setActiveCodexPetId(petId);
                  saveActiveCodexPetId(petId);
                }}
                codexPetSizePx={codexPetSizePx}
                onChangeCodexPetSize={(px) => {
                  const clamped = saveCodexPetSize(px);
                  setCodexPetSizePx(clamped);
                }}
              />
            )}

            {/* Live Site Announcement Banner (targeted to All / Web / Android) */}
            {siteSettings.announcementEnabled &&
              siteSettings.announcementText &&
              !announcementDismissed &&
              !playingSession &&
              (!siteSettings.announcementTarget ||
                siteSettings.announcementTarget === 'all' ||
                (siteSettings.announcementTarget === 'web' && !isNativeApp()) ||
                (siteSettings.announcementTarget === 'android' && isNativeApp())) && (
              <div
                data-testid="site-announcement-banner"
                className="relative z-40 mt-20 mx-auto max-w-5xl px-4 w-full"
              >
                <div className="px-4 py-2 rounded-2xl bg-[#E11D48]/20 border border-[#E11D48]/40 text-xs text-[#F4F1EA] flex items-center justify-between gap-3 backdrop-blur-md">
                  <span className="font-medium">{siteSettings.announcementText}</span>
                  <button
                    type="button"
                    onClick={() => setAnnouncementDismissed(true)}
                    className="text-[11px] font-mono text-[#F59E0B] hover:underline shrink-0 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* What's New Modal Broadcast */}
            {siteSettings.whatsNewEnabled &&
              siteSettings.whatsNewTitle &&
              whatsNewDismissedVersion !== (siteSettings.whatsNewVersion || '0.1.1') &&
              !['admin', 'admin-login'].includes(activeTab) &&
              (!siteSettings.whatsNewTarget ||
                siteSettings.whatsNewTarget === 'all' ||
                (siteSettings.whatsNewTarget === 'web' && !isNativeApp()) ||
                (siteSettings.whatsNewTarget === 'android' && isNativeApp())) && (
              <div
                data-testid="whats-new-modal"
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
              >
                <div className="w-full max-w-md rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-6 space-y-4 shadow-2xl">
                  <div className="space-y-1">
                    <span className="px-2 py-0.5 rounded-full bg-[#F59E0B]/15 text-[#F59E0B] text-[10px] font-mono font-bold">
                      What&apos;s New • v{siteSettings.whatsNewVersion || '0.1.1'}
                    </span>
                    <h2 className="font-editorial text-xl font-bold text-[var(--text-primary)]">
                      {siteSettings.whatsNewTitle}
                    </h2>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed whitespace-pre-line">
                    {siteSettings.whatsNewBody}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const ver = siteSettings.whatsNewVersion || '0.1.1';
                      setWhatsNewDismissedVersion(ver);
                      if (typeof window !== 'undefined') {
                        window.localStorage.setItem('velcine_whats_new_dismissed_v1', ver);
                      }
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Got it
                  </button>
                </div>
              </div>
            )}

            {siteSettings.maintenanceMode &&
              currentUser?.role !== 'admin' &&
              !(typeof window !== 'undefined' && window.location.pathname.toLowerCase().startsWith('/admin')) &&
              !['admin', 'admin-login', 'login', 'signup'].includes(activeTab) && (
              <div data-testid="maintenance-notice-banner" className="relative z-40 mt-20 mx-auto max-w-5xl px-4 w-full">
                <div className="px-4 py-3 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-xs text-amber-200 font-mono text-center">
                  {siteSettings.maintenanceMessage ||
                    'Scheduled maintenance is currently in progress. Some streams may reload briefly.'}
                </div>
              </div>
            )}

                  {/* 2. Main Cinema Stage — Full Detail Page OR Discovery Hubs */}
                  {activeDetailMovie ? (
                    <MediaDetailPage
                      movie={activeDetailMovie}
                      similarMovies={allMovies.filter((m) => m.id !== activeDetailMovie.id)}
                      inWatchlist={watchlistIds.includes(activeDetailMovie.id)}
                      localStore={localStore}
                      onBack={() => {
                        setActiveDetailMovie(null);
                        updateRoutePath(activeTab === 'home' ? '/' : `/${activeTab}`);
                      }}
                      onPlayMovie={handlePlayMovie}
                      onStartWatchParty={handleHostWatchParty}
                      onToggleWatchlist={handleToggleWatchlist}
                      onSelectSimilar={(sim) => handleOpenDetail(sim)}
                      onOpenPerson={handleOpenPerson}
                      onOpenCollection={handleOpenCollection}
                      onSelectGenre={handleOpenGenre}
                      onQuickCompare={handleQuickCompare}
                      onAutoCompare={handleAutoCompare}
                      onAutoBlend={handleAutoBlend}
                      onOpenMovieMap={handleOpenMovieMap}
                    />
                  ) : (
                    <main className="w-full flex flex-col flex-1 pb-24 pt-24 sm:pt-28">
                      {activeTab === 'home' && (
                        <div className="flex flex-col w-full animate-fade-in -mt-24 sm:-mt-28">
                          <SectionHeroRotator
                            movies={heroMovies}
                            sectionLabel="Trending This Week"
                            onPlay={handlePlayMovie}
                            onStartWatchParty={handleHostWatchParty}
                            onAddToWatchlist={handleToggleWatchlist}
                            onOpenDetail={handleOpenDetail}
                            watchlistIds={watchlistIds}
                          />

                          <div className="flex flex-col gap-2 -mt-10 relative z-20">
                            {/* Dedicated Home Browse-by-Genre Chip Bar */}
                            <section className="w-full px-6 sm:px-12 lg:px-20 pt-2 pb-1">
                              <div className="flex items-center gap-2 overflow-x-auto scrollbar-none no-scrollbar py-1">
                                <span className="text-[10px] font-mono uppercase tracking-wider text-[#8E95A5] shrink-0 mr-1">
                                  Browse:
                                </span>
                                {[
                                  { label: 'Action', slug: '28-action' },
                                  { label: 'Sci-Fi', slug: '878-science-fiction' },
                                  { label: 'Thriller', slug: '53-thriller' },
                                  { label: 'Comedy', slug: '35-comedy' },
                                  { label: 'Horror', slug: '27-horror' },
                                  { label: 'Romance', slug: '10749-romance' },
                                  { label: 'Drama', slug: '18-drama' },
                                ].map((chip) => (
                                  <button
                                    key={chip.label}
                                    type="button"
                                    onClick={() => handleOpenGenre('movie', chip.slug)}
                                    className="shrink-0 px-3 py-1.5 rounded-full bg-white/5 hover:bg-[#E11D48] border border-white/10 hover:border-[#E11D48] text-xs font-medium text-[#F4F1EA] transition-all cursor-pointer"
                                  >
                                    {chip.label}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => handleTabChange('trending')}
                                  className="shrink-0 px-3 py-1.5 rounded-full bg-white/5 hover:bg-[#E11D48] border border-white/10 text-xs font-medium text-[#F4F1EA] cursor-pointer"
                                >
                                  Trending #20
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleTabChange('movie-map')}
                                  className="shrink-0 px-3 py-1.5 rounded-full bg-white/5 hover:bg-[#F59E0B] hover:text-[#08090C] border border-white/10 text-xs font-medium text-[#F4F1EA] cursor-pointer transition-colors"
                                >
                                  Movie Map
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleTabChange('blend')}
                                  className="shrink-0 px-3 py-1.5 rounded-full bg-white/5 hover:bg-[#E11D48] border border-white/10 text-xs font-medium text-[#F4F1EA] cursor-pointer transition-colors"
                                >
                                  Blend
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleTabChange('compare')}
                                  className="shrink-0 px-3 py-1.5 rounded-full bg-white/5 hover:bg-[#E11D48] border border-white/10 text-xs font-medium text-[#F4F1EA] cursor-pointer"
                                >
                                  Compare
                                </button>
                              </div>
                            </section>

                            <MLMovieRail
                              title="Latest Releases"
                              subtitle="Recently released & verified playable movies and series"
                              movies={deduplicateDisplayItems(
                                catalogRails ? catalogRails.latestReleases : FALLBACK_THEATRICAL_MOVIES.slice(0, 2)
                              )}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => navigateToExplore('latest')}
                            />

                            <MLMovieRail
                              title="Highlights & Most-Watched"
                              subtitle="Live heat-ranked releases driven by velocity, community traffic, and trending rank"
                              movies={deduplicateDisplayItems(catalogRails?.highlights || [])}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => handleTabChange('trending')}
                            />

                            <MLMovieRail
                              title="Airing This Week"
                              subtitle="Active weekly episodic series, anime, and broadcast drops"
                              movies={deduplicateDisplayItems(catalogRails?.airingThisWeek || [])}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => handleTabChange('tv')}
                            />

                            <MLMovieRail
                              title="Best of This Year"
                              subtitle="Highest-rated releases from the current cinema year"
                              movies={deduplicateDisplayItems(catalogRails?.thisYear || [])}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => handleTabChange('movies')}
                            />

                            <MLMovieRail
                              title="Trending Now"
                              subtitle="Popular movies making waves worldwide"
                              movies={deduplicateDisplayItems(
                                catalogRails ? catalogRails.trending : FALLBACK_THEATRICAL_MOVIES.slice(2, 4)
                              )}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => handleTabChange('trending')}
                            />

                            <MLMovieRail
                              title="Global Top 10"
                              subtitle="Top-ranked releases across VelCine"
                              movies={deduplicateDisplayItems(
                                catalogRails ? catalogRails.top10 : FALLBACK_THEATRICAL_MOVIES.slice(4, 6)
                              )}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              showRankNumbers={true}
                              onSeeAll={() => handleTabChange('trending')}
                            />

                            <MLMovieRail
                              title="Latest Anime"
                              subtitle="Newly airing & popular Japanese anime with episodes and subtitles"
                              movies={deduplicateDisplayItems(catalogRails?.anime || [])}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => navigateToAnime({ origin: 'JP', sort: 'latest' })}
                            />

                            <MLMovieRail
                              title="Latest Donghua"
                              subtitle="Chinese animation series — freshly updated with captions & stills"
                              movies={deduplicateDisplayItems(catalogRails?.donghua || donghuaLatest.slice(0, 12))}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => handleTabChange('donghua')}
                            />

                            <MLMovieRail
                              title="Action Movies"
                              subtitle="High-octane theatrical action & adventure"
                              movies={deduplicateDisplayItems(catalogRails?.genres.action || [])}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => handleOpenGenre('movie', '28-action')}
                            />

                            <MLMovieRail
                              title="Comedy Movies"
                              subtitle="Critically acclaimed comedies and crowd-pleasers"
                              movies={deduplicateDisplayItems(catalogRails?.genres.comedy || [])}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => handleOpenGenre('movie', '35-comedy')}
                            />

                            <MLMovieRail
                              title="Sci-Fi & Cyberpunk"
                              subtitle="Speculative science-fiction picks"
                              movies={deduplicateDisplayItems(catalogRails?.genres.scifi || [])}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => handleOpenGenre('movie', '878-science-fiction')}
                            />

                            <MLMovieRail
                              title="Thriller & Crime"
                              subtitle="Tense mystery thrillers and crime sagas"
                              movies={deduplicateDisplayItems(catalogRails?.genres.thriller || [])}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => handleOpenGenre('movie', '53-thriller')}
                            />

                            <MLMovieRail
                              title="Horror"
                              subtitle="Supernatural & psychological horror features"
                              movies={deduplicateDisplayItems(catalogRails?.genres.horror || [])}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => handleOpenGenre('movie', '27-horror')}
                            />

                            <MLMovieRail
                              title="Romance & Drama"
                              subtitle="Acclaimed dramas and modern romance features"
                              movies={deduplicateDisplayItems(
                                catalogRails?.genres.romanceDrama || catalogRails?.genres.drama || []
                              )}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => handleOpenGenre('movie', '10749-romance')}
                            />

                            <MLMovieRail
                              title="Bollywood & Pan-India Cinema"
                              subtitle="Hindi, Telugu, Tamil, Malayalam & Kannada hits"
                              movies={deduplicateDisplayItems(catalogRails?.panIndia || [])}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => navigateToMovies('pan-india')}
                            />

                            <MLMovieRail
                              title="Top Hybrid Matches For You"
                              subtitle="Curated from your watch history and personal taste profile"
                              movies={deduplicateDisplayItems(catalogRails?.hybridMatches || [])}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              showMlBadge={true}
                              badgeText="FOR YOU"
                              onSeeAll={() => navigateToExplore('movies')}
                            />

                            <MLMovieRail
                              title="Acclaimed Classics & All-Time Greats"
                              subtitle="Top-rated masterpieces from classic eras to modern cinema"
                              movies={deduplicateDisplayItems(catalogRails?.classics || [])}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => navigateToExplore('classics')}
                            />

                            <MLMovieRail
                              title="Latest TV Series"
                              subtitle="Top-rated airing series and K-Dramas"
                              movies={deduplicateDisplayItems(catalogRails?.kdrama || [])}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => navigateToTvLatest()}
                            />

                            <MLMovieRail
                              title="Upcoming & Coming Soon"
                              subtitle="Unlisted & upcoming theatrical drops"
                              movies={deduplicateDisplayItems(catalogRails?.upcoming || [])}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                            />
                          </div>
                        </div>
                      )}

                      {activeTab === 'movies' && (
                        <div className="flex flex-col w-full animate-fade-in -mt-24 sm:-mt-28">
                          <SectionHeroRotator
                            movies={
                              moviesRegionFilter === 'pan-india' || moviesRegionFilter === 'bollywood' || moviesRegionFilter === 'south-indian'
                                ? [...(moviesHub?.bollywood || []), ...(moviesHub?.southIndian || [])].slice(0, 5)
                                : moviesHub?.heroSpotlight && moviesHub.heroSpotlight.length > 0
                                  ? moviesHub.heroSpotlight
                                  : heroMovies.filter((m) => m.mediaType === 'movie')
                            }
                            sectionLabel={moviesRegionFilter === 'pan-india' ? 'Bollywood & Pan-India Movies' : 'Movies Showcase'}
                            onPlay={handlePlayMovie}
                            onStartWatchParty={handleHostWatchParty}
                            onAddToWatchlist={handleToggleWatchlist}
                            onOpenDetail={handleOpenDetail}
                            watchlistIds={watchlistIds}
                          />
                          <div className="flex flex-col gap-2 -mt-10 relative z-20">
                            <section className="w-full px-6 sm:px-12 lg:px-20 pt-2 pb-1 space-y-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                {(
                                  [
                                    { id: 'all', label: 'All Movies' },
                                    { id: 'pan-india', label: 'Bollywood & Pan-India' },
                                    { id: 'bollywood', label: 'Bollywood' },
                                    { id: 'south-indian', label: 'South Indian' },
                                    { id: 'hollywood', label: 'Hollywood' },
                                  ] as const
                                ).map((reg) => (
                                  <button
                                    key={reg.id}
                                    type="button"
                                    onClick={() => navigateToMovies(reg.id)}
                                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${moviesRegionFilter === reg.id
                                      ? 'bg-[#E11D48] text-white border-[#E11D48]'
                                      : 'bg-white/5 text-[#8E95A5] border-white/10 hover:text-[#F4F1EA]'
                                      }`}
                                  >
                                    {reg.label}
                                  </button>
                                ))}
                              </div>

                              {/* Interactive Genre Filter Bar */}
                              <div className="flex items-center gap-1.5 flex-wrap pt-0.5" data-testid="movie-genre-filter-bar">
                                {[
                                  { label: 'Action', slug: '28-action' },
                                  { label: 'Sci-Fi', slug: '878-sci-fi' },
                                  { label: 'Thriller', slug: '53-thriller' },
                                  { label: 'Comedy', slug: '35-comedy' },
                                  { label: 'Drama', slug: '18-drama' },
                                  { label: 'Horror', slug: '27-horror' },
                                  { label: 'Romance', slug: '10749-romance' },
                                  { label: 'Fantasy', slug: '14-fantasy' },
                                  { label: 'Adventure', slug: '12-adventure' },
                                  { label: 'Mystery', slug: '9648-mystery' },
                                ].map((g) => (
                                  <button
                                    key={g.slug}
                                    type="button"
                                    onClick={() => handleOpenGenre('movie', g.slug)}
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-mono bg-white/5 hover:bg-white/10 text-[#8E95A5] hover:text-[#F4F1EA] border border-white/5 transition-all cursor-pointer"
                                  >
                                    {g.label}
                                  </button>
                                ))}
                              </div>
                            </section>
                            {(moviesRegionFilter === 'all' && !moviesHub) && (
                              <VelCineLoader mode="page" className="min-h-[340px]" />
                            )}
                            {moviesRegionFilter === 'all' && (
                              <>
                                <MLMovieRail
                                  title="Popular Movies"
                                  movies={moviesHub?.popular && moviesHub.popular.length > 0 ? moviesHub.popular : (allMovies.filter((m) => m.mediaType === 'movie').length > 0 ? allMovies.filter((m) => m.mediaType === 'movie') : FALLBACK_THEATRICAL_MOVIES)}
                                  onSelectMovie={handleOpenDetail}
                                  onSeeAll={() => navigateToExplore('movies')}
                                />
                                <MLMovieRail
                                  title="Now Playing & Latest Releases"
                                  movies={moviesHub?.nowPlaying && moviesHub.nowPlaying.length > 0 ? moviesHub.nowPlaying : FALLBACK_THEATRICAL_MOVIES}
                                  onSelectMovie={handleOpenDetail}
                                  onSeeAll={() => navigateToExplore('latest')}
                                />
                                <MLMovieRail
                                  title="Upcoming & Coming Soon"
                                  movies={(moviesHub as any)?.upcoming && (moviesHub as any).upcoming.length > 0 ? (moviesHub as any).upcoming : (catalogRails?.upcoming || FALLBACK_THEATRICAL_MOVIES)}
                                  onSelectMovie={handleOpenDetail}
                                  onSeeAll={() => navigateToExplore('upcoming')}
                                />
                                <MLMovieRail
                                  title="Top Rated Movies"
                                  movies={moviesHub?.topRated && moviesHub.topRated.length > 0 ? moviesHub.topRated : (allMovies.filter((m) => m.mediaType === 'movie').length > 0 ? allMovies.filter((m) => m.mediaType === 'movie').slice(4) : FALLBACK_THEATRICAL_MOVIES)}
                                  onSelectMovie={handleOpenDetail}
                                  showRankNumbers={true}
                                  onSeeAll={() => navigateToExplore('movies')}
                                />
                                {(moviesHub?.allGenres || []).map((gRail) => (
                                  <MLMovieRail
                                    key={gRail.slug}
                                    title={gRail.label}
                                    movies={gRail.items}
                                    onSelectMovie={handleOpenDetail}
                                    onQuickCompare={handleQuickCompare}
                                    onSeeAll={() => handleOpenGenre('movie', gRail.slug)}
                                  />
                                ))}
                              </>
                            )}
                            {(moviesRegionFilter === 'all' || moviesRegionFilter === 'pan-india' || moviesRegionFilter === 'bollywood') && (
                              <MLMovieRail
                                title="Bollywood Movies"
                                movies={moviesHub?.bollywood || []}
                                onSelectMovie={handleOpenDetail}
                                onSeeAll={() => navigateToExplore('bollywood')}
                              />
                            )}
                            {(moviesRegionFilter === 'all' || moviesRegionFilter === 'pan-india' || moviesRegionFilter === 'south-indian') && (
                              <MLMovieRail
                                title="South Indian Movies"
                                movies={moviesHub?.southIndian || []}
                                onSelectMovie={handleOpenDetail}
                                onSeeAll={() => navigateToExplore('southIndian')}
                              />
                            )}
                            {moviesRegionFilter === 'hollywood' && (
                              <MLMovieRail
                                title="Hollywood Blockbusters"
                                movies={moviesHub?.hollywood || []}
                                onSelectMovie={handleOpenDetail}
                                onSeeAll={() => handleOpenGenre('movie', '28-action')}
                              />
                            )}
                          </div>
                        </div>
                      )}

                      {activeTab === 'tv' && (
                        <div className="flex flex-col w-full animate-fade-in -mt-24 sm:-mt-28">
                          <SectionHeroRotator
                            movies={
                              tvHub?.heroSpotlight && tvHub.heroSpotlight.length > 0
                                ? tvHub.heroSpotlight
                                : catalogRails?.kdrama || []
                            }
                            sectionLabel="TV Series Showcase"
                            onPlay={handlePlayMovie}
                            onStartWatchParty={handleHostWatchParty}
                            onAddToWatchlist={handleToggleWatchlist}
                            onOpenDetail={handleOpenDetail}
                            watchlistIds={watchlistIds}
                          />
                          <div className="flex flex-col gap-2 -mt-10 relative z-20">
                            {/* Interactive TV Genre Filter Bar */}
                            <section className="w-full px-6 sm:px-12 lg:px-20 pt-2 pb-1">
                              <div className="flex items-center gap-1.5 flex-wrap" data-testid="tv-genre-filter-bar">
                                {[
                                  { label: 'All TV', slug: 'all' },
                                  { label: 'Drama', slug: '18-drama' },
                                  { label: 'Comedy', slug: '35-comedy' },
                                  { label: 'Sci-Fi & Fantasy', slug: '10765-sci-fi-fantasy' },
                                  { label: 'Action & Adventure', slug: '10759-action-adventure' },
                                  { label: 'Mystery', slug: '9648-mystery' },
                                  { label: 'Crime', slug: '80-crime' },
                                  { label: 'Animation', slug: '16-animation' },
                                ].map((g) => (
                                  <button
                                    key={g.slug}
                                    type="button"
                                    onClick={() => (g.slug === 'all' ? navigateToExplore('series') : handleOpenGenre('tv', g.slug))}
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-mono bg-white/5 hover:bg-white/10 text-[#8E95A5] hover:text-[#F4F1EA] border border-white/5 transition-all cursor-pointer"
                                  >
                                    {g.label}
                                  </button>
                                ))}
                              </div>
                            </section>
                            <MLMovieRail
                              title="Popular TV Shows"
                              movies={tvHub?.popular && tvHub.popular.length > 0 ? tvHub.popular : (allMovies.filter((m) => m.mediaType === 'tv').length > 0 ? allMovies.filter((m) => m.mediaType === 'tv') : FALLBACK_THEATRICAL_MOVIES)}
                              onSelectMovie={handleOpenDetail}
                              onSeeAll={() => navigateToExplore('series')}
                            />
                            <MLMovieRail
                              title="Airing Today & Fresh Drops"
                              movies={tvHub?.airingToday && tvHub.airingToday.length > 0 ? tvHub.airingToday : (allMovies.filter((m) => m.mediaType === 'tv').length > 0 ? allMovies.filter((m) => m.mediaType === 'tv').slice(2) : FALLBACK_THEATRICAL_MOVIES)}
                              onSelectMovie={handleOpenDetail}
                              onSeeAll={() => navigateToExplore('series')}
                            />
                            <MLMovieRail
                              title="Upcoming Series"
                              movies={(tvHub as any)?.upcoming && (tvHub as any).upcoming.length > 0 ? (tvHub as any).upcoming : (allMovies.filter((m) => m.mediaType === 'tv').length > 0 ? allMovies.filter((m) => m.mediaType === 'tv').slice(4) : FALLBACK_THEATRICAL_MOVIES)}
                              onSelectMovie={handleOpenDetail}
                              onSeeAll={() => navigateToExplore('series')}
                            />
                            <MLMovieRail
                              title="Top Rated Series"
                              movies={tvHub?.topRated && tvHub.topRated.length > 0 ? tvHub.topRated : (allMovies.filter((m) => m.mediaType === 'tv').length > 0 ? allMovies.filter((m) => m.mediaType === 'tv').slice(6) : FALLBACK_THEATRICAL_MOVIES)}
                              onSelectMovie={handleOpenDetail}
                              showRankNumbers={true}
                              onSeeAll={() => navigateToExplore('series')}
                            />
                            <MLMovieRail
                              title="K-Drama Series"
                              movies={tvHub?.kdrama || []}
                              onSelectMovie={handleOpenDetail}
                              onQuickCompare={handleQuickCompare}
                              onSeeAll={() => navigateToExplore('kdrama')}
                            />
                            {(tvHub?.allGenres && tvHub.allGenres.length > 0) ? (
                              tvHub.allGenres.map((gRail) => (
                                <MLMovieRail
                                  key={gRail.slug}
                                  title={gRail.label}
                                  movies={gRail.items}
                                  onSelectMovie={handleOpenDetail}
                                  onQuickCompare={handleQuickCompare}
                                  onSeeAll={() => handleOpenGenre('tv', gRail.slug)}
                                />
                              ))
                            ) : (
                              <MLMovieRail
                                title="Sci-Fi & Fantasy TV"
                                movies={tvHub?.scifi || []}
                                onSelectMovie={handleOpenDetail}
                                onSeeAll={() => navigateToExplore('series', 'Sci-Fi')}
                              />
                            )}
                          </div>
                        </div>
                      )}

                      {activeTab === 'anime' && (
                        <div className="flex flex-col w-full animate-fade-in -mt-24 sm:-mt-28">
                          <SectionHeroRotator
                            movies={
                              animeOriginFilter === 'CN'
                                ? (animeHub?.donghua && animeHub.donghua.length > 0 ? animeHub.donghua : donghuaLatest).slice(0, 5)
                                : animeHub?.heroSpotlight && animeHub.heroSpotlight.length > 0
                                  ? animeHub.heroSpotlight
                                  : catalogRails?.anime || []
                            }
                            sectionLabel={animeOriginFilter === 'CN' ? 'Donghua Showcase' : 'Anime Hub'}
                            onPlay={handlePlayMovie}
                            onStartWatchParty={handleHostWatchParty}
                            onAddToWatchlist={handleToggleWatchlist}
                            onOpenDetail={handleOpenDetail}
                            watchlistIds={watchlistIds}
                          />
                          <div className="flex flex-col gap-2 -mt-10 relative z-20">
                            <section className="w-full px-6 sm:px-12 lg:px-20 pt-2 pb-1">
                              <div className="flex items-center gap-2 flex-wrap" data-testid="anime-origin-filters">
                                {(
                                  [
                                    { id: 'all', label: 'All Anime & Donghua' },
                                    { id: 'JP', label: 'Japanese Anime' },
                                    { id: 'CN', label: 'Donghua' },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => navigateToAnime({ origin: opt.id })}
                                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${animeOriginFilter === opt.id
                                      ? 'bg-[#E11D48] text-white border-[#E11D48]'
                                      : 'bg-white/5 text-[#8E95A5] border-white/10 hover:text-[#F4F1EA]'
                                      }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </section>
                            {animeOriginFilter === 'CN' ? (
                              <>
                                <MLMovieRail
                                  title="Latest Donghua Releases"
                                  subtitle="Chinese Animation series — trending & currently airing"
                                  movies={deduplicateDisplayItems([
                                    ...(animeHub?.donghua || []),
                                    ...donghuaLatest,
                                  ]).filter(
                                    (m) =>
                                      m.mediaSubtype === 'donghua' ||
                                      m.genres?.some((g) => g.toLowerCase() === 'donghua') ||
                                      (m.originCountry === 'CN' && (m.mediaType === 'anime' || m.genres?.some((g) => g.toLowerCase() === 'animation')))
                                  )}
                                  onSelectMovie={handleOpenDetail}
                                  onSeeAll={() => navigateToExplore('donghua', 'All', 'CN')}
                                />
                                <MLMovieRail
                                  title="Cultivation & Xianxia Classics"
                                  subtitle="Epic martial arts, spiritual cultivation & immortal realms"
                                  movies={deduplicateDisplayItems([
                                    ...((animeHub as any)?.cultivation || []),
                                    ...donghuaLatest.filter((m) => m.genres?.some((g) => ['xianxia', 'cultivation', 'fantasy', 'action'].includes(g.toLowerCase()))),
                                  ])}
                                  onSelectMovie={handleOpenDetail}
                                  onSeeAll={() => navigateToExplore('donghua', 'Action', 'CN')}
                                />
                                <MLMovieRail
                                  title="Trending Chinese Animation"
                                  movies={animeHub?.donghua || []}
                                  onSelectMovie={handleOpenDetail}
                                  showRankNumbers={true}
                                  onSeeAll={() => navigateToExplore('donghua', 'All', 'CN')}
                                />
                              </>
                            ) : (
                              <>
                                <MLMovieRail
                                  title="Trending Anime & Donghua"
                                  movies={(animeHub?.trending || []).filter((m) =>
                                    animeOriginFilter === 'JP' ? m.originCountry !== 'CN' && m.mediaSubtype !== 'donghua' : true
                                  )}
                                  onSelectMovie={handleOpenDetail}
                                  onSeeAll={() => navigateToExplore('anime', 'All', animeOriginFilter === 'JP' ? 'JP' : undefined)}
                                />
                                {(animeOriginFilter === 'all' && ((animeHub?.donghua?.length || 0) > 0 || donghuaLatest.length > 0)) && (
                                  <MLMovieRail
                                    title="Dedicated Donghua Showcase"
                                    subtitle="Chinese Animation highlights — Xianxia, 3D CGI & martial legends"
                                    movies={
                                      animeHub?.donghua && animeHub.donghua.length > 0
                                        ? animeHub.donghua
                                        : donghuaLatest
                                    }
                                    onSelectMovie={handleOpenDetail}
                                    onSeeAll={() => navigateToAnime({ origin: 'CN', sort: 'latest' })}
                                  />
                                )}
                                {((animeHub as any)?.upcoming?.length || 0) > 0 && (
                                  <MLMovieRail
                                    title="Upcoming Season Anime"
                                    movies={(animeHub as any).upcoming}
                                    onSelectMovie={handleOpenDetail}
                                    onSeeAll={() => navigateToExplore('anime')}
                                  />
                                )}
                                <MLMovieRail
                                  title="All-Time Popular Anime"
                                  movies={animeHub?.popular || []}
                                  onSelectMovie={handleOpenDetail}
                                  showRankNumbers={true}
                                  onSeeAll={() => navigateToExplore('anime')}
                                />
                                {!animeHub && <VelCineLoader mode="page" className="min-h-[340px]" />}
                                {(animeHub?.allGenres || []).map((gRail) => (
                                  <MLMovieRail
                                    key={gRail.slug}
                                    title={gRail.label}
                                    movies={gRail.items.filter((m) =>
                                      animeOriginFilter === 'JP'
                                        ? m.originCountry !== 'CN' && m.mediaSubtype !== 'donghua'
                                        : true
                                    )}
                                    onSelectMovie={handleOpenDetail}
                                    onQuickCompare={handleQuickCompare}
                                    onSeeAll={() => handleOpenGenre('anime', gRail.slug)}
                                  />
                                ))}
                                {((animeHub as any)?.cultivation?.length || 0) > 0 && (
                                  <MLMovieRail
                                    title="Cultivation & Xianxia Legends"
                                    movies={(animeHub as any).cultivation}
                                    onSelectMovie={handleOpenDetail}
                                    onQuickCompare={handleQuickCompare}
                                    onSeeAll={() => navigateToAnime({ origin: 'CN' })}
                                  />
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      )}

                      {activeTab === 'donghua' && (
                        <DonghuaPage
                          watchlistIds={watchlistIds}
                          onPlay={handlePlayMovie}
                          onStartWatchParty={handleHostWatchParty}
                          onAddToWatchlist={handleToggleWatchlist}
                          onSelectMovie={handleOpenDetail}
                          onQuickCompare={handleQuickCompare}
                          onSeeAllExplore={() => navigateToExplore('donghua', 'All', 'CN')}
                        />
                      )}

                      {activeTab === 'live' && <LiveTvPage />}

                      {activeTab === 'browse' && (
                        <ExploreCatalogView
                          movies={allMovies}
                          initialCategory={selectedExploreCategory}
                          initialGenre={selectedExploreGenre}
                          initialOrigin={selectedExploreOrigin}
                          onPlayMovie={handlePlayMovie}
                          onStartWatchParty={handleHostWatchParty}
                          onToggleWatchlist={handleToggleWatchlist}
                          onSelectMovieDetail={handleOpenDetail}
                          onSurpriseMe={handleSurpriseMe}
                          watchlistIds={watchlistIds}
                        />
                      )}

                      {activeTab === 'party' && (
                        <WatchPartyLobbyView
                          movies={allMovies}
                          onJoinRoom={(movie, roomCode) => {
                            const cleanCode = roomCode.trim().toUpperCase();
                            setActivePartyRoomCode(cleanCode);
                            setIsPartyHost(false);
                            setActiveWatchPartyMovie(movie);
                            updateRoutePath(`/party/${cleanCode}`);
                          }}
                          onHostParty={handleHostWatchParty}
                        />
                      )}

                      {activeTab === 'library' && (
                        <PersonalLibraryView
                          watchlistMovies={watchlistMovies}
                          onPlayMovie={handlePlayMovie}
                          onRemoveFromWatchlist={handleToggleWatchlist}
                          onSelectMovie={handleOpenDetail}
                          onStartWatchParty={handleHostWatchParty}
                          onOpenCollection={handleOpenCollection}
                        />
                      )}

                      {activeTab === 'movie-map' && (
                        <MovieMapPage
                          initialMovie={movieMapFocusMovie}
                          availableCatalog={allMovies}
                          onPlayMovie={handlePlayMovie}
                          onSelectMovieDetail={handleOpenDetail}
                          onSendToBlend={handleOpenBlend}
                        />
                      )}

                      {activeTab === 'blend' && (
                        <BlendPage
                          initialFirstPick={blendInitialPick}
                          initialSecondPick={blendSecondPick}
                          autoRunOnMount={blendAutoRun}
                          historyItems={Object.values(watchlistSnapshots)}
                          availableCatalog={allMovies}
                          onPlayMovie={handlePlayMovie}
                          onSelectMovie={handleOpenDetail}
                          onToggleWatchlist={handleToggleWatchlist}
                          onStartWatchParty={handleHostWatchParty}
                          onOpenMovieMap={handleOpenMovieMap}
                        />
                      )}

                      {activeTab === 'genre' && (
                        <GenrePage
                          mediaType={activeGenre.mediaType}
                          slug={activeGenre.slug}
                          onChangeGenre={handleOpenGenre}
                          onSelectMovie={handleOpenDetail}
                          onPlayMovie={handlePlayMovie}
                          onQuickCompare={handleQuickCompare}
                        />
                      )}

                      {activeTab === 'trending' && (
                        <TrendingPage
                          onSelectMovie={handleOpenDetail}
                          onPlayMovie={handlePlayMovie}
                          onStartWatchParty={handleHostWatchParty}
                        />
                      )}

                      {activeTab === 'collections' && (
                        <CollectionsPage
                          selectedCollectionId={activeCollectionId}
                          watchedMovieIds={watchlistIds}
                          onOpenCollection={handleOpenCollection}
                          onBackToCollections={() => handleTabChange('collections')}
                          onSelectMovie={handleOpenDetail}
                          onPlayMovie={handlePlayMovie}
                          onStartWatchParty={handleHostWatchParty}
                        />
                      )}

                      {activeTab === 'compare' && (
                        <ComparePage
                          initialItems={compareItems}
                          historyItems={Object.values(watchlistSnapshots)}
                          availableCatalog={allMovies}
                          onPlayMovie={handlePlayMovie}
                          onSelectMovie={handleOpenDetail}
                          onAskSyncAI={(titles) => {
                            setIsSyncOpen(true);
                            addToast('Sync AI Ready', `Comparing ${titles.join(' vs ')}`, 'info');
                          }}
                        />
                      )}

                      {activeTab === 'people' && (
                        <PeoplePage
                          selectedPersonId={activePersonId}
                          onOpenPerson={handleOpenPerson}
                          onBackToPeople={() => handleTabChange('people')}
                          onSelectMovie={handleOpenDetail}
                          onPlayMovie={handlePlayMovie}
                        />
                      )}

                      {activeTab === 'playlists' && (
                        <PlaylistsPage
                          selectedPlaylistId={activePlaylistId}
                          availableCatalog={allMovies}
                          onOpenPlaylist={handleOpenPlaylist}
                          onBackToPlaylists={() => handleTabChange('playlists')}
                          onSelectMovie={handleOpenDetail}
                          onPlayMovie={handlePlayMovie}
                          onStartWatchParty={handleHostWatchParty}
                          onOpenSyncAI={() => setIsSyncOpen(true)}
                        />
                      )}

                      {activeTab === 'search-page' && (
                        <SearchPage
                          initialQuery={fullSearchQuery}
                          onSelectMovie={handleOpenDetail}
                          onPlayMovie={handlePlayMovie}
                          onOpenPerson={handleOpenPerson}
                          onOpenCollection={handleOpenCollection}
                        />
                      )}

                      {activeTab === 'download' && (
                        <DownloadPage
                          onOpenPairing={() => setIsPairingOpen(true)}
                          onBridgeConnected={refreshCatalogs}
                        />
                      )}

                      {activeTab === 'about' && <AboutPage />}
                      {activeTab === 'dmca' && <DmcaPage />}
                      {activeTab === 'privacy' && <PrivacyPage />}
                      {activeTab === 'terms' && <TermsPage />}
                      {activeTab === 'contact' && <ContactPage />}
                      {activeTab === 'faq' && <FaqPage />}
                      {(activeTab === 'login' || activeTab === 'signup') && (
                        <AuthPage
                          mode={activeTab === 'signup' ? 'signup' : 'login'}
                          onSwitchMode={(nextMode) => handleTabChange(nextMode)}
                          onAuthSuccess={handleAuthSuccess}
                          onContinueAsGuest={() => handleTabChange('home')}
                          onInfoToast={(t, d) => addToast(t, d, 'info')}
                        />
                      )}
                      {(activeTab === 'admin-login' || (activeTab === 'admin' && currentUser?.role !== 'admin')) && (
                        <AdminLoginPage
                          onAdminAuthenticated={(user) => {
                            authEpochRef.current += 1;
                            setCurrentUser(user);
                            setLocalStoreStatus(`Signed in (${user.username})`);
                            setActiveTab('admin');
                            updateRoutePath('/admin');
                          }}
                          onBackHome={() => handleTabChange('home')}
                        />
                      )}
                      {activeTab === 'admin' && currentUser?.role === 'admin' && (
                        <AdminDashboardPage
                          adminUser={currentUser}
                          onCatalogSynced={() => {
                            refreshCatalogs();
                            addToast('Catalog Synced', 'All rails updated cleanly', 'success');
                          }}
                          onSettingsUpdated={(nextSettings) => {
                            setSiteSettings(nextSettings);
                            setAnnouncementDismissed(false);
                            addToast('Site Settings Saved', 'Global configuration updated live', 'success');
                          }}
                          onLogout={handleLogout}
                        />
                      )}
                    </main>
                  )}

                  {/* 3. Multi-Column Cinema Footer (hidden on /watch/*, /admin*, /login, /signup) */}
                  {!playingSession && !['admin', 'admin-login', 'login', 'signup'].includes(activeTab) && (
                    <Footer
                      localStoreStatus={localStoreStatus}
                      onNavigate={handleTabChange}
                      onNavigateExplore={(cat) => navigateToExplore(cat)}
                      onOpenShortcuts={() => setIsShortcutsOpen(true)}
                      onOpenTasteTuner={() => setIsTasteTunerOpen(true)}
                    />
                  )}

                  {/* 4. Unified Lazy-Loaded Multi-Engine Player (/watch/:mediaType/:uuid) */}
                  {playingSession && (
                    <VelCinePlayer
                      movie={playingSession.movie}
                      streamUrl={playingSession.streamUrl}
                      season={playingSession.season}
                      episode={playingSession.episode}
                      seriesEpisodes={playingSession.episodes}
                      similarMovies={allMovies.filter((m) => m.id !== playingSession.movie.id)}
                      defaultQuality={playingSession.preferredQuality || siteSettings.defaultQuality}
                      defaultAudioLanguage={playingSession.preferredAudio || siteSettings.defaultAudioLanguage}
                      initialDubId={playingSession.preferredDubId}
                      localStore={localStore}
                      onClose={() => {
                        setPlayingSession(null);
                        updateRoutePath(activeDetailMovie ? `/movie/${encodeURIComponent(activeDetailMovie.id)}` : '/');
                      }}
                      onSelectRecommendation={(rec) => handlePlayMovie(rec)}
                      onStartWatchParty={(m) => {
                        setPlayingSession(null);
                        handleHostWatchParty(m);
                      }}
                      onOpenSubtitleEditor={(engineId, switchToMovieBox) => {
                        setSubtitleContext({ engineId, switchToMovieBox });
                        setIsSubtitleEditorOpen(true);
                      }}
                    />
                  )}

                  {activeWatchPartyMovie && (
                    <WatchPartyTheater
                      movie={activeWatchPartyMovie}
                      roomCode={activePartyRoomCode}
                      isHost={isPartyHost}
                      localStore={localStore}
                      onClose={() => {
                        setActiveWatchPartyMovie(null);
                        if (activeTab === 'party') {
                          updateRoutePath('/party');
                        } else {
                          updateRoutePath('/');
                        }
                      }}
                    />
                  )}

                  <GlobalSearchModal
                    isOpen={isSearchOpen}
                    onClose={() => setIsSearchOpen(false)}
                    onSelectMovie={(m) => handleOpenDetail(m)}
                    onViewAllResults={handleOpenSearchPage}
                  />

                  <UserVaultModal
                    isOpen={isVaultOpen}
                    onClose={() => setIsVaultOpen(false)}
                    currentUser={
                      currentUser
                        ? { id: currentUser.id, email: currentUser.email, isGuest: false }
                        : { id: 'usr_cinema_member_1', isGuest: true }
                    }
                    localStore={localStore}
                    catalog={allMovies}
                    watchlistSnapshots={Object.values(watchlistSnapshots)}
                    onOpenTasteTuner={() => {
                      setIsVaultOpen(false);
                      setIsTasteTunerOpen(true);
                    }}
                    onSwitchAuthMode={() => {
                      setIsVaultOpen(false);
                      handleTabChange('login');
                    }}
                    onSaveKey={async (provider, key) => {
                      setHasByokKey(true);
                      if (localStore) {
                        await localStore.vault.setKey(provider as any, key).catch(() => null);
                      }
                      addToast('BYOK Key Saved', 'Encrypted with AES-256-GCM locally', 'success');
                    }}
                    onExportBundle={() => {
                      addToast('Vault Bundle Exported', 'Encrypted JSON ready for cross-device transfer', 'info');
                    }}
                  />

                  <TasteTunerModal
                    isOpen={isTasteTunerOpen}
                    onClose={() => setIsTasteTunerOpen(false)}
                    onApplyTuning={() => {
                      setTasteVersion((v) => v + 1);
                      addToast('Taste Profile Saved', 'Match % scores and recommendations recomputed', 'success');
                    }}
                    onResetTuning={() => {
                      setTasteVersion((v) => v + 1);
                      addToast('Taste Profile Reset', 'Restored neutral auto-discovery profile', 'info');
                    }}
                  />

                  <KeyboardShortcutsModal
                    isOpen={isShortcutsOpen}
                    onClose={() => setIsShortcutsOpen(false)}
                  />

                  <DevicePairingModal
                    isOpen={isPairingOpen}
                    onClose={() => setIsPairingOpen(false)}
                  />

                  <SyncChatDrawer
                    isOpen={isSyncOpen}
                    onClose={() => {
                      setIsSyncOpen(false);
                      setSyncInitialView(undefined);
                    }}
                    hasByokKey={hasByokKey}
                    activeContextTitle={(playingSession?.movie || activeDetailMovie)?.title}
                    activeContextMediaType={
                      (playingSession?.movie || activeDetailMovie)?.mediaSubtype === 'donghua' ||
                      (playingSession?.movie || activeDetailMovie)?.originCountry === 'CN'
                        ? 'donghua'
                        : (playingSession?.movie || activeDetailMovie)?.mediaType
                    }
                    activeRouteLabel={activeDetailMovie ? 'Media Detail' : activeTab}
                    activePetId={activeCodexPetId}
                    initialView={syncInitialView}
                    initialPrompt={syncInitialPrompt}
                    onConsumeInitialPrompt={() => setSyncInitialPrompt(null)}
                    onOpenVault={() => setIsVaultOpen(true)}
                    onSaveByokKey={async (provider, key) => {
                      setHasByokKey(true);
                      if (localStore) {
                        await localStore.vault.setKey(provider, key).catch(() => null);
                      }
                      addToast('BYOK Key Saved', `${provider.toUpperCase()} key encrypted locally`, 'success');
                    }}
                    availableCatalog={allMovies}
                    watchHistoryIds={Object.keys(watchlistSnapshots)}
                    watchlistIds={watchlistIds}
                    onPlayMovie={(m) => {
                      setIsSyncOpen(false);
                      handlePlayMovie(m);
                    }}
                    onToggleWatchlist={handleToggleWatchlist}
                    onStartWatchPartyMovie={(m) => {
                      setIsSyncOpen(false);
                      handleHostWatchParty(m);
                    }}
                    onMapMovie={handleOpenMovieMap}
                    onBlendMovie={handleOpenBlend}
                    onCompareMovie={handleQuickCompare}
                  />

                  <SubtitleEditorModal
                    isOpen={isSubtitleEditorOpen}
                    onClose={() => setIsSubtitleEditorOpen(false)}
                    activeEngineId={subtitleContext.engineId}
                    onSwitchToMovieBox={subtitleContext.switchToMovieBox}
                    onApplyOffset={(offsetMs: number) => {
                      addToast('Subtitle Offset Adjusted', `${offsetMs}ms delay synchronized`, 'success');
                    }}
                  />

                  {otaPendingUpdate && (
                    <div
                      data-testid="ota-ready-banner"
                      className="fixed bottom-20 right-4 sm:right-8 z-50 p-4 rounded-2xl bg-[#12151C] border border-[#E11D48]/50 shadow-2xl max-w-sm flex items-center justify-between gap-3 text-sm animate-in fade-in slide-in-from-bottom-2 duration-200"
                    >
                      <div className="space-y-0.5">
                        <p className="font-semibold text-[#F4F1EA]">Update Ready (v{otaPendingUpdate.info.version})</p>
                        <p className="text-xs text-[#8E95A5]">Restart now to load newest features.</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          data-testid="ota-apply-btn"
                          onClick={() => void otaPendingUpdate.applyNow()}
                          className="px-3 py-1.5 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Apply Now
                        </button>
                        <button
                          type="button"
                          onClick={() => setOtaPendingUpdate(null)}
                          className="px-2 py-1 text-xs text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  )}

                  <ToastNotifications
                    toasts={toasts}
                    onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
                  />

                  <SyncCompanionPet
                    enabled={isSyncPetEnabled}
                    activePetId={activeCodexPetId}
                    petSizePx={codexPetSizePx}
                    onChangePet={(petId) => {
                      setActiveCodexPetId(petId);
                      saveActiveCodexPetId(petId);
                    }}
                    isPlayerActive={Boolean(playingSession)}
                    isSyncOpen={isSyncOpen}
                    isModalOpen={Boolean(
                      activeWatchPartyMovie ||
                        isVaultOpen ||
                        isTasteTunerOpen ||
                        isShortcutsOpen ||
                        isPairingOpen ||
                        isSearchOpen ||
                        isSubtitleEditorOpen ||
                        isTvSettingsOpen
                    )}
                    activeMovieTitle={activeDetailMovie?.title}
                    activeMediaType={
                      activeDetailMovie?.mediaSubtype === 'donghua' ||
                      activeDetailMovie?.originCountry === 'CN'
                        ? 'donghua'
                        : activeDetailMovie?.mediaType === 'tv' || activeDetailMovie?.mediaType === 'series'
                          ? 'tv'
                          : activeDetailMovie?.mediaType === 'anime'
                            ? 'anime'
                            : activeDetailMovie
                              ? 'movie'
                              : undefined
                    }
                    activeRouteLabel={activeDetailMovie ? 'Title Details' : activeTab}
                    onReviewCurrent={(prompt) => {
                      setSyncInitialView('chat');
                      setSyncInitialPrompt(prompt);
                      setIsSyncOpen(true);
                    }}
                    onVoiceAsk={() => {
                      setSyncInitialView('hub');
                      setSyncInitialPrompt(null);
                      setIsSyncOpen(true);
                    }}
                    onOpenFullSync={() => {
                      setSyncInitialView(undefined);
                      setSyncInitialPrompt(null);
                      setIsSyncOpen(true);
                    }}
                    onHidePet={() => {
                      setIsSyncPetEnabled(false);
                      saveSyncPetEnabled(false);
                    }}
                  />

                  <BackToTopButton hidden={Boolean(playingSession || activeWatchPartyMovie)} />

                  <WelcomeGuideTour
                    currentPath={typeof window !== 'undefined' ? window.location.pathname : '/'}
                    isPlayerActive={Boolean(playingSession)}
                  />

                  {isTvSettingsOpen && (
                    <div
                      data-testid="tv-settings-modal"
                      role="dialog"
                      aria-label="VelCine TV Settings"
                      className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-md flex items-center justify-center p-6"
                    >
                      <div className="velcine-modal-in w-full max-w-lg rounded-3xl bg-[#0D0F14] border border-white/15 p-6 space-y-4 shadow-2xl">
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="text-[10px] font-mono uppercase text-[#F59E0B]">
                              {isStandaloneMode() ? 'Standalone Mode Active' : 'Connected Website Mode'}
                            </span>
                            <h3 className="font-editorial text-xl font-bold text-[#F4F1EA]">
                              TV &amp; Website Bridge Settings
                            </h3>
                          </div>
                          <button
                            type="button"
                            data-testid="tv-settings-close"
                            onClick={() => setIsTvSettingsOpen(false)}
                            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-[#F4F1EA] cursor-pointer"
                          >
                            Close
                          </button>
                        </div>

                        <label className="block space-y-1.5 text-xs">
                          <span className="font-mono text-[#8E95A5]">Future Website / Bridge URL (optional)</span>
                          <input
                            type="text"
                            value={tvBridgeInput}
                            onChange={(e) => setTvBridgeInput(e.target.value)}
                            placeholder="https://velcine.app"
                            className="w-full px-3 py-2.5 rounded-xl bg-[#12151C] border border-white/10 text-xs text-[#F4F1EA]"
                          />
                        </label>

                        <label className="block space-y-1.5 text-xs">
                          <span className="font-mono text-[#8E95A5]">Standalone TMDB v3 Key (optional)</span>
                          <input
                            type="password"
                            value={tvTmdbKeyInput}
                            onChange={(e) => setTvTmdbKeyInput(e.target.value)}
                            placeholder="Paste free TMDB v3 API key..."
                            className="w-full px-3 py-2.5 rounded-xl bg-[#12151C] border border-white/10 text-xs text-[#F4F1EA]"
                          />
                        </label>

                        {tvBridgeFeedback && (
                          <p className="text-xs font-mono text-emerald-400">{tvBridgeFeedback}</p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={async () => {
                              const clean = tvBridgeInput.trim().replace(/\/+$/, '');
                              if (tvTmdbKeyInput.trim()) {
                                localStorage.setItem('velcine_tmdb_api_key', tvTmdbKeyInput.trim());
                              }
                              if (clean) {
                                const ping = await testServerConnection(clean);
                                if (!ping.ok) {
                                  setTvBridgeFeedback(`Server unreachable (${ping.error || 'offline'})`);
                                  return;
                                }
                                setServerOrigin(clean);
                                setStandaloneMode(false);
                                setTvBridgeFeedback(`Connected (${ping.latencyMs}ms). Checking OTA updates...`);
                                refreshCatalogs();
                                void otaUpdater.checkForUpdates();
                              } else {
                                setStandaloneMode(true);
                                setServerOrigin('');
                                setTvBridgeFeedback('Saved in Standalone Mode.');
                                refreshCatalogs();
                              }
                            }}
                            className="px-4 py-2.5 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Save &amp; Apply
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsTvSettingsOpen(false);
                              setIsTasteTunerOpen(true);
                            }}
                            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#F4F1EA] text-xs font-semibold cursor-pointer"
                          >
                            Taste Tuner
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </TvSpatialNavProvider>
              </AmbientColorProvider>
      </BrandProvider>
        </ThemeProvider>
        );
}
