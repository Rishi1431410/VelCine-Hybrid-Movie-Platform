import fs from 'node:fs';
import path from 'node:path';
import { MultiEngineRegistry, ProviderMetadata } from '@velcine/providers';

const PROVIDER_CACHE_FILE = path.resolve(process.cwd(), '.cache', 'velcine-providers.json');

/**
 * Dynamic Zero-Rebuild Server Registry Store
 * Persists Admin edits (domains, templates, priorities, Stremio addons, Jellyfin URL)
 * to local JSON fallback AND optional Supabase `playback_providers` table.
 */
export class ProviderConfigStore {
  private loaded = false;

  hydrateInto(registry: MultiEngineRegistry): void {
    if (this.loaded || process.env.VITEST) return;
    this.loaded = true;

    try {
      if (fs.existsSync(PROVIDER_CACHE_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(PROVIDER_CACHE_FILE, 'utf8'));
        const list: ProviderMetadata[] = Array.isArray(parsed?.providers) ? parsed.providers : Array.isArray(parsed) ? parsed : [];
        for (const meta of list) {
          if (!meta?.id || !meta?.playbackMethod) continue;
          const existing = registry.getProvider(meta.id);
          if (existing) {
            registry.updateProviderConfig(meta.id, {
              name: meta.name,
              priority: meta.priority,
              enabled: meta.enabled,
              supportedMediaTypes: meta.supportedMediaTypes,
              config: meta.config,
            });
            if (meta.isDefault) {
              registry.setDefaultProvider(meta.id);
            }
          } else {
            registry.addCustomTemplateProvider(meta);
          }
        }
      }
    } catch {
      // Corrupt provider file ignored safely
    }

    void this.hydrateFromSupabaseAsync(registry);
  }

  private async hydrateFromSupabaseAsync(registry: MultiEngineRegistry): Promise<void> {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key || process.env.VITEST) return;

    try {
      const resp = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/playback_providers?select=*`, {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(4000),
      });
      if (!resp.ok) return;
      const rows = (await resp.json()) as any[];
      if (!Array.isArray(rows) || rows.length === 0) return;

      for (const row of rows) {
        if (!row?.id) continue;
        const tplConfig = {
          ...(row.templates_json || {}),
          ...(row.origin_url ? { originUrl: row.origin_url } : {}),
        };
        const existing = registry.getProvider(row.id);
        if (existing) {
          registry.updateProviderConfig(row.id, {
            name: row.name,
            priority: row.priority,
            enabled: row.enabled,
            supportedMediaTypes: row.supported_media_types,
            config: tplConfig,
          });
          if (row.is_default) registry.setDefaultProvider(row.id);
        } else {
          registry.addCustomTemplateProvider({
            id: row.id,
            name: row.name,
            priority: row.priority ?? 10,
            enabled: row.enabled ?? true,
            isDefault: Boolean(row.is_default),
            supportedMediaTypes: row.supported_media_types || ['movie', 'tv'],
            supportedIdTypes: row.supported_id_types || ['tmdb', 'imdb'],
            playbackMethod: row.playback_method || 'hls',
            authMethod: row.auth_method || 'none',
            availabilityStatus: 'online',
            capabilities: row.capabilities_json || {
              supports4k: true,
              supportsMultiAudio: false,
              supportsWatchPartySync: row.playback_method !== 'iframe',
              supportsDownloads: row.playback_method !== 'iframe',
              supportsProgressPostMessage: row.playback_method === 'iframe',
              supportsThemeColor: row.playback_method === 'iframe',
            },
            config: tplConfig,
          });
        }
      }
      this.saveDiskOnly(registry.listProviders());
    } catch {
      // Optional cloud hydrate failure is non-fatal
    }
  }

  private saveDiskOnly(providers: ProviderMetadata[]): void {
    if (process.env.VITEST) return;
    try {
      const dir = path.dirname(PROVIDER_CACHE_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(
        PROVIDER_CACHE_FILE,
        JSON.stringify({ cacheVersion: 2, updatedAt: new Date().toISOString(), providers }, null, 2)
      );
    } catch {
      // Non-fatal
    }
  }

  async persist(registry: MultiEngineRegistry): Promise<void> {
    const providers = registry.listProviders();
    this.saveDiskOnly(providers);

    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key || process.env.VITEST) return;

    try {
      const rows = providers.map((p) => ({
        id: p.id,
        name: p.name,
        priority: p.priority,
        enabled: p.enabled,
        is_default: p.isDefault,
        supported_media_types: p.supportedMediaTypes,
        supported_id_types: p.supportedIdTypes,
        playback_method: p.playbackMethod,
        auth_method: p.authMethod,
        origin_url: p.config.originUrl || null,
        templates_json: p.config,
        capabilities_json: p.capabilities,
      }));
      await fetch(`${url.replace(/\/+$/, '')}/rest/v1/playback_providers?on_conflict=id`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: key,
          Authorization: `Bearer ${key}`,
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify(rows),
      });
    } catch {
      // Non-fatal
    }
  }
}
