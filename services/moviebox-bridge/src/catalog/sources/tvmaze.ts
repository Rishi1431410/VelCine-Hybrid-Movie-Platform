import { z } from 'zod';
import { LegalSourceClient, sharedSourceClient } from './source-client';

const TVMAZE_BASE = 'https://api.tvmaze.com';

const TvMazeShowSchema = z.object({
  id: z.number(),
  url: z.string().nullable().optional(),
  name: z.string(),
  externals: z
    .object({
      imdb: z.string().nullable().optional(),
      thetvdb: z.number().nullable().optional(),
    })
    .nullable()
    .optional(),
  officialSite: z.string().nullable().optional(),
  image: z
    .object({
      medium: z.string().nullable().optional(),
      original: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  _links: z
    .object({
      nextepisode: z.object({ href: z.string(), name: z.string().optional() }).nullable().optional(),
    })
    .nullable()
    .optional(),
});

const TvMazeScheduleEntrySchema = z.object({
  id: z.number(),
  name: z.string(),
  season: z.number().nullable().optional(),
  number: z.number().nullable().optional(),
  airdate: z.string().nullable().optional(),
  airstamp: z.string().nullable().optional(),
  show: TvMazeShowSchema.optional(),
  _embedded: z
    .object({
      show: TvMazeShowSchema.optional(),
    })
    .optional(),
});

const TvMazeScheduleArraySchema = z.array(TvMazeScheduleEntrySchema);
const TvMazeUpdatesSchema = z.record(z.string(), z.number());

export interface TvMazeScheduleSlot {
  episodeId: number;
  episodeTitle: string;
  season: number;
  episode: number;
  airdate: string;
  airstamp: string;
  showId: number;
  showName: string;
  imdbId?: string;
  posterUrl?: string;
}

export class TvMazeSourceClient {
  constructor(private sourceClient: LegalSourceClient = sharedSourceClient) {}

  private mapScheduleRows(rows: z.infer<typeof TvMazeScheduleArraySchema> | null): TvMazeScheduleSlot[] {
    if (!rows) return [];
    const out: TvMazeScheduleSlot[] = [];
    for (const r of rows) {
      const show = r.show || r._embedded?.show;
      if (!show) continue;
      out.push({
        episodeId: r.id,
        episodeTitle: r.name,
        season: r.season || 1,
        episode: r.number || 1,
        airdate: r.airdate || '',
        airstamp: r.airstamp || r.airdate || '',
        showId: show.id,
        showName: show.name,
        imdbId: show.externals?.imdb || undefined,
        posterUrl: show.image?.original || show.image?.medium || undefined,
      });
    }
    return out;
  }

  async fetchSchedule(country = 'US', dateIso?: string): Promise<TvMazeScheduleSlot[]> {
    const qs = new URLSearchParams({ country });
    if (dateIso) qs.set('date', dateIso);
    const rows = await this.sourceClient.requestJson(
      'tvmaze',
      `${TVMAZE_BASE}/schedule?${qs.toString()}`,
      { schema: TvMazeScheduleArraySchema, cacheTtlMs: 30 * 60 * 1000 }
    );
    return this.mapScheduleRows(rows);
  }

  async fetchWebSchedule(dateIso?: string): Promise<TvMazeScheduleSlot[]> {
    const qs = dateIso ? `?date=${encodeURIComponent(dateIso)}` : '';
    const rows = await this.sourceClient.requestJson(
      'tvmaze',
      `${TVMAZE_BASE}/schedule/web${qs}`,
      { schema: TvMazeScheduleArraySchema, cacheTtlMs: 30 * 60 * 1000 }
    );
    return this.mapScheduleRows(rows);
  }

  async fetchUpdatedShows(since: 'day' | 'week' = 'day'): Promise<Record<string, number>> {
    const data = await this.sourceClient.requestJson(
      'tvmaze',
      `${TVMAZE_BASE}/updates/shows?since=${since}`,
      { schema: TvMazeUpdatesSchema, cacheTtlMs: 30 * 60 * 1000 }
    );
    return data || {};
  }

  async lookupShowByImdb(imdbId: string): Promise<z.infer<typeof TvMazeShowSchema> | null> {
    const clean = imdbId.trim();
    if (!clean) return null;
    return this.sourceClient.requestJson(
      'tvmaze',
      `${TVMAZE_BASE}/lookup/shows?imdb=${encodeURIComponent(clean)}`,
      { schema: TvMazeShowSchema, cacheTtlMs: 12 * 60 * 60 * 1000 }
    );
  }

  /** Date-memoized full schedule fetch (cached 12h per UTC day so large /schedule/full is never refetched per view). */
  async fetchFullSchedule(limit = 120): Promise<TvMazeScheduleSlot[]> {
    const dayKey = new Date().toISOString().slice(0, 10);
    const rows = await this.sourceClient.requestJson(
      'tvmaze',
      `${TVMAZE_BASE}/schedule/full?v=${dayKey}`,
      { schema: TvMazeScheduleArraySchema, cacheTtlMs: 12 * 60 * 60 * 1000 }
    );
    return this.mapScheduleRows(rows).slice(0, limit);
  }

  /** Returns shows currently airing around now from today's keyless TVmaze schedule. */
  async fetchOnNow(country = 'US', limit = 24): Promise<TvMazeScheduleSlot[]> {
    const slots = await this.fetchSchedule(country);
    const nowMs = Date.now();
    const nearby = slots.filter((s) => {
      const ms = Date.parse(s.airstamp);
      if (!Number.isFinite(ms)) return false;
      return Math.abs(ms - nowMs) <= 2 * 60 * 60 * 1000;
    });
    return (nearby.length > 0 ? nearby : slots).slice(0, limit);
  }
}
