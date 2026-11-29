import { useEffect, useState } from 'react';
import { Compass, GitMerge, Info, Loader2, Play, Search, Star } from 'lucide-react';
import { FeaturedMovie } from '../components/hero/SpotlightHero';
import { SafeImage } from '../components/common/SafeImage';
import { MovieMapCanvas } from '../components/map/MovieMapCanvas';
import { CatalogClient } from '../services/catalogClient';
import { useAmbientPosterColor } from '../context/AmbientColorContext';

interface MovieMapPageProps {
  initialMovie?: FeaturedMovie | null;
  availableCatalog: FeaturedMovie[];
  onPlayMovie: (movie: FeaturedMovie) => void;
  onSelectMovieDetail: (movie: FeaturedMovie) => void;
  onSendToBlend?: (movie: FeaturedMovie) => void;
}

export function MovieMapPage({
  initialMovie,
  availableCatalog,
  onPlayMovie,
  onSelectMovieDetail,
  onSendToBlend,
}: MovieMapPageProps) {
  const defaultFocus = initialMovie || availableCatalog[0] || null;
  const [centerMovie, setCenterMovie] = useState<FeaturedMovie | null>(defaultFocus);
  const [connectedNodes, setConnectedNodes] = useState<FeaturedMovie[]>([]);
  const [hoveredNode, setHoveredNode] = useState<FeaturedMovie | null>(null);
  const [loadingMap, setLoadingMap] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FeaturedMovie[]>([]);
  const { setHeroAccent, rimCssColor } = useAmbientPosterColor();

  useEffect(() => {
    if (initialMovie) setCenterMovie(initialMovie);
    else if (!centerMovie && availableCatalog[0]) setCenterMovie(availableCatalog[0]);
  }, [initialMovie, availableCatalog]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const t = setTimeout(() => {
      CatalogClient.searchCatalog(searchQuery)
        .then((res) => setSearchResults(res.slice(0, 6)))
        .catch(() => setSearchResults([]));
    }, 220);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    if (!centerMovie) return;
    setHeroAccent(centerMovie.posterUrl || centerMovie.backdropUrl, centerMovie.genres);
    let active = true;
    setLoadingMap(true);
    const kind =
      centerMovie.mediaType === 'anime'
        ? 'anime'
        : centerMovie.mediaType === 'tv' || centerMovie.mediaType === 'series'
          ? 'tv'
          : 'movie';
    const fetchId =
      (kind === 'movie' || kind === 'tv') && centerMovie.externalIds?.tmdb
        ? `tmdb_${centerMovie.externalIds.tmdb}`
        : centerMovie.id;

    CatalogClient.fetchSimilar(kind, fetchId, 16)
      .then((items) => {
        if (!active) return;
        if (items.length > 0) {
          setConnectedNodes(items);
        } else {
          // Genre-matched local fallback only if API pool returned empty
          const sameType = availableCatalog.filter(
            (m) =>
              m.id !== centerMovie.id &&
              m.mediaType === centerMovie.mediaType &&
              m.genres.some((g) => centerMovie.genres.includes(g))
          );
          setConnectedNodes((sameType.length > 0 ? sameType : availableCatalog.filter((m) => m.id !== centerMovie.id)).slice(0, 12));
        }
      })
      .finally(() => {
        if (active) setLoadingMap(false);
      });

    return () => {
      active = false;
    };
  }, [centerMovie?.id, setHeroAccent]);

  const handleRecenter = (next: FeaturedMovie) => {
    setCenterMovie(next);
    setHoveredNode(null);
    setSearchQuery('');
    setSearchResults([]);
  };

  if (!centerMovie) {
    return (
      <div className="max-w-7xl mx-auto px-6 py-20 text-center text-sm text-[#8E95A5]">
        Loading Movie Map constellation...
      </div>
    );
  }

  return (
    <div data-testid="movie-map-page" className="w-full max-w-7xl mx-auto px-4 sm:px-8 py-4 space-y-6 animate-fade-in">
      {/* Header + Search Picker */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-widest text-[#F59E0B]">
            <Compass size={12} />
            Interactive Affinity Constellation
          </span>
          <h1 className="font-editorial text-3xl sm:text-4xl font-extrabold text-[#F4F1EA] mt-1">
            Movie Map
          </h1>
          <p className="text-xs sm:text-sm text-[#8E95A5] mt-1">
            Explore how movies, shows, and anime connect. Drag to orbit or click any poster to recenter the map.
          </p>
        </div>

        <div className="relative w-full md:w-80 z-30">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E95A5]" />
          <input
            type="text"
            data-testid="movie-map-search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Map a movie, show, or anime..."
            className="w-full pl-9 pr-4 py-2.5 rounded-full cinema-surface text-xs text-[#F4F1EA] placeholder:text-[#8E95A5] focus:outline-none focus:border-[#F59E0B]"
          />
          {searchResults.length > 0 && (
            <div className="absolute inset-x-0 top-full mt-2 rounded-2xl bg-[#12151C]/98 border border-white/15 shadow-2xl p-1.5 space-y-1 backdrop-blur-xl">
              {searchResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleRecenter(item)}
                  className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-white/10 text-left cursor-pointer"
                >
                  <div className="w-8 aspect-[2/3] rounded overflow-hidden shrink-0">
                    <SafeImage
                      src={item.posterUrl}
                      alt={item.title}
                      fallbackTitle={item.title}
                      aspectRatioClass="w-full h-full"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#F4F1EA] truncate">{item.title}</p>
                    <p className="text-[10px] font-mono text-[#8E95A5]">
                      {item.releaseYear} • {(item.mediaType || 'movie').toUpperCase()}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Split Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Focus Poster Card */}
        <div className="lg:col-span-4 rounded-3xl cinema-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="px-2.5 py-0.5 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[10px] font-mono uppercase tracking-wider text-[#F59E0B]">
              In the middle
            </span>
            {loadingMap && <Loader2 size={14} className="animate-spin text-[#F59E0B]" />}
          </div>

          <div
            className="mx-auto w-44 sm:w-52 aspect-[2/3] rounded-2xl overflow-hidden border border-white/15 transition-shadow duration-500"
            style={{ boxShadow: `0 20px 55px -10px ${rimCssColor}` }}
          >
            <SafeImage
              src={centerMovie.posterUrl}
              alt={centerMovie.title}
              fallbackTitle={centerMovie.title}
              aspectRatioClass="w-full h-full"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="space-y-2 text-center">
            <h2 data-testid="movie-map-center-title" className="font-editorial text-2xl font-bold text-[#F4F1EA]">
              {centerMovie.title}
            </h2>
            <div className="flex items-center justify-center gap-2 text-xs font-mono-numbers text-[#8E95A5]">
              <span>{centerMovie.releaseYear}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 text-[#F59E0B] font-semibold">
                <Star size={11} className="fill-[#F59E0B]" />
                {centerMovie.rating.toFixed(1)}
              </span>
              <span>•</span>
              <span>{centerMovie.genres.slice(0, 3).join(', ')}</span>
            </div>
            <p className="text-xs text-[#8E95A5] line-clamp-3 leading-relaxed">
              {centerMovie.overview}
            </p>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={() => onPlayMovie(centerMovie)}
              className="w-full py-2.5 rounded-full bg-[#F4F1EA] hover:bg-white text-[#08090C] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-lg"
            >
              <Play size={13} fill="currentColor" />
              <span>Watch Now</span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSelectMovieDetail(centerMovie)}
                className="py-2 rounded-full bg-white/10 hover:bg-white/15 text-[#F4F1EA] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Info size={13} />
                <span>Full Details</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectMovieDetail(centerMovie)}
                className="py-2 rounded-full bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 border border-[#F59E0B]/30 text-[#F59E0B] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Compass size={13} />
                <span>More Like This</span>
              </button>
            </div>
            {onSendToBlend && (
              <button
                type="button"
                onClick={() => onSendToBlend(centerMovie)}
                className="w-full py-2 rounded-full bg-[#E11D48]/15 hover:bg-[#E11D48]/30 border border-[#E11D48]/30 text-[#E11D48] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <GitMerge size={13} />
                <span>Blend With</span>
              </button>
            )}
          </div>

          {hoveredNode && (
            <div className="p-3 rounded-2xl bg-[#08090C]/90 border border-[#F59E0B]/30 text-left space-y-0.5">
              <p className="text-[10px] font-mono uppercase text-[#F59E0B]">
                Connected Node • {hoveredNode.matchScore}% Similarity
              </p>
              <p className="text-xs font-semibold text-[#F4F1EA] truncate">{hoveredNode.title}</p>
              <p className="text-[11px] text-[#8E95A5]">
                {hoveredNode.releaseYear} • {hoveredNode.genres.slice(0, 3).join(', ')}
              </p>
            </div>
          )}
        </div>

        {/* Right Interactive Constellation Canvas */}
        <div className="lg:col-span-8">
          <MovieMapCanvas
            centerMovie={centerMovie}
            nodes={connectedNodes}
            loading={loadingMap}
            onSelectNode={handleRecenter}
            onHoverNode={setHoveredNode}
          />
        </div>
      </div>
    </div>
  );
}
