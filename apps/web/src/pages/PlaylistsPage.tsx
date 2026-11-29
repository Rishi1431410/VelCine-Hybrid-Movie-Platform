import { useEffect, useState } from 'react';
import { ArrowLeft, ListMusic, Play, Plus, Sparkles, Trash2, Users } from 'lucide-react';
import { FeaturedMovie } from '../components/hero/SpotlightHero';
import { SafeImage } from '../components/common/SafeImage';
import { VelCineLoader } from '../components/common/VelCineLoader';
import { CatalogClient } from '../services/catalogClient';

export interface VelCinePlaylist {
  id: string;
  title: string;
  description: string;
  curator: string;
  moodTag: string;
  isCustom?: boolean;
  items: FeaturedMovie[];
}

const CUSTOM_PLAYLISTS_KEY = 'velcine_custom_playlists_v1';

interface PlaylistsPageProps {
  selectedPlaylistId?: string | null;
  availableCatalog?: FeaturedMovie[];
  onOpenPlaylist: (id: string) => void;
  onBackToPlaylists: () => void;
  onSelectMovie: (movie: FeaturedMovie) => void;
  onPlayMovie: (movie: FeaturedMovie) => void;
  onStartWatchParty: (movie: FeaturedMovie) => void;
  onOpenSyncAI: () => void;
}

export function PlaylistsPage({
  selectedPlaylistId,
  availableCatalog = [],
  onOpenPlaylist,
  onBackToPlaylists,
  onSelectMovie,
  onPlayMovie,
  onStartWatchParty,
  onOpenSyncAI,
}: PlaylistsPageProps) {
  const [editorial, setEditorial] = useState<VelCinePlaylist[]>([]);
  const [customPlaylists, setCustomPlaylists] = useState<VelCinePlaylist[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = window.localStorage.getItem(CUSTOM_PLAYLISTS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [newTitle, setNewTitle] = useState('');
  const [newMood, setNewMood] = useState('Custom Marathon');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    CatalogClient.fetchEditorialPlaylists()
      .then((res) => {
        if (active) setEditorial(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const persistCustom = (next: VelCinePlaylist[]) => {
    setCustomPlaylists(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(CUSTOM_PLAYLISTS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
    }
  };

  const handleCreatePlaylist = () => {
    if (!newTitle.trim()) return;
    const created: VelCinePlaylist = {
      id: `custom_${Date.now()}`,
      title: newTitle.trim(),
      description: 'Personal watch party & weekend queue.',
      curator: 'You',
      moodTag: newMood,
      isCustom: true,
      items: availableCatalog.slice(0, 4),
    };
    persistCustom([created, ...customPlaylists]);
    setNewTitle('');
  };

  const allPlaylists = [...customPlaylists, ...editorial];
  const activePlaylist = selectedPlaylistId
    ? allPlaylists.find((p) => p.id === selectedPlaylistId) || null
    : null;

  if (selectedPlaylistId) {
    if (!activePlaylist && loading) {
      return <VelCineLoader mode="page" className="min-h-[420px]" />;
    }

    if (!activePlaylist) {
      return (
        <div className="max-w-5xl mx-auto px-6 py-16 text-center space-y-4">
          <p className="text-sm text-[#8E95A5]">Playlist not found.</p>
          <button
            type="button"
            onClick={onBackToPlaylists}
            className="px-4 py-2 rounded-full bg-white/10 text-xs font-semibold text-[#F4F1EA] cursor-pointer"
          >
            Back to Playlists
          </button>
        </div>
      );
    }

    return (
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 space-y-6 animate-fade-in">
        <button
          type="button"
          onClick={onBackToPlaylists}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full cinema-surface text-xs font-medium text-[#F4F1EA] hover:bg-white/10 cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>All Playlists</span>
        </button>

        <div className="p-6 rounded-3xl cinema-surface flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E11D48]/20 text-[#E11D48] text-[10px] font-mono font-bold uppercase">
              {activePlaylist.moodTag} • Curated by {activePlaylist.curator}
            </span>
            <h1 className="font-editorial text-2xl sm:text-4xl font-extrabold text-[#F4F1EA]">
              {activePlaylist.title}
            </h1>
            <p className="text-xs sm:text-sm text-[#8E95A5] max-w-xl">{activePlaylist.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {activePlaylist.items[0] && (
              <button
                type="button"
                onClick={() => onStartWatchParty(activePlaylist.items[0])}
                className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#E11D48] hover:bg-[#be123c] text-white text-xs font-bold cursor-pointer"
              >
                <Users size={14} />
                <span>Queue All into Watch Party</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenSyncAI}
              className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#F59E0B] text-[#08090C] text-xs font-bold cursor-pointer"
            >
              <Sparkles size={14} />
              <span>Generate Playlist with Sync AI</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5">
          {activePlaylist.items.map((item) => (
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
                className="absolute inset-0 m-auto w-11 h-11 rounded-full bg-[#E11D48] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              >
                <Play size={16} fill="currentColor" />
              </button>
              <div className="absolute bottom-2.5 inset-x-2.5">
                <p className="text-xs font-bold text-[#F4F1EA] truncate">{item.title}</p>
                <p className="text-[10px] font-mono text-[#8E95A5]">
                  {item.releaseYear} • {item.rating.toFixed(1)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-widest text-[#F59E0B]">
            <ListMusic size={12} />
            Curated &amp; Personal Marathons
          </span>
          <h1 className="font-editorial text-3xl sm:text-4xl font-extrabold text-[#F4F1EA] mt-1">
            Playlists
          </h1>
          <p className="text-xs text-[#8E95A5] mt-1">
            Editorial mood collections and your synced personal watch queues.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSyncAI}
          className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F59E0B] hover:bg-amber-400 text-[#08090C] font-bold text-xs cursor-pointer shrink-0"
        >
          <Sparkles size={14} />
          <span>Generate Playlist with Sync AI</span>
        </button>
      </div>

      {/* Create Custom Playlist Row */}
      <div className="p-4 rounded-2xl cinema-surface flex flex-col sm:flex-row items-center gap-3">
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="New playlist title (e.g. Friday Thriller Night)..."
          className="flex-1 w-full px-4 py-2 rounded-full bg-black/50 border border-white/10 text-xs text-[#F4F1EA] placeholder:text-[#8E95A5] focus:outline-none focus:border-[#E11D48]"
        />
        <select
          value={newMood}
          onChange={(e) => setNewMood(e.target.value)}
          className="px-3.5 py-2 rounded-full bg-black/50 border border-white/10 text-xs text-[#F4F1EA] focus:outline-none"
        >
          <option value="Custom Marathon">Custom Marathon</option>
          <option value="Date Night">Date Night</option>
          <option value="Weekend Binge">Weekend Binge</option>
          <option value="Sci-Fi Club">Sci-Fi Club</option>
        </select>
        <button
          type="button"
          onClick={handleCreatePlaylist}
          className="flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#E11D48] hover:bg-[#be123c] text-white text-xs font-bold cursor-pointer shrink-0"
        >
          <Plus size={14} />
          <span>New Playlist</span>
        </button>
      </div>

      {loading ? (
        <VelCineLoader mode="page" className="min-h-[380px]" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {allPlaylists.map((pl) => (
            <div
              key={pl.id}
              onClick={() => onOpenPlaylist(pl.id)}
              className="group rounded-2xl cinema-surface p-5 hover:border-[#E11D48]/50 transition-all cursor-pointer flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#F59E0B]">
                    {pl.moodTag} • {pl.items.length} Titles
                  </span>
                  <h3 className="font-editorial text-xl font-bold text-[#F4F1EA] group-hover:text-[#E11D48] mt-1">
                    {pl.title}
                  </h3>
                  <p className="text-xs text-[#8E95A5] mt-1">{pl.description}</p>
                </div>
                {pl.isCustom && (
                  <button
                    type="button"
                    aria-label="Delete playlist"
                    onClick={(e) => {
                      e.stopPropagation();
                      persistCustom(customPlaylists.filter((c) => c.id !== pl.id));
                    }}
                    className="p-1.5 rounded-full hover:bg-white/10 text-[#8E95A5] hover:text-[#E11D48] cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 overflow-hidden">
                {pl.items.slice(0, 5).map((item) => (
                  <div key={item.id} className="w-16 aspect-[2/3] rounded-lg overflow-hidden shrink-0 border border-white/10">
                    <SafeImage
                      src={item.posterUrl}
                      alt={item.title}
                      fallbackTitle={item.title}
                      aspectRatioClass="w-full h-full"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
