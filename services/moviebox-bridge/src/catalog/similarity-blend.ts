import { CatalogMediaItem } from './catalog-service';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'over', 'when',
  'after', 'before', 'about', 'their', 'they', 'his', 'her', 'who', 'where',
  'must', 'world', 'story', 'life', 'series', 'film', 'movie', 'animated',
]);

const FORMAT_GENRE_TAGS = new Set(['anime', 'donghua', 'animation', 'tv', 'movie', 'series']);
const MISMATCH_SENSITIVE_GENRES = new Set(['romance', 'musical', 'music', 'family', 'kids', 'documentary']);

export function normalizeMediaKind(
  item: Pick<CatalogMediaItem, 'mediaType' | 'mediaSubtype' | 'originCountry' | 'genres'>
): 'movie' | 'tv' | 'anime' {
  if (
    item.mediaType === 'anime' ||
    item.mediaSubtype === 'donghua' ||
    item.originCountry === 'CN' ||
    item.genres?.some((g) => g.toLowerCase() === 'anime' || g.toLowerCase() === 'donghua')
  ) {
    return 'anime';
  }
  return item.mediaType === 'tv' || item.mediaType === 'series' ? 'tv' : 'movie';
}

function canonicalGenreToken(raw: string): string[] {
  const clean = String(raw || '').toLowerCase().trim();
  if (!clean) return [];
  const out: string[] = [];
  for (const part of clean.split(/[&/,]+/)) {
    const p = part.trim();
    if (!p) continue;
    if (p === 'science fiction' || p === 'sci fi') {
      out.push('sci-fi');
    } else if (p === 'war & politics' || p === 'politics') {
      out.push('drama');
    } else if (p === 'martial arts' || p === 'wuxia' || p === 'xianxia' || p === 'cultivation') {
      out.push(p, 'action', 'fantasy');
    } else if (p === 'shounen' || p === 'seinen') {
      out.push('action');
    } else {
      out.push(p);
    }
  }
  return out;
}

function normalizeGenres(genres?: string[]): Set<string> {
  const out = new Set<string>();
  for (const g of genres || []) {
    for (const token of canonicalGenreToken(g)) {
      out.add(token);
    }
  }
  return out;
}

function normalizeCoreGenres(genres?: string[]): Set<string> {
  const out = new Set<string>();
  for (const token of normalizeGenres(genres)) {
    if (!FORMAT_GENRE_TAGS.has(token)) {
      out.add(token);
    }
  }
  return out;
}

function displayLabelForGenre(token: string): string {
  if (token === 'sci-fi') return 'Sci-Fi';
  return token
    .split(/[\s-]+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(token.includes('-') ? '-' : ' ');
}

function tokenizeText(item: Pick<CatalogMediaItem, 'title' | 'overview' | 'genres'>): Set<string> {
  const raw = `${item.title || ''} ${item.overview || ''} ${(item.genres || []).join(' ')}`
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ');
  const tokens = new Set<string>();
  for (const word of raw.split(/\s+/)) {
    if (word.length >= 4 && !STOP_WORDS.has(word)) {
      tokens.add(word);
    }
  }
  return tokens;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const x of a) {
    if (b.has(x)) intersection++;
  }
  if (intersection === 0) return 0;
  return intersection / (a.size + b.size - intersection);
}

function isSameItem(a: CatalogMediaItem, b: CatalogMediaItem): boolean {
  if (a.id === b.id) return true;
  if (a.canonicalKey && b.canonicalKey && a.canonicalKey === b.canonicalKey) return true;
  if (a.tmdb_id && b.tmdb_id && a.tmdb_id === b.tmdb_id && normalizeMediaKind(a) === normalizeMediaKind(b)) return true;
  if (a.anilist_id && b.anilist_id && a.anilist_id === b.anilist_id) return true;
  const normA = a.title.toLowerCase().replace(/[^a-z0-9]/g, '');
  const normB = b.title.toLowerCase().replace(/[^a-z0-9]/g, '');
  return normA.length > 0 && normA === normB && Math.abs((a.releaseYear || 0) - (b.releaseYear || 0)) <= 1;
}

function sharedGenreLabels(a: CatalogMediaItem, b: CatalogMediaItem): string[] {
  const setA = normalizeCoreGenres(a.genres);
  const setB = normalizeCoreGenres(b.genres);
  const shared: string[] = [];
  for (const g of setB) {
    if (setA.has(g)) {
      shared.push(displayLabelForGenre(g));
    }
  }
  if (shared.length > 0) return Array.from(new Set(shared));

  const allA = normalizeGenres(a.genres);
  const allB = normalizeGenres(b.genres);
  for (const g of allB) {
    if (allA.has(g)) shared.push(displayLabelForGenre(g));
  }
  return Array.from(new Set(shared));
}

export function scorePairAffinity(
  source: CatalogMediaItem,
  candidate: CatalogMediaItem,
  officialRecIds: Set<string> = new Set()
): { score01: number; sharedGenres: string[]; fromOfficialRec: boolean } {
  const shared = sharedGenreLabels(source, candidate);
  const genreJaccard = jaccardSimilarity(normalizeCoreGenres(source.genres), normalizeCoreGenres(candidate.genres));
  const formatJaccard = jaccardSimilarity(normalizeGenres(source.genres), normalizeGenres(candidate.genres));
  const effectiveGenre = genreJaccard > 0 ? genreJaccard : formatJaccard * 0.4;
  const textJaccard = jaccardSimilarity(tokenizeText(source), tokenizeText(candidate));
  const fromOfficialRec =
    officialRecIds.has(candidate.id) ||
    Boolean(candidate.tmdb_id && officialRecIds.has(`tmdb_${candidate.tmdb_id}`)) ||
    Boolean(candidate.anilist_id && officialRecIds.has(`anilist_${candidate.anilist_id}`));

  const sameLang =
    Boolean(source.originalLanguage && candidate.originalLanguage) &&
    source.originalLanguage === candidate.originalLanguage;
  const sameCountry =
    Boolean(source.originCountry && candidate.originCountry) &&
    source.originCountry === candidate.originCountry;
  const yearGap = Math.abs((source.releaseYear || 2020) - (candidate.releaseYear || 2020));
  const yearScore = Math.max(0, 1 - yearGap / 25);

  const score01 = Math.min(
    1,
    effectiveGenre * 0.48 +
      textJaccard * 0.18 +
      (fromOfficialRec ? 0.22 : 0) +
      (sameLang ? 0.08 : 0) +
      (sameCountry ? 0.04 : 0) +
      yearScore * 0.04
  );

  return { score01, sharedGenres: shared, fromOfficialRec };
}

/**
 * Ranks strict "More Like This" matches:
 * - Same mediaType (movie -> movie, tv -> tv, anime -> anime)
 * - Mandatory genre overlap >= 1 OR verified TMDB/AniList recommendation
 * - Language & regional industry boost (e.g. Hindi crime/action -> Hindi crime/action)
 */
export function rankStrictSimilarTitles(
  source: CatalogMediaItem,
  pool: CatalogMediaItem[],
  officialRecs: CatalogMediaItem[],
  limit = 16
): CatalogMediaItem[] {
  const targetKind = normalizeMediaKind(source);
  const officialIds = new Set<string>();
  for (const r of officialRecs) {
    officialIds.add(r.id);
    if (r.tmdb_id) officialIds.add(`tmdb_${r.tmdb_id}`);
    if (r.anilist_id) officialIds.add(`anilist_${r.anilist_id}`);
  }

  const deduped: CatalogMediaItem[] = [];
  const seenKeys = new Set<string>();
  for (const candidate of [...officialRecs, ...pool]) {
    if (!candidate.posterUrl || candidate.posterUrl.includes('null')) continue;
    if (isSameItem(source, candidate)) continue;
    if (normalizeMediaKind(candidate) !== targetKind) continue;

    const k = `${candidate.title.toLowerCase().replace(/[^a-z0-9]/g, '')}::${candidate.releaseYear}`;
    if (seenKeys.has(k) || deduped.some((existing) => isSameItem(existing, candidate))) continue;
    seenKeys.add(k);
    deduped.push(candidate);
  }

  const scored: Array<{ item: CatalogMediaItem; rankScore: number }> = [];
  for (const candidate of deduped) {
    const { score01, sharedGenres, fromOfficialRec } = scorePairAffinity(source, candidate, officialIds);
    const passesGate = sharedGenres.length >= 1 || fromOfficialRec;
    if (!passesGate) continue;
    const matchScore = Math.min(98, Math.max(58, Math.round(52 + score01 * 46)));
    scored.push({
      item: { ...candidate, matchScore },
      rankScore: score01 + (candidate.rating ? candidate.rating * 0.008 : 0),
    });
  }
  scored.sort((a, b) => b.rankScore - a.rankScore);

  return scored.slice(0, limit).map((s) => s.item);
}

export interface BlendedMediaResult extends CatalogMediaItem {
  blendScore: number;
  pickAShare: number;
  pickBShare: number;
  blendReason: string;
}

/**
 * Weighted Dual-Title Blend Engine:
 * - Shared Genre Intersection (50% weight, strict unrelated primary-genre gate)
 * - Keyword / Theme / Mood / Origin Similarity (25% weight)
 * - Quality & Popularity Balance (15% weight)
 * - Media Type Diversity Bonus (10% weight, surfaces Anime & Donghua alongside Movies/TV)
 */
export function computeBlendedMatches(params: {
  firstItem: CatalogMediaItem;
  secondItem: CatalogMediaItem;
  firstRecs: CatalogMediaItem[];
  secondRecs: CatalogMediaItem[];
  pool: CatalogMediaItem[];
  mediaTypeFilter?: 'all' | 'movie' | 'tv' | 'anime';
  limit?: number;
}): BlendedMediaResult[] {
  const { firstItem, secondItem, firstRecs, secondRecs, pool, mediaTypeFilter = 'all', limit = 16 } = params;
  const firstIds = new Set(
    firstRecs.flatMap((r) => [r.id, r.tmdb_id ? `tmdb_${r.tmdb_id}` : '', r.anilist_id ? `anilist_${r.anilist_id}` : ''].filter(Boolean))
  );
  const secondIds = new Set(
    secondRecs.flatMap((r) => [r.id, r.tmdb_id ? `tmdb_${r.tmdb_id}` : '', r.anilist_id ? `anilist_${r.anilist_id}` : ''].filter(Boolean))
  );

  const coreA = normalizeCoreGenres(firstItem.genres);
  const coreB = normalizeCoreGenres(secondItem.genres);
  const unionCore = new Set<string>([...coreA, ...coreB]);
  const intersectionCore = new Set<string>([...coreA].filter((g) => coreB.has(g)));

  const kindA = normalizeMediaKind(firstItem);
  const kindB = normalizeMediaKind(secondItem);
  const isMixedPair = kindA !== kindB || kindA === 'anime' || kindB === 'anime';

  const uniqueCandidates: CatalogMediaItem[] = [];
  const seenTitles = new Set<string>();
  for (const item of [...firstRecs, ...secondRecs, ...pool]) {
    if (!item.posterUrl || item.posterUrl.includes('null')) continue;
    if (isSameItem(item, firstItem) || isSameItem(item, secondItem)) continue;
    if (mediaTypeFilter !== 'all' && normalizeMediaKind(item) !== mediaTypeFilter) continue;
    const tk = `${item.title.toLowerCase().replace(/[^a-z0-9]/g, '')}::${item.releaseYear}`;
    if (seenTitles.has(tk) || uniqueCandidates.some((u) => isSameItem(u, item))) continue;
    seenTitles.add(tk);
    uniqueCandidates.push(item);
  }

  const combinedSourceTokens = new Set<string>([...tokenizeText(firstItem), ...tokenizeText(secondItem)]);
  const results: BlendedMediaResult[] = [];

  for (const candidate of uniqueCandidates) {
    const coreCand = normalizeCoreGenres(candidate.genres);
    const sharedWithA = [...coreCand].filter((g) => coreA.has(g));
    const sharedWithB = [...coreCand].filter((g) => coreB.has(g));
    const sharedUnion = Array.from(new Set([...sharedWithA, ...sharedWithB]));

    const inFirstRec =
      firstIds.has(candidate.id) ||
      Boolean(candidate.tmdb_id && firstIds.has(`tmdb_${candidate.tmdb_id}`)) ||
      Boolean(candidate.anilist_id && firstIds.has(`anilist_${candidate.anilist_id}`));
    const inSecondRec =
      secondIds.has(candidate.id) ||
      Boolean(candidate.tmdb_id && secondIds.has(`tmdb_${candidate.tmdb_id}`)) ||
      Boolean(candidate.anilist_id && secondIds.has(`anilist_${candidate.anilist_id}`));

    // Hard gate: exclude titles with ZERO shared core genres unless verified in BOTH rec lists
    if (unionCore.size > 0 && sharedUnion.length === 0 && !(inFirstRec && inSecondRec)) {
      continue;
    }

    // Strict penalty if candidate leads with an unrelated sensitive genre (e.g. Romance / Musical leak into Action+Action)
    let mismatchPenalty = 0;
    for (const cg of coreCand) {
      if (MISMATCH_SENSITIVE_GENRES.has(cg) && !unionCore.has(cg)) {
        mismatchPenalty += 0.35;
      }
    }
    if (mismatchPenalty >= 0.35 && sharedUnion.length <= 1 && !(inFirstRec && inSecondRec)) {
      continue;
    }

    // 1) Shared Genre Intersection (50% weight)
    const jaccardA = jaccardSimilarity(coreA, coreCand);
    const jaccardB = jaccardSimilarity(coreB, coreCand);
    const geometricGenre = Math.sqrt(Math.max(0.02, jaccardA) * Math.max(0.02, jaccardB));
    const bridgeCoreHits = [...coreCand].filter((g) => intersectionCore.has(g)).length;
    const bridgeCoreBonus = intersectionCore.size > 0 ? (bridgeCoreHits / intersectionCore.size) * 0.35 : 0;
    const rawGenre01 = Math.min(1, geometricGenre * 0.72 + ((jaccardA + jaccardB) / 2) * 0.45 + bridgeCoreBonus);
    const genreScore01 = Math.max(0, rawGenre01 - mismatchPenalty);

    // 2) Keyword / Theme / Mood / Origin Similarity (25% weight)
    const keywordJaccard = jaccardSimilarity(combinedSourceTokens, tokenizeText(candidate));
    const recSignal = (inFirstRec ? 0.32 : 0) + (inSecondRec ? 0.32 : 0) + (inFirstRec && inSecondRec ? 0.2 : 0);
    const originBonus =
      candidate.originalLanguage &&
      (candidate.originalLanguage === firstItem.originalLanguage ||
        candidate.originalLanguage === secondItem.originalLanguage)
        ? 0.14
        : 0;
    const themeScore01 = Math.min(1, keywordJaccard * 1.4 + recSignal + originBonus);

    // 3) Quality & Popularity Balance (15% weight)
    const normalizedRating = candidate.rating > 0 ? Math.min(1, Math.max(0.35, (candidate.rating - 4) / 5.5)) : 0.6;
    const recency = candidate.releaseYear >= 2015 ? 0.12 : 0.05;
    const qualityScore01 = Math.min(1, normalizedRating * 0.88 + recency);

    // 4) Media Type Diversity Bonus (10% weight)
    const candKind = normalizeMediaKind(candidate);
    const isAnimCand = candKind === 'anime' || candidate.mediaSubtype === 'donghua' || candidate.originCountry === 'CN';
    let diversityScore01 = 0.45;
    if (mediaTypeFilter === 'all') {
      if (isMixedPair && isAnimCand) diversityScore01 = 1.0;
      else if (candKind === kindA || candKind === kindB) diversityScore01 = 0.78;
    } else if (candKind === mediaTypeFilter) {
      diversityScore01 = 1.0;
    }

    const blend01 = Math.max(
      0,
      Math.min(1, genreScore01 * 0.5 + themeScore01 * 0.25 + qualityScore01 * 0.15 + diversityScore01 * 0.1)
    );
    if (blend01 < 0.24) continue;

    // Preserve Pick A vs Pick B relative contribution share (sums strictly to 100)
    const affA = jaccardA * 0.65 + (inFirstRec ? 0.35 : 0) + (candKind === kindA ? 0.1 : 0);
    const affB = jaccardB * 0.65 + (inSecondRec ? 0.35 : 0) + (candKind === kindB ? 0.1 : 0);
    const totalAff = Math.max(0.001, affA + affB);
    const pickAShare = Math.min(72, Math.max(28, Math.round((affA / totalAff) * 100)));
    const pickBShare = 100 - pickAShare;

    const mergedGenres = sharedUnion.slice(0, 3).map(displayLabelForGenre);
    const matchScore = Math.min(99, Math.max(64, Math.round(58 + blend01 * 41)));
    const sharedText =
      mergedGenres.length > 0 ? `Shared: ${mergedGenres.join(' · ')}` : 'Cross-Title Consensus';

    results.push({
      ...candidate,
      matchScore,
      blendScore: Number(blend01.toFixed(4)),
      pickAShare,
      pickBShare,
      blendReason: `${sharedText} · ${matchScore}% Blend`,
    });
  }

  return results
    .sort((a, b) => b.blendScore - a.blendScore || b.rating - a.rating)
    .slice(0, limit);
}
