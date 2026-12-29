import { describe, expect, it } from 'vitest';
import {
  createTrack,
  detectSubtitleFormat,
  parseAss,
  parseSubtitleContent,
  parseVtt,
  validateTrackForExport,
} from '../index.js';

describe('VTT, ASS, SSA parsers and export validation', () => {
  it('detects SRT, VTT, ASS, and SSA formats by extension and content', () => {
    expect(detectSubtitleFormat('sub.vtt', '')).toBe('vtt');
    expect(detectSubtitleFormat('sub.ass', '')).toBe('ass');
    expect(detectSubtitleFormat('sub.ssa', '')).toBe('ssa');
    expect(detectSubtitleFormat('unknown.txt', 'WEBVTT\n\n00:01.000 --> 00:02.000\nHi')).toBe('vtt');
    expect(detectSubtitleFormat('unknown.txt', '[Script Info]\n[V4+ Styles]')).toBe('ass');
  });

  it('parses WebVTT with short/long timestamps, multiline, formatting, and Unicode', () => {
    const vtt = [
      'WEBVTT',
      '',
      'NOTE comment block',
      '',
      'STYLE',
      '::cue { color: yellow; }',
      '',
      '1',
      '00:01.250 --> 00:03.500 align:left',
      '<i>ආයුබෝවන්</i>',
      'வணக்கம்',
      '',
      '2',
      '00:00:04.000 --> 00:00:06.000',
      '<b>こんにちは · 안녕하세요 · 你好</b>',
    ].join('\n');

    const res = parseVtt(vtt);
    expect(res.errors).toEqual([]);
    expect(res.warnings.length).toBeGreaterThan(0); // STYLE block warning
    expect(res.cues).toHaveLength(2);
    expect(res.cues[0]).toMatchObject({
      startMs: 1250,
      endMs: 3500,
      text: 'ආයුබෝවන්\nவணக்கம்',
      formatting: { italic: true, alignment: 'left' },
    });
    expect(res.cues[1]?.formatting?.bold).toBe(true);
  });

  it('parses ASS and SSA styles, multiline \\N, Unicode, and warns on complex tags', () => {
    const ass = [
      '[Script Info]',
      'ScriptType: v4.00+',
      '',
      '[V4+ Styles]',
      'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
      'Style: Default,Noto Sans Sinhala,28,&H0000FFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,2,1,8,20,20,20,1',
      '',
      '[Events]',
      'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
      'Dialogue: 0,0:00:01.50,0:00:04.00,Default,Host,0,0,0,,{\\fad(200,200)}ආයුබෝවන්\\Nවணக்கம்',
    ].join('\n');

    const res = parseAss(ass);
    expect(res.errors).toEqual([]);
    expect(res.warnings).toHaveLength(1);
    expect(res.cues[0]).toMatchObject({
      startMs: 1500,
      endMs: 4000,
      speaker: 'Host',
      text: 'ආයුබෝවන්\nවணக்கம்',
    });
    expect(res.styleGroups[0]?.styling.position).toBe('top'); // Alignment 8
    expect(res.styleGroups[0]?.styling.textColor).toBe('#ffff00');
  });

  it('validates tracks before export without deleting intentional overlaps', () => {
    const track = createTrack({
      id: 't1',
      name: 'Validation',
      cues: [
        { id: 'c1', startMs: 1000, endMs: 3000, text: 'First {unclosed' },
        { id: 'c2', startMs: 2500, endMs: 4000, text: '   ' },
      ],
    });

    const report = validateTrackForExport(track);
    expect(report.valid).toBe(true);
    expect(report.warnings.some((w) => w.includes('overlapping'))).toBe(true);
    expect(report.warnings.some((w) => w.includes('empty text'))).toBe(true);
    expect(report.warnings.some((w) => w.includes('unbalanced'))).toBe(true);
  });

  it('handles large 5,000-cue subtitle files efficiently', () => {
    const lines = Array.from({ length: 5000 }, (_, i) => {
      const startSec = i * 2;
      const endSec = startSec + 1;
      const fmt = (sec: number) => {
        const h = Math.floor(sec / 3600);
        const m = Math.floor((sec % 3600) / 60);
        const s = sec % 60;
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},000`;
      };
      return `${i + 1}\n${fmt(startSec)} --> ${fmt(endSec)}\nCue #${i + 1}`;
    }).join('\n\n');

    const res = parseSubtitleContent(lines, 'srt');
    expect(res.cues).toHaveLength(5000);
    expect(res.errors).toEqual([]);
  });
});
