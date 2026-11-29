import { useEffect, useState } from 'react';
import { ArrowLeft, Calendar, Film, MapPin, Play, Star, Users } from 'lucide-react';
import { FeaturedMovie } from '../components/hero/SpotlightHero';
import { SafeImage } from '../components/common/SafeImage';
import { VelCineLoader } from '../components/common/VelCineLoader';
import { CatalogClient, PersonSummary } from '../services/catalogClient';
import { cn } from '../lib/utils';

interface PeoplePageProps {
  selectedPersonId?: string | number | null;
  onOpenPerson: (personId: number) => void;
  onBackToPeople: () => void;
  onSelectMovie: (movie: FeaturedMovie) => void;
  onPlayMovie: (movie: FeaturedMovie) => void;
}

export function PeoplePage({
  selectedPersonId,
  onOpenPerson,
  onBackToPeople,
  onSelectMovie,
  onPlayMovie,
}: PeoplePageProps) {
  const [mode, setMode] = useState<'popular' | 'trending'>('popular');
  const [people, setPeople] = useState<PersonSummary[]>([]);
  const [creditTab, setCreditTab] = useState<'acting' | 'directing'>('acting');
  const [personDetail, setPersonDetail] = useState<Awaited<ReturnType<typeof CatalogClient.fetchPersonDetail>>>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (selectedPersonId) {
      setLoading(true);
      CatalogClient.fetchPersonDetail(selectedPersonId)
        .then((res) => {
          if (active) {
            setPersonDetail(res);
            if (res && res.actingCredits.length === 0 && res.directingCredits.length > 0) {
              setCreditTab('directing');
            } else {
              setCreditTab('acting');
            }
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      setPersonDetail(null);
      setLoading(true);
      CatalogClient.fetchPeople(mode)
        .then((res) => {
          if (active) setPeople(res);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [selectedPersonId, mode]);

  if (selectedPersonId) {
    if (loading) {
      return <VelCineLoader mode="page" className="min-h-[420px]" />;
    }

    if (!personDetail) {
      return (
        <div className="max-w-5xl mx-auto px-6 py-16 text-center space-y-4">
          <p className="text-sm text-[#8E95A5]">Person profile unavailable.</p>
          <button
            type="button"
            onClick={onBackToPeople}
            className="px-4 py-2 rounded-full bg-white/10 text-xs font-semibold text-[#F4F1EA] cursor-pointer"
          >
            Back to People
          </button>
        </div>
      );
    }

    const activeCredits =
      creditTab === 'directing' ? personDetail.directingCredits : personDetail.actingCredits;

    return (
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 space-y-8 animate-fade-in">
        <button
          type="button"
          onClick={onBackToPeople}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full cinema-surface text-xs font-medium text-[#F4F1EA] hover:bg-white/10 cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Popular People</span>
        </button>

        {/* Person Bio Card */}
        <div className="flex flex-col md:flex-row gap-6 items-start">
          <div className="w-40 sm:w-48 aspect-[2/3] rounded-2xl overflow-hidden cinema-surface shrink-0">
            <SafeImage
              src={personDetail.profileUrl}
              alt={personDetail.name}
              fallbackTitle={personDetail.name}
              aspectRatioClass="w-full h-full"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="flex-1 space-y-3">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E11D48]/20 text-[#E11D48] text-[10px] font-mono font-bold uppercase">
              {personDetail.department}
            </span>
            <h1 className="font-editorial text-3xl sm:text-5xl font-extrabold text-[#F4F1EA]">
              {personDetail.name}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-[#8E95A5]">
              {personDetail.birthday && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar size={12} />
                  Born {personDetail.birthday}
                </span>
              )}
              {personDetail.placeOfBirth && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={12} />
                  {personDetail.placeOfBirth}
                </span>
              )}
            </div>

            <p className="text-xs sm:text-sm text-[#F4F1EA]/80 leading-relaxed max-w-3xl line-clamp-6">
              {personDetail.biography}
            </p>
          </div>
        </div>

        {/* Filterable Filmography */}
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="font-editorial text-xl sm:text-2xl font-bold text-[#F4F1EA] flex items-center gap-2">
              <Film size={18} className="text-[#E11D48]" />
              <span>Filmography</span>
            </h2>

            <div className="flex items-center gap-1.5 p-1 rounded-full cinema-surface text-xs">
              <button
                type="button"
                onClick={() => setCreditTab('acting')}
                className={cn(
                  'px-3 py-1 rounded-full font-semibold cursor-pointer',
                  creditTab === 'acting' ? 'bg-[#E11D48] text-white' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
                )}
              >
                Acting ({personDetail.actingCredits.length})
              </button>
              <button
                type="button"
                onClick={() => setCreditTab('directing')}
                className={cn(
                  'px-3 py-1 rounded-full font-semibold cursor-pointer',
                  creditTab === 'directing' ? 'bg-[#E11D48] text-white' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
                )}
              >
                Directing ({personDetail.directingCredits.length})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {activeCredits.map((item) => (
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
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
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
                  <Play size={16} fill="currentColor" className="translate-x-0.5" />
                </button>
                <div className="absolute bottom-2 inset-x-2">
                  <p className="text-xs font-bold text-[#F4F1EA] truncate">{item.title}</p>
                  <div className="flex items-center gap-1 text-[10px] font-mono text-[#8E95A5]">
                    <Star size={9} className="fill-[#F59E0B] text-[#F59E0B]" />
                    <span>{item.rating.toFixed(1)}</span>
                    <span>•</span>
                    <span>{item.releaseYear}</span>
                  </div>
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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-widest text-[#F59E0B]">
            <Users size={12} />
            Actors, Creators &amp; Directors
          </span>
          <h1 className="font-editorial text-3xl sm:text-4xl font-extrabold text-[#F4F1EA] mt-1">
            Popular People
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-full cinema-surface text-xs">
          <button
            type="button"
            onClick={() => setMode('popular')}
            className={cn(
              'px-3.5 py-1.5 rounded-full font-semibold cursor-pointer',
              mode === 'popular' ? 'bg-[#F4F1EA] text-[#08090C]' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
            )}
          >
            Popular
          </button>
          <button
            type="button"
            onClick={() => setMode('trending')}
            className={cn(
              'px-3.5 py-1.5 rounded-full font-semibold cursor-pointer',
              mode === 'trending' ? 'bg-[#F4F1EA] text-[#08090C]' : 'text-[#8E95A5] hover:text-[#F4F1EA]'
            )}
          >
            Trending Week
          </button>
        </div>
      </div>

      {loading ? (
        <VelCineLoader mode="page" className="min-h-[380px]" />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
          {people.map((person) => (
            <div
              key={person.id}
              onClick={() => onOpenPerson(person.id)}
              className="group rounded-2xl cinema-surface overflow-hidden hover:border-[#E11D48]/50 transition-all cursor-pointer flex flex-col"
            >
              <div className="aspect-[3/4] w-full overflow-hidden bg-[#0D0F14]">
                <SafeImage
                  src={person.profileUrl}
                  alt={person.name}
                  fallbackTitle={person.name}
                  aspectRatioClass="w-full h-full"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              </div>
              <div className="p-3 space-y-1">
                <h3 className="font-editorial text-sm font-bold text-[#F4F1EA] truncate group-hover:text-[#E11D48]">
                  {person.name}
                </h3>
                <p className="text-[10px] font-mono text-[#F59E0B]">{person.department}</p>
                {person.knownForTitles.length > 0 && (
                  <p className="text-[11px] text-[#8E95A5] line-clamp-1">
                    {person.knownForTitles.join(', ')}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
