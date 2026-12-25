import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_STYLE_PRESETS,
  createCue,
  createTrack,
} from '@subly/subtitle-core';
import {
  computeAssAlignment,
  exportSubtitleTrack,
  hexToAssColor,
  serializeAss,
} from '../index.js';

describe('@subly/export-engine subtitle styling export', () => {
  it('converts hex + opacity to ASS &HAABBGGRR format', () => {
    expect(hexToAssColor('#ff0000', 1)).toBe('&H000000FF');
    expect(hexToAssColor('#00ff00', 0)).toBe('&HFF00FF00');
  });

  it('maps alignment and exports full styling + Unicode into ASS', () => {
    const preset = BUILT_IN_STYLE_PRESETS.find((p) => p.id === 'social-media')!;
    const track = createTrack({
      id: 't1',
      name: 'Unicode ASS',
      language: 'si',
      cues: createCue([], {
        id: 'c1',
        startMs: 1000,
        endMs: 3500,
        text: 'ආයුබෝවන්\nこんにちは',
      }),
    });
    track.styling = {
      ...preset.styling,
      italic: true,
      underline: true,
      position: 'custom',
      customXPercent: 25,
      customYPercent: 75,
    };

    expect(computeAssAlignment(track.styling)).toBe(5); // middle-center

    const ass = serializeAss(track);
    expect(ass).toContain('[Script Info]');
    expect(ass).toContain('[V4+ Styles]');
    expect(ass).toContain('[Events]');
    expect(ass).toContain('{\\pos(480,810)}ආයුබෝවන්\\Nこんにちは');
    expect(ass).toContain(',-1,-1,-1,'); // bold, italic, underline

    const exported = exportSubtitleTrack(track, 'ass');
    expect(exported.stylingWarnings).toEqual([]);
  });

  it('reports styling limitations for SRT and VTT exports', () => {
    const track = createTrack({
      id: 't1',
      name: 'Test',
      cues: createCue([], {
        id: 'c1',
        startMs: 0,
        endMs: 2000,
        text: 'Hello',
      }),
    });

    const srt = exportSubtitleTrack(track, 'srt');
    expect(srt.stylingWarnings).toHaveLength(1);
    expect(srt.stylingWarnings[0]).toMatch(/SRT is a plain-text/i);

    const vtt = exportSubtitleTrack(track, 'vtt');
    expect(vtt.content).toContain('WEBVTT');
    expect(vtt.stylingWarnings).toHaveLength(1);
    expect(vtt.stylingWarnings[0]).toMatch(/WebVTT/i);
  });
});
