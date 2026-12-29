import type { SubtitleFormat } from '../models/subtitle.js';
import { type AssParsedTrackGroup, parseAss } from './ass-parser.js';
import type { SubtitleParseDiagnostic } from './format-adapter.js';
import { parseSrt } from './srt-parser.js';
import { parseVtt } from './vtt-parser.js';

export interface UnifiedSubtitleParseResult {
  detectedFormat: SubtitleFormat;
  cues: ReturnType<typeof parseSrt>['cues'];
  errors: SubtitleParseDiagnostic[];
  warnings: string[];
  styleGroups?: AssParsedTrackGroup[];
}

export function detectSubtitleFormat(
  fileName: string,
  content: string
): SubtitleFormat | null {
  const lowerName = fileName.trim().toLowerCase();
  if (lowerName.endsWith('.srt')) return 'srt';
  if (lowerName.endsWith('.vtt')) return 'vtt';
  if (lowerName.endsWith('.ass')) return 'ass';
  if (lowerName.endsWith('.ssa')) return 'ssa';

  const trimmed = content.replace(/^\uFEFF/, '').trim();
  if (trimmed.startsWith('WEBVTT')) return 'vtt';
  if (/\[v4\+\s*styles\]/i.test(trimmed)) return 'ass';
  if (/\[v4\s*styles\]/i.test(trimmed) || /\[script info\]/i.test(trimmed)) {
    return 'ssa';
  }
  if (/\d{2}:\d{2}:\d{2},\d{3}\s*-->\s*\d{2}:\d{2}:\d{2},\d{3}/.test(trimmed)) {
    return 'srt';
  }
  return null;
}

export function parseSubtitleContent(
  content: string,
  format: SubtitleFormat
): UnifiedSubtitleParseResult {
  switch (format) {
    case 'srt': {
      const res = parseSrt(content);
      return {
        detectedFormat: 'srt',
        cues: res.cues,
        errors: res.errors,
        warnings: [],
      };
    }
    case 'vtt': {
      const res = parseVtt(content);
      return {
        detectedFormat: 'vtt',
        cues: res.cues,
        errors: res.errors,
        warnings: res.warnings,
      };
    }
    case 'ass':
    case 'ssa': {
      const res = parseAss(content);
      return {
        detectedFormat: format,
        cues: res.cues,
        errors: res.errors,
        warnings: res.warnings,
        styleGroups: res.styleGroups,
      };
    }
  }
}
