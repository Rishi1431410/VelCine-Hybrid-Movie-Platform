import { z } from 'zod';
import { LegalSourceClient, sharedSourceClient } from './source-client';

const BANGUMI_API_BASE = 'https://api.bgm.tv/v0';

const BangumiSubjectSchema = z.object({
  id: z.number(),
  name: z.string(),
  name_cn: z.string().optional().default(''),
  summary: z.string().optional().default(''),
  date: z.string().nullable().optional(),
  platform: z.string().optional().default(''),
  images: z
    .object({
      large: z.string().nullable().optional(),
      common: z.string().nullable().optional(),
      medium: z.string().nullable().optional(),
      small: z.string().nullable().optional(),
      grid: z.string().nullable().optional(),
    })
    .optional(),
  rating: z
    .object({
      rank: z.number().nullable().optional(),
      total: z.number().nullable().optional(),
      score: z.number().nullable().optional(),
    })
    .optional(),
  eps: z.number().nullable().optional(),
});

const BangumiSearchResponseSchema = z.object({
  total: z.number().optional().default(0),
  limit: z.number().optional().default(10),
  offset: z.number().optional().default(0),
  data: z.array(BangumiSubjectSchema).default([]),
});

export interface BangumiEnrichment {
  bangumiId: number;
  title: string;
  titleCn?: string;
  summary?: string;
  score?: number;
  posterUrl?: string;
  episodes?: number;
  releaseDate?: string;
}

export class BangumiSourceClient {
  constructor(private sourceClient: LegalSourceClient = sharedSourceClient) {}

  isEnabled(): boolean {
    return this.sourceClient.isEnabled('bangumi');
  }

  setEnabled(enabled: boolean): void {
    this.sourceClient.setEnabled('bangumi', enabled);
  }

  async fetchSubject(id: number): Promise<BangumiEnrichment | null> {
    if (!this.isEnabled() || !id) return null;
    const res = await this.sourceClient.requestJson(
      'bangumi',
      `${BANGUMI_API_BASE}/subjects/${id}`,
      {
        schema: BangumiSubjectSchema,
        cacheTtlMs: 24 * 60 * 60 * 1000,
      }
    );
    if (!res) return null;
    return {
      bangumiId: res.id,
      title: res.name_cn || res.name,
      titleCn: res.name_cn || undefined,
      summary: res.summary || undefined,
      score: res.rating?.score ? Math.round(res.rating.score * 10) / 10 : undefined,
      posterUrl: res.images?.large || res.images?.common || res.images?.medium || undefined,
      episodes: res.eps || undefined,
      releaseDate: res.date || undefined,
    };
  }

  async searchSubjects(keyword: string): Promise<BangumiEnrichment[]> {
    if (!this.isEnabled() || !keyword.trim()) return [];
    const body = JSON.stringify({
      keyword: keyword.trim(),
      filter: {
        type: [2], // 2 = Anime / Animation
      },
    });

    const res = await this.sourceClient.requestJson(
      'bangumi',
      `${BANGUMI_API_BASE}/search/subjects`,
      {
        method: 'POST',
        body,
        headers: {
          'Content-Type': 'application/json',
        },
        schema: BangumiSearchResponseSchema,
        cacheTtlMs: 12 * 60 * 60 * 1000,
      }
    );

    if (!res?.data || !Array.isArray(res.data)) return [];
    return res.data.map((item) => ({
      bangumiId: item.id,
      title: item.name_cn || item.name,
      titleCn: item.name_cn || undefined,
      summary: item.summary || undefined,
      score: item.rating?.score ? Math.round(item.rating.score * 10) / 10 : undefined,
      posterUrl: item.images?.large || item.images?.common || item.images?.medium || undefined,
      episodes: item.eps || undefined,
      releaseDate: item.date || undefined,
    }));
  }
}

export const sharedBangumiClient = new BangumiSourceClient();
