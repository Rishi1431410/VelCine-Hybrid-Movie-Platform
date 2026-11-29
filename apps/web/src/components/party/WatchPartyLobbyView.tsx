import { useEffect, useMemo, useState } from 'react';
import { Users, Play, Shield, Wifi, Plus, ArrowRight, Radio, Film, Search, X, Lock, Globe } from 'lucide-react';
import { FeaturedMovie } from '../hero/SpotlightHero';
import { SafeImage } from '../common/SafeImage';

interface WatchPartyLobbyViewProps {
  movies: FeaturedMovie[];
  onJoinRoom: (movie: FeaturedMovie, roomCode: string) => void;
  onHostParty: (movie: FeaturedMovie, isPrivate?: boolean) => void;
}

interface ActiveRoom {
  id: string;
  roomCode: string;
  roomName: string;
  movie: FeaturedMovie;
  hostName: string;
  participantsCount: number;
  maxParticipants: number;
  currentPlaybackSec: number;
  isPrivate: boolean;
}

export function WatchPartyLobbyView({
  movies,
  onJoinRoom,
  onHostParty,
}: WatchPartyLobbyViewProps) {
  const [inputCode, setInputCode] = useState('');
  const [selectedMovieId, setSelectedMovieId] = useState<string>(movies[0]?.id || 'm1');
  const [hostMovieFilter, setHostMovieFilter] = useState('');
  const [partySearchQuery, setPartySearchQuery] = useState('');
  const [privacy, setPrivacy] = useState<'public' | 'private'>('public');
  const [activeRooms, setActiveRooms] = useState<ActiveRoom[]>([]);

  useEffect(() => {
    let active = true;
    fetch('/api/parties')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !Array.isArray(data?.parties)) return;
        const seenCodes = new Set<string>();
        const mapped: ActiveRoom[] = [];
        for (const p of data.parties) {
          const code = String(p.roomCode || '').toUpperCase();
          if (!code || seenCodes.has(code)) continue;
          seenCodes.add(code);
          mapped.push({
            id: p.id,
            roomCode: code,
            roomName: p.movieTitle,
            movie:
              (p.mediaItem && typeof p.mediaItem === 'object' ? p.mediaItem : null) ||
              movies.find((m) => m.id === p.mediaId || m.title === p.movieTitle) ||
              movies[0],
            hostName: p.hostName || 'VelCine Host',
            participantsCount: p.viewers || 1,
            maxParticipants: 20,
            currentPlaybackSec: p.playbackState?.positionSec || 0,
            isPrivate: Boolean(p.isPrivate),
          });
        }
        setActiveRooms(mapped);
      })
      .catch(() => {
        if (active) setActiveRooms([]);
      });
    return () => {
      active = false;
    };
  }, [movies]);

  const filteredHostMovies = useMemo(() => {
    const q = hostMovieFilter.trim().toLowerCase();
    if (!q) return movies;
    return movies.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.genres.some((g) => g.toLowerCase().includes(q))
    );
  }, [movies, hostMovieFilter]);

  useEffect(() => {
    if (filteredHostMovies.length > 0 && !filteredHostMovies.some((m) => m.id === selectedMovieId)) {
      setSelectedMovieId(filteredHostMovies[0].id);
    }
  }, [filteredHostMovies, selectedMovieId]);

  const filteredRooms = useMemo(() => {
    const q = partySearchQuery.trim().toLowerCase();
    if (!q) return activeRooms;
    return activeRooms.filter(
      (r) =>
        r.roomCode.toLowerCase().includes(q) ||
        r.roomName.toLowerCase().includes(q) ||
        r.movie?.title?.toLowerCase().includes(q) ||
        r.hostName.toLowerCase().includes(q)
    );
  }, [activeRooms, partySearchQuery]);

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputCode.trim().toUpperCase();
    if (!clean) return;

    const matched = activeRooms.find((r) => r.roomCode === clean);
    if (matched) {
      onJoinRoom(matched.movie, clean);
      return;
    }

    try {
      const resp = await fetch(`/api/parties/${encodeURIComponent(clean)}`);
      if (resp.ok) {
        const data = await resp.json();
        const foundMovie =
          (data?.party?.mediaItem && typeof data.party.mediaItem === 'object' ? data.party.mediaItem : null) ||
          movies.find((m) => m.id === data?.party?.mediaId || m.title === data?.party?.movieTitle) ||
          movies[0];
        onJoinRoom(foundMovie, clean);
        return;
      }
    } catch {
      // Fallback below
    }
    onJoinRoom(movies[0], clean);
  };

  const handleStartHosting = () => {
    const targetMovie =
      movies.find((m) => m.id === selectedMovieId) ||
      filteredHostMovies[0] ||
      movies[0] || {
        id: 'tmdb_157336',
        title: 'Interstellar',
        overview:
          "A team of explorers travel through a wormhole in space in an attempt to ensure humanity's survival.",
        backdropUrl: 'https://image.tmdb.org/t/p/original/rAiYTPIkgqDchIIqoDlYd71BwrL.jpg',
        posterUrl: 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
        rating: 8.7,
        releaseYear: 2014,
        runtimeMins: 169,
        quality: '4K UHD',
        matchScore: 98,
        genres: ['Adventure', 'Drama', 'Sci-Fi'],
        mediaType: 'movie',
      };
    onHostParty(targetMovie, privacy === 'private');
  };

  const formatTime = (secs: number) => {
    const mSecs = Math.floor(secs || 0);
    const h = Math.floor(mSecs / 3600);
    const m = Math.floor((mSecs % 3600) / 60);
    const s = mSecs % 60;
    return `${h > 0 ? `${h}:` : ''}${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-8 py-10 text-[#F4F1EA] overflow-x-hidden">
      {/* Lobby Header */}
      <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-white/10 pb-6 min-w-0">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <div className="p-1.5 rounded-lg bg-[#E11D48]/15 border border-[#E11D48]/30 text-[#E11D48]">
              <Radio size={17} />
            </div>
            <span className="text-xs font-mono uppercase tracking-widest text-[#E11D48]">
              Synchronized Cinema Theater
            </span>
          </div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-bold tracking-tight text-[#F4F1EA]">
            VelCine Watch Parties
          </h1>
          <p className="text-xs sm:text-sm text-[#8E95A5] mt-1 max-w-2xl">
            Watch movies together in real time with synced playback, live room search, optional voice &amp; camera talk, and party chat.
          </p>
        </div>

        {/* Global Network Relay Stats */}
        <div className="flex items-center gap-3 p-3 rounded-xl bg-[#0D0F14] border border-white/10 text-xs font-mono shrink-0">
          <div className="flex items-center gap-2 text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>Sync Engine: Active</span>
          </div>
          <span className="text-white/20">|</span>
          <span className="text-[#8E95A5]">
            {activeRooms.length} Public {activeRooms.length === 1 ? 'Room' : 'Rooms'}
          </span>
        </div>
      </div>

      {/* Top Action Grid: Join with Code & Create Room */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10 min-w-0">
        {/* Card 1: Join with 6-Character Code */}
        <div className="p-6 rounded-2xl bg-[#12151C] border border-white/10 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center gap-2.5 mb-3">
              <div className="p-2 rounded-xl bg-[#E11D48]/15 text-[#E11D48]">
                <Users size={20} />
              </div>
              <div>
                <h3 className="font-editorial text-lg font-bold text-[#F4F1EA]">
                  Join Existing Theater
                </h3>
                <p className="text-xs text-[#8E95A5]">Enter 6-character invite or public room code</p>
              </div>
            </div>

            <form onSubmit={handleJoinByCode} className="mt-4 flex gap-2">
              <input
                type="text"
                data-testid="party-join-code-input"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                placeholder="e.g. VP-9X2A"
                maxLength={10}
                className="flex-1 px-4 py-3 rounded-xl bg-[#08090C] border border-white/10 font-mono text-sm tracking-wider uppercase text-[#F4F1EA] placeholder-[#8E95A5] focus:outline-none focus:border-[#E11D48]"
              />
              <button
                type="submit"
                disabled={!inputCode.trim()}
                className="px-5 py-3 rounded-xl bg-[#E11D48] text-white text-xs font-semibold hover:bg-rose-600 disabled:opacity-40 transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <span>Join</span>
                <ArrowRight size={14} />
              </button>
            </form>
          </div>

          <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-[#8E95A5]">
            <span>Works on Web, TV &amp; Android</span>
            <span className="text-emerald-400 flex items-center gap-1">
              <Wifi size={12} /> Auto-Sync + Voice Ready
            </span>
          </div>
        </div>

        {/* Card 2: Host New Watch Party */}
        <div className="p-6 rounded-2xl bg-[#12151C] border border-white/10 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center gap-2.5 mb-3">
              <div className="p-2 rounded-xl bg-[#F59E0B]/15 text-[#F59E0B]">
                <Plus size={20} />
              </div>
              <div>
                <h3 className="font-editorial text-lg font-bold text-[#F4F1EA]">
                  Host a New Theater Room
                </h3>
                <p className="text-xs text-[#8E95A5]">Pick a title and invite friends to co-watch</p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-mono text-[#8E95A5]">SELECT MOVIE OR SERIES</label>
                  <span className="text-[10px] font-mono text-[#8E95A5]">{filteredHostMovies.length} titles</span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2 min-w-0">
                  <div className="relative sm:w-36 shrink-0">
                    <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8E95A5]" />
                    <input
                      type="text"
                      value={hostMovieFilter}
                      onChange={(e) => setHostMovieFilter(e.target.value)}
                      placeholder="Filter movie..."
                      className="w-full pl-7 pr-2.5 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] placeholder:text-[#8E95A5] focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                  <select
                    value={selectedMovieId}
                    onChange={(e) => setSelectedMovieId(e.target.value)}
                    className="flex-1 min-w-0 w-full max-w-full truncate px-3 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] focus:outline-none cursor-pointer"
                  >
                    {filteredHostMovies.map((m) => (
                      <option key={m.id} value={m.id} className="bg-[#12151C] text-[#F4F1EA]">
                        {m.title} ({m.releaseYear})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono text-[#8E95A5] mb-1">ROOM VISIBILITY</label>
                <div className="flex items-center gap-1 bg-[#08090C] p-1 rounded-xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => setPrivacy('public')}
                    className={`flex-1 py-1.5 text-xs rounded-lg font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${privacy === 'public' ? 'bg-white/10 text-[#F4F1EA]' : 'text-[#8E95A5]'
                      }`}
                  >
                    <Globe size={12} />
                    <span>Public (Searchable)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrivacy('private')}
                    className={`flex-1 py-1.5 text-xs rounded-lg font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${privacy === 'private' ? 'bg-white/10 text-[#F4F1EA]' : 'text-[#8E95A5]'
                      }`}
                  >
                    <Lock size={12} />
                    <span>Invite Only</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between">
            <span className="text-xs text-[#8E95A5] flex items-center gap-1">
              <Shield size={12} /> Host Authority Controls
            </span>
            <button
              type="button"
              onClick={handleStartHosting}
              className="px-4 py-2 rounded-xl bg-[#F59E0B] text-[#08090C] text-xs font-semibold hover:bg-amber-400 transition-colors cursor-pointer"
            >
              Spawn Theater
            </button>
          </div>
        </div>
      </div>

      {/* Active Public Watch Parties Rail + Search Bar */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="font-editorial text-xl font-bold text-[#F4F1EA]">
              Public Watch Parties ({filteredRooms.length})
            </h2>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500/15 text-[#E11D48] border border-rose-500/30">
              LIVE
            </span>
          </div>

          {/* Search Public Rooms by Code, Movie Name, or Host */}
          <div className="relative w-full sm:w-80">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E95A5]" />
            <input
              type="text"
              data-testid="party-search-input"
              value={partySearchQuery}
              onChange={(e) => setPartySearchQuery(e.target.value)}
              placeholder="Search party by room code or movie name..."
              className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-[#12151C] border border-white/10 text-xs text-[#F4F1EA] placeholder:text-[#8E95A5] focus:outline-none focus:border-[#E11D48]"
            />
            {partySearchQuery && (
              <button
                type="button"
                aria-label="Clear party search"
                onClick={() => setPartySearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {filteredRooms.length === 0 ? (
          <div className="py-14 text-center rounded-2xl bg-[#12151C] border border-white/10 space-y-2">
            <Users size={28} className="mx-auto text-[#8E95A5]/50" />
            <h3 className="text-sm font-semibold text-[#F4F1EA]">
              {partySearchQuery.trim()
                ? `No public parties match "${partySearchQuery.trim()}"`
                : 'No Public Watch Parties Active'}
            </h3>
            <p className="text-xs text-[#8E95A5]">
              {partySearchQuery.trim()
                ? 'Try another movie name, host name, or enter an invite code above.'
                : 'Host a public synchronized room above or join with a 6-character code.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {filteredRooms.map((room) => (
              <div
                key={room.roomCode}
                data-testid={`party-room-card-${room.roomCode}`}
                className="flex flex-col rounded-2xl bg-[#12151C] border border-white/10 overflow-hidden hover:border-white/25 transition-colors"
              >
                <div className="relative h-36 w-full overflow-hidden bg-[#1A1D26]">
                  <SafeImage
                    src={room.movie?.backdropUrl || room.movie?.posterUrl || ''}
                    alt={room.movie?.title || room.roomName}
                    fallbackTitle={room.roomName}
                    aspectRatioClass="w-full h-full"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#12151C] via-[#12151C]/40 to-transparent" />

                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#E11D48] text-white">
                      LIVE
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-black/75 text-[#F4F1EA]">
                      {room.roomCode}
                    </span>
                  </div>

                  <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-black/75 text-emerald-400 border border-white/10 flex items-center gap-1">
                    <Wifi size={10} />
                    Synced
                  </div>
                </div>

                <div className="p-4 flex flex-col flex-1 justify-between">
                  <div>
                    <h3 className="font-editorial text-base font-bold text-[#F4F1EA] truncate">
                      {room.roomName}
                    </h3>
                    <p className="text-xs text-[#8E95A5] flex items-center gap-1 mt-0.5 truncate">
                      <Film size={12} className="shrink-0" />
                      <span className="truncate">{room.movie?.title || room.roomName}</span>
                    </p>

                    <div className="mt-3 flex items-center justify-between text-xs text-[#8E95A5] font-mono-numbers">
                      <span>
                        Host: <strong className="text-[#F4F1EA] font-normal">{room.hostName}</strong>
                      </span>
                      <span>Synced at {formatTime(room.currentPlaybackSec)}</span>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs text-[#8E95A5]">
                      <Users size={13} className="text-[#E11D48]" />
                      <span className="font-mono-numbers">
                        {room.participantsCount}/{room.maxParticipants}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onJoinRoom(room.movie, room.roomCode)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#E11D48] text-white text-xs font-semibold hover:bg-rose-600 transition-colors cursor-pointer flex items-center gap-1"
                    >
                      <Play size={11} fill="currentColor" />
                      <span>Join Room</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
