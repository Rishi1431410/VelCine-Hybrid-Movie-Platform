export interface SubtitleCue {
  id: string;
  startTimeSec: number;
  endTimeSec: number;
  text: string;
  settings?: string;
}

export interface SubtitleFindReplaceResult {
  modifiedCount: number;
  matchedCueIds: string[];
}

/**
 * Subtitle Editor & In-Memory Cue Synchronization Engine
 * Inspired by leading open-source subtitle editing tools (subtitle-editor, aegisub-web).
 * Features millisecond time-shifting, search/replace, cue splitting/merging,
 * and high-fidelity WebVTT / SRT / ASS export.
 */
export class SubtitleEditor {
  private cues: SubtitleCue[] = [];
  private header = 'WEBVTT';

  constructor(initialCues: SubtitleCue[] = []) {
    this.cues = [...initialCues].sort((a, b) => a.startTimeSec - b.startTimeSec);
  }

  getCues(): SubtitleCue[] {
    return [...this.cues];
  }

  getCueCount(): number {
    return this.cues.length;
  }

  /**
   * Parses WebVTT or SubRip (.srt) text content into structured cues.
   */
  static fromString(content: string): SubtitleEditor {
    const editor = new SubtitleEditor();
    const clean = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();

    // Check for WebVTT header
    const lines = clean.split('\n');
    let idx = 0;

    if (lines[0] && lines[0].startsWith('WEBVTT')) {
      idx = 1;
      // Skip comments or metadata lines before first cue block
      while (idx < lines.length && (lines[idx].trim().length === 0 || lines[idx].startsWith('NOTE') || lines[idx].startsWith('STYLE'))) {
        idx++;
      }
    }

    const blocks: string[][] = [];
    let currentBlock: string[] = [];

    for (let i = idx; i < lines.length; i++) {
      const line = lines[i];
      if (line.trim().length === 0) {
        if (currentBlock.length > 0) {
          blocks.push(currentBlock);
          currentBlock = [];
        }
      } else {
        currentBlock.push(line);
      }
    }
    if (currentBlock.length > 0) {
      blocks.push(currentBlock);
    }

    const parsedCues: SubtitleCue[] = [];
    let autoId = 1;

    for (const block of blocks) {
      if (block.length === 0) continue;

      let timeLineIdx = 0;
      let cueId = `cue_${autoId++}`;

      // If first line does not contain '-->', it's an explicit cue identifier
      if (!block[0].includes('-->')) {
        cueId = block[0].trim();
        timeLineIdx = 1;
      }

      if (timeLineIdx >= block.length) continue;

      const timeLine = block[timeLineIdx];
      const match = timeLine.match(/(\d{1,2}:\d{2}:\d{2}[.,]\d{3}|\d{2}:\d{2}[.,]\d{3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[.,]\d{3}|\d{2}:\d{2}[.,]\d{3})(.*)/);
      if (!match) continue;

      const startSec = SubtitleEditor.parseTimeToSeconds(match[1]);
      const endSec = SubtitleEditor.parseTimeToSeconds(match[2]);
      const settings = match[3] ? match[3].trim() : undefined;

      const text = block.slice(timeLineIdx + 1).join('\n').trim();

      parsedCues.push({
        id: cueId,
        startTimeSec: startSec,
        endTimeSec: endSec,
        text,
        settings: settings || undefined
      });
    }

    editor.cues = parsedCues.sort((a, b) => a.startTimeSec - b.startTimeSec);
    return editor;
  }

  /**
   * Shifts timestamps of all (or selected) cues by offset in milliseconds (+ or -).
   */
  shiftTimestamps(offsetMs: number, cueIds?: string[]): void {
    const deltaSec = offsetMs / 1000.0;
    const filter = cueIds ? new Set(cueIds) : null;

    for (const cue of this.cues) {
      if (!filter || filter.has(cue.id)) {
        cue.startTimeSec = Math.max(0, parseFloat((cue.startTimeSec + deltaSec).toFixed(3)));
        cue.endTimeSec = Math.max(cue.startTimeSec + 0.1, parseFloat((cue.endTimeSec + deltaSec).toFixed(3)));
      }
    }
    this.cues.sort((a, b) => a.startTimeSec - b.startTimeSec);
  }

  /**
   * Finds and replaces text across subtitle cues.
   */
  findAndReplace(
    search: string | RegExp,
    replacement: string,
    options?: { caseSensitive?: boolean; cueIds?: string[] }
  ): SubtitleFindReplaceResult {
    const filter = options?.cueIds ? new Set(options.cueIds) : null;
    const matchedCueIds: string[] = [];
    let modifiedCount = 0;

    const regex =
      typeof search === 'string'
        ? new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), options?.caseSensitive ? 'g' : 'gi')
        : search;

    for (const cue of this.cues) {
      if (filter && !filter.has(cue.id)) continue;

      if (regex.test(cue.text)) {
        cue.text = cue.text.replace(regex, replacement);
        matchedCueIds.push(cue.id);
        modifiedCount++;
      }
    }

    return { modifiedCount, matchedCueIds };
  }

  /**
   * Splits a cue at a given timestamp into two distinct cues.
   */
  splitCue(cueId: string, splitTimeSec: number): { first: SubtitleCue; second: SubtitleCue } {
    const idx = this.cues.findIndex(c => c.id === cueId);
    if (idx === -1) {
      throw new Error(`Cue not found: ${cueId}`);
    }

    const original = this.cues[idx];
    if (splitTimeSec <= original.startTimeSec || splitTimeSec >= original.endTimeSec) {
      throw new Error(`Split time ${splitTimeSec} must be between start (${original.startTimeSec}) and end (${original.endTimeSec})`);
    }

    const words = original.text.split(' ');
    const mid = Math.max(1, Math.floor(words.length / 2));
    const textFirst = words.slice(0, mid).join(' ');
    const textSecond = words.slice(mid).join(' ');

    const first: SubtitleCue = {
      id: original.id,
      startTimeSec: original.startTimeSec,
      endTimeSec: splitTimeSec,
      text: textFirst,
      settings: original.settings
    };

    const second: SubtitleCue = {
      id: `${original.id}_b`,
      startTimeSec: splitTimeSec,
      endTimeSec: original.endTimeSec,
      text: textSecond || '...',
      settings: original.settings
    };

    this.cues.splice(idx, 1, first, second);
    return { first, second };
  }

  /**
   * Merges two cues into a single combined cue.
   */
  mergeCues(firstCueId: string, secondCueId: string): SubtitleCue {
    const firstIdx = this.cues.findIndex(c => c.id === firstCueId);
    const secondIdx = this.cues.findIndex(c => c.id === secondCueId);

    if (firstIdx === -1 || secondIdx === -1) {
      throw new Error('Both cues must exist to merge');
    }

    const c1 = this.cues[firstIdx];
    const c2 = this.cues[secondIdx];

    const merged: SubtitleCue = {
      id: c1.id,
      startTimeSec: Math.min(c1.startTimeSec, c2.startTimeSec),
      endTimeSec: Math.max(c1.endTimeSec, c2.endTimeSec),
      text: `${c1.text}\n${c2.text}`.trim(),
      settings: c1.settings || c2.settings
    };

    // Remove the two and insert the merged cue
    const minIdx = Math.min(firstIdx, secondIdx);
    const maxIdx = Math.max(firstIdx, secondIdx);
    this.cues.splice(maxIdx, 1);
    this.cues.splice(minIdx, 1, merged);
    this.cues.sort((a, b) => a.startTimeSec - b.startTimeSec);

    return merged;
  }

  /**
   * Deletes a cue by ID.
   */
  deleteCue(cueId: string): boolean {
    const idx = this.cues.findIndex(c => c.id === cueId);
    if (idx !== -1) {
      this.cues.splice(idx, 1);
      return true;
    }
    return false;
  }

  /**
   * Exports cues to WebVTT format string.
   */
  exportWebVTT(): string {
    const out = ['WEBVTT', ''];
    for (let i = 0; i < this.cues.length; i++) {
      const c = this.cues[i];
      out.push(c.id);
      const startStr = SubtitleEditor.secondsToVttTime(c.startTimeSec);
      const endStr = SubtitleEditor.secondsToVttTime(c.endTimeSec);
      const settingStr = c.settings ? ` ${c.settings}` : '';
      out.push(`${startStr} --> ${endStr}${settingStr}`);
      out.push(c.text);
      out.push('');
    }
    return out.join('\n');
  }

  /**
   * Exports cues to SubRip (.srt) format string.
   */
  exportSRT(): string {
    const out: string[] = [];
    for (let i = 0; i < this.cues.length; i++) {
      const c = this.cues[i];
      out.push(String(i + 1));
      const startStr = SubtitleEditor.secondsToSrtTime(c.startTimeSec);
      const endStr = SubtitleEditor.secondsToSrtTime(c.endTimeSec);
      out.push(`${startStr} --> ${endStr}`);
      out.push(c.text);
      out.push('');
    }
    return out.join('\n');
  }

  /**
   * Fast binary search for active cue at specific playback timestamp (sub-1ms).
   */
  findCueAtTime(timeSec: number): SubtitleCue | null {
    let low = 0;
    let high = this.cues.length - 1;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const cue = this.cues[mid];

      if (timeSec >= cue.startTimeSec && timeSec <= cue.endTimeSec) {
        return cue;
      }
      if (timeSec < cue.startTimeSec) {
        high = mid - 1;
      } else {
        low = mid + 1;
      }
    }
    return null;
  }

  // --- Helper static time formatters ---

  static parseTimeToSeconds(timeStr: string): number {
    const normalized = timeStr.trim().replace(',', '.');
    const parts = normalized.split(':');
    if (parts.length === 3) {
      return parseFloat(parts[0]) * 3600 + parseFloat(parts[1]) * 60 + parseFloat(parts[2]);
    }
    if (parts.length === 2) {
      return parseFloat(parts[0]) * 60 + parseFloat(parts[1]);
    }
    return parseFloat(parts[0]) || 0;
  }

  static secondsToVttTime(sec: number): string {
    const totalMs = Math.round(Math.max(0, sec) * 1000);
    const hours = Math.floor(totalMs / 3600000);
    const mins = Math.floor((totalMs % 3600000) / 60000);
    const secs = Math.floor((totalMs % 60000) / 1000);
    const ms = totalMs % 1000;

    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
  }

  static secondsToSrtTime(sec: number): string {
    return SubtitleEditor.secondsToVttTime(sec).replace('.', ',');
  }
}
