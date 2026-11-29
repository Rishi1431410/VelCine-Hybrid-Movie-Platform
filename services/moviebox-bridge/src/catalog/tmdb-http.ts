import https from 'node:https';
import { getTmdbAuthConfig } from '../config/env';

const TMDB_API_BASE = 'https://api.themoviedb.org/3';

/**
 * Reliable IPv4-first TMDB HTTP client.
 * Avoids Node 22 undici IPv6 TLS ECONNRESET stalls on dual-stack hosts while
 * delegating seamlessly to global `fetch` inside Vitest unit tests.
 */
export async function tmdbRequestJson<T>(
  endpoint: string,
  params: Record<string, string | number> = {},
  timeoutMs = 6000,
  maxAttempts = 3
): Promise<T | null> {
  const auth = getTmdbAuthConfig();
  if (!auth) return null;

  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v) !== '') {
      search.set(k, String(v));
    }
  }
  if (auth.mode === 'api_key') {
    search.set('api_key', auth.token);
  }

  const qs = search.toString();
  const url = `${TMDB_API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}${qs ? `?${qs}` : ''}`;

  const headers: Record<string, string> = {
    'User-Agent': 'VelCine/1.0 (Media Catalog Client)',
    Accept: 'application/json',
    Connection: 'close',
  };
  if (auth.mode === 'bearer') {
    headers.Authorization = `Bearer ${auth.token}`;
  }

  if (process.env.VITEST) {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        const resp = await fetch(url, { signal: controller.signal, headers });
        clearTimeout(timer);
        if (!resp.ok) return null;
        return (await resp.json()) as T;
      } catch {
        if (attempt < maxAttempts - 1) await new Promise((r) => setTimeout(r, 100 * (attempt + 1)));
      }
    }
    return null;
  }

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const parsed = await new Promise<T | null>((resolve, reject) => {
        const req = https.request(
          url,
          {
            method: 'GET',
            family: 4,
            timeout: timeoutMs,
            headers,
          },
          (resp) => {
            const chunks: Buffer[] = [];
            resp.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
            resp.on('end', () => {
              const status = resp.statusCode || 0;
              if (status < 200 || status >= 300) {
                resolve(null);
                return;
              }
              try {
                const raw = Buffer.concat(chunks).toString('utf8');
                resolve(JSON.parse(raw) as T);
              } catch {
                resolve(null);
              }
            });
          }
        );
        req.on('timeout', () => {
          req.destroy(new Error('TMDB IPv4 request timeout'));
        });
        req.on('error', (err) => reject(err));
        req.end();
      });
      return parsed;
    } catch {
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
      }
    }
  }

  return null;
}
