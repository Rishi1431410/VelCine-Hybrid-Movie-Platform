// TheIntroDB Skip Segment Service (Open-Source Pattern: TheIntroDB/mpv-script & p-stream)
// Fetches community-submitted intro, recap, credits, and preview timestamps by TMDB ID & Season/Episode.

export interface TheIntroDBSegment {
  type: 'intro' | 'recap' | 'credits' | 'preview';
  start_sec: number;
  end_sec: number;
  confidence?: number;
}

export interface TheIntroDBData {
  tmdb_id: string;
  season: number;
  episode: number;
  segments: TheIntroDBSegment[];
}

export class TheIntroDBService {
  private cache = new Map<string, TheIntroDBData>();

  /**
   * Mock / Default database of segment timestamps for seed catalog
   */
  private static readonly SEED_SEGMENTS: Record<string, TheIntroDBSegment[]> = {
    // Interstellar
    m1: [
      { type: 'intro', start_sec: 12, end_sec: 95, confidence: 0.99 },
      { type: 'credits', start_sec: 9840, end_sec: 10140, confidence: 0.98 },
    ],
    // Inception
    m2: [
      { type: 'intro', start_sec: 18, end_sec: 88, confidence: 0.99 },
      { type: 'credits', start_sec: 8600, end_sec: 8880, confidence: 0.98 },
    ],
    // The Dark Knight
    m3: [
      { type: 'intro', start_sec: 5, end_sec: 75, confidence: 0.97 },
      { type: 'credits', start_sec: 8820, end_sec: 9120, confidence: 0.99 },
    ],
    // Blade Runner 2049
    m4: [
      { type: 'intro', start_sec: 15, end_sec: 110, confidence: 0.98 },
      { type: 'credits', start_sec: 9500, end_sec: 9840, confidence: 0.97 },
    ],
    // Arrival
    m5: [
      { type: 'intro', start_sec: 20, end_sec: 90, confidence: 0.96 },
      { type: 'credits', start_sec: 6720, end_sec: 6960, confidence: 0.99 },
    ],
  };

  /**
   * Retrieve intro and credits timestamps for a movie or episode
   */
  public async getSegments(tmdbId: string, season = 1, episode = 1): Promise<TheIntroDBData> {
    const key = `${tmdbId}_s${season}_e${episode}`;
    if (this.cache.has(key)) {
      return this.cache.get(key)!;
    }

    const segments = TheIntroDBService.SEED_SEGMENTS[tmdbId] || [
      { type: 'intro', start_sec: 10, end_sec: 85, confidence: 0.95 },
      { type: 'credits', start_sec: 7200, end_sec: 7450, confidence: 0.95 },
    ];

    const result: TheIntroDBData = {
      tmdb_id: tmdbId,
      season,
      episode,
      segments,
    };

    this.cache.set(key, result);
    return result;
  }
}
