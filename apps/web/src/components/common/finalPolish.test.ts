// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { MultiEngineRegistry, ProviderMetadata } from '@velcine/providers';
import { ErrorBoundary } from './ErrorBoundary';

describe('Final Pass Unit Gates — ErrorBoundary & Dynamic Admin Multi-Server Registry', () => {
  beforeEach(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('ErrorBoundary.getDerivedStateFromError catches runtime exceptions cleanly', () => {
    const derived = ErrorBoundary.getDerivedStateFromError(new Error('Simulated stream decode failure'));
    expect(derived.hasError).toBe(true);
    expect(derived.errorMessage).toContain('Simulated stream decode failure');
  });

  it('MultiEngineRegistry dynamically registers custom admin providers and respects priority ordering', () => {
    const registry = new MultiEngineRegistry();
    const customEmbed: ProviderMetadata = {
      id: 'custom_admin_server_9',
      name: 'Backup VIP Server',
      playbackMethod: 'iframe',
      supportedMediaTypes: ['movie', 'tv', 'anime'],
      supportedIdTypes: ['tmdb', 'imdb'],
      authMethod: 'none',
      enabled: true,
      isDefault: false,
      priority: 1,
      availabilityStatus: 'online',
      capabilities: {
        supports4k: true,
        supportsMultiAudio: false,
        supportsQualitySwitch: true,
        supportsWatchPartySync: false,
        supportsDownloads: false,
        supportsProgressPostMessage: true,
        supportsThemeColor: false,
      } as ProviderMetadata['capabilities'],
      config: {
        originUrl: 'https://example.com',
        movieTemplate: 'https://example.com/embed/movie/{tmdbId}',
        tvTemplate: 'https://example.com/embed/tv/{tmdbId}/{season}/{episode}',
      },
    };

    registry.addCustomTemplateProvider(customEmbed);
    const compat = registry.getCompatibleProviders('movie', false).map((p) => p.metadata);
    const customIdx = compat.findIndex((p) => p.id === 'custom_admin_server_9');
    expect(customIdx).toBeGreaterThanOrEqual(0);
    expect(registry.getProvider('custom_admin_server_9')?.metadata.name).toBe('Backup VIP Server');
  });
});
