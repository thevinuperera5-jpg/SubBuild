import type { SubtitleCue, SubtitleCueFormatting } from '../models/subtitle.js';
import { parseSrtTimestamp } from '../timing/timestamp.js';
import type {
  SubtitleFormatAdapter,
  SubtitleParseDiagnostic,
  SubtitleParseResult,
} from './format-adapter.js';

function parseVttTimestamp(raw: string): number | null {
  const trimmed = raw.trim();
  // Full HH:MM:SS.mmm
  const full = parseSrtTimestamp(trimmed);
  if (full !== null) return full;

  // Short WebVTT MM:SS.mmm
  const shortMatch = /^([0-5]\d):([0-5]\d)\.(\d{3})$/.exec(trimmed);
  if (!shortMatch) return null;
  const mins = Number(shortMatch[1]);
  const secs = Number(shortMatch[2]);
  const ms = Number(shortMatch[3]);
  return mins * 60_000 + secs * 1_000 + ms;
}

function extractVttFormatting(
  rawText: string,
  alignSetting?: string
): { text: string; formatting?: SubtitleCueFormatting; hasUnsupportedTags: boolean } {
  const formatting: SubtitleCueFormatting = {};
  if (alignSetting === 'left' || alignSetting === 'start') {
    formatting.alignment = 'left';
  } else if (alignSetting === 'right' || alignSetting === 'end') {
    formatting.alignment = 'right';
  } else if (alignSetting === 'center' || alignSetting === 'middle') {
    formatting.alignment = 'center';
  }

  if (/<b>/i.test(rawText)) formatting.bold = true;
  if (/<i>/i.test(rawText)) formatting.italic = true;
  if (/<u>/i.test(rawText)) formatting.underline = true;

  const hasUnsupportedTags = /<(c\.|v\s|ruby|rt|lang)/i.test(rawText);
  const cleanedText = rawText
    .replace(/<\/?(?:b|i|u)>/gi, '')
    .replace(/<\/?[^>]+>/g, '')
    .trim();

  return {
    text: cleanedText,
    ...(Object.keys(formatting).length > 0 ? { formatting } : {}),
    hasUnsupportedTags,
  };
}

export function parseVtt(input: string): SubtitleParseResult & { warnings: string[] } {
  const cleaned = input.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  if (cleaned.trim().length === 0) {
    return { cues: [], errors: [], warnings: [] };
  }

  const lines = cleaned.split('\n');
  const firstNonEmpty = lines.find((l) => l.trim().length > 0)?.trim() ?? '';
  if (!firstNonEmpty.startsWith('WEBVTT')) {
    return {
      cues: [],
      errors: [{ line: 1, message: 'Missing WEBVTT header.' }],
      warnings: [],
    };
  }

  const blocks = cleaned.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];
  const errors: SubtitleParseDiagnostic[] = [];
  const warnings: string[] = [];
  let warnedStyleBlock = false;
  let warnedUnsupportedTag = false;
  let currentLine = 1;

  for (let bIdx = 0; bIdx < blocks.length; bIdx += 1) {
    const rawBlock = blocks[bIdx] ?? '';
    const blockLines = rawBlock.split('\n');
    const blockStartLine = currentLine;
    currentLine += blockLines.length + 1;

    const trimmedFirst = blockLines[0]?.trim() ?? '';
    if (bIdx === 0 && trimmedFirst.startsWith('WEBVTT')) {
      continue;
    }
    if (
      trimmedFirst.startsWith('NOTE') ||
      trimmedFirst === ''
    ) {
      continue;
    }
    if (trimmedFirst.startsWith('STYLE') || trimmedFirst.startsWith('REGION')) {
      if (!warnedStyleBlock) {
        warnedStyleBlock = true;
        warnings.push(
          'WebVTT STYLE/REGION blocks were detected and cannot be fully mapped to cue-level styling.'
        );
      }
      continue;
    }

    const timingIdx = blockLines.findIndex((l) => l.includes('-->'));
    if (timingIdx === -1) {
      errors.push({
        line: blockStartLine,
        message: 'Missing WebVTT timing line ("-->").',
      });
      continue;
    }

    const timingLine = blockLines[timingIdx] ?? '';
    const parts = timingLine.split('-->');
    if (parts.length !== 2) {
      errors.push({
        line: blockStartLine + timingIdx,
        message: `Malformed WebVTT timing line: "${timingLine}".`,
      });
      continue;
    }

    const startMs = parseVttTimestamp(parts[0] ?? '');
    const rightTokens = (parts[1] ?? '').trim().split(/\s+/);
    const endMs = parseVttTimestamp(rightTokens[0] ?? '');

    if (startMs === null || endMs === null) {
      errors.push({
        line: blockStartLine + timingIdx,
        message: `Invalid WebVTT timestamp in "${timingLine}".`,
      });
      continue;
    }
    if (startMs >= endMs) {
      errors.push({
        line: blockStartLine + timingIdx,
        message: `Start timestamp must be less than end timestamp in "${timingLine}".`,
      });
      continue;
    }

    const alignToken = rightTokens.find((t) => t.startsWith('align:'));
    const alignValue = alignToken?.split(':')[1];

    const rawText = blockLines.slice(timingIdx + 1).join('\n').trim();
    if (!rawText) {
      errors.push({
        line: blockStartLine + timingIdx + 1,
        message: 'Empty WebVTT cue text.',
      });
      continue;
    }

    const extracted = extractVttFormatting(rawText, alignValue);
    if (extracted.hasUnsupportedTags && !warnedUnsupportedTag) {
      warnedUnsupportedTag = true;
      warnings.push(
        'Some WebVTT inline tags (<c>, <v>, <ruby>) were stripped during import.'
      );
    }

    cues.push({
      id:
        timingIdx > 0 && blockLines[0]?.trim()
          ? `vtt-${blockLines[0].trim()}-${cues.length + 1}`
          : `vtt-cue-${cues.length + 1}`,
      startMs,
      endMs,
      text: extracted.text || rawText,
      ...(extracted.formatting ? { formatting: extracted.formatting } : {}),
    });
  }

  return { cues, errors, warnings };
}

export const vttFormatAdapter: SubtitleFormatAdapter = {
  format: 'vtt',
  parse: (input) => {
    const res = parseVtt(input);
    return { cues: res.cues, errors: res.errors };
  },
  serialize: (cues) =>
    `WEBVTT\n\n${cues
      .map((c, i) => `${i + 1}\n${c.startMs} --> ${c.endMs}\n${c.text}`)
      .join('\n\n')}\n`,
};
