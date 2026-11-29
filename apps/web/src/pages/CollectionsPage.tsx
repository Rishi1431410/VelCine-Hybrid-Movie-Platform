import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Layers, Play, Search, Users, Star } from 'lucide-react';
import { FeaturedMovie } from '../components/hero/SpotlightHero';
import { SafeImage } from '../components/common/SafeImage';
import { VelCineLoader } from '../components/common/VelCineLoader';
import { CatalogClient, CollectionSummary } from '../services/catalogClient';

interface CollectionsPageProps {
  selectedCollectionId?: string | number | null;
  watchedMovieIds?: string[];
  onOpenCollection: (collectionId: number) => void;
  onBackToCollections: () => void;
  onSelectMovie: (movie: FeaturedMovie) => void;
  onPlayMovie: (movie: FeaturedMovie) => void;
  onStartWatchParty: (movie: FeaturedMovie) => void;
}

export function CollectionsPage({
  selectedCollectionId,
  watchedMovieIds = [],
  onOpenCollection,
  onBackToCollections,
  onSelectMovie,
  onPlayMovie,
  onStartWatchParty,
}: CollectionsPageProps) {
  const [collections, setCollections] = useState<CollectionSummary[]>([]);
  const [detail, setDetail] = useState<(CollectionSummary & { parts: FeaturedMovie[] }) | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (selectedCollectionId) {
      setLoading(true);
      CatalogClient.fetchCollectionDetail(selectedCollectionId)
        .then((res) => {
          if (active) setDetail(res);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      setDetail(null);
      setLoading(true);
      const timer = setTimeout(() => {
        CatalogClient.fetchCollections(query)
          .then((res) => {
            if (active) setCollections(res);
          })
          .finally(() => {
            if (active) setLoading(false);
          });
      }, 200);
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }
    return () => {
      active = false;
    };
  }, [selectedCollectionId, query]);

  if (selectedCollectionId) {
    if (loading) {
      return <VelCineLoader mode="page" className="min-h-[420px]" />;
    }

    if (!detail) {
      return (
        <div className="max-w-5xl mx-auto px-6 py-16 text-center space-y-4">
          <p className="text-sm text-[#8E95A5]">Collection details unavailable right now.</p>
          <button
            type="button"
            onClick={onBackToCollections}
            className="px-4 py-2 rounded-full bg-white/10 text-xs font-semibold text-[#F4F1EA] cursor-pointer"
          >
            Back to Collections
          </button>
        </div>
      );
    }

    const watchedSet = new Set(watchedMovieIds);
    const watchedCount = detail.parts.filter((p) => watchedSet.has(p.id)).length;
    const progressPct = detail.parts.length > 0 ? Math.round((watchedCount / detail.parts.length) * 100) : 0;

    return (
      <div className="w-full min-h-screen pb-16 animate-fade-in">
        {/* Franchise Banner */}
        <div className="relative w-full min-h-[380px] flex items-end pt-20 pb-10 px-6 sm:px-12 lg:px-20 overflow-hidden">
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${detail.backdropUrl})` }}
          >
            <div className="absolute inset-0 bg-gradient-to-t from-[#08090C] via-[#08090C]/70 to-[#08090C]/35" />
          </div>

          <button
            type="button"
            onClick={onBackToCollections}
            className="absolute top-20 left-6 sm:left-12 lg:left-20 z-20 flex items-center gap-2 px-3.5 py-2 rounded-full bg-black/65 hover:bg-black/85 border border-white/10 text-xs font-medium text-[#F4F1EA] cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>All Collections</span>
          </button>

          <div className="relative z-10 max-w-4xl space-y-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-widest text-[#F59E0B]">
              <Layers size={12} />
              Franchise Marathon • {detail.parts.length} Films
            </span>
            <h1 className="font-editorial text-3xl sm:text-5xl font-extrabold text-[#F4F1EA]">
              {detail.name}
            </h1>
            {detail.overview && (
              <p className="text-xs sm:text-sm text-[#F4F1EA]/80 max-w-2xl line-clamp-3">
                {detail.overview}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <div className="flex items-center gap-3 px-4 py-2 rounded-full cinema-surface text-xs font-mono">
                <CheckCircle2 size={14} className="text-emerald-400" />
                <span>
                  {watchedCount} / {detail.parts.length} Watched ({progressPct}%)
                </span>
              </div>
              {detail.parts[0] && (
                <button
                  type="button"
                  onClick={() => onStartWatchParty(detail.parts[0])}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#E11D48] hover:bg-[#be123c] text-white text-xs font-bold cursor-pointer shadow-lg"
                >
                  <Users size={14} />
                  <span>Start Franchise Watch Party</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Chronological Timeline */}
        <div className="max-w-6xl mx-auto px-4 sm:px-8 mt-8 space-y-4">
          <h2 className="font-editorial text-xl font-bold text-[#F4F1EA]">
            Chronological Film Timeline
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {detail.parts.map((part, idx) => (
              <div
                key={part.id}
                onClick={() => onSelectMovie(part)}
                className="group rounded-2xl cinema-surface overflow-hidden hover:border-[#E11D48]/50 transition-all cursor-pointer flex gap-3.5 p-3"
              >
                <div className="relative w-24 aspect-[2/3] rounded-xl overflow-hidden shrink-0">
                  <SafeImage
                    src={part.posterUrl}
                    alt={part.title}
                    fallbackTitle={part.title}
                    aspectRatioClass="w-full h-full"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono font-bold text-[#F4F1EA]">
                    Part {idx + 1}
                  </span>
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between py-1">
                  <div>
                    <h3 className="font-editorial text-sm font-bold text-[#F4F1EA] line-clamp-2 group-hover:text-[#E11D48]">
                      {part.title}
                    </h3>
                    <div className="flex items-center gap-2 text-[11px] font-mono-numbers text-[#8E95A5] mt-1">
                      <span>{part.releaseYear}</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1 text-[#F59E0B]">
                        <Star size={10} className="fill-[#F59E0B]" />
                        {part.rating.toFixed(1)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#8E95A5] line-clamp-2 mt-1.5">{part.overview}</p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlayMovie(part);
                    }}
                    className="self-start flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F1EA] hover:bg-white text-[#08090C] text-[11px] font-bold cursor-pointer mt-2"
                  >
                    <Play size={10} fill="currentColor" />
                    <span>Watch Part {idx + 1}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#F59E0B]">
            Cinematic Universes &amp; Sagas
          </span>
          <h1 className="font-editorial text-3xl sm:text-4xl font-extrabold text-[#F4F1EA] mt-1">
            Franchise Collections
          </h1>
        </div>

        <div className="relative w-full md:w-72">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E95A5]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search collections (e.g. Avengers, Dune)..."
            className="w-full pl-9 pr-4 py-2 rounded-full cinema-surface text-xs text-[#F4F1EA] placeholder:text-[#8E95A5] focus:outline-none focus:border-[#E11D48]"
          />
        </div>
      </div>

      {loading ? (
        <VelCineLoader mode="page" className="min-h-[380px]" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {collections.map((col) => (
            <div
              key={col.id}
              onClick={() => onOpenCollection(col.id)}
              className="group relative aspect-[16/9] rounded-2xl overflow-hidden cinema-surface cursor-pointer shadow-lg hover:border-[#E11D48]/50 transition-all"
            >
              <SafeImage
                src={col.backdropUrl || col.posterUrl}
                alt={col.name}
                fallbackTitle={col.name}
                aspectRatioClass="w-full h-full"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-4 space-y-1">
                {col.partsCount > 0 && (
                  <span className="inline-block px-2 py-0.5 rounded bg-[#E11D48] text-white text-[10px] font-mono font-bold">
                    {col.partsCount} Movies
                  </span>
                )}
                <h3 className="font-editorial text-lg font-bold text-[#F4F1EA] group-hover:text-[#F59E0B] transition-colors">
                  {col.name}
                </h3>
                <p className="text-xs text-[#8E95A5] line-clamp-2">{col.overview}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
