import fs from 'node:fs';
import path from 'node:path';
import { deterministicCanonicalUuid } from '@velcine/providers';
import {
  EpgProgramRecord,
  IptvSourceClient,
  LiveChannelNormalized,
} from './sources/iptv';
import {
  LiveHealthStatus,
  LiveStreamProbeResult,
  probeLiveStream,
  probeLiveStreamBatch,
} from './live-health-probe';
import { sharedSourceClient } from './sources/source-client';
import { TvMazeSourceClient, TvMazeScheduleSlot } from './sources/tvmaze';

const LIVE_CACHE_FILE = path.resolve(process.cwd(), '.cache', 'velcine-live-channels-v2.json');
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export interface LiveChannelView {
  channelId: string;
  streamId: string;
  name: string;
  country: string;
  languages: string[];
  categories: string[];
  logoUrl: string | null;
  website: string | null;
  streamUrl: string;
  playbackManifestUrl: string;
  backupStreams: string[];
  backupManifestUrls: string[];
  quality: string | null;
  hasGuide: boolean;
  healthStatus: LiveHealthStatus;
  browserCompatible: boolean;
  bestOnAndroidApp: boolean;
  androidBadge: string | null;
  supportsWatchPartySync: false;
  lastCheckedAt: string | null;
  lastError: string | null;
}

export interface LiveChannelsQuery {
  country?: string;
  language?: string;
  category?: string;
  q?: string;
  httpsOnly?: boolean;
  page?: number;
  limit?: number;
}

export interface LiveChannelsResponse {
  channels: LiveChannelView[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  facets: {
    countries: string[];
    languages: string[];
    categories: string[];
  };
  lastRefreshedAt: string | null;
}

export function rewriteManifestUrisToOrigin(manifestText: string, upstreamManifestUrl: string): string {
  const baseUrl = new URL(upstreamManifestUrl);
  const resolveAbsolute = (ref: string): string => {
    try {
      return new URL(ref, baseUrl).toString();
    } catch {
      return ref;
    }
  };

  return manifestText
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        // Rewrite URI="..." attributes inside #EXT-X-KEY / #EXT-X-MAP / #EXT-X-MEDIA cleanly to upstream origin
        return line.replace(/URI="([^"]+)"/gi, (_m, uri) => `URI="${resolveAbsolute(uri)}"`);
      }
      return resolveAbsolute(trimmed);
    })
    .join('\n');
}

export class LiveTvService {
  private channels: LiveChannelNormalized[] = [];
  private streamById = new Map<string, { channel: LiveChannelNormalized; uuid: string }>();
  private healthByStreamId = new Map<string, LiveStreamProbeResult>();
  private lastLoadedAtMs = 0;
  private lastRefreshedAt: string | null = null;
  private diskHydrated = false;
  private inFlightLoad: Promise<void> | null = null;
  private iptvClient: IptvSourceClient;
  private probeFn: (
    targets: Array<{ streamId: string; streamUrl: string; prevFailures?: number }>
  ) => Promise<LiveStreamProbeResult[]>;

  constructor(deps?: {
    iptvClient?: IptvSourceClient;
    probeBatchFn?: typeof probeLiveStreamBatch;
  }) {
    this.iptvClient = deps?.iptvClient || new IptvSourceClient(sharedSourceClient);
    this.probeFn =
      deps?.probeBatchFn || ((targets) => probeLiveStreamBatch(targets, 6, 4000));
  }

  private hydrateFromDisk(): void {
    if (this.diskHydrated || process.env.VITEST) return;
    this.diskHydrated = true;
    try {
      if (!fs.existsSync(LIVE_CACHE_FILE)) return;
      const parsed = JSON.parse(fs.readFileSync(LIVE_CACHE_FILE, 'utf8'));
      if (Array.isArray(parsed?.channels) && parsed.channels.length > 0) {
        this.indexChannels(parsed.channels);
        if (Array.isArray(parsed.health)) {
          for (const h of parsed.health) {
            if (h?.streamId) this.healthByStreamId.set(h.streamId, h);
          }
        }
        this.lastLoadedAtMs = parsed.lastLoadedAtMs || Date.now();
        this.lastRefreshedAt = parsed.lastRefreshedAt || null;
      }
    } catch {
      // Ignore corrupt cache
    }
  }

  private persistToDisk(): void {
    if (process.env.VITEST) return;
    try {
      const dir = path.dirname(LIVE_CACHE_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(
        LIVE_CACHE_FILE,
        JSON.stringify({
          channels: this.channels,
          health: Array.from(this.healthByStreamId.values()),
          lastLoadedAtMs: this.lastLoadedAtMs,
          lastRefreshedAt: this.lastRefreshedAt,
        })
      );
    } catch {
      // Non-fatal
    }
  }

  private indexChannels(list: LiveChannelNormalized[]): void {
    const deduped: LiveChannelNormalized[] = [];
    const seenUrls = new Set<string>();
    for (const ch of list) {
      const normalizedUrl = (ch.streamUrl || '').trim();
      if (!normalizedUrl || seenUrls.has(normalizedUrl)) continue;
      seenUrls.add(normalizedUrl);
      deduped.push(ch);
    }

    this.channels = deduped;
    this.streamById.clear();
    for (const ch of deduped) {
      const uuid = deterministicCanonicalUuid(`live_stream::${ch.channelId}::${ch.streamUrl}`);
      this.streamById.set(uuid, { channel: ch, uuid });
      if (!this.healthByStreamId.has(uuid)) {
        const isHttps = ch.streamUrl.trim().toLowerCase().startsWith('https://');
        this.healthByStreamId.set(uuid, {
          streamId: uuid,
          status: 'unknown',
          browserCompatible: isHttps,
          consecutiveFailures: 0,
          latencyMs: null,
          checkedAt: '',
          error: isHttps ? null : 'Insecure HTTP stream requires native Android app',
        });
      }
    }
  }

  async ensureReady(): Promise<void> {
    this.hydrateFromDisk();
    if (this.channels.length > 0 && Date.now() - this.lastLoadedAtMs < CACHE_TTL_MS) {
      return;
    }
    if (this.inFlightLoad) return this.inFlightLoad;
    this.inFlightLoad = this.refreshChannels({ probeCountry: 'IN', probeLimit: process.env.VITEST ? 0 : 12 })
      .then(() => undefined)
      .finally(() => {
        this.inFlightLoad = null;
      });
    return this.inFlightLoad;
  }

  async refreshChannels(options?: {
    probeCountry?: string;
    probeLimit?: number;
    customM3uUrl?: string | null;
  }): Promise<{
    totalChannels: number;
    indiaChannels: number;
    categoriesCount: number;
    probedCount: number;
    healthyCount: number;
    androidOnlyCount: number;
    refreshedAt: string;
  }> {
    const clean = await this.iptvClient.fetchCleanChannels({
      customM3uUrl: options?.customM3uUrl,
    });
    if (clean.length > 0) {
      this.indexChannels(clean);
      this.lastLoadedAtMs = Date.now();
      this.lastRefreshedAt = new Date().toISOString();
    }

    const probeLimit = options?.probeLimit ?? 24;
    const probeCountry = (options?.probeCountry || 'IN').toUpperCase();
    const targets: Array<{ streamId: string; streamUrl: string; prevFailures?: number }> = [];

    if (probeLimit > 0) {
      const prioritized = Array.from(this.streamById.values()).sort((a, b) => {
        const aIn = a.channel.country === probeCountry ? 1 : 0;
        const bIn = b.channel.country === probeCountry ? 1 : 0;
        return bIn - aIn;
      });
      for (const entry of prioritized.slice(0, probeLimit)) {
        const prev = this.healthByStreamId.get(entry.uuid);
        targets.push({
          streamId: entry.uuid,
          streamUrl: entry.channel.streamUrl,
          prevFailures: prev?.consecutiveFailures || 0,
        });
      }
    }

    if (targets.length > 0) {
      const probeResults = await this.probeFn(targets);
      for (const r of probeResults) {
        this.healthByStreamId.set(r.streamId, r);
      }
    }

    this.persistToDisk();

    const indiaChannels = this.channels.filter((c) => c.country === 'IN').length;
    const cats = new Set<string>();
    for (const c of this.channels) {
      for (const cat of c.categories) cats.add(cat.toLowerCase());
    }
    const healthVals = Array.from(this.healthByStreamId.values());
    return {
      totalChannels: this.channels.length,
      indiaChannels,
      categoriesCount: cats.size,
      probedCount: targets.length,
      healthyCount: healthVals.filter((h) => h.status === 'healthy').length,
      androidOnlyCount: healthVals.filter((h) => !h.browserCompatible).length,
      refreshedAt: this.lastRefreshedAt || new Date().toISOString(),
    };
  }

  private toView(channel: LiveChannelNormalized, uuid: string): LiveChannelView {
    const health = this.healthByStreamId.get(uuid);
    const isHttps = channel.streamUrl.trim().toLowerCase().startsWith('https://');
    const browserCompatible = health ? health.browserCompatible && isHttps : isHttps;
    const backupStreams = (channel.backupStreamUrls || []).filter(Boolean);
    return {
      channelId: channel.channelId,
      streamId: uuid,
      name: channel.name,
      country: channel.country,
      languages: channel.languages,
      categories: channel.categories,
      logoUrl: channel.logoUrl,
      website: channel.website,
      streamUrl: channel.streamUrl,
      playbackManifestUrl: `/api/live/manifest-proxy?streamId=${encodeURIComponent(uuid)}`,
      backupStreams,
      backupManifestUrls: backupStreams.map(
        (_u, idx) => `/api/live/manifest-proxy?streamId=${encodeURIComponent(uuid)}&backupIdx=${idx}`
      ),
      quality: channel.quality,
      hasGuide: channel.hasGuide,
      healthStatus: health?.status || 'unknown',
      browserCompatible,
      bestOnAndroidApp: !browserCompatible,
      androidBadge: !browserCompatible ? 'Best on Android App' : null,
      supportsWatchPartySync: false,
      lastCheckedAt: health?.checkedAt || null,
      lastError: health?.error || null,
    };
  }

  async listChannels(query: LiveChannelsQuery = {}): Promise<LiveChannelsResponse> {
    await this.ensureReady();
    const country = String(query.country ?? 'IN').trim().toUpperCase();
    const language = String(query.language || '').trim().toLowerCase();
    const category = String(query.category || '').trim().toLowerCase();
    const categoryTokens = category
      ? category.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const q = String(query.q || '').trim().toLowerCase();
    const httpsOnly = Boolean(query.httpsOnly);
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(300, Math.max(1, Number(query.limit || 60)));

    const PRIORITY_GLOBAL = new Set(['US', 'GB', 'UK', 'CA', 'JP', 'KR', 'AE', 'AU', 'DE', 'FR', 'SG', 'INT']);

    const allViews = Array.from(this.streamById.values()).map(({ channel, uuid }) =>
      this.toView(channel, uuid)
    );

    const countrySet = new Set<string>();
    const langSet = new Set<string>();
    const catSet = new Set<string>();
    for (const v of allViews) {
      countrySet.add(v.country);
      for (const l of v.languages) langSet.add(l);
      for (const c of v.categories) catSet.add(c);
    }

    const filtered = allViews
      .filter((v) => {
        if (httpsOnly) {
          const urlLower = v.streamUrl.trim().toLowerCase();
          if (!urlLower.startsWith('https://')) return false;
          if (!urlLower.includes('.m3u8') && /\.(mp4|mkv|avi|flv)(\?|$)/i.test(urlLower)) return false;
        }
        if (country === 'GLOBAL') {
          if (v.country === 'IN') return false;
        } else if (country && country !== 'ALL' && v.country !== country) {
          return false;
        }
        if (language && !v.languages.some((l) => l.toLowerCase() === language)) return false;
        if (
          categoryTokens.length > 0 &&
          !v.categories.some((c) => categoryTokens.includes(c.toLowerCase())) &&
          !(
            categoryTokens.includes('anime') &&
            /\b(anime|animax|abema|muse|donghua|toonami|crunchyroll|aniplus)\b/i.test(v.name)
          )
        ) {
          return false;
        }
        if (
          q &&
          !v.name.toLowerCase().includes(q) &&
          !v.channelId.toLowerCase().includes(q) &&
          !v.categories.some((c) => c.toLowerCase().includes(q)) &&
          !v.country.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      // Keep ALL active non-NSFW channels visible (Option 1B), ordering browser-ready channels & India/major Global regions first
      .sort((a, b) => {
        if (a.browserCompatible !== b.browserCompatible) {
          return a.browserCompatible ? -1 : 1;
        }
        const aIn = a.country === 'IN' ? 2 : PRIORITY_GLOBAL.has(a.country) ? 1 : 0;
        const bIn = b.country === 'IN' ? 2 : PRIORITY_GLOBAL.has(b.country) ? 1 : 0;
        if (aIn !== bIn) return bIn - aIn;
        if (a.healthStatus === 'healthy' && b.healthStatus !== 'healthy') return -1;
        if (b.healthStatus === 'healthy' && a.healthStatus !== 'healthy') return 1;
        return a.name.localeCompare(b.name);
      });

    const start = (page - 1) * limit;
    const sliced = filtered.slice(start, start + limit);

    const COUNTRY_PRIORITY = ['IN', 'US', 'GB', 'UK', 'CA', 'JP', 'KR', 'AE', 'AU', 'DE', 'FR', 'SG', 'INT'];
    const LANG_PRIORITY = ['hin', 'eng', 'tam', 'tel', 'mal', 'kan', 'mar', 'ben', 'pan', 'jpn', 'kor', 'zho', 'cmn', 'spa', 'ara'];
    const sortWithPriority = (values: Set<string>, order: string[], lower = false) => {
      const rank = new Map(order.map((code, i) => [code, i]));
      return Array.from(values).sort((a, b) => {
        const ka = lower ? a.toLowerCase() : a.toUpperCase();
        const kb = lower ? b.toLowerCase() : b.toUpperCase();
        const ra = rank.has(ka) ? rank.get(ka)! : 9999;
        const rb = rank.has(kb) ? rank.get(kb)! : 9999;
        if (ra !== rb) return ra - rb;
        return a.localeCompare(b);
      });
    };

    return {
      channels: sliced,
      total: filtered.length,
      page,
      limit,
      hasMore: start + limit < filtered.length,
      facets: {
        countries: sortWithPriority(countrySet, COUNTRY_PRIORITY, false),
        languages: sortWithPriority(langSet, LANG_PRIORITY, true),
        categories: Array.from(catSet).sort(),
      },
      lastRefreshedAt: this.lastRefreshedAt,
    };
  }

  async getEpgPrograms(configuredXmltvUrl?: string | null): Promise<{
    configured: boolean;
    programs: EpgProgramRecord[];
  }> {
    const effectiveUrl = (configuredXmltvUrl || process.env.EPG_XMLTV_URL || '').trim();
    if (!effectiveUrl) {
      return { configured: false, programs: [] };
    }
    const programs = await this.iptvClient.fetchEpgPrograms(effectiveUrl);
    return { configured: true, programs };
  }

  /** Keyless TVmaze live broadcast guide (/api/live/epg/on-now), date-memoized cleanly. */
  async getOnNowTvGuide(country = 'US', limit = 20): Promise<TvMazeScheduleSlot[]> {
    const tvmaze = new TvMazeSourceClient(sharedSourceClient);
    return tvmaze.fetchOnNow(country, limit);
  }

  /**
   * Strict allowlist manifest proxy (`streamId` UUID must map to an active channel).
   * Rewrites only manifest URIs to point to original broadcaster origins — NEVER proxies video segments.
   */
  async proxyManifestByStreamId(streamId: string, backupIdx?: number): Promise<{
    status: number;
    contentType?: string;
    body?: string;
    error?: string;
  }> {
    await this.ensureReady();
    const hit = this.streamById.get(String(streamId || '').trim());
    if (!hit) {
      return { status: 404, error: 'Stream ID is not in the verified Live TV allowlist' };
    }

    const targetStreamUrl =
      typeof backupIdx === 'number' &&
      Number.isInteger(backupIdx) &&
      backupIdx >= 0 &&
      hit.channel.backupStreamUrls?.[backupIdx]
        ? hit.channel.backupStreamUrls[backupIdx]
        : hit.channel.streamUrl;

    try {
      const resp = await fetch(targetStreamUrl, {
        headers: {
          'User-Agent': hit.channel.userAgent || 'VelCine/1.0 LiveManifestProxy',
          ...(hit.channel.referrer ? { Referer: hit.channel.referrer } : {}),
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!resp.ok) {
        if (typeof backupIdx !== 'number') {
          const prev = this.healthByStreamId.get(hit.uuid);
          const probed = await probeLiveStream(
            hit.uuid,
            targetStreamUrl,
            prev?.consecutiveFailures || 0,
            4000
          );
          this.healthByStreamId.set(hit.uuid, probed);
        }
        return { status: resp.status, error: `Upstream returned HTTP ${resp.status}` };
      }

      const rawManifest = await resp.text();
      if (!rawManifest.includes('#EXTM3U')) {
        return { status: 415, error: 'Upstream response is not a valid #EXTM3U playlist' };
      }

      const rewritten = rewriteManifestUrisToOrigin(rawManifest, resp.url || targetStreamUrl);
      return {
        status: 200,
        contentType: 'application/vnd.apple.mpegurl; charset=utf-8',
        body: rewritten,
      };
    } catch (err: any) {
      return {
        status: 502,
        error: err?.message || 'Failed to retrieve upstream Live TV manifest',
      };
    }
  }

  getSummary() {
    const all = Array.from(this.healthByStreamId.values());
    const cats = new Set<string>();
    for (const c of this.channels) {
      for (const cat of c.categories) cats.add(cat.toLowerCase());
    }
    return {
      totalChannels: this.channels.length,
      indiaChannels: this.channels.filter((c) => c.country === 'IN').length,
      categoriesCount: cats.size,
      healthyCount: all.filter((h) => h.status === 'healthy').length,
      degradedCount: all.filter((h) => h.status === 'degraded').length,
      deadCount: all.filter((h) => h.status === 'dead').length,
      androidOnlyCount: all.filter((h) => !h.browserCompatible).length,
      lastRefreshedAt: this.lastRefreshedAt,
    };
  }
}
