import https from 'node:https';
import { z } from 'zod';

export type LegalSourceId = 'tmdb' | 'anilist' | 'jikan' | 'tvmaze' | 'iptv' | 'bangumi';

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface SourceConfig {
  id: LegalSourceId;
  label: string;
  attribution: string;
  license: string;
  enabledByDefault: boolean;
  /** Token bucket burst + refill across intervalMs */
  maxTokens: number;
  intervalMs: number;
  /** Optional secondary per-minute ceiling (e.g., Jikan 50/min alongside 2/s) */
  maxPerMinute?: number;
  maxRetries: number;
  baseBackoffMs: number;
  timeoutMs: number;
  circuitFailureThreshold: number;
  circuitOpenDurationMs: number;
  cacheTtlMs?: number;
}

export interface SourceTelemetrySnapshot {
  source: LegalSourceId;
  label: string;
  attribution: string;
  license: string;
  enabled: boolean;
  circuitState: CircuitState;
  requestsTotal: number;
  failuresTotal: number;
  consecutiveFailures: number;
  rateLimitedCount: number;
  cacheHits: number;
  lastLatencyMs: number | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  circuitOpenUntil: string | null;
}

const DEFAULT_SOURCE_CONFIGS: Record<LegalSourceId, SourceConfig> = {
  tmdb: {
    id: 'tmdb',
    label: 'TMDB + JustWatch',
    attribution: 'Metadata & regional Watch Providers powered by TMDB and JustWatch',
    license: 'TMDB API Terms (Developer / Commercial trigger)',
    enabledByDefault: true,
    maxTokens: 35,
    intervalMs: 1000,
    maxRetries: 2,
    baseBackoffMs: 180,
    timeoutMs: 6000,
    circuitFailureThreshold: 5,
    circuitOpenDurationMs: 60_000,
  },
  anilist: {
    id: 'anilist',
    label: 'AniList GraphQL',
    attribution: 'Anime & Donghua catalog, schedules & external links powered by AniList',
    license: 'AniList API Terms',
    enabledByDefault: true,
    maxTokens: 25,
    intervalMs: 60_000,
    maxRetries: 2,
    baseBackoffMs: 400,
    timeoutMs: 7000,
    circuitFailureThreshold: 5,
    circuitOpenDurationMs: 60_000,
  },
  jikan: {
    id: 'jikan',
    label: 'Jikan / MyAnimeList',
    attribution: 'Anime & MAL ID enrichment via Jikan API v4 (MyAnimeList)',
    license: 'MIT (Jikan) / MyAnimeList Data',
    enabledByDefault: true,
    maxTokens: 2,
    intervalMs: 1000,
    maxPerMinute: 50,
    maxRetries: 2,
    baseBackoffMs: 600,
    timeoutMs: 6000,
    circuitFailureThreshold: 5,
    circuitOpenDurationMs: 60_000,
  },
  tvmaze: {
    id: 'tvmaze',
    label: 'TVMaze Schedule API',
    attribution: 'TV episode schedules & updates powered by TVMaze (CC BY-SA 4.0)',
    license: 'CC BY-SA 4.0',
    enabledByDefault: true,
    maxTokens: 15,
    intervalMs: 10_000,
    maxRetries: 2,
    baseBackoffMs: 300,
    timeoutMs: 6000,
    circuitFailureThreshold: 5,
    circuitOpenDurationMs: 60_000,
  },
  iptv: {
    id: 'iptv',
    label: 'iptv-org Open Feeds',
    attribution: 'Free public TV streams indexed from iptv-org/api (blocklist & NSFW filtered)',
    license: 'Unlicense / CC0 Index + Broadcaster Streams',
    enabledByDefault: true,
    maxTokens: 12,
    intervalMs: 60_000,
    maxRetries: 2,
    baseBackoffMs: 350,
    timeoutMs: 12_000,
    circuitFailureThreshold: 5,
    circuitOpenDurationMs: 60_000,
    cacheTtlMs: 6 * 60 * 60 * 1000,
  },
  bangumi: {
    id: 'bangumi',
    label: 'Bangumi API v0',
    attribution: 'Chinese Donghua & ACG metadata powered by Bangumi.tv',
    license: 'CC BY-SA 3.0 / Bangumi Terms',
    enabledByDefault: true,
    maxTokens: 5,
    intervalMs: 1000,
    maxRetries: 2,
    baseBackoffMs: 300,
    timeoutMs: 6000,
    circuitFailureThreshold: 5,
    circuitOpenDurationMs: 60_000,
    cacheTtlMs: 12 * 60 * 60 * 1000,
  },
};

interface BucketState {
  tokens: number;
  lastRefillMs: number;
  minuteTimestamps: number[];
  circuitState: CircuitState;
  consecutiveFailures: number;
  openUntilMs: number;
  requestsTotal: number;
  failuresTotal: number;
  rateLimitedCount: number;
  cacheHits: number;
  lastLatencyMs: number | null;
  lastSuccessAt: string | null;
  lastError: string | null;
}

interface EtagCacheEntry {
  etag?: string;
  expiresAt: number;
  data: unknown;
}

// Single keep-alive HTTP agent strictly capping TVMaze concurrent sockets to 1
const tvMazeKeepAliveAgent = new https.Agent({
  keepAlive: true,
  maxSockets: 1,
});

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class LegalSourceClient {
  private configs: Record<LegalSourceId, SourceConfig>;
  private enabledMap: Record<LegalSourceId, boolean>;
  private buckets: Map<LegalSourceId, BucketState> = new Map();
  private inFlight: Map<string, Promise<unknown>> = new Map();
  private cache: Map<string, EtagCacheEntry> = new Map();

  constructor(overrides?: Partial<Record<LegalSourceId, Partial<SourceConfig>>>) {
    this.configs = { ...DEFAULT_SOURCE_CONFIGS };
    this.enabledMap = {
      tmdb: true,
      anilist: true,
      jikan: true,
      tvmaze: true,
      iptv: true,
      bangumi: true,
    };
    if (overrides) {
      for (const k of Object.keys(overrides) as LegalSourceId[]) {
        this.configs[k] = { ...DEFAULT_SOURCE_CONFIGS[k], ...overrides[k] };
        if (typeof overrides[k]?.enabledByDefault === 'boolean') {
          this.enabledMap[k] = overrides[k]!.enabledByDefault!;
        }
      }
    }
    for (const id of Object.keys(this.configs) as LegalSourceId[]) {
      const cfg = this.configs[id];
      this.buckets.set(id, {
        tokens: cfg.maxTokens,
        lastRefillMs: Date.now(),
        minuteTimestamps: [],
        circuitState: 'CLOSED',
        consecutiveFailures: 0,
        openUntilMs: 0,
        requestsTotal: 0,
        failuresTotal: 0,
        rateLimitedCount: 0,
        cacheHits: 0,
        lastLatencyMs: null,
        lastSuccessAt: null,
        lastError: null,
      });
    }
  }

  isEnabled(source: LegalSourceId): boolean {
    return this.enabledMap[source];
  }

  setEnabled(source: LegalSourceId, enabled: boolean): void {
    this.enabledMap[source] = enabled;
  }

  getAllSourceTelemetry(): SourceTelemetrySnapshot[] {
    const now = Date.now();
    return (Object.keys(this.configs) as LegalSourceId[]).map((id) => {
      const cfg = this.configs[id];
      const st = this.buckets.get(id)!;
      const effectiveCircuit: CircuitState =
        st.circuitState === 'OPEN' && now >= st.openUntilMs ? 'HALF_OPEN' : st.circuitState;
      return {
        source: id,
        label: cfg.label,
        attribution: cfg.attribution,
        license: cfg.license,
        enabled: this.enabledMap[id],
        circuitState: effectiveCircuit,
        requestsTotal: st.requestsTotal,
        failuresTotal: st.failuresTotal,
        consecutiveFailures: st.consecutiveFailures,
        rateLimitedCount: st.rateLimitedCount,
        cacheHits: st.cacheHits,
        lastLatencyMs: st.lastLatencyMs,
        lastSuccessAt: st.lastSuccessAt,
        lastError: st.lastError,
        circuitOpenUntil:
          effectiveCircuit === 'OPEN' ? new Date(st.openUntilMs).toISOString() : null,
      };
    });
  }

  private async waitForToken(source: LegalSourceId): Promise<void> {
    if (process.env.VITEST) return;
    const cfg = this.configs[source];
    const st = this.buckets.get(source)!;

    for (;;) {
      const now = Date.now();
      const elapsed = Math.max(0, now - st.lastRefillMs);
      if (elapsed > 0) {
        const refill = (elapsed / cfg.intervalMs) * cfg.maxTokens;
        st.tokens = Math.min(cfg.maxTokens, st.tokens + refill);
        st.lastRefillMs = now;
      }

      if (cfg.maxPerMinute) {
        st.minuteTimestamps = st.minuteTimestamps.filter((ts) => now - ts < 60_000);
        if (st.minuteTimestamps.length >= cfg.maxPerMinute) {
          const oldest = st.minuteTimestamps[0];
          const waitMs = Math.max(50, 60_000 - (now - oldest));
          await sleep(Math.min(waitMs, 2500));
          continue;
        }
      }

      if (st.tokens >= 1) {
        st.tokens -= 1;
        if (cfg.maxPerMinute) st.minuteTimestamps.push(now);
        return;
      }

      const neededMs = Math.ceil(((1 - st.tokens) / cfg.maxTokens) * cfg.intervalMs);
      await sleep(Math.max(25, Math.min(neededMs, 2000)));
    }
  }

  private async performHttp(
    source: LegalSourceId,
    url: string,
    init: {
      method?: 'GET' | 'POST';
      headers?: Record<string, string>;
      body?: string;
      etag?: string;
    }
  ): Promise<{ status: number; etag?: string; retryAfterMs?: number; text: string }> {
    const cfg = this.configs[source];
    const headers: Record<string, string> = {
      'User-Agent': 'VelCine/1.0 (+https://velcine.local)',
      Accept: 'application/json, text/plain, */*',
      ...(init.headers || {}),
    };
    if (init.etag) {
      headers['If-None-Match'] = init.etag;
    }
    if (source === 'bangumi' && process.env.BANGUMI_ACCESS_TOKEN?.trim()) {
      headers['Authorization'] = `Bearer ${process.env.BANGUMI_ACCESS_TOKEN.trim()}`;
    }

    if (source === 'tvmaze' && !process.env.VITEST && url.startsWith('https://')) {
      return new Promise((resolve, reject) => {
        const req = https.request(
          url,
          {
            method: init.method || 'GET',
            agent: tvMazeKeepAliveAgent,
            timeout: cfg.timeoutMs,
            headers,
          },
          (resp) => {
            const chunks: Buffer[] = [];
            resp.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
            resp.on('end', () => {
              const status = resp.statusCode || 0;
              const etagHeader = resp.headers.etag ? String(resp.headers.etag) : undefined;
              const retryAfterRaw = resp.headers['retry-after']
                ? parseInt(String(resp.headers['retry-after']), 10)
                : NaN;
              resolve({
                status,
                etag: etagHeader,
                retryAfterMs: Number.isFinite(retryAfterRaw) ? retryAfterRaw * 1000 : undefined,
                text: Buffer.concat(chunks).toString('utf8'),
              });
            });
          }
        );
        req.on('timeout', () => req.destroy(new Error(`Timeout after ${cfg.timeoutMs}ms`)));
        req.on('error', reject);
        if (init.body) req.write(init.body);
        req.end();
      });
    }

    const resp = await fetch(url, {
      method: init.method || 'GET',
      headers,
      body: init.body,
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });
    const text = await resp.text();
    const retryAfterRaw = resp.headers.get('retry-after');
    const retryAfterSec = retryAfterRaw ? parseInt(retryAfterRaw, 10) : NaN;
    return {
      status: resp.status,
      etag: resp.headers.get('etag') || undefined,
      retryAfterMs: Number.isFinite(retryAfterSec) ? retryAfterSec * 1000 : undefined,
      text,
    };
  }

  /**
   * Executes a rate-limited, deduplicated, Zod-validated request with retries and circuit breaking.
   */
  async requestJson<T>(
    source: LegalSourceId,
    url: string,
    options?: {
      method?: 'GET' | 'POST';
      headers?: Record<string, string>;
      body?: string;
      schema?: z.ZodType<T>;
      cacheKey?: string;
      cacheTtlMs?: number;
      bypassCache?: boolean;
    }
  ): Promise<T | null> {
    if (!this.enabledMap[source]) {
      return null;
    }

    const st = this.buckets.get(source)!;
    const cfg = this.configs[source];
    const now = Date.now();

    if (st.circuitState === 'OPEN') {
      if (now < st.openUntilMs) {
        return null;
      }
      st.circuitState = 'HALF_OPEN';
    }

    const cKey = options?.cacheKey || `${source}:${options?.method || 'GET'}:${url}:${options?.body || ''}`;
    const ttl = options?.cacheTtlMs ?? cfg.cacheTtlMs ?? 0;
    const cached = !options?.bypassCache ? this.cache.get(cKey) : undefined;
    if (cached && cached.expiresAt > now) {
      st.cacheHits += 1;
      return cached.data as T;
    }

    const existingFlight = this.inFlight.get(cKey);
    if (existingFlight) {
      return existingFlight as Promise<T | null>;
    }

    const work = (async (): Promise<T | null> => {
      const started = Date.now();
      let lastErrMsg: string | null = null;

      for (let attempt = 0; attempt <= cfg.maxRetries; attempt++) {
        await this.waitForToken(source);
        st.requestsTotal += 1;

        try {
          const httpRes = await this.performHttp(source, url, {
            method: options?.method,
            headers: options?.headers,
            body: options?.body,
            etag: cached?.etag,
          });

          if (httpRes.status === 304 && cached) {
            cached.expiresAt = Date.now() + (ttl || 300_000);
            st.consecutiveFailures = 0;
            st.circuitState = 'CLOSED';
            st.lastLatencyMs = Date.now() - started;
            st.lastSuccessAt = new Date().toISOString();
            st.cacheHits += 1;
            return cached.data as T;
          }

          if (httpRes.status === 429 || httpRes.status >= 500) {
            if (httpRes.status === 429) st.rateLimitedCount += 1;
            lastErrMsg = `HTTP ${httpRes.status}`;
            if (attempt < cfg.maxRetries) {
              const waitMs =
                httpRes.retryAfterMs !== undefined
                  ? Math.min(httpRes.retryAfterMs, 10_000)
                  : cfg.baseBackoffMs * 2 ** attempt;
              await sleep(process.env.VITEST ? 15 : waitMs);
              continue;
            }
            throw new Error(lastErrMsg);
          }

          if (httpRes.status < 200 || httpRes.status >= 300) {
            lastErrMsg = `HTTP ${httpRes.status}`;
            st.lastError = lastErrMsg;
            return null;
          }

          const rawJson = JSON.parse(httpRes.text);
          const validated = options?.schema ? options.schema.parse(rawJson) : (rawJson as T);

          st.consecutiveFailures = 0;
          st.circuitState = 'CLOSED';
          st.lastError = null;
          st.lastLatencyMs = Date.now() - started;
          st.lastSuccessAt = new Date().toISOString();

          if (ttl > 0 || httpRes.etag) {
            this.cache.set(cKey, {
              etag: httpRes.etag,
              expiresAt: Date.now() + (ttl || 60_000),
              data: validated,
            });
          }
          return validated;
        } catch (err: any) {
          lastErrMsg = err?.message || 'Network or schema error';
          if (attempt < cfg.maxRetries) {
            await sleep(process.env.VITEST ? 15 : cfg.baseBackoffMs * 2 ** attempt);
            continue;
          }
        }
      }

      st.failuresTotal += 1;
      st.consecutiveFailures += 1;
      st.lastError = lastErrMsg || 'Request failed';
      if (st.consecutiveFailures >= cfg.circuitFailureThreshold) {
        st.circuitState = 'OPEN';
        st.openUntilMs = Date.now() + cfg.circuitOpenDurationMs;
      }
      return null;
    })().finally(() => {
      this.inFlight.delete(cKey);
    });

    this.inFlight.set(cKey, work);
    return work;
  }

  /**
   * Executes a rate-limited, deduplicated text fetch (used for XMLTV EPG / HLS manifests).
   */
  async requestText(
    source: LegalSourceId,
    url: string,
    cacheTtlMs = 0
  ): Promise<string | null> {
    if (!this.enabledMap[source]) return null;
    const cKey = `${source}:TEXT:${url}`;
    const now = Date.now();
    const cached = cacheTtlMs > 0 ? this.cache.get(cKey) : undefined;
    if (cached && cached.expiresAt > now) return cached.data as string;

    const flight = this.inFlight.get(cKey);
    if (flight) return flight as Promise<string | null>;

    const st = this.buckets.get(source)!;
    const work = (async (): Promise<string | null> => {
      await this.waitForToken(source);
      st.requestsTotal += 1;
      try {
        const res = await this.performHttp(source, url, { etag: cached?.etag });
        if (res.status === 304 && cached) {
          cached.expiresAt = Date.now() + (cacheTtlMs || 60_000);
          return cached.data as string;
        }
        if (res.status < 200 || res.status >= 300) return null;
        st.consecutiveFailures = 0;
        st.circuitState = 'CLOSED';
        st.lastSuccessAt = new Date().toISOString();
        if (cacheTtlMs > 0) {
          this.cache.set(cKey, { etag: res.etag, expiresAt: Date.now() + cacheTtlMs, data: res.text });
        }
        return res.text;
      } catch (err: any) {
        st.failuresTotal += 1;
        st.consecutiveFailures += 1;
        st.lastError = err?.message || 'Text fetch failed';
        return null;
      }
    })().finally(() => {
      this.inFlight.delete(cKey);
    });

    this.inFlight.set(cKey, work);
    return work;
  }
}

export const sharedSourceClient = new LegalSourceClient();
