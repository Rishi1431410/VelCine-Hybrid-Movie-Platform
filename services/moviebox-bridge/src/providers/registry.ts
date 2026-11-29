import { MovieBoxProvider } from './moviebox';
import { OpenMoviesFallbackProvider } from './open-movies';
import { StremioProvider } from './stremio';
import { IMediaProvider, ProviderMediaDetails, ProviderSearchResult, StreamBundle } from './types';

/**
 * Pluggable Media Provider Registry
 * Multi-provider search, priority fallback, and failover stream resolution.
 */
export class ProviderRegistry {
  private providers: IMediaProvider[] = [];

  constructor() {
    // Register standard providers sorted by priority ASC (lowest priority number = queried first)
    this.register(new MovieBoxProvider());
    this.register(new StremioProvider());
    this.register(new OpenMoviesFallbackProvider());
  }

  register(provider: IMediaProvider): void {
    this.providers.push(provider);
    this.providers.sort((a, b) => a.priority - b.priority);
  }

  getProviders(): IMediaProvider[] {
    return [...this.providers];
  }

  getAllProviders(): IMediaProvider[] {
    return this.getProviders();
  }

  async searchAll(query: string, mediaType?: 'movie' | 'series'): Promise<ProviderSearchResult[]> {
    const results: ProviderSearchResult[] = [];
    const seenTitles = new Set<string>();

    for (const provider of this.providers) {
      try {
        const found = await provider.search(query, mediaType);
        for (const item of found) {
          const key = `${item.title.toLowerCase()}::${item.release_year}`;
          if (!seenTitles.has(key)) {
            seenTitles.add(key);
            results.push(item);
          }
        }
      } catch {
        // Individual provider network error should not block others
      }
    }

    return results;
  }

  async getDetails(id: string): Promise<ProviderMediaDetails | null> {
    for (const provider of this.providers) {
      try {
        const details = await provider.getDetails(id);
        if (details) return details;
      } catch {
        // Continue to fallback provider
      }
    }
    return null;
  }

  async getStreams(id: string, season = 1, episode = 1): Promise<StreamBundle | null> {
    for (const provider of this.providers) {
      try {
        const bundle = await provider.getStreams(id, season, episode);
        if (bundle && bundle.streams.length > 0) return bundle;
      } catch {
        // Continue to fallback provider
      }
    }
    return null;
  }
}
