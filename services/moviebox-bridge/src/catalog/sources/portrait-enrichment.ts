import https from 'node:https';
import { tmdbRequestJson } from '../tmdb-http';

export interface CastProfileEntry {
  id?: number;
  name: string;
  character?: string;
  job?: string;
  profileUrl?: string;
}

const portraitCache = new Map<string, { expiresAt: number; url: string | null }>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours

async function fetchWikipediaSummaryThumb(personName: string): Promise<string | null> {
  const cleanName = personName.trim();
  if (!cleanName || cleanName.length < 3) return null;
  const cacheKey = `wiki:${cleanName.toLowerCase()}`;
  const cached = portraitCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.url;

  const slug = encodeURIComponent(cleanName.replace(/\s+/g, '_'));
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`;

  const thumb = await new Promise<string | null>((resolve) => {
    if (process.env.VITEST) {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 1800);
      fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'VelCine/1.0 (Cinema Catalog)' },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: any) => resolve(d?.thumbnail?.source ? String(d.thumbnail.source) : null))
        .catch(() => resolve(null))
        .finally(() => clearTimeout(t));
      return;
    }

    const req = https.request(
      url,
      {
        method: 'GET',
        family: 4,
        timeout: 2000,
        headers: {
          'User-Agent': 'VelCine/1.0 (Cinema Catalog)',
          Accept: 'application/json',
          Connection: 'close',
        },
      },
      (resp) => {
        const chunks: Buffer[] = [];
        resp.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
        resp.on('end', () => {
          if ((resp.statusCode || 0) !== 200) {
            resolve(null);
            return;
          }
          try {
            const d = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            const src = d?.thumbnail?.source || d?.originalimage?.source;
            resolve(src && typeof src === 'string' ? src : null);
          } catch {
            resolve(null);
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
    req.on('error', () => resolve(null));
    req.end();
  });

  portraitCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, url: thumb });
  return thumb;
}

async function fetchTmdbPersonFallbackImage(personId: number): Promise<string | null> {
  const cacheKey = `tmdb_person:${personId}`;
  const cached = portraitCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.url;

  const data = await tmdbRequestJson<{ profiles?: Array<{ file_path?: string }> }>(
    `/person/${personId}/images`,
    {},
    2200,
    1
  );
  const firstPath = data?.profiles?.[0]?.file_path;
  const url = firstPath ? `https://image.tmdb.org/t/p/w185${firstPath}` : null;
  portraitCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, url });
  return url;
}

/**
 * Resolves missing TMDB profile photos via /person/{id}/images and cached Wikipedia
 * summary thumbnails, pinning Directors first and sorting verified portraits ahead
 * of unphotographed credits.
 */
export async function enrichAndSortCastProfiles(
  directors: CastProfileEntry[],
  cast: CastProfileEntry[]
): Promise<CastProfileEntry[]> {
  const seenKeys = new Set<string>();
  const dedupedDirectors: CastProfileEntry[] = [];
  for (const d of directors) {
    const k = d.id ? `id:${d.id}` : `name:${d.name.toLowerCase()}`;
    if (!d.name || seenKeys.has(k)) continue;
    seenKeys.add(k);
    dedupedDirectors.push(d);
  }

  const dedupedCast: CastProfileEntry[] = [];
  for (const c of cast) {
    const k = c.id ? `id:${c.id}` : `name:${c.name.toLowerCase()}`;
    if (!c.name || seenKeys.has(k)) continue;
    seenKeys.add(k);
    dedupedCast.push(c);
  }

  const combined = [...dedupedDirectors, ...dedupedCast];
  const missingIndices = combined
    .map((entry, idx) => (!entry.profileUrl ? idx : -1))
    .filter((idx) => idx >= 0)
    .slice(0, 6);

  if (missingIndices.length > 0 && !process.env.VITEST) {
    await Promise.allSettled(
      missingIndices.map(async (idx) => {
        const person = combined[idx];
        let resolvedUrl: string | null = null;
        if (person.id) {
          resolvedUrl = await fetchTmdbPersonFallbackImage(person.id).catch(() => null);
        }
        if (!resolvedUrl) {
          resolvedUrl = await fetchWikipediaSummaryThumb(person.name).catch(() => null);
        }
        if (resolvedUrl) {
          combined[idx] = { ...person, profileUrl: resolvedUrl };
        }
      })
    );
  }

  const finalDirectors = combined.slice(0, dedupedDirectors.length);
  const finalCast = combined.slice(dedupedDirectors.length);
  finalCast.sort((a, b) => Number(Boolean(b.profileUrl)) - Number(Boolean(a.profileUrl)));

  return [...finalDirectors, ...finalCast];
}
