import { describe, expect, it } from 'vitest';
import {
  createCue,
  createTrack,
  parseAss,
  parseSrt,
  parseVtt,
} from '@subly/subtitle-core';
import {
  exportMultipleSubtitleTracks,
  exportSubtitleTrack,
} from '../index.js';

const unicodeCues = [
  ...createCue([], {
    id: 'c1',
    startMs: 1250,
    endMs: 4500,
    text: 'ආයුබෝවන්\nවணக்கம்',
  }),
  ...createCue([], {
    id: 'c2',
    startMs: 5000,
    endMs: 8250,
    text: 'こんにちは · 안녕하세요 · 你好',
  }),
];

describe('Subtitle import/export round-trip across SRT, VTT, ASS, and SSA', () => {
  it('round-trips SRT with Unicode, multiline, and custom SRT settings', () => {
    const track = createTrack({
      id: 't1',
      name: 'Multilingual',
      language: 'si',
      cues: unicodeCues,
    });

    const exported = exportSubtitleTrack(track, 'srt', {
      srt: { includeNumbering: true, lineBreak: 'crlf', timestampPrecision: 'ms' },
    });
    expect(exported.content).toContain('\r\n');

    const reimported = parseSrt(exported.content);
    expect(reimported.errors).toEqual([]);
    expect(reimported.cues).toHaveLength(2);
    expect(reimported.cues[0]?.text).toBe('ආයුබෝවන්\nවணக்கம்');
    expect(reimported.cues[1]?.startMs).toBe(5000);
  });

  it('round-trips WebVTT with cue IDs and settings', () => {
    const track = createTrack({
      id: 't1',
      name: 'VTT Track',
      language: 'ja',
      cues: unicodeCues,
    });
    const exported = exportSubtitleTrack(track, 'vtt', {
      vtt: { includeCueIdentifiers: true, includeCueSettings: true },
    });
    const reimported = parseVtt(exported.content);
    expect(reimported.errors).toEqual([]);
    expect(reimported.cues).toHaveLength(2);
    expect(reimported.cues[1]?.text).toBe('こんにちは · 안녕하세요 · 你好');
  });

  it('round-trips ASS and SSA preserving styling and Unicode', () => {
    const track = createTrack({
      id: 't1',
      name: 'Styled ASS',
      language: 'ko',
      cues: unicodeCues,
    });
    track.styling.fontWeight = 'bold';
    track.styling.position = 'top';

    const assOut = exportSubtitleTrack(track, 'ass');
    const assBack = parseAss(assOut.content);
    expect(assBack.errors).toEqual([]);
    expect(assBack.cues).toHaveLength(2);
    expect(assBack.styleGroups[0]?.styling.position).toBe('top');

    const ssaOut = exportSubtitleTrack(track, 'ssa');
    expect(ssaOut.content).toContain('[V4 Styles]');
    expect(ssaOut.content).toContain('ScriptType: v4.00');
    const ssaBack = parseAss(ssaOut.content);
    expect(ssaBack.errors).toEqual([]);
    expect(ssaBack.cues).toHaveLength(2);
  });

  it('exports multiple tracks separately', () => {
    const t1 = createTrack({ id: 't1', name: 'English', language: 'en', cues: unicodeCues });
    const t2 = createTrack({ id: 't2', name: 'Tamil', language: 'ta', cues: unicodeCues });

    const results = exportMultipleSubtitleTracks([t1, t2], 'ass');
    expect(results).toHaveLength(2);
    expect(results[0]?.language).toBe('en');
    expect(results[1]?.language).toBe('ta');
  });
});
