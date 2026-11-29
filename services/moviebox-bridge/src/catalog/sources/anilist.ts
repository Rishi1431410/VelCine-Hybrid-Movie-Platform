import { z } from 'zod';
import { OfficialWatchLink } from '@velcine/providers';
import { LegalSourceClient, sharedSourceClient } from './source-client';

const ANILIST_GRAPHQL = 'https://graphql.anilist.co';

const AniListMediaSchema = z.object({
  id: z.number(),
  idMal: z.number().nullable().optional(),
  title: z
    .object({
      english: z.string().nullable().optional(),
      romaji: z.string().nullable().optional(),
      native: z.string().nullable().optional(),
    })
    .optional(),
  description: z.string().nullable().optional(),
  seasonYear: z.number().nullable().optional(),
  duration: z.number().nullable().optional(),
  genres: z.array(z.string()).nullable().optional(),
  averageScore: z.number().nullable().optional(),
  popularity: z.number().nullable().optional(),
  episodes: z.number().nullable().optional(),
  countryOfOrigin: z.string().nullable().optional(),
  format: z.string().nullable().optional(),
  status: z.string().nullable().optional(),
  coverImage: z
    .object({
      extraLarge: z.string().nullable().optional(),
      large: z.string().nullable().optional(),
      color: z.string().nullable().optional(),
    })
    .optional(),
  bannerImage: z.string().nullable().optional(),
  trailer: z
    .object({
      id: z.string().nullable().optional(),
      site: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  externalLinks: z
    .array(
      z.object({
        site: z.string().nullable().optional(),
        url: z.string().nullable().optional(),
        type: z.string().nullable().optional(),
      })
    )
    .nullable()
    .optional(),
  nextAiringEpisode: z
    .object({
      airingAt: z.number(),
      episode: z.number(),
    })
    .nullable()
    .optional(),
  characters: z
    .object({
      edges: z
        .array(
          z.object({
            role: z.string().nullable().optional(),
            node: z
              .object({
                id: z.number(),
                name: z.object({ full: z.string().nullable().optional() }).nullable().optional(),
                image: z.object({ large: z.string().nullable().optional() }).nullable().optional(),
              })
              .nullable()
              .optional(),
          })
        )
        .optional(),
    })
    .nullable()
    .optional(),
  staff: z
    .object({
      edges: z
        .array(
          z.object({
            role: z.string().nullable().optional(),
            node: z
              .object({
                id: z.number(),
                name: z.object({ full: z.string().nullable().optional() }).nullable().optional(),
                image: z.object({ large: z.string().nullable().optional() }).nullable().optional(),
              })
              .nullable()
              .optional(),
          })
        )
        .optional(),
    })
    .nullable()
    .optional(),
});

const AniListPageResponseSchema = z.object({
  data: z
    .object({
      Page: z
        .object({
          media: z.array(AniListMediaSchema).optional(),
        })
        .optional(),
    })
    .nullable()
    .optional(),
});

const AniListSingleResponseSchema = z.object({
  data: z
    .object({
      Media: AniListMediaSchema.nullable().optional(),
    })
    .nullable()
    .optional(),
});

const AniListAiringResponseSchema = z.object({
  data: z
    .object({
      Page: z
        .object({
          airingSchedules: z
            .array(
              z.object({
                id: z.number(),
                airingAt: z.number(),
                episode: z.number(),
                media: AniListMediaSchema.nullable().optional(),
              })
            )
            .optional(),
        })
        .optional(),
    })
    .nullable()
    .optional(),
});

export type AniListMediaNode = z.infer<typeof AniListMediaSchema>;

export interface AniListNormalizedRecord {
  anilistId: number;
  malId?: number;
  title: string;
  originalTitle?: string;
  overview: string;
  posterUrl: string;
  backdropUrl: string;
  releaseYear: number;
  runtimeMins: number;
  rating: number;
  popularity: number;
  episodesCount?: number;
  genres: string[];
  originCountry: 'JP' | 'CN';
  mediaSubtype: 'anime' | 'donghua';
  originalLanguage: 'ja' | 'zh';
  dominantColor?: string;
  trailerYoutubeId?: string;
  officialWatchLinks: OfficialWatchLink[];
  nextEpisodeAirDate?: string;
  nextEpisodeNumber?: number;
  castProfiles?: Array<{ id?: number; name: string; character?: string; job?: string; profileUrl?: string }>;
}

export interface AniListAiringSlot {
  scheduleId: number;
  airingAt: number;
  airingIso: string;
  episode: number;
  media: AniListNormalizedRecord;
}

export function extractYoutubeTrailerId(trailer?: { id?: string | null; site?: string | null } | null): string | undefined {
  if (!trailer?.id || !trailer?.site) return undefined;
  if (trailer.site.trim().toLowerCase() !== 'youtube') return undefined;
  return trailer.id.trim() || undefined;
}

export function normalizeAniListLinks(
  links?: Array<{ site?: string | null; url?: string | null; type?: string | null }> | null
): OfficialWatchLink[] {
  if (!Array.isArray(links)) return [];
  const out: OfficialWatchLink[] = [];
  for (const l of links) {
    if (!l.url || !l.site) continue;
    const rawType = String(l.type || '').toUpperCase();
    if (rawType === 'STREAMING' || rawType === 'INFO') {
      out.push({
        provider: l.site,
        url: l.url,
        type: rawType === 'STREAMING' ? 'stream' : 'info',
      });
    }
  }
  return out;
}

export function mapAniListNode(m: AniListMediaNode): AniListNormalizedRecord | null {
  const poster = m.coverImage?.extraLarge || m.coverImage?.large || '';
  if (!m.id || !poster) return null;
  const isDonghua = m.countryOfOrigin === 'CN';
  const originCountry: 'JP' | 'CN' = isDonghua ? 'CN' : 'JP';
  const title = (m.title?.english || m.title?.romaji || 'Anime').trim();
  const rawGenres = Array.isArray(m.genres) ? m.genres.filter(Boolean) : [];
  const genres = isDonghua
    ? Array.from(new Set(['Donghua', ...rawGenres]))
    : Array.from(new Set(['Anime', ...rawGenres]));

  const staffProfiles = (m.staff?.edges || [])
    .filter((e) => Boolean(e.node?.name?.full))
    .slice(0, 4)
    .map((e) => ({
      id: e.node?.id,
      name: String(e.node?.name?.full || ''),
      job: e.role || 'Staff',
      profileUrl: e.node?.image?.large || undefined,
    }));
  const characterProfiles = (m.characters?.edges || [])
    .filter((e) => Boolean(e.node?.name?.full))
    .slice(0, 10)
    .map((e) => ({
      id: e.node?.id,
      name: String(e.node?.name?.full || ''),
      character: e.role ? String(e.role) : 'Character',
      profileUrl: e.node?.image?.large || undefined,
    }));
  const castProfiles = [...staffProfiles, ...characterProfiles];

  return {
    anilistId: m.id,
    malId: m.idMal ?? undefined,
    title,
    originalTitle: m.title?.romaji || m.title?.native || undefined,
    overview: String(m.description || '').replace(/<[^>]+>/g, '').trim() || 'Animated series.',
    posterUrl: poster,
    backdropUrl: m.bannerImage || poster,
    releaseYear: m.seasonYear || 2024,
    runtimeMins: m.duration || 24,
    rating: m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : 8.1,
    popularity: m.popularity || 0,
    episodesCount: m.episodes ?? undefined,
    genres,
    originCountry,
    mediaSubtype: isDonghua ? 'donghua' : 'anime',
    originalLanguage: isDonghua ? 'zh' : 'ja',
    dominantColor: m.coverImage?.color || undefined,
    trailerYoutubeId: extractYoutubeTrailerId(m.trailer),
    officialWatchLinks: normalizeAniListLinks(m.externalLinks),
    nextEpisodeAirDate: m.nextAiringEpisode
      ? new Date(m.nextAiringEpisode.airingAt * 1000).toISOString()
      : undefined,
    nextEpisodeNumber: m.nextAiringEpisode?.episode,
    ...(castProfiles.length > 0 ? { castProfiles } : {}),
  };
}

export class AniListSourceClient {
  constructor(private sourceClient: LegalSourceClient = sharedSourceClient) {}

  async fetchCatalog(options: {
    countryOfOrigin: 'JP' | 'CN';
    sort?: string[];
    status?: string;
    page?: number;
    perPage?: number;
  }): Promise<AniListNormalizedRecord[]> {
    const query = `
      query ($page: Int, $perPage: Int, $sort: [MediaSort], $country: CountryCode, $status: MediaStatus) {
        Page(page: $page, perPage: $perPage) {
          media(type: ANIME, countryOfOrigin: $country, status: $status, sort: $sort, isAdult: false) {
            id idMal
            title { english romaji native }
            description(asHtml: false)
            seasonYear duration genres averageScore popularity episodes
            countryOfOrigin format status
            coverImage { extraLarge large color }
            bannerImage
            trailer { id site }
            externalLinks { site url type }
            nextAiringEpisode { airingAt episode }
          }
        }
      }
    `;

    const res = await this.sourceClient.requestJson('anilist', ANILIST_GRAPHQL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query,
        variables: {
          page: options.page || 1,
          perPage: options.perPage || 20,
          sort: options.sort || ['TRENDING_DESC'],
          country: options.countryOfOrigin,
          ...(options.status ? { status: options.status } : {}),
        },
      }),
      schema: AniListPageResponseSchema,
      cacheTtlMs: 300_000,
    });

    const nodes = res?.data?.Page?.media || [];
    return nodes.map(mapAniListNode).filter((x): x is AniListNormalizedRecord => Boolean(x));
  }

  /**
   * Fetches AniList catalog across a release-year range [startYear..endYear] (`START_DATE` oldest->latest or `POPULARITY_DESC`).
   * Supports separating Chinese Donghua (`CN`) from Japanese Anime (`JP`) cleanly without exceeding AniList's 5,000 result cap.
   */
  async fetchCatalogByYearRange(options: {
    countryOfOrigin: 'JP' | 'CN';
    startYear: number;
    endYear: number;
    sort?: string[];
    page?: number;
    perPage?: number;
  }): Promise<AniListNormalizedRecord[]> {
    const query = `
      query ($page: Int, $perPage: Int, $sort: [MediaSort], $country: CountryCode, $startDateGreater: FuzzyDateInt, $startDateLesser: FuzzyDateInt) {
        Page(page: $page, perPage: $perPage) {
          media(
            type: ANIME,
            countryOfOrigin: $country,
            sort: $sort,
            startDate_greater: $startDateGreater,
            startDate_lesser: $startDateLesser,
            isAdult: false
          ) {
            id idMal
            title { english romaji native }
            description(asHtml: false)
            seasonYear duration genres averageScore popularity episodes
            countryOfOrigin format status
            coverImage { extraLarge large color }
            bannerImage
            trailer { id site }
            externalLinks { site url type }
            nextAiringEpisode { airingAt episode }
          }
        }
      }
    `;

    const startDateGreater = Math.max(1950, options.startYear) * 10000;
    const startDateLesser = Math.min(2030, options.endYear) * 10000 + 1231;

    const res = await this.sourceClient.requestJson('anilist', ANILIST_GRAPHQL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query,
        variables: {
          page: options.page || 1,
          perPage: Math.min(50, Math.max(1, options.perPage || 40)),
          sort: options.sort || ['POPULARITY_DESC'],
          country: options.countryOfOrigin,
          startDateGreater,
          startDateLesser,
        },
      }),
      schema: AniListPageResponseSchema,
      cacheTtlMs: 30 * 60 * 1000,
    });

    const nodes = res?.data?.Page?.media || [];
    return nodes.map(mapAniListNode).filter((x): x is AniListNormalizedRecord => Boolean(x));
  }

  /** Searches AniList directly (`countryOfOrigin` optional; separates JP anime & CN donghua cleanly). */
  async searchCatalog(searchQuery: string, countryOfOrigin?: 'JP' | 'CN', perPage = 16): Promise<AniListNormalizedRecord[]> {
    const clean = searchQuery.trim();
    if (!clean) return [];
    const query = `
      query ($search: String, $perPage: Int, $country: CountryCode) {
        Page(page: 1, perPage: $perPage) {
          media(search: $search, type: ANIME, countryOfOrigin: $country, isAdult: false, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
            id idMal
            title { english romaji native }
            description(asHtml: false)
            seasonYear duration genres averageScore popularity episodes
            countryOfOrigin format status
            coverImage { extraLarge large color }
            bannerImage
            trailer { id site }
            externalLinks { site url type }
            nextAiringEpisode { airingAt episode }
          }
        }
      }
    `;
    const res = await this.sourceClient.requestJson('anilist', ANILIST_GRAPHQL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query,
        variables: {
          search: clean,
          perPage: Math.min(50, Math.max(1, perPage)),
          ...(countryOfOrigin ? { country: countryOfOrigin } : {}),
        },
      }),
      schema: AniListPageResponseSchema,
      cacheTtlMs: 10 * 60 * 1000,
    });
    const nodes = res?.data?.Page?.media || [];
    return nodes.map(mapAniListNode).filter((x): x is AniListNormalizedRecord => Boolean(x));
  }

  async fetchById(id: number): Promise<AniListNormalizedRecord | null> {
    const query = `
      query ($id: Int) {
        Media(id: $id, type: ANIME, isAdult: false) {
          id idMal
          title { english romaji native }
          description(asHtml: false)
          seasonYear duration genres averageScore popularity episodes
          countryOfOrigin format status
          coverImage { extraLarge large color }
          bannerImage
          trailer { id site }
          externalLinks { site url type }
          nextAiringEpisode { airingAt episode }
          characters(sort: [ROLE, FAVOURITES_DESC], perPage: 10) {
            edges {
              role
              node { id name { full } image { large } }
            }
          }
          staff(perPage: 4) {
            edges {
              role
              node { id name { full } image { large } }
            }
          }
        }
      }
    `;
    const res = await this.sourceClient.requestJson('anilist', ANILIST_GRAPHQL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { id } }),
      schema: AniListSingleResponseSchema,
      cacheTtlMs: 300_000,
    });
    const node = res?.data?.Media;
    return node ? mapAniListNode(node) : null;
  }

  async fetchRecommendationsById(id: number, limit = 12): Promise<AniListNormalizedRecord[]> {
    const query = `
      query ($id: Int) {
        Media(id: $id, type: ANIME, isAdult: false) {
          recommendations(sort: [RATING_DESC], perPage: 14) {
            nodes {
              mediaRecommendation {
                id idMal
                title { english romaji native }
                description(asHtml: false)
                seasonYear duration genres averageScore popularity episodes
                countryOfOrigin format status
                coverImage { extraLarge large color }
                bannerImage
                trailer { id site }
                externalLinks { site url type }
              }
            }
          }
        }
      }
    `;
    const RecSchema = z.object({
      data: z
        .object({
          Media: z
            .object({
              recommendations: z
                .object({
                  nodes: z
                    .array(
                      z.object({
                        mediaRecommendation: AniListMediaSchema.nullable().optional(),
                      })
                    )
                    .optional(),
                })
                .nullable()
                .optional(),
            })
            .nullable()
            .optional(),
        })
        .nullable()
        .optional(),
    });
    const res = await this.sourceClient.requestJson('anilist', ANILIST_GRAPHQL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { id } }),
      schema: RecSchema,
      cacheTtlMs: 300_000,
    });
    const recs = (res?.data?.Media?.recommendations?.nodes || [])
      .map((n) => (n.mediaRecommendation ? mapAniListNode(n.mediaRecommendation) : null))
      .filter((x): x is AniListNormalizedRecord => Boolean(x));
    return recs.slice(0, limit);
  }

  async fetchAiringSchedule(daysAhead = 7): Promise<{
    anime: AniListAiringSlot[];
    donghua: AniListAiringSlot[];
  }> {
    const nowSec = Math.floor(Date.now() / 1000) - 3600;
    const endSec = nowSec + daysAhead * 86400;
    const query = `
      query ($start: Int, $end: Int) {
        Page(page: 1, perPage: 50) {
          airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
            id airingAt episode
            media {
              id idMal
              title { english romaji native }
              description(asHtml: false)
              seasonYear duration genres averageScore popularity episodes
              countryOfOrigin format status
              coverImage { extraLarge large color }
              bannerImage
              trailer { id site }
              externalLinks { site url type }
              nextAiringEpisode { airingAt episode }
            }
          }
        }
      }
    `;
    const res = await this.sourceClient.requestJson('anilist', ANILIST_GRAPHQL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { start: nowSec, end: endSec } }),
      schema: AniListAiringResponseSchema,
      cacheTtlMs: 30 * 60 * 1000,
    });

    const anime: AniListAiringSlot[] = [];
    const donghua: AniListAiringSlot[] = [];
    for (const slot of res?.data?.Page?.airingSchedules || []) {
      if (!slot.media) continue;
      if (slot.media.countryOfOrigin !== 'JP' && slot.media.countryOfOrigin !== 'CN') continue;
      const mapped = mapAniListNode(slot.media);
      if (!mapped) continue;
      const item: AniListAiringSlot = {
        scheduleId: slot.id,
        airingAt: slot.airingAt,
        airingIso: new Date(slot.airingAt * 1000).toISOString(),
        episode: slot.episode,
        media: mapped,
      };
      if (mapped.mediaSubtype === 'donghua') donghua.push(item);
      else anime.push(item);
    }

    return { anime, donghua };
  }
}
