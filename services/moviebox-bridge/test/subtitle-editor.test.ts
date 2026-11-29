import { describe, it, expect } from 'vitest';
import { SubtitleEditor } from '../src/subtitles/subtitle-editor';

describe('SubtitleEditor (Advanced Subtitle Manipulation & Sync)', () => {
  const sampleVtt = `WEBVTT

cue_1
00:01:00.000 --> 00:01:04.500
Hello, welcome to VelCine Cinema!

cue_2
00:01:05.000 --> 00:01:08.000 line:80%
Enjoy the movie.`;

  it('parses WebVTT content into structured cues with settings', () => {
    const editor = SubtitleEditor.fromString(sampleVtt);
    expect(editor.getCueCount()).toBe(2);

    const cues = editor.getCues();
    expect(cues[0].id).toBe('cue_1');
    expect(cues[0].startTimeSec).toBe(60.0);
    expect(cues[0].endTimeSec).toBe(64.5);
    expect(cues[0].text).toBe('Hello, welcome to VelCine Cinema!');

    expect(cues[1].id).toBe('cue_2');
    expect(cues[1].startTimeSec).toBe(65.0);
    expect(cues[1].settings).toBe('line:80%');
  });

  it('shifts timestamps forward and backward with millisecond accuracy', () => {
    const editor = SubtitleEditor.fromString(sampleVtt);
    // Shift forward by 1500ms (+1.5s)
    editor.shiftTimestamps(1500);

    const cues = editor.getCues();
    expect(cues[0].startTimeSec).toBe(61.5);
    expect(cues[0].endTimeSec).toBe(66.0);

    // Shift backward by 5000ms (-5.0s)
    editor.shiftTimestamps(-5000);
    expect(cues[0].startTimeSec).toBe(56.5);
    expect(cues[0].endTimeSec).toBe(61.0);
  });

  it('finds and replaces text across cues', () => {
    const editor = SubtitleEditor.fromString(sampleVtt);
    const result = editor.findAndReplace('VelCine Cinema', 'VelCine 4K Theatre');

    expect(result.modifiedCount).toBe(1);
    expect(result.matchedCueIds).toEqual(['cue_1']);
    expect(editor.getCues()[0].text).toContain('VelCine 4K Theatre');
  });

  it('splits a cue into two distinct segments', () => {
    const editor = SubtitleEditor.fromString(sampleVtt);
    const { first, second } = editor.splitCue('cue_1', 62.0);

    expect(first.startTimeSec).toBe(60.0);
    expect(first.endTimeSec).toBe(62.0);
    expect(second.startTimeSec).toBe(62.0);
    expect(second.endTimeSec).toBe(64.5);
    expect(editor.getCueCount()).toBe(3);
  });

  it('merges two adjacent cues cleanly', () => {
    const editor = SubtitleEditor.fromString(sampleVtt);
    const merged = editor.mergeCues('cue_1', 'cue_2');

    expect(merged.startTimeSec).toBe(60.0);
    expect(merged.endTimeSec).toBe(68.0);
    expect(merged.text).toContain('Hello, welcome to VelCine Cinema!');
    expect(merged.text).toContain('Enjoy the movie.');
    expect(editor.getCueCount()).toBe(1);
  });

  it('exports cleanly to WebVTT and SRT formats', () => {
    const editor = SubtitleEditor.fromString(sampleVtt);
    const vtt = editor.exportWebVTT();
    expect(vtt).toContain('WEBVTT');
    expect(vtt).toContain('00:01:00.000 --> 00:01:04.500');

    const srt = editor.exportSRT();
    expect(srt).toContain('00:01:00,000 --> 00:01:04,500');
  });

  it('performs sub-1ms binary search for active cue at time', () => {
    const editor = SubtitleEditor.fromString(sampleVtt);

    const active = editor.findCueAtTime(62.0);
    expect(active).not.toBeNull();
    expect(active?.id).toBe('cue_1');

    const between = editor.findCueAtTime(64.7);
    expect(between).toBeNull();
  });
});
