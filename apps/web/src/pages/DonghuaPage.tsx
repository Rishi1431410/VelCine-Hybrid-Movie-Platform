import { useEffect, useState } from 'react';
import { FeaturedMovie } from '../components/hero/SpotlightHero';
import { SectionHeroRotator } from '../components/hero/HeroRotator';
import { MLMovieRail } from '../components/movies/MLMovieRail';
import { CatalogClient } from '../services/catalogClient';

interface DonghuaPageProps {
  watchlistIds: string[];
  onPlay: (movie: FeaturedMovie) => void;
  onStartWatchParty: (movie: FeaturedMovie) => void;
  onAddToWatchlist: (movie: FeaturedMovie) => void;
  onSelectMovie: (movie: FeaturedMovie) => void;
  onQuickCompare?: (movie: FeaturedMovie) => void;
  onSeeAllExplore?: () => void;
}

export function DonghuaPage({
  watchlistIds,
  onPlay,
  onStartWatchParty,
  onAddToWatchlist,
  onSelectMovie,
  onQuickCompare,
  onSeeAllExplore,
}: DonghuaPageProps) {
  const [hub, setHub] = useState<Awaited<ReturnType<typeof CatalogClient.fetchDonghuaHub>>>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    CatalogClient.fetchDonghuaHub()
      .then((data) => {
        if (active && data) setHub(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const heroList = hub?.heroSpotlight || [];

  return (
    <div data-testid="donghua-page" className="flex flex-col w-full animate-fade-in -mt-24 sm:-mt-28">
      <SectionHeroRotator
        movies={heroList}
        sectionLabel="Donghua Showcase"
        onPlay={onPlay}
        onStartWatchParty={onStartWatchParty}
        onAddToWatchlist={onAddToWatchlist}
        onOpenDetail={onSelectMovie}
        watchlistIds={watchlistIds}
      />

      <div className="flex flex-col gap-2 -mt-10 relative z-20 pb-8">
        {loading && !hub ? (
          <div className="px-6 sm:px-12 lg:px-20 py-14 text-xs font-mono text-[#8E95A5]">
            Loading Chinese Animation (Donghua) showcase...
          </div>
        ) : (
          <>
            <MLMovieRail
              title="Airing Schedule"
              subtitle="Freshly updated Chinese animation episodes & weekly simulcasts"
              movies={hub?.airingSchedule || []}
              onSelectMovie={onSelectMovie}
              onQuickCompare={onQuickCompare}
              onSeeAll={onSeeAllExplore}
            />
            <MLMovieRail
              title="Popular Donghua"
              subtitle="Fan-favorite cultivation, fantasy & action Donghua series"
              movies={hub?.popular || []}
              onSelectMovie={onSelectMovie}
              onQuickCompare={onQuickCompare}
              onSeeAll={onSeeAllExplore}
            />
            <MLMovieRail
              title="Top Rated Donghua"
              subtitle="Highest rated Chinese animation classics and epics"
              movies={hub?.topRated || []}
              onSelectMovie={onSelectMovie}
              onQuickCompare={onQuickCompare}
              showRankNumbers={true}
              onSeeAll={onSeeAllExplore}
            />
            {hub?.wuxiaAction && hub.wuxiaAction.length > 0 && (
              <MLMovieRail
                title="Wuxia, Cultivation & Martial Arts"
                subtitle="High-octane action, xianxia realms & supernatural duels"
                movies={hub.wuxiaAction}
                onSelectMovie={onSelectMovie}
                onQuickCompare={onQuickCompare}
                onSeeAll={onSeeAllExplore}
              />
            )}
            {hub?.classicArchive && hub.classicArchive.length > 0 && (
              <MLMovieRail
                title="Classic to Modern Archive (1960–2026)"
                subtitle="Chronological Chinese animation heritage from classic studios to latest releases"
                movies={hub.classicArchive}
                onSelectMovie={onSelectMovie}
                onQuickCompare={onQuickCompare}
                onSeeAll={onSeeAllExplore}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
