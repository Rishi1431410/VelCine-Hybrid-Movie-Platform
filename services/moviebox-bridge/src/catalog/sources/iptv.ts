import { z } from 'zod';
import { LegalSourceClient, sharedSourceClient } from './source-client';

const IPTV_API_BASE = 'https://iptv-org.github.io/api';

const IptvChannelSchema = z.object({
  id: z.string(),
  name: z.string(),
  alt_names: z.array(z.string()).optional(),
  network: z.string().nullable().optional(),
  country: z.string().default('INT'),
  categories: z.array(z.string()).default([]),
  is_nsfw: z.boolean().default(false),
  launched: z.string().nullable().optional(),
  closed: z.string().nullable().optional(),
  website: z.string().nullable().optional(),
});

const IptvStreamSchema = z.object({
  channel: z.string().nullable().optional(),
  feed: z.string().nullable().optional(),
  title: z.string().nullable().optional(),
  url: z.string().url(),
  quality: z.string().nullable().optional(),
  referrer: z.string().nullable().optional(),
  user_agent: z.string().nullable().optional(),
});

const IptvFeedSchema = z.object({
  channel: z.string(),
  id: z.string(),
  name: z.string().optional(),
  languages: z.array(z.string()).default([]),
  is_main: z.boolean().default(false),
});

const IptvLogoSchema = z.object({
  channel: z.string(),
  url: z.string().url(),
  format: z.string().nullable().optional(),
});

const IptvGuideSchema = z.object({
  channel: z.string().nullable().optional(),
  site: z.string().optional(),
  lang: z.string().optional(),
});

const IptvBlocklistSchema = z.object({
  channel: z.string(),
  reason: z.string().optional(),
});

const IptvCategorySchema = z.object({
  id: z.string(),
  name: z.string(),
});

const IptvCountrySchema = z.object({
  code: z.string(),
  name: z.string(),
});

const IPTV_M3U_FEEDS: Array<{ url: string; defaultCountry: string; defaultCategories: string[] }> = [
  { url: 'https://iptv-org.github.io/iptv/countries/in.m3u', defaultCountry: 'IN', defaultCategories: ['entertainment'] },
  { url: 'https://iptv-org.github.io/iptv/countries/us.m3u', defaultCountry: 'US', defaultCategories: ['entertainment'] },
  { url: 'https://iptv-org.github.io/iptv/countries/gb.m3u', defaultCountry: 'GB', defaultCategories: ['entertainment'] },
  { url: 'https://iptv-org.github.io/iptv/countries/jp.m3u', defaultCountry: 'JP', defaultCategories: ['entertainment'] },
  { url: 'https://iptv-org.github.io/iptv/countries/kr.m3u', defaultCountry: 'KR', defaultCategories: ['entertainment'] },
  { url: 'https://iptv-org.github.io/iptv/categories/movies.m3u', defaultCountry: 'INT', defaultCategories: ['movies'] },
  { url: 'https://iptv-org.github.io/iptv/categories/sports.m3u', defaultCountry: 'INT', defaultCategories: ['sports'] },
  { url: 'https://iptv-org.github.io/iptv/categories/news.m3u', defaultCountry: 'INT', defaultCategories: ['news'] },
  { url: 'https://iptv-org.github.io/iptv/categories/entertainment.m3u', defaultCountry: 'INT', defaultCategories: ['entertainment'] },
  { url: 'https://iptv-org.github.io/iptv/categories/animation.m3u', defaultCountry: 'INT', defaultCategories: ['animation', 'anime'] },
  { url: 'https://iptv-org.github.io/iptv/categories/kids.m3u', defaultCountry: 'INT', defaultCategories: ['kids'] },
  { url: 'https://iptv-org.github.io/iptv/categories/music.m3u', defaultCountry: 'INT', defaultCategories: ['music'] },
  { url: 'https://iptv-org.github.io/iptv/categories/documentary.m3u', defaultCountry: 'INT', defaultCategories: ['documentary'] },
];

const ANIME_LINEAR_NAME_REGEX = /\b(anime|animax|abema|muse|donghua|toonami|crunchyroll|aniplus)\b/i;

export function isAnimeLinearChannel(name: string, categories: string[]): boolean {
  if (categories.some((c) => ['anime', 'animation'].includes(c.toLowerCase()))) return true;
  return ANIME_LINEAR_NAME_REGEX.test(name);
}

export function extractM3uTvgUrls(m3uText: string): string[] {
  if (!m3uText || !m3uText.includes('#EXTM3U')) return [];
  const firstLine = m3uText.split(/\r?\n/, 1)[0] || '';
  const match = firstLine.match(/x-tvg-url="([^"]+)"/i) || firstLine.match(/url-tvg="([^"]+)"/i);
  if (!match?.[1]) return [];
  return match[1]
    .split(/[,\s]+/)
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//i.test(u));
}

export function parseM3uPlaylist(
  m3uText: string,
  defaults?: { defaultCountry?: string; defaultCategories?: string[] }
): LiveChannelNormalized[] {
  if (!m3uText || !m3uText.includes('#EXTM3U')) return [];
  const out: LiveChannelNormalized[] = [];
  const lines = m3uText.split(/\r?\n/);
  let currentMeta: {
    tvgId?: string;
    name?: string;
    logo?: string;
    country?: string;
    group?: string;
    language?: string;
  } | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const attrsPart = line.split(',')[0] || '';
      const titlePart = line.slice(line.indexOf(',') + 1).trim();
      const attr = (key: string) => {
        const m = attrsPart.match(new RegExp(`${key}="([^"]*)"`, 'i'));
        return m ? m[1].trim() : '';
      };
      currentMeta = {
        tvgId: attr('tvg-id') || undefined,
        name: titlePart || attr('tvg-name') || 'Live Channel',
        logo: attr('tvg-logo') || undefined,
        country: attr('tvg-country') || undefined,
        group: attr('group-title') || undefined,
        language: attr('tvg-language') || undefined,
      };
      continue;
    }
    if (line.startsWith('#')) continue;
    if (/^https?:\/\//i.test(line) && currentMeta) {
      const cats = (currentMeta.group || '')
        .split(/[;,]/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const effectiveCats = cats.length > 0 ? cats : defaults?.defaultCategories || ['general'];
      if (effectiveCats.some((c) => NSFW_CATEGORIES.has(c))) {
        currentMeta = null;
        continue;
      }
      const countryCode = (currentMeta.country || defaults?.defaultCountry || 'INT').toUpperCase().slice(0, 3);
      const rawName = currentMeta.name || 'Live Channel';
      const cleanId =
        currentMeta.tvgId ||
        `${rawName.toLowerCase().replace(/[^a-z0-9]+/g, '')}.${countryCode.toLowerCase()}`;
      const chName = currentMeta.name || cleanId;
      const taggedCats = isAnimeLinearChannel(chName, effectiveCats)
        ? Array.from(new Set([...effectiveCats, 'anime']))
        : effectiveCats;
      out.push({
        channelId: cleanId,
        streamId: `iptv_${cleanId.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
        name: chName,
        country: countryCode,
        languages: currentMeta.language
          ? currentMeta.language
              .split(/[;,]/)
              .map((s) => s.trim().toLowerCase())
              .filter(Boolean)
          : ['eng'],
        categories: taggedCats,
        logoUrl: currentMeta.logo || null,
        website: null,
        streamUrl: line,
        quality: null,
        referrer: null,
        userAgent: null,
        hasGuide: false,
      });
      currentMeta = null;
    }
  }
  return out;
}

export interface LiveChannelNormalized {
  channelId: string;
  streamId: string;
  name: string;
  country: string;
  languages: string[];
  categories: string[];
  logoUrl: string | null;
  website: string | null;
  streamUrl: string;
  backupStreamUrls?: string[];
  quality: string | null;
  referrer: string | null;
  userAgent: string | null;
  hasGuide: boolean;
}

export interface EpgProgramRecord {
  channelId: string;
  title: string;
  description: string;
  startIso: string;
  stopIso: string;
}

const NSFW_CATEGORIES = new Set(['xxx', 'adult', 'nsfw', 'erotic', 'porn']);

function xmlUnescape(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseXmltvTimestamp(raw: string): string {
  const m = raw.trim().match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/);
  if (!m) return new Date().toISOString();
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`;
}

export function parseXmltvEpg(xmlText: string, limit = 400): EpgProgramRecord[] {
  if (!xmlText || !xmlText.includes('<programme')) return [];
  const out: EpgProgramRecord[] = [];
  const progRegex = /<programme\s+([^>]+)>([\s\S]*?)<\/programme>/gi;
  let match: RegExpExecArray | null;
  while ((match = progRegex.exec(xmlText)) !== null && out.length < limit) {
    const attrs = match[1];
    const body = match[2];
    const startMatch = attrs.match(/start="([^"]+)"/i);
    const stopMatch = attrs.match(/stop="([^"]+)"/i);
    const chMatch = attrs.match(/channel="([^"]+)"/i);
    const titleMatch = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const descMatch = body.match(/<desc[^>]*>([\s\S]*?)<\/desc>/i);
    if (!chMatch || !titleMatch || !startMatch) continue;
    out.push({
      channelId: xmlUnescape(chMatch[1].trim()),
      title: xmlUnescape(titleMatch[1].replace(/<[^>]+>/g, '').trim()),
      description: descMatch ? xmlUnescape(descMatch[1].replace(/<[^>]+>/g, '').trim()) : '',
      startIso: parseXmltvTimestamp(startMatch[1]),
      stopIso: parseXmltvTimestamp(stopMatch?.[1] || startMatch[1]),
    });
  }
  return out;
}

export class IptvSourceClient {
  constructor(private sourceClient: LegalSourceClient = sharedSourceClient) {}

  async fetchCleanChannels(options?: { customM3uUrl?: string | null }): Promise<LiveChannelNormalized[]> {
    const cacheTtl = 6 * 60 * 60 * 1000;
    const [channels, streams, feeds, logos, guides, blocklist, categoriesMeta, countriesMeta] =
      await Promise.all([
        this.sourceClient.requestJson('iptv', `${IPTV_API_BASE}/channels.json`, {
          schema: z.array(IptvChannelSchema),
          cacheTtlMs: cacheTtl,
        }),
        this.sourceClient.requestJson('iptv', `${IPTV_API_BASE}/streams.json`, {
          schema: z.array(IptvStreamSchema),
          cacheTtlMs: cacheTtl,
        }),
        this.sourceClient.requestJson('iptv', `${IPTV_API_BASE}/feeds.json`, {
          schema: z.array(IptvFeedSchema),
          cacheTtlMs: cacheTtl,
        }),
        this.sourceClient.requestJson('iptv', `${IPTV_API_BASE}/logos.json`, {
          schema: z.array(IptvLogoSchema),
          cacheTtlMs: cacheTtl,
        }),
        this.sourceClient.requestJson('iptv', `${IPTV_API_BASE}/guides.json`, {
          schema: z.array(IptvGuideSchema),
          cacheTtlMs: cacheTtl,
        }),
        this.sourceClient.requestJson('iptv', `${IPTV_API_BASE}/blocklist.json`, {
          schema: z.array(IptvBlocklistSchema),
          cacheTtlMs: cacheTtl,
        }),
        this.sourceClient
          .requestJson('iptv', `${IPTV_API_BASE}/categories.json`, {
            schema: z.array(IptvCategorySchema),
            cacheTtlMs: cacheTtl,
          })
          .catch(() => null),
        this.sourceClient
          .requestJson('iptv', `${IPTV_API_BASE}/countries.json`, {
            schema: z.array(IptvCountrySchema),
            cacheTtlMs: cacheTtl,
          })
          .catch(() => null),
      ]);

    const validCategoryIds = new Set((categoriesMeta || []).map((c) => c.id.toLowerCase()));
    const validCountryCodes = new Set((countriesMeta || []).map((c) => c.code.toUpperCase()));

    const blockedSet = new Set((blocklist || []).map((b) => b.channel));
    const logoByChannel = new Map<string, string>();
    for (const l of logos || []) {
      if (!logoByChannel.has(l.channel)) {
        logoByChannel.set(l.channel, l.url);
      }
    }

    const langsByChannel = new Map<string, Set<string>>();
    for (const f of feeds || []) {
      if (!langsByChannel.has(f.channel)) langsByChannel.set(f.channel, new Set());
      for (const lang of f.languages || []) {
        langsByChannel.get(f.channel)!.add(lang);
      }
    }

    const guideSet = new Set((guides || []).map((g) => g.channel).filter((c): c is string => Boolean(c)));

    const streamsByChannel = new Map<string, Array<z.infer<typeof IptvStreamSchema>>>();
    for (const s of streams || []) {
      if (!s.channel) continue;
      const list = streamsByChannel.get(s.channel) || [];
      if (!list.some((existing) => existing.url.trim() === s.url.trim())) {
        list.push(s);
        streamsByChannel.set(s.channel, list);
      }
    }

    const out: LiveChannelNormalized[] = [];
    const seenUrls = new Set<string>();
    const channelById = new Map<string, LiveChannelNormalized>();
    const addChannel = (item: LiveChannelNormalized) => {
      const normalizedUrl = item.streamUrl.trim();
      if (!normalizedUrl || seenUrls.has(normalizedUrl)) return;
      seenUrls.add(normalizedUrl);
      const existingByCh = channelById.get(item.channelId);
      if (existingByCh) {
        existingByCh.backupStreamUrls = existingByCh.backupStreamUrls || [];
        if (
          existingByCh.streamUrl !== normalizedUrl &&
          !existingByCh.backupStreamUrls.includes(normalizedUrl) &&
          existingByCh.backupStreamUrls.length < 4
        ) {
          existingByCh.backupStreamUrls.push(normalizedUrl);
        }
        return;
      }
      channelById.set(item.channelId, item);
      out.push(item);
    };

    for (const ch of channels || []) {
      if (blockedSet.has(ch.id)) continue;
      if (ch.closed) continue;
      if (ch.is_nsfw) continue;
      const cats = (ch.categories || []).filter(
        (c) => validCategoryIds.size === 0 || validCategoryIds.has(c.toLowerCase()) || !NSFW_CATEGORIES.has(c.toLowerCase())
      );
      if (cats.some((cat) => NSFW_CATEGORIES.has(cat.toLowerCase()))) continue;

      const chStreams = streamsByChannel.get(ch.id);
      if (!chStreams || chStreams.length === 0) continue;
      const sortedStreams = [...chStreams].sort((a, b) => {
        const score = (s: typeof a) =>
          (s.url.startsWith('https://') ? 4 : 0) +
          (s.url.includes('.m3u8') ? 2 : 0) +
          (s.quality && /(1080|720|4k)/i.test(s.quality) ? 1 : 0);
        return score(b) - score(a);
      });
      const primary = sortedStreams[0];
      if (!primary?.url) continue;
      const backups = sortedStreams
        .slice(1)
        .map((s) => s.url.trim())
        .filter((u) => u && u !== primary.url.trim())
        .slice(0, 4);
      for (const bUrl of backups) seenUrls.add(bUrl);

      const langs = Array.from(langsByChannel.get(ch.id) || []);
      const countryCode = (ch.country || 'INT').toUpperCase();
      const baseCats = cats.length > 0 ? cats : ['general'];
      const taggedCats = isAnimeLinearChannel(ch.name, baseCats)
        ? Array.from(new Set([...baseCats, 'anime']))
        : baseCats;
      addChannel({
        channelId: ch.id,
        streamId: `iptv_${ch.id.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
        name: ch.name,
        country: validCountryCodes.size > 0 && validCountryCodes.has(countryCode) ? countryCode : countryCode,
        languages: langs.length > 0 ? langs : ['eng'],
        categories: taggedCats,
        logoUrl: logoByChannel.get(ch.id) || null,
        website: ch.website || null,
        streamUrl: primary.url,
        backupStreamUrls: backups,
        quality: primary.quality || null,
        referrer: primary.referrer || null,
        userAgent: primary.user_agent || null,
        hasGuide: guideSet.has(ch.id),
      });
    }

    // Merge curated India + Global category M3U playlists & optional Admin custom M3U URL
    const m3uTargets = [...IPTV_M3U_FEEDS];
    const cleanCustomM3u = (options?.customM3uUrl || '').trim();
    if (cleanCustomM3u && /^https?:\/\//i.test(cleanCustomM3u)) {
      m3uTargets.unshift({ url: cleanCustomM3u, defaultCountry: 'INT', defaultCategories: ['general'] });
    }

    const m3uTexts = await Promise.allSettled(
      m3uTargets.map((feed) => this.sourceClient.requestText('iptv', feed.url, cacheTtl))
    );
    m3uTexts.forEach((res, idx) => {
      if (res.status !== 'fulfilled' || !res.value) return;
      const feedMeta = m3uTargets[idx];
      const parsed = parseM3uPlaylist(res.value, {
        defaultCountry: feedMeta.defaultCountry,
        defaultCategories: feedMeta.defaultCategories,
      });
      for (const ch of parsed) {
        if (blockedSet.has(ch.channelId)) continue;
        addChannel(ch);
      }
    });

    return out;
  }

  async fetchEpgPrograms(xmltvUrl?: string | null): Promise<EpgProgramRecord[]> {
    const cleanUrl = (xmltvUrl || '').trim();
    if (!cleanUrl || (!cleanUrl.startsWith('https://') && !cleanUrl.startsWith('http://'))) {
      return [];
    }
    const xml = await this.sourceClient.requestText('iptv', cleanUrl, 30 * 60 * 1000);
    if (!xml) return [];
    return parseXmltvEpg(xml);
  }
}
