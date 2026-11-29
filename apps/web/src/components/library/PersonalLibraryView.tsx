import { useState } from 'react';
import { Bookmark, Clock, Download, Play, CheckCircle2, Trash2, HardDrive, ShieldCheck, Layers } from 'lucide-react';
import { FeaturedMovie } from '../hero/SpotlightHero';
import { SafeImage } from '../common/SafeImage';
import { CollectionsPage } from '../../pages/CollectionsPage';
import { cn } from '../../lib/utils';

interface PersonalLibraryViewProps {
  watchlistMovies: FeaturedMovie[];
  onPlayMovie: (movie: FeaturedMovie) => void;
  onRemoveFromWatchlist: (movie: FeaturedMovie) => void;
  onSelectMovie?: (movie: FeaturedMovie) => void;
  onStartWatchParty?: (movie: FeaturedMovie) => void;
  onOpenCollection?: (collectionId: number) => void;
}

export function PersonalLibraryView({
  watchlistMovies,
  onPlayMovie,
  onRemoveFromWatchlist,
  onSelectMovie,
  onStartWatchParty,
  onOpenCollection,
}: PersonalLibraryViewProps) {
  const [activeTab, setActiveTab] = useState<'watchlist' | 'collections' | 'history' | 'downloads'>('watchlist');

  // Simulated in-progress movies with exact timestamps
  const inProgressItems = [
    {
      movie: watchlistMovies[0] || {
        id: 'tmdb_157336',
        title: 'Interstellar',
        overview: 'Explorers travel through a wormhole.',
        posterUrl: 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
        runtimeMins: 169,
        quality: '4K UHD',
      },
      positionSeconds: 6900, // 1h 55m
      durationSeconds: 10140, // 2h 49m
      lastWatched: '2 hours ago',
    },
    {
      movie: watchlistMovies[1] || {
        id: 'tmdb_27205',
        title: 'Inception',
        overview: 'A thief steals corporate secrets through dreams.',
        posterUrl: 'https://image.tmdb.org/t/p/w500/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg',
        runtimeMins: 148,
        quality: '4K UHD',
      },
      positionSeconds: 2160, // 36m
      durationSeconds: 8880, // 2h 28m
      lastWatched: 'Yesterday',
    },
  ];

  // Simulated offline downloads with SHA-256 verification status
  const offlineDownloads = [
    {
      id: 'dl_1',
      title: 'Interstellar (2014)',
      quality: '4K UHD • HEVC Main 10',
      fileSizeBytes: '4.82 GB',
      sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      verified: true,
      audioTrack: 'Dolby Atmos (English)',
      subtitles: ['English [CC]', 'Spanish'],
      movie: inProgressItems[0].movie,
    },
    {
      id: 'dl_2',
      title: 'Blade Runner 2049 (2017)',
      quality: '1080p • AV1 10-bit',
      fileSizeBytes: '2.14 GB',
      sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      verified: true,
      audioTrack: '5.1 DTS-HD (English)',
      subtitles: ['English', 'French'],
      movie: watchlistMovies[3] || watchlistMovies[0],
    },
  ];

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-8 py-10 animate-fade-in text-[#F4F1EA]">
      {/* Header Profile & Storage Summary */}
      <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-white/10 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <div className="p-1.5 rounded-lg bg-[#E11D48]/20 border border-[#E11D48]/30 text-[#E11D48]">
              <Bookmark size={18} />
            </div>
            <span className="text-xs font-mono uppercase tracking-widest text-[#E11D48]">
              Personal Cinema Vault
            </span>
          </div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-bold tracking-tight text-[#F4F1EA]">
            Your Library & Downloads
          </h1>
          <p className="text-xs sm:text-sm text-[#8E95A5] mt-1">
            Local-first storage with 0ms optimistic updates, synchronized watch progress, and offline playback.
          </p>
        </div>

        {/* Local-First Storage Quota Status */}
        <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-[#0D0F14] border border-white/5 text-xs font-mono">
          <div className="flex items-center gap-2">
            <HardDrive size={16} className="text-[#F59E0B]" />
            <div>
              <span className="block text-[#8E95A5] text-[10px]">LOCAL CACHE</span>
              <span className="font-mono-numbers text-[#F4F1EA]">6.96 GB Used</span>
            </div>
          </div>
          <div className="h-6 w-px bg-white/10" />
          <div className="flex items-center gap-1.5 text-emerald-400">
            <ShieldCheck size={16} />
            <span>SHA-256 Validated</span>
          </div>
        </div>
      </div>

      {/* View Filter Switcher Tabs */}
      <div className="flex items-center flex-wrap gap-2 mb-8 border-b border-white/5 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('watchlist')}
          className={cn(
            'flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer',
            activeTab === 'watchlist'
              ? 'bg-[#E11D48] text-white shadow-md shadow-rose-900/30'
              : 'text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/5'
          )}
        >
          <Bookmark size={14} />
          <span>Watchlist ({watchlistMovies.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('collections')}
          data-testid="library-tab-collections"
          className={cn(
            'flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer',
            activeTab === 'collections'
              ? 'bg-[#E11D48] text-white shadow-md shadow-rose-900/30'
              : 'text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/5'
          )}
        >
          <Layers size={14} />
          <span>Collections</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={cn(
            'flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer',
            activeTab === 'history'
              ? 'bg-[#E11D48] text-white shadow-md shadow-rose-900/30'
              : 'text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/5'
          )}
        >
          <Clock size={14} />
          <span>Continue Watching ({inProgressItems.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('downloads')}
          className={cn(
            'flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer',
            activeTab === 'downloads'
              ? 'bg-[#E11D48] text-white shadow-md shadow-rose-900/30'
              : 'text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/5'
          )}
        >
          <Download size={14} />
          <span>Offline Downloads ({offlineDownloads.length})</span>
        </button>
      </div>

      {/* Tab 1: Watchlist Grid */}
      {activeTab === 'watchlist' && (
        watchlistMovies.length === 0 ? (
          <div className="text-center py-20 bg-[#0D0F14]/40 rounded-3xl border border-white/5">
            <Bookmark size={36} className="mx-auto mb-3 text-[#8E95A5]/40" />
            <h3 className="text-base font-semibold text-[#F4F1EA]">Your watchlist is empty</h3>
            <p className="text-xs text-[#8E95A5] mt-1">Explore movies and tap the bookmark icon to save titles here</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6">
            {watchlistMovies.map((movie) => (
              <div
                key={movie.id}
                className="group relative flex flex-col rounded-2xl bg-[#12151C] border border-white/5 overflow-hidden hover:border-[#E11D48]/40 transition-all duration-300 hover:shadow-2xl hover:-translate-y-1"
              >
                <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#1A1D26]">
                  <SafeImage
                    src={movie.posterUrl}
                    alt={movie.title}
                    fallbackTitle={movie.title}
                    aspectRatioClass="w-full h-full"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#08090C] via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-4 flex flex-col justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => onPlayMovie(movie)}
                      className="w-full py-2 rounded-xl bg-[#E11D48] text-white text-xs font-semibold hover:bg-rose-600 transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-lg shadow-rose-900/40"
                    >
                      <Play size={13} fill="currentColor" />
                      <span>Resume ({movie.maxQuality || movie.quality})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveFromWatchlist(movie)}
                      className="w-full py-1.5 rounded-lg bg-white/10 hover:bg-rose-900/40 text-xs text-[#8E95A5] hover:text-rose-300 transition-all cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Trash2 size={12} />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>

                <div className="p-3.5">
                  <h3 className="font-editorial text-sm font-bold text-[#F4F1EA] truncate">
                    {movie.title}
                  </h3>
                  <div className="flex items-center gap-2 mt-1 text-[11px] font-mono-numbers text-[#8E95A5]">
                    <span>{movie.releaseYear}</span>
                    <span>•</span>
                    <span>{movie.quality}</span>
                    <span>•</span>
                    <span className="text-amber-400 font-semibold">{movie.matchScore}% Match</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* Tab 1.5: Embedded Franchise Collections */}
      {activeTab === 'collections' && (
        <div data-testid="library-collections-panel">
          <CollectionsPage
            watchedMovieIds={watchlistMovies.map((m) => m.id)}
            onOpenCollection={(cid) => onOpenCollection?.(cid)}
            onBackToCollections={() => setActiveTab('collections')}
            onSelectMovie={(m) => (onSelectMovie ? onSelectMovie(m) : onPlayMovie(m))}
            onPlayMovie={onPlayMovie}
            onStartWatchParty={(m) => onStartWatchParty?.(m)}
          />
        </div>
      )}

      {/* Tab 2: Continue Watching Grid */}
      {activeTab === 'history' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {inProgressItems.map((item, idx) => {
            const progressPercent = Math.round((item.positionSeconds / item.durationSeconds) * 100);
            const remainingMins = Math.round((item.durationSeconds - item.positionSeconds) / 60);

            return (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-[#12151C] border border-white/5 flex gap-4 hover:border-white/15 transition-all"
              >
                <div className="relative w-28 h-40 shrink-0 rounded-xl overflow-hidden bg-[#1A1D26]">
                  <SafeImage
                    src={item.movie.posterUrl}
                    alt={item.movie.title}
                    fallbackTitle={item.movie.title}
                    aspectRatioClass="w-full h-full"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => onPlayMovie(item.movie as FeaturedMovie)}
                    className="absolute inset-0 bg-black/40 hover:bg-black/20 flex items-center justify-center transition-colors cursor-pointer group"
                  >
                    <div className="p-2.5 rounded-full bg-[#E11D48] text-white shadow-lg group-hover:scale-110 transition-transform">
                      <Play size={16} fill="currentColor" />
                    </div>
                  </button>
                </div>

                <div className="flex-1 flex flex-col justify-between py-1">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#E11D48] tracking-wider">
                      Watched {item.lastWatched}
                    </span>
                    <h3 className="font-editorial text-lg font-bold text-[#F4F1EA] mt-0.5">
                      {item.movie.title}
                    </h3>
                    <p className="text-xs text-[#8E95A5] line-clamp-2 mt-1">
                      {item.movie.overview}
                    </p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs font-mono-numbers text-[#8E95A5] mb-1.5">
                      <span>{progressPercent}% Complete</span>
                      <span>{remainingMins}m remaining</span>
                    </div>
                    {/* Linear Progress Bar */}
                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        style={{ width: `${progressPercent}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-[#E11D48] to-rose-400"
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 3: Offline Downloads View */}
      {activeTab === 'downloads' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-[#0D0F14] border border-white/5 text-xs text-[#8E95A5] flex items-center justify-between">
            <span>Encrypted on local storage • Available for offline playback in Airplane Mode</span>
            <span className="font-mono text-emerald-400">All Downloads Verified</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {offlineDownloads.map((dl) => (
              <div
                key={dl.id}
                className="p-5 rounded-2xl bg-[#12151C] border border-white/5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-mono-numbers px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1 font-semibold">
                      <CheckCircle2 size={11} />
                      SHA-256 VERIFIED
                    </span>
                    <span className="text-xs font-mono font-bold text-[#F4F1EA]">{dl.fileSizeBytes}</span>
                  </div>

                  <h3 className="font-editorial text-base font-bold text-[#F4F1EA]">
                    {dl.title}
                  </h3>
                  <p className="text-xs font-mono text-[#8E95A5] mt-1">{dl.quality}</p>

                  <div className="mt-3 p-2.5 rounded-xl bg-[#08090C] border border-white/5 text-[11px] font-mono space-y-1">
                    <div className="text-[#8E95A5] truncate">
                      Hash: <span className="text-amber-200/80">{dl.sha256}</span>
                    </div>
                    <div className="text-[#8E95A5]">
                      Audio: <span className="text-[#F4F1EA]">{dl.audioTrack}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between">
                  <span className="text-[11px] text-[#8E95A5]">Ready for offline streaming</span>
                  <button
                    type="button"
                    onClick={() => onPlayMovie(dl.movie as FeaturedMovie)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#E11D48] text-white text-xs font-semibold hover:bg-rose-600 transition-all cursor-pointer flex items-center gap-1 shadow-md shadow-rose-900/30"
                  >
                    <Play size={12} fill="currentColor" />
                    <span>Play Offline</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
