import { CatalogService } from './catalog-service';

export interface StreamCandidateSummary {
  provider: string;
  providerMediaId: string;
  title: string;
  year?: number;
  mediaType?: string;
  score: number;
}

export interface ResolvedPlayBundle {
  matched: boolean;
  reason?: string;
  matchedTitle?: string;
  matchedYear?: number;
  matchConfidence?: number;
  mediaId: string;
  provider: string;
  providerMediaId: string;
  title: string;
  season: number;
  episode: number;
  streamUrl: string; // Ready for ArtPlayer/Shaka/HLS
  directStreamUrl: string;
  quality: string;
  availableQualities: Array<{ quality: string; resolution: string; url: string; directUrl: string }>;
  availableDubs: Array<{ id: string; language: string; label: string }>;
  subtitles: Array<{ id?: string; language: string; label: string; url: string; format: string }>;
  alternateCandidates?: StreamCandidateSummary[];
}

const MEDIA_ENGINE_BASE = process.env.MEDIA_ENGINE_URL || 'http://127.0.0.1:8787';

function normalizeWords(raw: string): string[] {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(hindi|english|tamil|telugu|malayalam|kannada|spanish|japanese|korean|chinese|dual audio|multi audio|dubbed|subbed|sub|dub|uncut)\b/gi, ' ')
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/\b(19|20)\d{2}\b/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function normalizeDubLabel(rawLabel: string): { language: string; label: string } {
  const clean = String(rawLabel || '')
    .replace(/\s+dub$/i, '')
    .trim();
  const lower = clean.toLowerCase();
  if (!clean || lower === 'original' || lower === 'original audio') {
    return { language: 'original', label: 'Original Audio' };
  }
  if (lower === 'en' || lower.startsWith('eng')) return { language: 'en', label: 'English' };
  if (lower === 'hi' || lower.startsWith('hin')) return { language: 'hi', label: 'Hindi' };
  if (lower === 'ta' || lower.startsWith('tam')) return { language: 'ta', label: 'Tamil' };
  if (lower === 'te' || lower.startsWith('tel')) return { language: 'te', label: 'Telugu' };
  if (lower === 'ml' || lower.startsWith('mal')) return { language: 'ml', label: 'Malayalam' };
  if (lower === 'kn' || lower.startsWith('kan')) return { language: 'kn', label: 'Kannada' };
  if (lower === 'es' || lower.startsWith('spa')) return { language: 'es', label: 'Spanish' };
  if (lower === 'ja' || lower.startsWith('jap')) return { language: 'ja', label: 'Japanese' };
  if (lower === 'ptbr' || lower.startsWith('port')) return { language: 'pt-BR', label: 'Portuguese (BR)' };
  return {
    language: lower,
    label: clean.charAt(0).toUpperCase() + clean.slice(1),
  };
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, (_, i) => i);
  for (let j = 1; j <= n; j++) {
    let prev = dp[0];
    dp[0] = j;
    for (let i = 1; i <= m; i++) {
      const temp = dp[i];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i] = Math.min(dp[i] + 1, dp[i - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[m];
}

export function computeTitleSimilarity(a: string, b: string): number {
  const wordsA = normalizeWords(a);
  const wordsB = normalizeWords(b);
  if (wordsA.length === 0 || wordsB.length === 0) return 0;

  const denseA = wordsA.join('');
  const denseB = wordsB.join('');
  if (denseA === denseB) return 1.0;

  const setB = new Set(wordsB);
  const shared = wordsA.filter((w) => setB.has(w)).length;
  const jaccard = shared / Math.max(wordsA.length, wordsB.length);
  const levSim = 1 - levenshtein(denseA, denseB) / Math.max(denseA.length, denseB.length);
  // Prevent multi-word near-homophones like "Your Fault" vs "Our Fault" from scoring >= 0.78 on Levenshtein alone
  if (wordsA.length >= 2 && wordsB.length >= 2 && jaccard < 0.75) {
    return 0.55 * jaccard + 0.45 * levSim;
  }
  return Math.max(jaccard, levSim);
}

export interface EvaluatedCandidate {
  accepted: boolean;
  score: number;
  titleSimilarity: number;
  candYear?: number;
}

export function evaluateCandidateMatch(
  cand: any,
  queryTitle: string,
  targetYear?: number,
  mediaType: 'movie' | 'tv' | 'series' | 'anime' = 'movie'
): EvaluatedCandidate {
  const candTitle = String(cand?.title || '');
  const titleSimilarity = computeTitleSimilarity(queryTitle, candTitle);
  const candYearRaw = cand?.year ? parseInt(String(cand.year), 10) : NaN;
  const candYear = !isNaN(candYearRaw) && candYearRaw > 1888 ? candYearRaw : undefined;

  // Reject clear release-year mismatches (> 1 year apart when both known)
  if (targetYear && candYear && Math.abs(candYear - targetYear) > 1) {
    return { accepted: false, score: 0, titleSimilarity, candYear };
  }

  // Reject mediaType parity mismatches cleanly (never match a movie to a TV series of the same name)
  const rawCandType = String(cand?.media_type || '').toLowerCase();
  let typePenalty = 0;
  if (rawCandType) {
    const candIsSeries = rawCandType === 'series' || rawCandType === 'tv';
    const candIsMovie = rawCandType === 'movie' || rawCandType === 'film';
    const targetIsMovie = mediaType === 'movie';
    const targetIsTv = mediaType === 'tv' || mediaType === 'series';
    if ((targetIsMovie && candIsSeries) || (targetIsTv && candIsMovie)) {
      return { accepted: false, score: 0, titleSimilarity, candYear };
    }
    if (mediaType === 'anime' && candIsMovie) {
      typePenalty = 0.08;
    }
  }

  let bonus = 0;
  if (targetYear && candYear) {
    bonus += candYear === targetYear ? 0.08 : 0.02;
  }
  if (cand?.provider === 'moviebox') bonus += 0.04;
  else if (cand?.provider === 'dramachi' || cand?.provider === 'fourkhdhub') bonus += 0.02;

  const score = Math.max(0, Math.min(1, Number((titleSimilarity + bonus - typePenalty).toFixed(4))));
  const accepted = titleSimilarity >= 0.78 && score >= 0.75;

  return { accepted, score, titleSimilarity, candYear };
}

function isConfirmedHtmlLandingTrap(rawUrl: string): boolean {
  const url = String(rawUrl || '').trim().toLowerCase();
  if (!url) return true;
  const looksPlayableMedia =
    /\.(mp4|m3u8|mpd|webm|mkv)(\?|$)/.test(url) ||
    url.includes('/resource/') ||
    url.includes('hakunaymatata');
  if (looksPlayableMedia) return false;
  return url.includes('greenmotors.club') || url.includes('?id=');
}

function sortBrowserFriendlyStreams(rawStreams: any[]): any[] {
  if (!Array.isArray(rawStreams)) return [];
  // Drop confirmed HTML landing/redirect URLs (e.g. greenmotors.club/?id=...) so resolver fails over cleanly
  const validStreams = rawStreams.filter((s) => !isConfirmedHtmlLandingTrap(s?.direct_url || s?.url || ''));
  if (validStreams.length === 0) return [];
  const rankCodecAndQuality = (s: any): number => {
    const codec = String(s?.codec || '').toLowerCase();
    const url = String(s?.direct_url || s?.url || '').toLowerCase();
    const qual = String(s?.quality || s?.resolution || '').toLowerCase();
    const isHevc = codec.includes('hevc') || codec.includes('h265') || url.includes('/h265/');
    const isMpd = url.includes('.mpd');
    const codecRank = !isHevc && !isMpd ? 0 : !isHevc && isMpd ? 10 : isHevc && !isMpd ? 20 : 30;
    // Prefer fast-starting 1080p/720p H.264 streams ahead of multi-10GB 2160p MP4s as initial default
    const qRank = qual.includes('1080')
      ? 0
      : qual.includes('720')
        ? 1
        : qual.includes('2160') || qual.includes('4k')
          ? 2
          : qual.includes('480')
            ? 3
            : 4;
    return codecRank + qRank;
  };
  return [...validStreams].sort((a, b) => rankCodecAndQuality(a) - rankCodecAndQuality(b));
}

function normalizeSubtitleTracks(
  rawSubs: any[]
): Array<{ id: string; language: string; label: string; url: string; format: string }> {
  const seen = new Set<string>();
  const out: Array<{ id: string; language: string; label: string; url: string; format: string }> = [];
  for (let idx = 0; idx < (rawSubs || []).length; idx++) {
    const s = rawSubs[idx];
    if (!s?.url) continue;
    const rawUrl = String(s.url);
    let targetUrl = rawUrl;
    if (rawUrl.includes('url=')) {
      try {
        const parsed = new URL(rawUrl, 'http://127.0.0.1');
        targetUrl = parsed.searchParams.get('url') || rawUrl;
      } catch {
        targetUrl = rawUrl;
      }
    }
    const language = String(s.language || s.lang || 'en').trim();
    const label = String(s.label || s.language || 'English').trim();
    const proxiedUrl = targetUrl.startsWith('http')
      ? `/api/proxy/subtitle?url=${encodeURIComponent(targetUrl)}`
      : rawUrl;
    const dedupKey = `${language.toLowerCase()}::${label.toLowerCase()}`;
    if (seen.has(dedupKey) || seen.has(proxiedUrl)) continue;
    seen.add(dedupKey);
    seen.add(proxiedUrl);
    out.push({
      id: s.id || `mb_sub_${idx}`,
      language,
      label,
      url: proxiedUrl,
      format: 'vtt',
    });
  }
  return out;
}

export class TitleToStreamResolver {
  private catalogService = new CatalogService();
  private resolveCache = new Map<string, { expiresAt: number; data: ResolvedPlayBundle }>();
  private resolveInFlight = new Map<string, Promise<ResolvedPlayBundle | null>>();

  private fetchWithTimeout(url: string, ms = 7500): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    return fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timer));
  }

  async resolvePlay(
    title: string,
    year?: number,
    season = 1,
    episode = 1,
    preferredDub?: string,
    imdbId?: string,
    mediaType: 'movie' | 'tv' | 'series' | 'anime' = 'movie',
    preferredCandidate?: { provider?: string; providerMediaId?: string },
    originalTitle?: string
  ): Promise<ResolvedPlayBundle | null> {
    const cacheKey = `${mediaType}::${title.toLowerCase()}::${(originalTitle || '').toLowerCase()}::${year || ''}::${season}:${episode}::${preferredDub || ''}::${preferredCandidate?.provider || ''}:${preferredCandidate?.providerMediaId || ''}`;
    const cached = this.resolveCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const existingFlight = this.resolveInFlight.get(cacheKey);
    if (existingFlight) {
      return existingFlight;
    }

    const promise = this.performResolvePlay(
      title,
      year,
      season,
      episode,
      preferredDub,
      imdbId,
      mediaType,
      preferredCandidate,
      originalTitle
    )
      .then((res) => {
        if (res && res.matched) {
          this.resolveCache.set(cacheKey, { expiresAt: Date.now() + 5 * 60 * 1000, data: res });
        }
        return res;
      })
      .finally(() => {
        this.resolveInFlight.delete(cacheKey);
      });

    this.resolveInFlight.set(cacheKey, promise);
    return promise;
  }

  private async performResolvePlay(
    title: string,
    year?: number,
    season = 1,
    episode = 1,
    preferredDub?: string,
    imdbId?: string,
    mediaType: 'movie' | 'tv' | 'series' | 'anime' = 'movie',
    preferredCandidate?: { provider?: string; providerMediaId?: string },
    originalTitle?: string
  ): Promise<ResolvedPlayBundle | null> {
    try {
      const effectiveSeason = mediaType === 'movie' ? 0 : season;
      const effectiveEpisode = mediaType === 'movie' ? 0 : episode;

      // Optional direct candidate override (when user picks an alternate source or switches audio dub)
      if (preferredCandidate?.provider && preferredCandidate?.providerMediaId) {
        const directUrl = `${MEDIA_ENGINE_BASE}/api/engine/streams/${encodeURIComponent(preferredCandidate.provider)}/${encodeURIComponent(preferredCandidate.providerMediaId)}?season=${effectiveSeason}&episode=${effectiveEpisode}`;
        const detailsUrl = `${MEDIA_ENGINE_BASE}/api/engine/details/${encodeURIComponent(preferredCandidate.provider)}/${encodeURIComponent(preferredCandidate.providerMediaId)}`;
        const [directResp, detailsResp] = await Promise.all([
          this.fetchWithTimeout(directUrl, 12000).catch(() => null),
          this.fetchWithTimeout(detailsUrl, 8000).catch(() => null),
        ]);
        const detailsJson = detailsResp && detailsResp.ok ? await detailsResp.json().catch(() => null) : null;
        const normalizedDubs = (Array.isArray(detailsJson?.dubs) ? detailsJson.dubs : []).map((d: any) => {
          const norm = normalizeDubLabel(d.label || d.language || '');
          return {
            id: String(d.id || preferredCandidate.providerMediaId),
            language: norm.language,
            label: norm.label,
          };
        });
        let streamsData = directResp && directResp.ok ? await directResp.json().catch(() => null) : null;
        let streams = sortBrowserFriendlyStreams(streamsData?.streams || []);
        if (streams.length === 0 && mediaType === 'movie' && (effectiveSeason !== 0 || effectiveEpisode !== 0)) {
          const fallbackResp = await this.fetchWithTimeout(
            `${MEDIA_ENGINE_BASE}/api/engine/streams/${encodeURIComponent(preferredCandidate.provider)}/${encodeURIComponent(preferredCandidate.providerMediaId)}?season=0&episode=0`,
            12000
          ).catch(() => null);
          if (fallbackResp && fallbackResp.ok) {
            streamsData = await fallbackResp.json().catch(() => null);
            streams = sortBrowserFriendlyStreams(streamsData?.streams || []);
          }
        }
        if (streams.length > 0) {
          let normalizedSubs = normalizeSubtitleTracks(streamsData.subtitles);
          if (normalizedSubs.length === 0 && imdbId) {
            normalizedSubs = await this.catalogService.getFallbackSubtitles(mediaType, imdbId, season, episode);
          }
          return {
            matched: true,
            matchedTitle: String(detailsJson?.title || title),
            matchedYear: year,
            matchConfidence: 1,
            mediaId: title,
            provider: preferredCandidate.provider,
            providerMediaId: preferredCandidate.providerMediaId,
            title: String(detailsJson?.title || title),
            season,
            episode,
            streamUrl: streams[0].url,
            directStreamUrl: streams[0].direct_url,
            quality: streams[0].quality || '1080p',
            availableQualities: streams.map((s: any) => ({
              quality: s.quality || '1080p',
              resolution: s.resolution || s.quality || '1080p',
              url: s.url,
              directUrl: s.direct_url,
            })),
            availableDubs: normalizedDubs,
            subtitles: normalizedSubs,
          };
        }
      }

      const cleanOriginal =
        originalTitle && originalTitle.trim() && originalTitle.trim().toLowerCase() !== title.trim().toLowerCase()
          ? originalTitle.trim()
          : '';
      const searchQueries = cleanOriginal ? [title, cleanOriginal] : [title];
      const searchResponses = await Promise.all(
        searchQueries.map((q) =>
          this.fetchWithTimeout(`${MEDIA_ENGINE_BASE}/api/engine/search?q=${encodeURIComponent(q)}&provider=auto`, 11000)
            .then((r) => (r.ok ? (r.json() as Promise<{ results: any[] }>) : null))
            .catch(() => null)
        )
      );

      const mergedMap = new Map<string, any>();
      for (const resp of searchResponses) {
        for (const r of resp?.results || []) {
          const key = `${r?.provider || 'moviebox'}::${String(r?.id || '')}`;
          if (!mergedMap.has(key)) {
            mergedMap.set(key, r);
          }
        }
      }
      const combinedResults = Array.from(mergedMap.values());

      if (combinedResults.length === 0) {
        return {
          matched: false,
          reason: 'No verified title match on this server',
          mediaId: title,
          provider: 'moviebox',
          providerMediaId: '',
          title,
          season,
          episode,
          streamUrl: '',
          directStreamUrl: '',
          quality: '',
          availableQualities: [],
          availableDubs: [],
          subtitles: [],
          alternateCandidates: [],
        };
      }

      // Strict scoring against BOTH title and originalTitle — NEVER fall back to blind results[0]
      const scored = combinedResults
        .map((res) => {
          const evalPrimary = evaluateCandidateMatch(res, title, year, mediaType);
          const evalOrig = cleanOriginal
            ? evaluateCandidateMatch(res, cleanOriginal, year, mediaType)
            : evalPrimary;
          const bestEval = evalOrig.score > evalPrimary.score ? evalOrig : evalPrimary;
          return { res, eval: bestEval };
        })
        .filter((entry) => entry.eval.accepted)
        .sort((a, b) => b.eval.score - a.eval.score);

      if (scored.length === 0) {
        return {
          matched: false,
          reason: 'No verified title match on this server',
          mediaId: title,
          provider: 'moviebox',
          providerMediaId: '',
          title,
          season,
          episode,
          streamUrl: '',
          directStreamUrl: '',
          quality: '',
          availableQualities: [],
          availableDubs: [],
          subtitles: [],
          alternateCandidates: [],
        };
      }

      const topCandidates: StreamCandidateSummary[] = scored.slice(0, 4).map((s) => ({
        provider: s.res.provider || 'moviebox',
        providerMediaId: String(s.res.id),
        title: String(s.res.title || title),
        year: s.eval.candYear,
        mediaType: s.res.media_type,
        score: s.eval.score,
      }));

      let combinedDubs: Array<{ id: string; language: string; label: string }> = [];

      for (const entry of scored.slice(0, 4)) {
        const cand = entry.res;
        const provider = cand.provider || 'moviebox';
        const providerId = String(cand.id);

        const detailsUrl = `${MEDIA_ENGINE_BASE}/api/engine/details/${provider}/${encodeURIComponent(providerId)}`;
        const detailsResp = await this.fetchWithTimeout(detailsUrl, 9000).catch(() => null);
        const detailsData = detailsResp && detailsResp.ok ? await detailsResp.json().catch(() => null) : null;
        const dubs: Array<{ id: string; language: string; label: string }> = (
          Array.isArray(detailsData?.dubs) ? detailsData.dubs : []
        ).map((d: any) => {
          const norm = normalizeDubLabel(d.label || d.language || '');
          return {
            id: String(d.id || providerId),
            language: norm.language,
            label: norm.label,
          };
        });
        if (dubs.length > combinedDubs.length) {
          combinedDubs = dubs;
        }

        const prefLower = String(preferredDub || '').trim().toLowerCase();
        const explicitPrefDub = dubs.find(
          (d) =>
            prefLower &&
            (d.id.toLowerCase() === prefLower ||
              d.language.toLowerCase() === prefLower ||
              d.label.toLowerCase().includes(prefLower))
        );
        const englishDub = dubs.find((d) => d.language === 'en');
        const originalDub = dubs.find((d) => d.language === 'original');

        const idsToTry = Array.from(
          new Set([
            ...(preferredDub && !explicitPrefDub ? [preferredDub] : []),
            ...(explicitPrefDub ? [explicitPrefDub.id] : []),
            ...(englishDub ? [englishDub.id] : []),
            ...(originalDub ? [originalDub.id] : []),
            providerId,
            ...dubs.slice(0, 3).map((d) => d.id),
          ])
        ).slice(0, 4);

        const isCandMovie =
          mediaType === 'movie' || String(cand.media_type || '').toLowerCase() === 'movie';
        const reqSeason = isCandMovie ? 0 : effectiveSeason;
        const reqEpisode = isCandMovie ? 0 : effectiveEpisode;

        for (const targetId of idsToTry) {
          const streamsUrl = `${MEDIA_ENGINE_BASE}/api/engine/streams/${provider}/${encodeURIComponent(targetId)}?season=${reqSeason}&episode=${reqEpisode}`;
          const streamsResp = await this.fetchWithTimeout(streamsUrl, 12000).catch(() => null);
          let streamsData = streamsResp && streamsResp.ok ? await streamsResp.json().catch(() => null) : null;
          let streams = sortBrowserFriendlyStreams(streamsData?.streams || []);
          const allowMovieSingleFallback =
            isCandMovie || (mediaType === 'anime' && reqSeason <= 1 && reqEpisode <= 1 && String(cand.media_type || '').toLowerCase() === 'movie');
          if (streams.length === 0 && allowMovieSingleFallback && (reqSeason !== 0 || reqEpisode !== 0)) {
            const fallbackUrl = `${MEDIA_ENGINE_BASE}/api/engine/streams/${provider}/${encodeURIComponent(targetId)}?season=0&episode=0`;
            const fallbackResp = await this.fetchWithTimeout(fallbackUrl, 12000).catch(() => null);
            if (fallbackResp && fallbackResp.ok) {
              streamsData = await fallbackResp.json().catch(() => null);
              streams = sortBrowserFriendlyStreams(streamsData?.streams || []);
            }
          }
          if (streams.length === 0) continue;

          let normalizedSubs = normalizeSubtitleTracks(streamsData.subtitles);
          if (normalizedSubs.length === 0 && imdbId) {
            normalizedSubs = await this.catalogService.getFallbackSubtitles(mediaType, imdbId, season, episode);
          }

          const finalDubs =
            dubs.length > 0
              ? dubs
              : combinedDubs.length > 0
                ? combinedDubs
                : [{ id: targetId, language: 'original', label: 'Original Audio' }];

          return {
            matched: true,
            matchedTitle: String(cand.title || title),
            matchedYear: entry.eval.candYear || year,
            matchConfidence: entry.eval.score,
            mediaId: title,
            provider,
            providerMediaId: targetId,
            title: String(cand.title || title),
            season,
            episode,
            streamUrl: streams[0].url,
            directStreamUrl: streams[0].direct_url,
            quality: streams[0].quality || '1080p',
            availableQualities: Array.from(
              streams
                .reduce((acc: Map<string, any>, s: any) => {
                  const label = String(s.quality || s.resolution || '1080p').trim();
                  const key = label.toLowerCase();
                  if (!acc.has(key)) {
                    acc.set(key, {
                      quality: label,
                      resolution: s.resolution || label,
                      url: s.url,
                      directUrl: s.direct_url,
                    });
                  }
                  return acc;
                }, new Map<string, any>())
                .values()
            ),
            availableDubs: finalDubs,
            subtitles: normalizedSubs,
            alternateCandidates: topCandidates,
          };
        }
      }

      return {
        matched: false,
        reason: 'Matched title found, but no active stream responded on this server',
        mediaId: title,
        provider: 'moviebox',
        providerMediaId: '',
        title,
        season,
        episode,
        streamUrl: '',
        directStreamUrl: '',
        quality: '',
        availableQualities: [],
        availableDubs: combinedDubs,
        subtitles: [],
        alternateCandidates: topCandidates,
      };
    } catch (err) {
      console.error(`Failed to resolve play for ${title}:`, err);
      return null;
    }
  }
}
