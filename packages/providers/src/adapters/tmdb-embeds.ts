import { CinemaEmbedAdapter } from './cinema-embed';

interface EmbedDefinition {
  id: string;
  name: string;
  originUrl: string;
  movieTemplate: string;
  tvTemplate: string;
  enabled?: boolean;
}

const embeds: EmbedDefinition[] = [
  { id: 'nxsha', name: 'Nxsha', originUrl: 'https://nxsha.space',
    movieTemplate: '/embed/movie/{tmdbId}?lang=hi', tvTemplate: '/embed/tv/{tmdbId}/{season}/{episode}?lang=hi' },
  { id: 'bingr', name: 'Bingr', originUrl: 'https://bingr.st', enabled: false,
    movieTemplate: '/watch/movie/{tmdbId}', tvTemplate: '/watch/tv/{tmdbId}/{season}/{episode}' },
  { id: 'vidfast', name: 'VidFast', originUrl: 'https://player.vidfast.vc', enabled: false,
    movieTemplate: '/movie/{tmdbId}', tvTemplate: '/tv/{tmdbId}/{season}/{episode}' },
  { id: 'zxcstream', name: 'ZXCStream', originUrl: 'https://zxcstream.cc', enabled: false,
    movieTemplate: '/player/movie/{tmdbId}?dubLang=en&server=0', tvTemplate: '/player/tv/{tmdbId}/{season}/{episode}?dubLang=en&server=0' },
  { id: '0vidads', name: '0Vidads', originUrl: 'https://0vidads.top', enabled: false,
    movieTemplate: '/embed/movie/{tmdbId}?dubLang=hi&server=orion', tvTemplate: '/embed/tv/{tmdbId}/{season}/{episode}?dubLang=hi&server=orion' },
  { id: 'tgvid', name: 'TGVID', originUrl: 'https://tgvidx.lovable.app',
    movieTemplate: '/embed/movie/{tmdbId}?lang=hi', tvTemplate: '/embed/tv/{tmdbId}/{season}/{episode}?lang=hi' },
  { id: 'rive', name: 'RiveStream', originUrl: 'https://www.rivestream.app', enabled: false,
    movieTemplate: '/embed?type=movie&id={tmdbId}', tvTemplate: '/embed?type=tv&id={tmdbId}&season={season}&episode={episode}' },
  { id: 'rive-torrent', name: 'RiveStream Torrent', originUrl: 'https://www.rivestream.app', enabled: false,
    movieTemplate: '/embed/torrent?type=movie&id={tmdbId}', tvTemplate: '/embed/torrent?type=tv&id={tmdbId}&season={season}&episode={episode}' },
];

export function createTmdbEmbedProviders() {
  return embeds.map(({ id, name, originUrl, movieTemplate, tvTemplate, enabled = true }, index) =>
    new CinemaEmbedAdapter({
      id, name, priority: 6 + index, enabled, isDefault: false,
      supportedMediaTypes: ['movie', 'tv'], supportedIdTypes: ['tmdb'], authMethod: 'none',
      availabilityStatus: 'degraded',
      capabilities: {
        supports4k: false, supportsMultiAudio: false, supportsWatchPartySync: false,
        supportsDownloads: false, supportsProgressPostMessage: false, supportsThemeColor: false,
      },
      config: { originUrl, movieTemplate, tvTemplate },
    })
  );
}
