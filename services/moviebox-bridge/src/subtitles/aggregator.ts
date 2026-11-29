import { SubtitleTrack } from '../providers/types';

export interface NormalizedCue {
  startTimeSec: number;
  endTimeSec: number;
  text: string;
}

/**
 * Subtitle Aggregator & Format Normalizer
 * Fetches, converts, and normalizes multi-language subtitles (.srt, .vtt, .ass).
 */
export class SubtitleAggregator {
  /**
   * Normalizes raw SRT, ASS/SSA, or VTT subtitle text into valid WebVTT:
   * - Strips UTF-8 BOM (\uFEFF)
   * - Normalizes \r\n to \n
   * - Converts SRT comma timestamps (00:01:23,450) to dots (00:01:23.450)
   * - Parses ASS Dialogue: events and strips ASS {\...} style override tags
   * - Prepends WEBVTT\n\n header cleanly
   */
  static srtToVtt(rawContent: string): string {
    const clean = rawContent
      .replace(/^\uFEFF/, '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .trim();

    if (!clean) return 'WEBVTT\n\n';

    // Handle ASS / SSA scripts
    if (clean.includes('[Script Info]') || /^Dialogue:/m.test(clean)) {
      const vttLines = ['WEBVTT', ''];
      const lines = clean.split('\n');
      let cueIndex = 1;
      for (const line of lines) {
        if (!line.startsWith('Dialogue:')) continue;
        // Standard ASS: Dialogue: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
        const payload = line.slice('Dialogue:'.length).trim();
        const parts = payload.split(',');
        if (parts.length < 10) continue;
        const start = SubtitleAggregator.normalizeAssTimestamp(parts[1]);
        const end = SubtitleAggregator.normalizeAssTimestamp(parts[2]);
        const text = parts
          .slice(9)
          .join(',')
          .replace(/\{[^}]*\}/g, '') // Strip ASS override tags {\pos(...)}, {\an8}, etc.
          .replace(/\\N/gi, '\n')
          .replace(/\\n/g, '\n')
          .trim();
        if (text) {
          vttLines.push(String(cueIndex++));
          vttLines.push(`${start} --> ${end}`);
          vttLines.push(text);
          vttLines.push('');
        }
      }
      return vttLines.join('\n');
    }

    const lines = clean.split('\n');
    const startsWithVtt = lines[0]?.trim().startsWith('WEBVTT');
    const vttLines = startsWithVtt ? [] : ['WEBVTT', ''];

    for (const line of lines) {
      if (line.includes('-->')) {
        // Normalize comma decimal separators ONLY in the timestamp arrow line
        const normalizedTime = line.replace(/(\d{1,2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2').replace(/(\d{2}:\d{2}),(\d{3})/g, '$1.$2');
        vttLines.push(normalizedTime);
      } else {
        // Strip stray ASS override tags if embedded inside SRT
        vttLines.push(line.replace(/\{\\[^}]*\}/g, ''));
      }
    }

    return vttLines.join('\n');
  }

  private static normalizeAssTimestamp(raw: string): string {
    // ASS format: H:MM:SS.cc (centiseconds) -> HH:MM:SS.mmm
    const trimmed = raw.trim();
    const match = trimmed.match(/^(\d+):(\d{2}):(\d{2})[.,](\d{1,3})$/);
    if (!match) return '00:00:00.000';
    const hh = match[1].padStart(2, '0');
    const mm = match[2];
    const ss = match[3];
    const frac = match[4].length === 2 ? `${match[4]}0` : match[4].padEnd(3, '0').slice(0, 3);
    return `${hh}:${mm}:${ss}.${frac}`;
  }

  static convertSrtToVtt(srtContent: string): string {
    return this.srtToVtt(srtContent);
  }

  /**
   * Parses WebVTT timestamp (HH:MM:SS.mmm or MM:SS.mmm) to seconds.
   */
  static parseTimestampToSeconds(ts: string): number {
    const parts = ts.trim().split(':');
    if (parts.length === 3) {
      const h = parseFloat(parts[0]);
      const m = parseFloat(parts[1]);
      const s = parseFloat(parts[2]);
      return h * 3600 + m * 60 + s;
    }
    if (parts.length === 2) {
      const m = parseFloat(parts[0]);
      const s = parseFloat(parts[1]);
      return m * 60 + s;
    }
    return 0;
  }

  /**
   * Aggregates and returns deduplicated subtitle tracks across providers.
   * Auto-normalizes format to 'vtt' for web/HTML5 video compatibility.
   */
  static aggregateTracks(tracks: SubtitleTrack[]): SubtitleTrack[] {
    const seenLanguages = new Set<string>();
    const normalized: SubtitleTrack[] = [];

    for (let i = 0; i < tracks.length; i++) {
      const t = tracks[i];
      const langKey = t.language.toLowerCase().trim();
      if (!seenLanguages.has(langKey)) {
        seenLanguages.add(langKey);
        normalized.push({
          ...t,
          format: 'vtt',
          is_default: t.is_default !== undefined ? t.is_default : normalized.length === 0
        });
      }
    }

    return normalized;
  }
}
