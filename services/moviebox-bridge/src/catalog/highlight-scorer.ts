export interface HighlightScoreInput {
  id: string;
  releaseDate?: string;
  releaseYear?: number;
  isUpcoming?: boolean;
  trendingRankIndex?: number;
  totalTrending?: number;
  popularityScore?: number;
  previousPopularity?: number;
  ownViews?: number;
  maxOwnViews?: number;
  nextEpisodeAirDate?: string;
  lastEpisodeAirDate?: string;
  rating?: number;
  hasTrendingTag?: boolean;
  nowMs?: number;
}

export interface HighlightScoreBreakdown {
  heat: number;
  trendingRank: number;
  popularityVelocity: number;
  recency: number;
  ownViews: number;
  eventBoost: number;
}

const MS_PER_HOUR = 3600 * 1000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function parseTimestampMs(dateStr?: string): number | null {
  if (!dateStr) return null;
  const ts = Date.parse(dateStr);
  return Number.isFinite(ts) ? ts : null;
}

/**
 * Automated Highlights Engine Heat Formula:
 * heat = 0.35*trendingRank + 0.20*popularityVelocity + 0.15*recency + 0.15*ownViews + 0.15*eventBoost
 */
export function computeHighlightScore(input: HighlightScoreInput): HighlightScoreBreakdown {
  const nowMs = input.nowMs ?? Date.now();

  // 1. Trending Rank (0.35 weight)
  let trendingRank = 0;
  if (typeof input.trendingRankIndex === 'number' && input.trendingRankIndex >= 0) {
    const denom = Math.max(1, (input.totalTrending || 20) - 1);
    trendingRank = clamp01(1 - input.trendingRankIndex / denom);
  } else if (input.hasTrendingTag) {
    trendingRank = 0.72;
  } else if (typeof input.popularityScore === 'number' && input.popularityScore > 0) {
    trendingRank = clamp01(Math.log1p(input.popularityScore) / Math.log1p(1000)) * 0.65;
  }

  // 2. Popularity Velocity (0.20 weight)
  const currPop = Math.max(0, input.popularityScore || 0);
  const prevPop = Math.max(0, input.previousPopularity || 0);
  let popularityVelocity = 0;
  if (prevPop > 0 && currPop > 0) {
    const deltaRatio = (currPop - prevPop) / Math.max(10, prevPop);
    popularityVelocity = clamp01(0.4 + deltaRatio * 1.5);
  } else if (currPop > 0) {
    popularityVelocity = clamp01(currPop / 300) * 0.6;
  }

  // 3. Recency (0.15 weight)
  let recency = 0.1;
  const releaseMs = parseTimestampMs(input.releaseDate);
  if (releaseMs !== null) {
    const ageDays = Math.max(0, (nowMs - releaseMs) / MS_PER_DAY);
    recency = ageDays <= 7 ? 1 : clamp01(1 - ageDays / 365);
  } else if (typeof input.releaseYear === 'number') {
    const curYear = new Date(nowMs).getUTCFullYear();
    const yrDiff = Math.max(0, curYear - input.releaseYear);
    recency = yrDiff === 0 ? 0.85 : yrDiff === 1 ? 0.55 : yrDiff <= 3 ? 0.3 : 0.1;
  }

  // 4. First-Party Own Views (0.15 weight)
  const views = Math.max(0, input.ownViews || 0);
  const maxViews = Math.max(10, input.maxOwnViews || 10);
  const ownViews = views > 0 ? clamp01(Math.log1p(views) / Math.log1p(maxViews)) : 0;

  // 5. Event Boost (0.15 weight): 1 if episode aired < 48h or release < 14d
  let eventBoost = 0;
  if (releaseMs !== null) {
    const ageDays = (nowMs - releaseMs) / MS_PER_DAY;
    if (ageDays >= 0 && ageDays <= 14) {
      eventBoost = 1;
    }
  }
  const epMs = parseTimestampMs(input.lastEpisodeAirDate) ?? parseTimestampMs(input.nextEpisodeAirDate);
  if (epMs !== null && Math.abs(nowMs - epMs) <= 48 * MS_PER_HOUR) {
    eventBoost = 1;
  }

  const heat = Number(
    (
      0.35 * trendingRank +
      0.2 * popularityVelocity +
      0.15 * recency +
      0.15 * ownViews +
      0.15 * eventBoost
    ).toFixed(4)
  );

  return {
    heat,
    trendingRank,
    popularityVelocity,
    recency,
    ownViews,
    eventBoost,
  };
}

export function computeCountdownDays(releaseDate?: string, nowMs = Date.now()): number | null {
  const ms = parseTimestampMs(releaseDate);
  if (ms === null) return null;
  const diffDays = Math.ceil((ms - nowMs) / MS_PER_DAY);
  return diffDays > 0 ? diffDays : 0;
}
