import { z } from 'zod';
import { LegalSourceClient, sharedSourceClient } from './source-client';

const JIKAN_API_BASE = 'https://api.jikan.moe/v4';

const JikanAnimeSchema = z.object({
  mal_id: z.number(),
  url: z.string().nullable().optional(),
  title: z.string(),
  title_english: z.string().nullable().optional(),
  synopsis: z.string().nullable().optional(),
  score: z.number().nullable().optional(),
  trailer: z
    .object({
      youtube_id: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
});

const JikanSearchResponseSchema = z.object({
  data: z.array(JikanAnimeSchema).default([]),
});

const JikanByIdResponseSchema = z.object({
  data: JikanAnimeSchema.nullable().optional(),
});

export interface JikanEnrichment {
  malId: number;
  url?: string;
  title: string;
  synopsis?: string;
  score?: number;
  trailerYoutubeId?: string;
}

export class JikanSourceClient {
  constructor(private sourceClient: LegalSourceClient = sharedSourceClient) {}

  isEnabled(): boolean {
    return this.sourceClient.isEnabled('jikan');
  }

  setEnabled(enabled: boolean): void {
    this.sourceClient.setEnabled('jikan', enabled);
  }

  async fetchByMalId(malId: number): Promise<JikanEnrichment | null> {
    if (!this.isEnabled() || !malId) return null;
    const res = await this.sourceClient.requestJson(
      'jikan',
      `${JIKAN_API_BASE}/anime/${malId}`,
      {
        schema: JikanByIdResponseSchema,
        cacheTtlMs: 12 * 60 * 60 * 1000,
      }
    );
    const d = res?.data;
    if (!d) return null;
    return {
      malId: d.mal_id,
      url: d.url || `https://myanimelist.net/anime/${d.mal_id}`,
      title: d.title_english || d.title,
      synopsis: d.synopsis || undefined,
      score: typeof d.score === 'number' ? d.score : undefined,
      trailerYoutubeId: d.trailer?.youtube_id || undefined,
    };
  }

  async searchForMalEnrichment(title: string): Promise<JikanEnrichment | null> {
    if (!this.isEnabled() || !title.trim()) return null;
    const res = await this.sourceClient.requestJson(
      'jikan',
      `${JIKAN_API_BASE}/anime?q=${encodeURIComponent(title.trim())}&limit=3&sfw=true`,
      {
        schema: JikanSearchResponseSchema,
        cacheTtlMs: 6 * 60 * 60 * 1000,
      }
    );
    const d = res?.data?.[0];
    if (!d) return null;
    return {
      malId: d.mal_id,
      url: d.url || `https://myanimelist.net/anime/${d.mal_id}`,
      title: d.title_english || d.title,
      synopsis: d.synopsis || undefined,
      score: typeof d.score === 'number' ? d.score : undefined,
      trailerYoutubeId: d.trailer?.youtube_id || undefined,
    };
  }
}
