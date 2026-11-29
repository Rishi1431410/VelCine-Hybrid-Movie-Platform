import { useEffect, useState } from 'react';
import { Loader2, Play, Scale, Star, ArrowDown } from 'lucide-react';
import { FeaturedMovie } from '../components/hero/SpotlightHero';
import { SafeImage } from '../components/common/SafeImage';
import { CatalogClient } from '../services/catalogClient';
import { VelCineLoader } from '../components/common/VelCineLoader';
import { cn } from '../lib/utils';

export const MOVIE_GENRES = [
  { slug: '28-action', label: 'Action' },
  { slug: '12-adventure', label: 'Adventure' },
  { slug: '16-animation', label: 'Animation' },
  { slug: '35-comedy', label: 'Comedy' },
  { slug: '80-crime', label: 'Crime' },
  { slug: '99-documentary', label: 'Documentary' },
  { slug: '18-drama', label: 'Drama' },
  { slug: '10751-family', label: 'Family' },
  { slug: '14-fantasy', label: 'Fantasy' },
  { slug: '36-history', label: 'History' },
  { slug: '27-horror', label: 'Horror' },
  { slug: '10402-music', label: 'Music' },
  { slug: '9648-mystery', label: 'Mystery' },
  { slug: '10749-romance', label: 'Romance' },
  { slug: '878-science-fiction', label: 'Science Fiction' },
  { slug: '10770-tv-movie', label: 'TV Movie' },
  { slug: '53-thriller', label: 'Thriller' },
  { slug: '10752-war', label: 'War' },
  { slug: '37-western', label: 'Western' },
];

export const TV_GENRES = [
  { slug: '10759-action-and-adventure', label: 'Action & Adventure' },
  { slug: '16-animation', label: 'Animation' },
  { slug: '35-comedy', label: 'Comedy' },
  { slug: '80-crime', label: 'Crime' },
  { slug: '99-documentary', label: 'Documentary' },
  { slug: '18-drama', label: 'Drama' },
  { slug: '10751-family', label: 'Family' },
  { slug: '10762-kids', label: 'Kids' },
  { slug: '9648-mystery', label: 'Mystery' },
  { slug: '10763-news', label: 'News' },
  { slug: '10764-reality', label: 'Reality' },
  { slug: '10765-sci-fi-and-fantasy', label: 'Sci-Fi & Fantasy' },
  { slug: '10766-soap', label: 'Soap' },
  { slug: '10767-talk', label: 'Talk' },
  { slug: '10768-war-and-politics', label: 'War & Politics' },
  { slug: '37-western', label: 'Western' },
];

export const ANIME_GENRES = [
  { slug: 'action', label: 'Action Anime' },
  { slug: 'fantasy', label: 'Fantasy Anime' },
  { slug: 'adventure', label: 'Adventure Anime' },
  { slug: 'comedy', label: 'Comedy Anime' },
  { slug: 'drama', label: 'Drama Anime' },
];

interface GenrePageProps {
  mediaType: 'movie' | 'tv' | 'anime';
  slug: string;
  onChangeGenre: (mediaType: 'movie' | 'tv' | 'anime', slug: string) => void;
  onSelectMovie: (movie: FeaturedMovie) => void;
  onPlayMovie: (movie: FeaturedMovie) => void;
  onQuickCompare?: (movie: FeaturedMovie) => void;
}

export function GenrePage({
  mediaType,
  slug,
  onChangeGenre,
  onSelectMovie,
  onPlayMovie,
  onQuickCompare,
}: GenrePageProps) {
  const [sort, setSort] = useState<'popularity.desc' | 'vote_average.desc' | 'primary_release_date.desc'>('popularity.desc');
  const [industry, setIndustry] = useState<'all' | 'hollywood' | 'bollywood' | 'southindian' | 'kdrama'>('all');
  const [items, setItems] = useState<FeaturedMovie[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);

  const genreList =
    mediaType === 'anime' ? ANIME_GENRES : mediaType === 'tv' ? TV_GENRES : MOVIE_GENRES;

  const currentGenreLabel =
    genreList.find((g) => g.slug === slug)?.label ||
    slug.replace(/^\d+-/, '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPage(1);
    CatalogClient.fetchGenrePage({ mediaType, slug, sort, industry, page: 1 })
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setHasMore(res.hasMore);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mediaType, slug, sort, industry]);

  const loadMore = async () => {
    if (loading || !hasMore) return;
    setLoading(true);
    const nextPage = page + 1;
    try {
      const res = await CatalogClient.fetchGenrePage({
        mediaType,
        slug,
        sort,
        industry,
        page: nextPage,
      });
      setItems((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...res.items.filter((i) => !seen.has(i.id))];
      });
      setPage(nextPage);
      setHasMore(res.hasMore);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#E11D48]">
            {mediaType === 'tv' ? 'TV Series Genre' : mediaType === 'anime' ? 'Anime Genre' : 'Movie Genre'}
          </span>
          <h1 className="font-editorial text-3xl sm:text-4xl font-extrabold text-[#F4F1EA] mt-1">
            {currentGenreLabel}
          </h1>
        </div>

        {/* Media Type Switcher */}
        <div className="flex items-center gap-1.5 p-1 rounded-full cinema-surface text-xs">
          {(['movie', 'tv', 'anime'] as const).map((mt) => (
            <button
              key={mt}
              type="button"
              onClick={() => {
                const defaultSlug =
                  mt === 'anime' ? 'action' : mt === 'tv' ? '10759-action-and-adventure' : '28-action';
                onChangeGenre(mt, defaultSlug);
              }}
              className={cn(
                'px-3.5 py-1.5 rounded-full font-semibold capitalize transition-all cursor-pointer',
                mediaType === mt ? 'bg-[#E11D48] text-white' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
              )}
            >
              {mt === 'tv' ? 'TV Shows' : mt}
            </button>
          ))}
        </div>
      </div>

      {/* Genre Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none no-scrollbar">
        {genreList.map((g) => (
          <button
            key={g.slug}
            type="button"
            onClick={() => onChangeGenre(mediaType, g.slug)}
            className={cn(
              'shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer',
              slug === g.slug
                ? 'bg-[#F4F1EA] text-[#08090C] border-[#F4F1EA] font-bold'
                : 'bg-[#12151C] text-[#8E95A5] border-white/10 hover:text-[#F4F1EA]'
            )}
          >
            {g.label}
          </button>
        ))}
      </div>

      {/* Sort & Industry Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {(
            [
              { id: 'all', label: 'All Regions' },
              { id: 'hollywood', label: 'Hollywood' },
              { id: 'bollywood', label: 'Bollywood' },
              { id: 'southindian', label: 'South Indian' },
              { id: 'kdrama', label: 'K-Drama' },
            ] as const
          ).map((ind) => (
            <button
              key={ind.id}
              type="button"
              onClick={() => setIndustry(ind.id)}
              className={cn(
                'px-3 py-1 rounded-full text-xs border transition-all cursor-pointer',
                industry === ind.id
                  ? 'bg-[#E11D48]/20 text-[#E11D48] border-[#E11D48]/40 font-semibold'
                  : 'bg-white/5 text-[#8E95A5] border-white/10 hover:text-[#F4F1EA]'
              )}
            >
              {ind.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 text-xs font-mono">
          {(
            [
              { id: 'popularity.desc', label: 'Popular' },
              { id: 'vote_average.desc', label: 'Top Rated' },
              { id: 'primary_release_date.desc', label: 'Newest' },
            ] as const
          ).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSort(s.id)}
              className={cn(
                'px-3 py-1 rounded-lg border cursor-pointer transition-all',
                sort === s.id
                  ? 'bg-white/15 text-[#F4F1EA] border-white/25 font-semibold'
                  : 'bg-transparent text-[#8E95A5] border-white/10 hover:text-[#F4F1EA]'
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Poster Grid */}
      {loading && items.length === 0 ? (
        <VelCineLoader mode="page" className="min-h-[380px]" />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
          {items.map((item) => (
            <div
              key={item.id}
              data-testid="genre-card"
              data-media-type={item.mediaType || mediaType}
              data-genres={item.genres.join(',')}
              onClick={() => onSelectMovie(item)}
              className="group relative aspect-[2/3] rounded-xl overflow-hidden cinema-surface poster-card cursor-pointer"
            >
              <SafeImage
                src={item.posterUrl}
                alt={item.title}
                fallbackTitle={item.title}
                aspectRatioClass="w-full h-full"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />

              {onQuickCompare && (
                <button
                  type="button"
                  title="Quick Compare"
                  onClick={(e) => {
                    e.stopPropagation();
                    onQuickCompare(item);
                  }}
                  className="absolute top-2.5 right-2.5 opacity-0 group-hover:opacity-100 p-1.5 rounded-full bg-black/75 border border-white/15 text-[#F4F1EA] hover:text-[#F59E0B] transition-all cursor-pointer z-10"
                >
                  <Scale size={12} />
                </button>
              )}

              <button
                type="button"
                aria-label={`Play ${item.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onPlayMovie(item);
                }}
                className="absolute inset-0 m-auto w-11 h-11 rounded-full bg-[#E11D48] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-xl cursor-pointer"
              >
                <Play size={18} fill="currentColor" className="translate-x-0.5" />
              </button>

              <div className="absolute bottom-0 inset-x-0 p-3">
                <h3 className="font-editorial text-xs sm:text-sm font-bold text-[#F4F1EA] truncate group-hover:text-[#E11D48]">
                  {item.title}
                </h3>
                <div className="flex items-center gap-1.5 text-[10px] font-mono-numbers text-[#8E95A5] mt-0.5 truncate">
                  <Star size={10} className="fill-[#F59E0B] text-[#F59E0B] shrink-0" />
                  <span className="text-[#F4F1EA] font-semibold">{item.rating.toFixed(1)}</span>
                  <span>•</span>
                  <span>{item.releaseYear}</span>
                  {item.genres.length > 0 && (
                    <>
                      <span>•</span>
                      <span className="truncate">{item.genres.slice(0, 2).join(', ')}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Load More Pagination */}
      {hasMore && (
        <div className="flex justify-center pt-4">
          <button
            type="button"
            disabled={loading}
            onClick={loadMore}
            className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#F4F1EA] hover:bg-white text-[#08090C] font-bold text-xs cursor-pointer transition-all disabled:opacity-50"
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <ArrowDown size={14} />}
            <span>Load More Results</span>
          </button>
        </div>
      )}
    </div>
  );
}
