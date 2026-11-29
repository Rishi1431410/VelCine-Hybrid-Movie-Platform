import { FeaturedMovie } from '../hero/SpotlightHero';
import { EpisodeItem } from './InPlayerEpisodeDrawer';
import { VelCinePlayer } from './VelCinePlayer';
import { IVelCineLocalStore } from '@velcine/db';

interface CustomCinemaPlayerProps {
  movie: FeaturedMovie;
  streamUrl?: string;
  season?: number;
  episode?: number;
  watchPartyMode?: boolean;
  localStore?: IVelCineLocalStore | null;
  onClose: () => void;
  onStartWatchParty?: (movie: FeaturedMovie) => void;
  onOpenSubtitleEditor?: (engineId: string, switchToMovieBox: () => void) => void;
  seriesEpisodes?: EpisodeItem[];
}

export function CustomCinemaPlayer(props: CustomCinemaPlayerProps) {
  return <VelCinePlayer {...props} />;
}
