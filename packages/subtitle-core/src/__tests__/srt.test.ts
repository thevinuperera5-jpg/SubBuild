import { describe, expect, it } from 'vitest';
import { parseSrt, serializeSrt } from '../index.js';

describe('SRT parser and serializer', () => {
  it('parses valid multiline SRT and serializes preserving order and timestamps', () => {
    const srt = [
      '1',
      '00:00:01,250 --> 00:00:04,500',
      'First line',
      'Second line',
      '',
      '2',
      '00:00:05,000 --> 00:00:08,125',
      'Special chars: <>&"\' © — €',
      '',
    ].join('\n');

    const parsed = parseSrt(srt);
    expect(parsed.errors).toEqual([]);
    expect(parsed.cues).toHaveLength(2);
    expect(parsed.cues[0]).toMatchObject({
      startMs: 1250,
      endMs: 4500,
      text: 'First line\nSecond line',
    });

    const roundTrip = serializeSrt(parsed.cues);
    expect(roundTrip).toBe(srt);
  });

  it('handles empty SRT input cleanly', () => {
    expect(parseSrt('')).toEqual({ cues: [], errors: [] });
    expect(parseSrt('   \n\n  ')).toEqual({ cues: [], errors: [] });
    expect(serializeSrt([])).toBe('');
  });

  it('reports diagnostics for invalid SRT blocks without crashing', () => {
    const invalid = [
      '1',
      '00:00:05,000 --> 00:00:02,000',
      'Reversed timestamps',
      '',
      '2',
      'not-a-timestamp',
      'Missing arrow',
      '',
      '3',
      '00:00:06,000 --> 00:00:08,000',
      'Valid cue',
    ].join('\n');

    const parsed = parseSrt(invalid);
    expect(parsed.errors).toHaveLength(2);
    expect(parsed.cues).toHaveLength(1);
    expect(parsed.cues[0]?.text).toBe('Valid cue');
  });

  it('preserves Sinhala, Tamil, Japanese, Korean, and Chinese Unicode text', () => {
    const unicodeSrt = [
      '1',
      '00:00:01,000 --> 00:00:03,000',
      'ආයුබෝවන් සුබ්ලි (Sinhala)',
      '',
      '2',
      '00:00:03,500 --> 00:00:05,500',
      'வணக்கம் சப்லி (Tamil)',
      '',
      '3',
      '00:00:06,000 --> 00:00:08,000',
      'こんにちは世界 (Japanese)',
      '',
      '4',
      '00:00:08,500 --> 00:00:10,500',
      '안녕하세요 서브틀리 (Korean)',
      '',
      '5',
      '00:00:11,000 --> 00:00:13,000',
      '你好，字幕编辑器 (Chinese)',
      '',
    ].join('\n');

    const parsed = parseSrt(unicodeSrt);
    expect(parsed.errors).toEqual([]);
    expect(parsed.cues).toHaveLength(5);

    const serialized = serializeSrt(parsed.cues);
    expect(serialized).toBe(unicodeSrt);
  });
});
