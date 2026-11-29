import { useEffect, useState } from 'react';
import { Loader2, Play, Search, Star, X } from 'lucide-react';
import { FeaturedMovie } from '../components/hero/SpotlightHero';
import { SafeImage } from '../components/common/SafeImage';
import { CatalogClient, CollectionSummary, PersonSummary } from '../services/catalogClient';
import { cn } from '../lib/utils';

interface SearchPageProps {
  initialQuery?: string;
  onSelectMovie: (movie: FeaturedMovie) => void;
  onPlayMovie: (movie: FeaturedMovie) => void;
  onOpenPerson: (personId: number) => void;
  onOpenCollection: (collectionId: number) => void;
}

type SearchTab = 'all' | 'movie' | 'tv' | 'anime' | 'people' | 'collections';

export function SearchPage({
  initialQuery = '',
  onSelectMovie,
  onPlayMovie,
  onOpenPerson,
  onOpenCollection,
}: SearchPageProps) {
  const [query, setQuery] = useState(initialQuery);
  const [activeTab, setActiveTab] = useState<SearchTab>('all');
  const [items, setItems] = useState<FeaturedMovie[]>([]);
  const [people, setPeople] = useState<PersonSummary[]>([]);
  const [collections, setCollections] = useState<CollectionSummary[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    if (!query.trim()) {
      setItems([]);
      setPeople([]);
      setCollections([]);
      return;
    }
    let active = true;
    setLoading(true);
    const t = setTimeout(() => {
      CatalogClient.searchAllTabs(query)
        .then((res) => {
          if (!active) return;
          setItems(res.items);
          setPeople(res.people);
          setCollections(res.collections);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [query]);

  const movieItems = items.filter((i) => i.mediaType === 'movie');
  const tvItems = items.filter((i) => i.mediaType === 'tv' || i.mediaType === 'series');
  const animeItems = items.filter((i) => i.mediaType === 'anime');

  const visibleTitles =
    activeTab === 'movie'
      ? movieItems
      : activeTab === 'tv'
        ? tvItems
        : activeTab === 'anime'
          ? animeItems
          : items;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-6 animate-fade-in">
      <div className="space-y-4 border-b border-white/10 pb-5">
        <h1 className="font-editorial text-3xl sm:text-4xl font-extrabold text-[#F4F1EA]">
          Search VelCine
        </h1>

        <div className="relative max-w-2xl flex items-center px-4 py-3 rounded-2xl cinema-surface gap-3">
          <Search size={18} className="text-[#E11D48] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search movies, TV shows, anime, actors, or franchise collections..."
            className="w-full bg-transparent text-sm text-[#F4F1EA] placeholder:text-[#8E95A5] focus:outline-none"
          />
          {loading && <Loader2 size={16} className="animate-spin text-[#E11D48]" />}
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1 text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap text-xs">
          {(
            [
              { id: 'all', label: `All (${items.length + people.length + collections.length})` },
              { id: 'movie', label: `Movies (${movieItems.length})` },
              { id: 'tv', label: `TV Shows (${tvItems.length})` },
              { id: 'anime', label: `Anime (${animeItems.length})` },
              { id: 'people', label: `People (${people.length})` },
              { id: 'collections', label: `Collections (${collections.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={cn(
                'px-3.5 py-1.5 rounded-full font-semibold border cursor-pointer transition-all',
                activeTab === t.id
                  ? 'bg-[#E11D48] text-white border-[#E11D48]'
                  : 'cinema-surface text-[#8E95A5] hover:text-[#F4F1EA]'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {!query.trim() && (
        <p className="py-16 text-center text-sm text-[#8E95A5]">
          Start typing to search across global cinema, series, anime, actors, and franchise sagas.
        </p>
      )}

      {query.trim() && activeTab !== 'people' && activeTab !== 'collections' && visibleTitles.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-editorial text-lg font-bold text-[#F4F1EA]">Titles</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-4">
            {visibleTitles.map((item) => (
              <div
                key={item.id}
                onClick={() => onSelectMovie(item)}
                className="group relative aspect-[2/3] rounded-xl overflow-hidden cinema-surface poster-card cursor-pointer"
              >
                <SafeImage
                  src={item.posterUrl}
                  alt={item.title}
                  fallbackTitle={item.title}
                  aspectRatioClass="w-full h-full"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
                <button
                  type="button"
                  aria-label={`Play ${item.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onPlayMovie(item);
                  }}
                  className="absolute inset-0 m-auto w-10 h-10 rounded-full bg-[#E11D48] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <Play size={16} fill="currentColor" />
                </button>
                <div className="absolute bottom-2 inset-x-2">
                  <p className="text-xs font-bold text-[#F4F1EA] truncate">{item.title}</p>
                  <p className="text-[10px] font-mono text-[#8E95A5] flex items-center gap-1">
                    <Star size={9} className="fill-[#F59E0B] text-[#F59E0B]" />
                    <span>{item.rating.toFixed(1)}</span>
                    <span>•</span>
                    <span>{item.releaseYear}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {(activeTab === 'all' || activeTab === 'people') && people.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-editorial text-lg font-bold text-[#F4F1EA]">People</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-4">
            {people.map((p) => (
              <div
                key={p.id}
                onClick={() => onOpenPerson(p.id)}
                className="group rounded-2xl cinema-surface overflow-hidden cursor-pointer hover:border-[#E11D48]/50"
              >
                <div className="aspect-[3/4] w-full overflow-hidden">
                  <SafeImage
                    src={p.profileUrl}
                    alt={p.name}
                    fallbackTitle={p.name}
                    aspectRatioClass="w-full h-full"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                </div>
                <div className="p-2.5">
                  <p className="text-xs font-bold text-[#F4F1EA] truncate">{p.name}</p>
                  <p className="text-[10px] font-mono text-[#F59E0B]">{p.department}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {(activeTab === 'all' || activeTab === 'collections') && collections.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-editorial text-lg font-bold text-[#F4F1EA]">Franchise Collections</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {collections.map((c) => (
              <div
                key={c.id}
                onClick={() => onOpenCollection(c.id)}
                className="group relative aspect-[16/9] rounded-2xl overflow-hidden cinema-surface cursor-pointer"
              >
                <SafeImage
                  src={c.backdropUrl || c.posterUrl}
                  alt={c.name}
                  fallbackTitle={c.name}
                  aspectRatioClass="w-full h-full"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-transparent" />
                <div className="absolute bottom-3 inset-x-3">
                  <p className="font-editorial text-base font-bold text-[#F4F1EA]">{c.name}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
