import { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Film,
  Star,
  Play,
  Users,
  Bookmark,
  Sparkles,
  Filter,
  Tv,
  Flame,
  Dice5,
  Info,
  Loader2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { FeaturedMovie } from '../hero/SpotlightHero';
import { SafeImage } from '../common/SafeImage';
import { PosterGridSkeleton } from '../common/CinemaSkeletons';
import { CatalogClient } from '../../services/catalogClient';
import { deduplicateDisplayItems } from '@velcine/providers';
import { useAmbientPosterColor } from '../../context/AmbientColorContext';
import { cn } from '../../lib/utils';

interface ExploreCatalogViewProps {
  movies: FeaturedMovie[];
  initialCategory?: string;
  initialGenre?: string;
  initialOrigin?: 'all' | 'JP' | 'CN';
  onPlayMovie: (movie: FeaturedMovie) => void;
  onStartWatchParty: (movie: FeaturedMovie) => void;
  onToggleWatchlist: (movie: FeaturedMovie) => void;
  onSelectMovieDetail?: (movie: FeaturedMovie) => void;
  onSurpriseMe?: () => void;
  watchlistIds: string[];
}

const CATEGORIES = [
  { id: 'all', label: 'All Catalog' },
  { id: 'latest', label: 'Latest Releases' },
  { id: 'movies', label: 'Movies' },
  { id: 'series', label: 'TV Series' },
  { id: 'anime', label: 'Anime' },
  { id: 'donghua', label: 'Donghua' },
  { id: 'classics', label: 'Classics' },
  { id: 'panIndia', label: 'Pan-India' },
  { id: 'bollywood', label: 'Bollywood' },
  { id: 'southIndian', label: 'South Indian' },
  { id: 'hollywood', label: 'Hollywood' },
  { id: 'kdrama', label: 'K-Drama' },
];

const PLATFORMS = [
  { id: 'all', label: 'All Networks' },
  { id: 'netflix', label: 'Netflix' },
  { id: 'prime', label: 'Prime Video' },
  { id: 'disney', label: 'Disney+' },
  { id: 'apple', label: 'Apple TV+' },
];

const GENRES = ['All', 'Sci-Fi', 'Action', 'Drama', 'Comedy', 'Crime', 'Mystery', 'Adventure', 'Thriller', 'Horror', 'Romance'];
const QUALITIES = ['All', '4K UHD', '1080p'];
const SORT_OPTIONS = [
  { id: 'match', label: 'Highest ML Match %' },
  { id: 'rating', label: 'Top IMDb Rating' },
  { id: 'year', label: 'Newest Release' },
  { id: 'runtime', label: 'Runtime' },
];

const CATEGORY_HEADINGS: Record<string, { title: string; subtitle: string }> = {
  all: {
    title: 'Explore Collection',
    subtitle: 'Curated movies, series, and anime with crisp artwork and multi-audio streaming.',
  },
  latest: {
    title: 'Latest Releases',
    subtitle: 'Recently released digital & theatrical features ready for instant playback.',
  },
  classics: {
    title: 'Acclaimed Classics',
    subtitle: 'All-time acclaimed masterpieces across cinema history.',
  },
  movies: {
    title: 'Movies Catalog',
    subtitle: 'Full-length theatrical releases across Hollywood, global cinema, and curated 4K collections.',
  },
  series: {
    title: 'TV Series',
    subtitle: 'Binge-worthy seasons with complete episode previews, still thumbnails, and multi-audio tracks.',
  },
  anime: {
    title: 'Anime Hub',
    subtitle: 'Trending & popular Japanese anime with synchronized episodes, metadata, and subtitles.',
  },
  donghua: {
    title: 'Donghua Showcase',
    subtitle: 'Chinese animation series with HD episode guides, artwork, and subtitles.',
  },
  panIndia: {
    title: 'Pan-India & South Indian Cinema',
    subtitle: 'Verified Hindi, Telugu, Tamil, Malayalam, and Kannada theatrical blockbusters.',
  },
  bollywood: {
    title: 'Bollywood Collection',
    subtitle: 'Hindi theatrical releases with multi-audio tracks and WebVTT subtitles.',
  },
  southIndian: {
    title: 'South Indian Cinema',
    subtitle: 'Telugu, Tamil, Malayalam & Kannada cinema highlights.',
  },
  hollywood: {
    title: 'Hollywood Blockbusters',
    subtitle: 'English-language theatrical releases with verified artwork and Dolby Atmos audio.',
  },
  kdrama: {
    title: 'K-Drama & Asian Series',
    subtitle: 'Top Asian serialized dramas and international series.',
  },
};

export function ExploreCatalogView({
  movies,
  initialCategory = 'all',
  initialGenre = 'All',
  initialOrigin = 'all',
  onPlayMovie,
  onStartWatchParty,
  onToggleWatchlist,
  onSelectMovieDetail,
  onSurpriseMe,
  watchlistIds,
}: ExploreCatalogViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedOrigin, setSelectedOrigin] = useState<'all' | 'JP' | 'CN'>(initialOrigin);
  const [selectedPlatform, setSelectedPlatform] = useState('all');
  const [selectedGenre, setSelectedGenre] = useState(initialGenre);
  const [selectedQuality, setSelectedQuality] = useState('All');
  const [selectedSort, setSelectedSort] = useState('match');
  const [isMobileFilterSheetOpen, setIsMobileFilterSheetOpen] = useState(false);

  const activeFilterCount =
    (selectedPlatform !== 'all' ? 1 : 0) +
    (selectedGenre !== 'All' ? 1 : 0) +
    (selectedQuality !== 'All' ? 1 : 0) +
    (selectedSort !== 'match' ? 1 : 0);

  // Paginated backend items appended for Load More exploration
  const [extraPagedItems, setExtraPagedItems] = useState<FeaturedMovie[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMorePages, setHasMorePages] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const { setHoverPosterAccent, clearHoverAccent } = useAmbientPosterColor();

  // Always sync Explore filters from URL query params (?category=...&genre=...&type=...&origin=...) + props
  useEffect(() => {
    const syncFromUrlOrProps = () => {
      if (typeof window !== 'undefined' && window.location.pathname.toLowerCase().startsWith('/explore')) {
        const qs = new URLSearchParams(window.location.search);
        const qOrigin = qs.get('origin')?.toUpperCase();
        const qType = qs.get('type')?.toLowerCase();
        const qCat = qs.get('category');
        const qGenre = qs.get('genre');

        const nextOrigin: 'all' | 'JP' | 'CN' = qOrigin === 'CN' ? 'CN' : qOrigin === 'JP' ? 'JP' : initialOrigin;
        const resolvedCat =
          qCat ||
          (nextOrigin === 'CN'
            ? 'donghua'
            : qType === 'tv' || qType === 'series'
              ? 'series'
              : qType === 'anime'
                ? 'anime'
                : qType === 'donghua'
                  ? 'donghua'
                  : qType === 'movie'
                    ? 'movies'
                    : initialCategory);

        setSelectedCategory(resolvedCat);
        setSelectedGenre(qGenre || initialGenre);
        setSelectedOrigin(nextOrigin);
      } else {
        setSelectedCategory(initialCategory);
        setSelectedGenre(initialGenre);
        setSelectedOrigin(initialOrigin);
      }
      setExtraPagedItems([]);
      setCurrentPage(1);
      setHasMorePages(true);
    };

    syncFromUrlOrProps();
    window.addEventListener('popstate', syncFromUrlOrProps);
    return () => window.removeEventListener('popstate', syncFromUrlOrProps);
  }, [initialCategory, initialGenre, initialOrigin]);

  // Fetch initial paginated page from backend when switching category/genre/origin
  useEffect(() => {
    let active = true;
    setLoadingMore(true);
    CatalogClient.fetchDiscoverPage({
      category: selectedCategory,
      genre: selectedGenre,
      origin: selectedOrigin,
      sort: selectedCategory === 'latest' ? 'latest' : selectedCategory === 'classics' ? 'classic' : undefined,
      page: 1,
      limit: 24,
    })
      .then((res) => {
        if (!active) return;
        setExtraPagedItems(res.items);
        setCurrentPage(1);
        setHasMorePages(res.hasMore);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingMore(false);
      });

    return () => {
      active = false;
    };
  }, [selectedCategory, selectedGenre, selectedOrigin]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMorePages) return;
    setLoadingMore(true);
    try {
      const nextPage = currentPage + 1;
      const res = await CatalogClient.fetchDiscoverPage({
        category: selectedCategory,
        genre: selectedGenre,
        origin: selectedOrigin,
        page: nextPage,
        limit: 20,
      });
      setExtraPagedItems((prev) => deduplicateDisplayItems([...prev, ...res.items]));
      setCurrentPage(nextPage);
      setHasMorePages(res.hasMore && res.items.length > 0);
    } finally {
      setLoadingMore(false);
    }
  };

  // Global Ctrl + Shift + R "ML Surprise Me" Shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        if (onSurpriseMe) {
          onSurpriseMe();
        } else if (movies.length > 0) {
          const randomMovie = movies[Math.floor(Math.random() * movies.length)];
          onPlayMovie(randomMovie);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [movies, onPlayMovie, onSurpriseMe]);

  const combinedMovies = useMemo(
    () => deduplicateDisplayItems([...extraPagedItems, ...movies]),
    [extraPagedItems, movies]
  );

  const filteredMovies = useMemo(() => {
    return combinedMovies
      .filter((m) => {
        const matchesQuery =
          !searchQuery.trim() ||
          m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          m.overview.toLowerCase().includes(searchQuery.toLowerCase()) ||
          m.genres.some((g) => g.toLowerCase().includes(searchQuery.toLowerCase()));

        const isIndian =
          m.originCountry === 'IN' || ['hi', 'te', 'ta', 'ml', 'kn'].includes(m.originalLanguage || '');
        const isDonghua =
          m.mediaSubtype === 'donghua' || m.originCountry === 'CN' || m.genres.some((g) => g.toLowerCase() === 'donghua');
        const isAnime = m.mediaType === 'anime';

        const matchesOrigin =
          selectedOrigin === 'all' ||
          (selectedOrigin === 'CN' && isDonghua) ||
          (selectedOrigin === 'JP' && isAnime && !isDonghua);

        const matchesCategory =
          selectedCategory === 'all' ||
          (selectedCategory === 'latest' && !isAnime) ||
          (selectedCategory === 'classics' && (m.mediaType === 'movie' || !m.mediaType) && m.releaseYear <= 2016) ||
          (selectedCategory === 'movies' && (m.mediaType === 'movie' || !m.mediaType) && !isAnime) ||
          (selectedCategory === 'series' && (m.mediaType === 'tv' || m.mediaType === 'series')) ||
          (selectedCategory === 'anime' && isAnime) ||
          (selectedCategory === 'donghua' && isDonghua) ||
          (selectedCategory === 'panIndia' && isIndian) ||
          (selectedCategory === 'bollywood' && m.originalLanguage === 'hi') ||
          (selectedCategory === 'southIndian' && ['te', 'ta', 'ml', 'kn'].includes(m.originalLanguage || '')) ||
          (selectedCategory === 'hollywood' &&
            !isIndian &&
            !isAnime &&
            m.originalLanguage !== 'ja' &&
            m.mediaType === 'movie' &&
            !m.genres.includes('Documentary')) ||
          (selectedCategory === 'kdrama' && (m.mediaType === 'tv' || m.mediaType === 'series'));

        const matchesGenre =
          selectedGenre === 'All' ||
          m.genres.some((g) => {
            const gl = g.toLowerCase();
            const sg = selectedGenre.toLowerCase();
            if (sg === 'sci-fi') return gl.includes('sci-fi') || gl.includes('science fiction');
            return gl.includes(sg);
          });

        const matchesQuality =
          selectedQuality === 'All' || m.quality === selectedQuality || m.maxQuality === selectedQuality;

        return matchesQuery && matchesOrigin && matchesCategory && matchesGenre && matchesQuality;
      })
      .sort((a, b) => {
        if (selectedSort === 'match') return b.matchScore - a.matchScore;
        if (selectedSort === 'rating') return b.rating - a.rating;
        if (selectedSort === 'year') return b.releaseYear - a.releaseYear;
        if (selectedSort === 'runtime') return b.runtimeMins - a.runtimeMins;
        return 0;
      });
  }, [combinedMovies, searchQuery, selectedOrigin, selectedCategory, selectedGenre, selectedQuality, selectedSort]);

  const headingMeta = CATEGORY_HEADINGS[selectedCategory] || CATEGORY_HEADINGS.all;
  const displayTitle =
    selectedGenre !== 'All' && selectedCategory === 'all' ? `${selectedGenre} Catalog` : headingMeta.title;

  const triggerSurprise = () => {
    if (onSurpriseMe) {
      onSurpriseMe();
    } else if (filteredMovies.length > 0) {
      const random = filteredMovies[Math.floor(Math.random() * filteredMovies.length)];
      onPlayMovie(random);
    }
  };

  return (
    <div data-testid="explore-catalog-view" className="w-full max-w-7xl mx-auto px-3.5 sm:px-8 pt-6 pb-24 lg:pb-12 animate-fade-in text-[#F4F1EA]">
      {/* Dynamic Page Header Banner */}
      <div className="mb-4 sm:mb-8 flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4 border-b border-white/10 pb-4 sm:pb-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <div className="p-1.5 rounded-lg bg-[#E11D48]/20 border border-[#E11D48]/30 text-[#E11D48]">
              <Film size={18} />
            </div>
            <span className="text-xs font-mono uppercase tracking-widest text-[#E11D48]">
              Cinema Catalog &amp; Streaming Hubs
            </span>
          </div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-bold tracking-tight text-[#F4F1EA]">
            {displayTitle}
          </h1>
          <p className="text-xs sm:text-sm text-[#8E95A5] mt-1 max-w-xl">{headingMeta.subtitle}</p>
        </div>

        {/* Live Search & Surprise Me Button */}
        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-80">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E95A5]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search titles, directors, vibes..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#12151C] border border-white/10 text-xs text-[#F4F1EA] placeholder-[#8E95A5] focus:outline-none focus:border-[#E11D48]/60 transition-colors"
            />
          </div>

          <button
            type="button"
            onClick={triggerSurprise}
            title="ML Surprise Me! (Ctrl + Shift + R)"
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#F59E0B] to-amber-500 text-[#08090C] text-xs font-semibold hover:from-amber-400 hover:to-amber-500 transition-all cursor-pointer shadow-lg shadow-amber-500/20 active:scale-95 shrink-0"
          >
            <Dice5 size={16} />
            <span className="hidden sm:inline">Surprise Me</span>
          </button>
        </div>
      </div>

      {/* Category Strip (<768px compact horizontal rail + Filters & Sort pill; >=768px desktop full wrap bar) */}
      <div className="mb-4 md:mb-6 flex flex-col md:flex-row md:flex-wrap md:items-center md:justify-between gap-3 border-b border-white/5 pb-3">
        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="flex items-center flex-nowrap md:flex-wrap gap-1 bg-[#12151C] p-1 rounded-xl border border-white/5 text-xs font-medium overflow-x-auto no-scrollbar flex-1 min-w-0">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={cn(
                  'px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.97]',
                  selectedCategory === cat.id
                    ? 'bg-[#E11D48] text-white shadow-md'
                    : 'text-[#8E95A5] hover:text-[#F4F1EA]'
                )}
              >
                {cat.id === 'series' && <Tv size={12} />}
                {cat.id === 'anime' && <Flame size={12} />}
                <span>{cat.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            data-testid="explore-mobile-filters-btn"
            onClick={() => setIsMobileFilterSheetOpen(true)}
            className={cn(
              'md:hidden min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-[0.97]',
              activeFilterCount > 0
                ? 'bg-[#E11D48] border-[#E11D48] text-white shadow-md'
                : 'bg-[#12151C] border-white/10 text-[#F4F1EA]'
            )}
          >
            <SlidersHorizontal size={13} />
            <span>Filters &amp; Sort</span>
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-black/40 text-[10px] font-mono">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        <div className="hidden md:flex items-center flex-wrap gap-1 text-xs font-mono">
          <span className="text-[10px] text-[#8E95A5] mr-1">PLATFORMS:</span>
          {PLATFORMS.map((plat) => (
            <button
              key={plat.id}
              type="button"
              onClick={() => setSelectedPlatform(plat.id)}
              className={cn(
                'px-2.5 py-1 rounded-lg transition-all cursor-pointer border text-[11px]',
                selectedPlatform === plat.id
                  ? 'bg-white/15 border-white/30 text-[#F4F1EA] font-semibold'
                  : 'bg-white/[0.02] border-white/5 text-[#8E95A5] hover:text-[#F4F1EA]'
              )}
            >
              {plat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Desktop Filters Toolbar (>= 768px unchanged) */}
      <div className="hidden md:flex mb-8 flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-[#0D0F14] border border-white/5">
        <div className="flex items-center flex-wrap gap-1.5 py-1">
          {GENRES.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setSelectedGenre(g)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap',
                selectedGenre === g
                  ? 'bg-[#E11D48] text-white shadow-md shadow-rose-900/30'
                  : 'bg-white/5 text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/10'
              )}
            >
              {g}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          <div className="flex items-center gap-1 bg-[#151922] p-1 rounded-xl border border-white/5 text-xs font-mono">
            {QUALITIES.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setSelectedQuality(q)}
                className={cn(
                  'px-2.5 py-1 rounded-lg transition-all cursor-pointer',
                  selectedQuality === q
                    ? 'bg-white/15 text-[#F4F1EA] font-semibold'
                    : 'text-[#8E95A5] hover:text-[#F4F1EA]'
                )}
              >
                {q}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-xs bg-[#151922] px-3 py-1.5 rounded-xl border border-white/5">
            <Filter size={13} className="text-[#8E95A5]" />
            <select
              value={selectedSort}
              onChange={(e) => setSelectedSort(e.target.value)}
              className="bg-transparent text-[#F4F1EA] text-xs focus:outline-none cursor-pointer"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-[#12151C] text-[#F4F1EA]">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Movie Cards Grid (2 columns on mobile <640px, 3 on tablet, 4-5 on desktop) */}
      {loadingMore && combinedMovies.length === 0 ? (
        <PosterGridSkeleton count={10} />
      ) : filteredMovies.length === 0 ? (
        <div className="text-center py-20 bg-[#0D0F14]/40 rounded-3xl border border-white/5">
          <Film size={36} className="mx-auto mb-3 text-[#8E95A5]/40" />
          <h3 className="text-base font-semibold text-[#F4F1EA]">No catalog matches found</h3>
          <p className="text-xs text-[#8E95A5] mt-1">Try relaxing your search terms or genre filter</p>
        </div>
      ) : (
        <>
          <div
            data-testid="explore-poster-grid"
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-5 xl:gap-6"
          >
            {filteredMovies.map((movie) => {
              const inWatchlist = watchlistIds.includes(movie.id);

              return (
                <div
                  key={movie.id}
                  data-testid="explore-poster-card"
                  onMouseEnter={() => setHoverPosterAccent(movie.posterUrl, movie.genres, movie.dominantColor)}
                  onMouseLeave={() => clearHoverAccent()}
                  className="poster-card group relative flex flex-col rounded-xl sm:rounded-2xl bg-[#12151C] border border-white/5 overflow-hidden hover:border-[#E11D48]/40 transition-all duration-300 hover:shadow-2xl hover:shadow-rose-950/20"
                >
                  <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#1A1D26]">
                    <SafeImage
                      src={movie.posterUrl}
                      alt={movie.title}
                      fallbackTitle={movie.title}
                      aspectRatioClass="w-full h-full"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />

                    <div className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 flex items-center gap-1 z-10">
                      <span className="px-1.5 py-0.5 sm:px-2 rounded text-[9px] sm:text-[10px] font-mono-numbers font-bold bg-[#F59E0B] text-[#08090C] shadow-md flex items-center gap-0.5">
                        <Sparkles size={9} />
                        {movie.matchScore}%
                      </span>
                      <span className="hidden sm:inline-block px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-black/60 backdrop-blur-md text-[#F4F1EA] border border-white/10">
                        {movie.maxQuality || movie.quality}
                      </span>
                    </div>

                    <div className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 px-1.5 py-0.5 sm:px-2 rounded text-[9px] sm:text-[10px] font-mono-numbers font-semibold bg-black/65 backdrop-blur-md text-amber-400 border border-white/10 flex items-center gap-0.5 z-10">
                      <Star size={9} fill="currentColor" />
                      {movie.rating.toFixed(1)}
                    </div>

                    <div className="absolute inset-0 bg-gradient-to-t from-[#08090C] via-[#08090C]/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-4 gap-2 z-20">
                      <button
                        type="button"
                        onClick={() => onPlayMovie(movie)}
                        className="w-full py-2 px-3 rounded-xl bg-[#E11D48] text-white text-xs font-semibold hover:bg-rose-600 transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-lg shadow-rose-900/40 active:scale-95"
                      >
                        <Play size={13} fill="currentColor" />
                        <span>{`Watch (${movie.maxQuality || movie.quality})`}</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => (onSelectMovieDetail ? onSelectMovieDetail(movie) : onPlayMovie(movie))}
                          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#F4F1EA] transition-all cursor-pointer"
                          title="View Details & Episodes"
                        >
                          <Info size={14} />
                        </button>

                        <button
                          type="button"
                          onClick={() => onStartWatchParty(movie)}
                          className="flex-1 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#F4F1EA] text-[11px] font-medium transition-all cursor-pointer flex items-center justify-center gap-1"
                          title="Start Watch Party"
                        >
                          <Users size={12} />
                          <span>Party</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onToggleWatchlist(movie)}
                          className={cn(
                            'p-1.5 rounded-lg transition-all cursor-pointer flex items-center justify-center',
                            inWatchlist
                              ? 'bg-[#E11D48]/30 text-[#E11D48] border border-[#E11D48]/50'
                              : 'bg-white/10 hover:bg-white/20 text-[#8E95A5] hover:text-[#F4F1EA]'
                          )}
                          title={inWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
                        >
                          <Bookmark size={13} fill={inWatchlist ? 'currentColor' : 'none'} />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 sm:p-3.5 flex flex-col flex-1 justify-between">
                    <div>
                      <h3
                        onClick={() => onSelectMovieDetail && onSelectMovieDetail(movie)}
                        className="font-editorial text-xs sm:text-sm font-bold text-[#F4F1EA] truncate group-hover:text-[#E11D48] transition-colors cursor-pointer"
                      >
                        {movie.title}
                      </h3>
                      <div className="flex items-center gap-1.5 sm:gap-2 mt-0.5 sm:mt-1 text-[10px] sm:text-[11px] font-mono-numbers text-[#8E95A5]">
                        <span>{movie.releaseYear}</span>
                        <span>•</span>
                        <span>{movie.runtimeMins}m</span>
                      </div>
                    </div>

                    <div className="hidden sm:flex items-center gap-1 mt-2.5 flex-wrap">
                      {movie.genres.slice(0, 2).map((g) => (
                        <span
                          key={g}
                          className="px-1.5 py-0.5 rounded text-[10px] bg-white/5 text-[#8E95A5] font-medium"
                        >
                          {g}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Paginated Load More Control */}
          {hasMorePages && (
            <div className="mt-8 sm:mt-10 flex justify-center">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="flex items-center gap-2 px-6 py-3 rounded-full bg-white/10 hover:bg-[#E11D48] border border-white/10 text-xs font-semibold text-[#F4F1EA] transition-all cursor-pointer disabled:opacity-50 active:scale-[0.97]"
              >
                {loadingMore ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Loading Page {currentPage + 1}...</span>
                  </>
                ) : (
                  <span>Load More Titles (Page {currentPage + 1})</span>
                )}
              </button>
            </div>
          )}
        </>
      )}

      {/* Mobile Filters & Sort Bottom Sheet (< 768px) */}
      {isMobileFilterSheetOpen && (
        <div
          data-testid="explore-mobile-filter-sheet"
          onClick={() => setIsMobileFilterSheetOpen(false)}
          className="md:hidden fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="velcine-sheet-up w-full max-w-lg rounded-t-3xl bg-[#0D0F14] border-t border-white/15 p-5 pb-8 space-y-5 max-h-[82vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#F59E0B]">
                  Catalog Tuning
                </span>
                <h3 className="font-editorial text-lg font-bold text-[#F4F1EA]">Filters &amp; Sort</h3>
              </div>
              <button
                type="button"
                aria-label="Close Filter Sheet"
                onClick={() => setIsMobileFilterSheetOpen(false)}
                className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-[#F4F1EA] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-mono uppercase text-[#8E95A5]">Networks &amp; Studios</span>
              <div className="flex flex-wrap gap-1.5">
                {PLATFORMS.map((plat) => (
                  <button
                    key={`mob-${plat.id}`}
                    type="button"
                    onClick={() => setSelectedPlatform(plat.id)}
                    className={cn(
                      'px-3 py-1.5 rounded-xl border text-xs font-mono cursor-pointer',
                      selectedPlatform === plat.id
                        ? 'bg-[#E11D48] border-[#E11D48] text-white font-semibold'
                        : 'bg-white/5 border-white/10 text-[#8E95A5]'
                    )}
                  >
                    {plat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-mono uppercase text-[#8E95A5]">Genres</span>
              <div className="flex flex-wrap gap-1.5">
                {GENRES.map((g) => (
                  <button
                    key={`mob-g-${g}`}
                    type="button"
                    onClick={() => setSelectedGenre(g)}
                    className={cn(
                      'px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer',
                      selectedGenre === g
                        ? 'bg-[#E11D48] text-white'
                        : 'bg-white/5 text-[#8E95A5]'
                    )}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="text-[11px] font-mono uppercase text-[#8E95A5]">Quality</span>
                <select
                  value={selectedQuality}
                  onChange={(e) => setSelectedQuality(e.target.value)}
                  className="min-h-[42px] w-full px-3 rounded-xl bg-[#12151C] border border-white/10 text-xs text-[#F4F1EA]"
                >
                  {QUALITIES.map((q) => (
                    <option key={`mob-q-${q}`} value={q}>
                      {q}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <span className="text-[11px] font-mono uppercase text-[#8E95A5]">Sort By</span>
                <select
                  value={selectedSort}
                  onChange={(e) => setSelectedSort(e.target.value)}
                  className="min-h-[42px] w-full px-3 rounded-xl bg-[#12151C] border border-white/10 text-xs text-[#F4F1EA]"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={`mob-s-${opt.id}`} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedPlatform('all');
                  setSelectedGenre('All');
                  setSelectedQuality('All');
                  setSelectedSort('match');
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-white/10 text-xs font-semibold text-[#F4F1EA] cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setIsMobileFilterSheetOpen(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-[#E11D48] text-xs font-semibold text-white cursor-pointer"
              >
                Apply Filters ({filteredMovies.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
