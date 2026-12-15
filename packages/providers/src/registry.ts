import { createTmdbEmbedProviders } from './adapters/tmdb-embeds';
import { CinemaEmbedAdapter } from './adapters/cinema-embed';
import { DirectHlsDashAdapter } from './adapters/direct-hls-dash';
import { JellyfinServerAdapter } from './adapters/jellyfin-server';
import { MovieBoxRustAdapter } from './adapters/moviebox-rust';
import { StremioHttpAddonAdapter } from './adapters/stremio-addon';
import {
  CanonicalMediaType,
  IPlaybackProvider,
  PlaybackRequest,
  PlaybackResponse,
  ProviderHealthRecord,
  ProviderMetadata,
  ProviderTemplateConfig,
} from './types';

export interface ProviderFailureLog {
  timestamp: string;
  providerId: string;
  mediaTitle: string;
  error: string;
}

export class MultiEngineRegistry {
  private providers = new Map<string, IPlaybackProvider>();
  private healthRecords = new Map<string, ProviderHealthRecord>();
  private failureLogs: ProviderFailureLog[] = [];

  constructor(registerDefaults = true) {
    if (registerDefaults) {
      this.register(new CinemaEmbedAdapter());
      this.register(new MovieBoxRustAdapter());
      this.register(new StremioHttpAddonAdapter());
      this.register(new DirectHlsDashAdapter());
      this.register(new JellyfinServerAdapter());
      for (const provider of createTmdbEmbedProviders()) this.register(provider);
    }
  }

  register(provider: IPlaybackProvider): void {
    this.providers.set(provider.metadata.id, provider);
    if (!this.healthRecords.has(provider.metadata.id)) {
      this.healthRecords.set(provider.metadata.id, {
        providerId: provider.metadata.id,
        availabilityStatus: provider.metadata.availabilityStatus,
        avgLatencyMs: 0,
        lastCheckedAt: new Date().toISOString(),
        failureCount: 0,
        lastError: null,
      });
    }
  }

  listProviders(): ProviderMetadata[] {
    return Array.from(this.providers.values())
      .map((p) => ({ ...p.metadata }))
      .sort((a, b) => a.priority - b.priority);
  }

  getProvider(id: string): IPlaybackProvider | undefined {
    return this.providers.get(id);
  }

  getCompatibleProviders(
    mediaType: CanonicalMediaType,
    watchPartyMode = false
  ): IPlaybackProvider[] {
    const sorted = Array.from(this.providers.values())
      .filter((p) => p.metadata.enabled)
      .filter((p) => p.metadata.supportedMediaTypes.includes(mediaType))
      .filter((p) => (!watchPartyMode ? true : p.metadata.capabilities.supportsWatchPartySync))
      .sort((a, b) => {
        if (a.metadata.isDefault && !b.metadata.isDefault) return -1;
        if (!a.metadata.isDefault && b.metadata.isDefault) return 1;
        return a.metadata.priority - b.metadata.priority;
      });

    return sorted;
  }

  toggleProvider(providerId: string, enabled: boolean): boolean {
    const provider = this.providers.get(providerId);
    if (!provider) return false;
    provider.metadata.enabled = enabled;
    return true;
  }

  setDefaultProvider(providerId: string): boolean {
    const target = this.providers.get(providerId);
    if (!target) return false;
    for (const p of this.providers.values()) {
      p.metadata.isDefault = p.metadata.id === providerId;
    }
    return true;
  }

  updateProviderConfig(
    providerId: string,
    updates: Partial<ProviderMetadata> & { config?: Partial<ProviderTemplateConfig> }
  ): ProviderMetadata | null {
    const provider = this.providers.get(providerId);
    if (!provider) return null;

    if (typeof updates.name === 'string') provider.metadata.name = updates.name;
    if (typeof updates.priority === 'number') provider.metadata.priority = updates.priority;
    if (typeof updates.enabled === 'boolean') provider.metadata.enabled = updates.enabled;
    if (Array.isArray(updates.supportedMediaTypes)) {
      provider.metadata.supportedMediaTypes = updates.supportedMediaTypes;
    }
    if (updates.config) {
      provider.metadata.config = {
        ...provider.metadata.config,
        ...updates.config,
      };
      if (providerId === 'cinema-embed' && provider.metadata.config.originUrl?.replace(/\/+$/, '') === 'https://embed.cinelite.xyz') {
        provider.metadata.config.originUrl = 'https://embed.cinelite.st';
      }
    }

    return { ...provider.metadata };
  }

  reorderPriorities(orderedIds: string[]): void {
    orderedIds.forEach((id, idx) => {
      const p = this.providers.get(id);
      if (p) p.metadata.priority = idx + 1;
    });
  }

  addCustomTemplateProvider(metadata: ProviderMetadata): void {
    if (metadata.playbackMethod === 'iframe') {
      this.register(new CinemaEmbedAdapter(metadata));
    } else if (metadata.id.includes('stremio') || metadata.config.manifestUrl) {
      this.register(new StremioHttpAddonAdapter(metadata));
    } else {
      this.register(new DirectHlsDashAdapter(metadata));
    }
  }

  async resolveWithFailover(
    request: PlaybackRequest,
    options: { watchPartyMode?: boolean; preferredProviderId?: string } = {}
  ): Promise<{
    response: PlaybackResponse | null;
    attemptedProviders: string[];
    failoverOccurred: boolean;
  }> {
    const compatible = this.getCompatibleProviders(
      request.canonicalItem.mediaType,
      options.watchPartyMode
    );

    const ordered = [...compatible];
    if (options.preferredProviderId) {
      const idx = ordered.findIndex((p) => p.metadata.id === options.preferredProviderId);
      if (idx > 0) {
        const [preferred] = ordered.splice(idx, 1);
        ordered.unshift(preferred);
      }
    }

    const attemptedProviders: string[] = [];
    for (let i = 0; i < ordered.length; i++) {
      const provider = ordered[i];
      attemptedProviders.push(provider.metadata.id);
      const start = Date.now();
      try {
        const res = await provider.resolvePlayback(request);
        const latency = Date.now() - start;
        if (res && res.url) {
          this.recordHealth(provider.metadata.id, 'online', latency);
          return {
            response: res,
            attemptedProviders,
            failoverOccurred: i > 0,
          };
        }
        this.recordFailure(provider.metadata.id, request.canonicalItem.title, 'Returned empty playback response');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.recordFailure(provider.metadata.id, request.canonicalItem.title, msg);
      }
    }

    return {
      response: null,
      attemptedProviders,
      failoverOccurred: attemptedProviders.length > 1,
    };
  }

  private recordHealth(providerId: string, status: ProviderMetadata['availabilityStatus'], latencyMs: number): void {
    const existing = this.healthRecords.get(providerId);
    this.healthRecords.set(providerId, {
      providerId,
      availabilityStatus: status,
      avgLatencyMs: latencyMs,
      lastCheckedAt: new Date().toISOString(),
      failureCount: existing?.failureCount || 0,
      lastError: null,
    });
    const p = this.providers.get(providerId);
    if (p) p.metadata.availabilityStatus = status;
  }

  private recordFailure(providerId: string, mediaTitle: string, error: string): void {
    const existing = this.healthRecords.get(providerId);
    const nextFailures = (existing?.failureCount || 0) + 1;
    this.healthRecords.set(providerId, {
      providerId,
      availabilityStatus: nextFailures >= 3 ? 'offline' : 'degraded',
      avgLatencyMs: existing?.avgLatencyMs || 0,
      lastCheckedAt: new Date().toISOString(),
      failureCount: nextFailures,
      lastError: error,
    });
    this.failureLogs.unshift({
      timestamp: new Date().toISOString(),
      providerId,
      mediaTitle,
      error,
    });
    if (this.failureLogs.length > 50) {
      this.failureLogs.pop();
    }
  }

  async runHealthCheck(providerId: string): Promise<ProviderHealthRecord | null> {
    const provider = this.providers.get(providerId);
    if (!provider) return null;
    const res = await provider.healthCheck();
    const existing = this.healthRecords.get(providerId);
    const record: ProviderHealthRecord = {
      providerId,
      availabilityStatus: res.status,
      avgLatencyMs: res.latencyMs,
      lastCheckedAt: new Date().toISOString(),
      failureCount: res.error ? (existing?.failureCount || 0) + 1 : existing?.failureCount || 0,
      lastError: res.error || null,
    };
    this.healthRecords.set(providerId, record);
    provider.metadata.availabilityStatus = res.status;
    return record;
  }

  reportPlaybackHealth(providerId: string, ok: boolean, latencyMs = 0, error?: string): ProviderHealthRecord | null {
    const provider = this.providers.get(providerId);
    if (!provider) return null;
    if (ok) {
      this.recordHealth(providerId, 'online', latencyMs);
    } else {
      this.recordFailure(providerId, 'Live Playback', error || 'Stream timed out or failed');
    }
    return this.healthRecords.get(providerId) || null;
  }

  getHealthRecords(): ProviderHealthRecord[] {
    return Array.from(this.healthRecords.values());
  }

  getFailureLogs(): ProviderFailureLog[] {
    return [...this.failureLogs];
  }
}
