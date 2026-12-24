import type { SubtitleCue } from '../models/subtitle.js';
import { parseSrtTimestamp } from '../timing/timestamp.js';
import type {
  SubtitleFormatAdapter,
  SubtitleParseDiagnostic,
  SubtitleParseResult,
} from './format-adapter.js';

function createParsedCueId(index: number): string {
  return `srt-cue-${index + 1}`;
}

/**
 * Parses SubRip (.srt) text into canonical SubtitleCue objects.
 * Preserves Unicode text (Sinhala, Tamil, Japanese, Korean, Chinese, emojis) and multiline cues.
 */
export function parseSrt(input: string): SubtitleParseResult {
  const cleaned = input.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  if (cleaned.trim().length === 0) {
    return { cues: [], errors: [] };
  }

  const blocks = cleaned.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];
  const errors: SubtitleParseDiagnostic[] = [];
  let currentLine = 1;

  for (const rawBlock of blocks) {
    const lines = rawBlock.split('\n');
    const blockStartLine = currentLine;
    currentLine += lines.length + 1;

    const nonEmptyTrimmed = lines.map((l) => l.trimEnd());
    if (nonEmptyTrimmed.every((l) => l.trim() === '')) {
      continue;
    }

    // Find the timing line (either line 0 if index is omitted, or line 1 after cue number).
    let timingLineIndex = nonEmptyTrimmed.findIndex((line) =>
      line.includes('-->')
    );

    if (timingLineIndex === -1) {
      errors.push({
        line: blockStartLine,
        message: 'Missing SRT timing line ("-->").',
      });
      continue;
    }

    const timingLine = nonEmptyTrimmed[timingLineIndex] ?? '';
    const arrowParts = timingLine.split('-->');
    if (arrowParts.length !== 2) {
      errors.push({
        line: blockStartLine + timingLineIndex,
        message: `Malformed SRT timing line: "${timingLine}".`,
      });
      continue;
    }

    const startRaw = (arrowParts[0] ?? '').trim();
    // Strip optional trailing coordinates after end timestamp
    const endRaw = ((arrowParts[1] ?? '').trim().split(/\s+/)[0] ?? '').trim();

    const startMs = parseSrtTimestamp(startRaw);
    const endMs = parseSrtTimestamp(endRaw);

    if (startMs === null || endMs === null) {
      errors.push({
        line: blockStartLine + timingLineIndex,
        message: `Invalid SRT timestamp in "${timingLine}".`,
      });
      continue;
    }

    if (startMs >= endMs) {
      errors.push({
        line: blockStartLine + timingLineIndex,
        message: `Start timestamp must be less than end timestamp in "${timingLine}".`,
      });
      continue;
    }

    const textLines = nonEmptyTrimmed.slice(timingLineIndex + 1);
    const text = textLines.join('\n').trim();
    if (!text) {
      errors.push({
        line: blockStartLine + timingLineIndex + 1,
        message: 'Empty subtitle cue text.',
      });
      continue;
    }

    cues.push({
      id: createParsedCueId(cues.length),
      startMs,
      endMs,
      text,
    });
  }

  return { cues, errors };
}

export const srtFormatAdapter: SubtitleFormatAdapter = {
  format: 'srt',
  parse: parseSrt,
  serialize: (cues: readonly SubtitleCue[]) => {
    // Delegate to formatter lazily or inline; imported in formatter/srt-formatter.ts
    return cues
      .map((cue, idx) => {
        const start = formatSrtMs(cue.startMs);
        const end = formatSrtMs(cue.endMs);
        return `${idx + 1}\n${start} --> ${end}\n${cue.text}`;
      })
      .join('\n\n');
  },
};

function formatSrtMs(ms: number): string {
  const safe = Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : 0;
  const h = Math.floor(safe / 3_600_000);
  const m = Math.floor((safe % 3_600_000) / 60_000);
  const s = Math.floor((safe % 60_000) / 1_000);
  const rem = safe % 1_000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(rem).padStart(3, '0')}`;
}
