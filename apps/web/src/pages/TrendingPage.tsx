import { useEffect, useState } from 'react';
import { Flame, Play, Users, Star } from 'lucide-react';
import { FeaturedMovie } from '../components/hero/SpotlightHero';
import { SafeImage } from '../components/common/SafeImage';
import { VelCineLoader } from '../components/common/VelCineLoader';
import { CatalogClient } from '../services/catalogClient';
import { cn } from '../lib/utils';

interface TrendingPageProps {
  onSelectMovie: (movie: FeaturedMovie) => void;
  onPlayMovie: (movie: FeaturedMovie) => void;
  onStartWatchParty: (movie: FeaturedMovie) => void;
}

export function TrendingPage({
  onSelectMovie,
  onPlayMovie,
  onStartWatchParty,
}: TrendingPageProps) {
  const [windowMode, setWindowMode] = useState<'day' | 'week'>('day');
  const [mediaType, setMediaType] = useState<'all' | 'movie' | 'tv' | 'anime'>('all');
  const [items, setItems] = useState<FeaturedMovie[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    CatalogClient.fetchTrendingPage({ window: windowMode, mediaType })
      .then((res) => {
        if (active) setItems(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [windowMode, mediaType]);

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-widest text-[#F59E0B]">
            <Flame size={12} className="fill-[#F59E0B]" />
            Real-Time Velocity Charts
          </span>
          <h1 className="font-editorial text-3xl sm:text-4xl font-extrabold text-[#F4F1EA] mt-1">
            {windowMode === 'day' ? 'Trending Today' : 'Trending This Week'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Today vs Week */}
          <div className="flex items-center gap-1 p-1 rounded-full cinema-surface text-xs">
            <button
              type="button"
              onClick={() => setWindowMode('day')}
              className={cn(
                'px-3.5 py-1.5 rounded-full font-semibold cursor-pointer transition-all',
                windowMode === 'day' ? 'bg-[#F4F1EA] text-[#08090C]' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
              )}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setWindowMode('week')}
              className={cn(
                'px-3.5 py-1.5 rounded-full font-semibold cursor-pointer transition-all',
                windowMode === 'week' ? 'bg-[#F4F1EA] text-[#08090C]' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
              )}
            >
              This Week
            </button>
          </div>

          {/* Filter: All / Movies / TV Shows / Anime */}
          <div className="flex items-center gap-1 p-1 rounded-full cinema-surface text-xs">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'movie', label: 'Movies' },
                { id: 'tv', label: 'TV Shows' },
                { id: 'anime', label: 'Anime' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMediaType(tab.id)}
                className={cn(
                  'px-3 py-1.5 rounded-full font-semibold cursor-pointer transition-all',
                  mediaType === tab.id ? 'bg-[#E11D48] text-white' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <VelCineLoader mode="page" className="min-h-[380px]" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {items.slice(0, 20).map((item, idx) => {
            const rank = item.rank || idx + 1;
            return (
              <div
                key={item.id}
                onClick={() => onSelectMovie(item)}
                className="group relative rounded-2xl cinema-surface overflow-hidden hover:border-[#E11D48]/50 transition-all cursor-pointer flex gap-3.5 p-3"
              >
                <div className="relative w-20 sm:w-24 aspect-[2/3] rounded-xl overflow-hidden shrink-0">
                  <SafeImage
                    src={item.posterUrl}
                    alt={item.title}
                    fallbackTitle={item.title}
                    aspectRatioClass="w-full h-full"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-[#E11D48] text-white font-editorial text-xs font-black shadow-lg">
                    #{rank}
                  </div>
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                  <div>
                    <h3 className="font-editorial text-sm font-bold text-[#F4F1EA] line-clamp-2 group-hover:text-[#E11D48] transition-colors">
                      {item.title}
                    </h3>
                    <div className="flex items-center gap-1.5 text-[11px] font-mono-numbers text-[#8E95A5] mt-1">
                      <Star size={10} className="fill-[#F59E0B] text-[#F59E0B]" />
                      <span className="text-[#F4F1EA] font-semibold">{item.rating.toFixed(1)}</span>
                      <span>•</span>
                      <span>{item.releaseYear}</span>
                    </div>
                    <p className="text-[11px] text-[#8E95A5] line-clamp-2 mt-1.5">
                      {item.overview}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayMovie(item);
                      }}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F4F1EA] hover:bg-white text-[#08090C] font-bold text-[11px] cursor-pointer"
                    >
                      <Play size={10} fill="currentColor" />
                      <span>Watch</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartWatchParty(item);
                      }}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[#F4F1EA] text-[11px] cursor-pointer"
                    >
                      <Users size={10} />
                      <span>Party</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
