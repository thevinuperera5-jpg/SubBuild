import {
  DEFAULT_SUBTITLE_STYLING,
  type SubtitleCue,
  type SubtitleCueFormatting,
  type SubtitleStyling,
} from '../models/subtitle.js';
import type {
  SubtitleParseDiagnostic,
  SubtitleParseResult,
} from './format-adapter.js';

export interface AssParsedTrackGroup {
  styleName: string;
  cues: SubtitleCue[];
  styling: SubtitleStyling;
}

export interface AssParseResult extends SubtitleParseResult {
  warnings: string[];
  styleGroups: AssParsedTrackGroup[];
}

export function parseAssTimestamp(raw: string): number | null {
  const match = /^(\d{1,2}):([0-5]\d):([0-5]\d)\.(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  const s = Number(match[3]);
  const cs = Number(match[4]);
  return h * 3_600_000 + m * 60_000 + s * 1_000 + cs * 10;
}

function assColorToHexAndOpacity(raw: string | undefined): {
  hex: string;
  opacity: number;
} {
  if (!raw) return { hex: '#ffffff', opacity: 1 };
  const cleaned = raw.trim().replace(/^&H/i, '').replace(/&$/, '');
  const padded = cleaned.padStart(8, '0').slice(-8);
  const alphaHex = padded.slice(0, 2);
  const bb = padded.slice(2, 4);
  const gg = padded.slice(4, 6);
  const rr = padded.slice(6, 8);
  const alphaVal = parseInt(alphaHex, 16);
  const opacity = Number.isFinite(alphaVal)
    ? Number((1 - alphaVal / 255).toFixed(2))
    : 1;
  return { hex: `#${rr}${gg}${bb}`.toLowerCase(), opacity };
}

function mapAssAlignmentToPosition(alignment: number): {
  position: SubtitleStyling['position'];
  horizontalAlign: SubtitleStyling['horizontalAlign'];
  verticalAlign: SubtitleStyling['verticalAlign'];
} {
  const horizontalAlign: SubtitleStyling['horizontalAlign'] =
    alignment === 1 || alignment === 4 || alignment === 7
      ? 'left'
      : alignment === 3 || alignment === 6 || alignment === 9
        ? 'right'
        : 'center';

  const verticalAlign: SubtitleStyling['verticalAlign'] =
    alignment >= 7 ? 'top' : alignment >= 4 ? 'middle' : 'bottom';

  return {
    position: verticalAlign,
    horizontalAlign,
    verticalAlign,
  };
}

function stripAssOverrideTags(rawText: string): {
  text: string;
  formatting?: SubtitleCueFormatting;
  hasComplexTags: boolean;
} {
  const formatting: SubtitleCueFormatting = {};
  if (/\{\\b1\b/i.test(rawText)) formatting.bold = true;
  if (/\{\\i1\b/i.test(rawText)) formatting.italic = true;
  if (/\{\\u1\b/i.test(rawText)) formatting.underline = true;

  const hasComplexTags = /\{\\(?:k|ko|kf|move|fad|fade|clip|iclip|t\(|org)/i.test(
    rawText
  );

  const text = rawText
    .replace(/\{[^}]*\}/g, '')
    .replace(/\\N/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\h/g, ' ')
    .trim();

  return {
    text,
    ...(Object.keys(formatting).length > 0 ? { formatting } : {}),
    hasComplexTags,
  };
}

/**
 * Parses Advanced SubStation Alpha (.ass) and SubStation Alpha (.ssa) files,
 * preserving style definitions, multiline text, Unicode, and surfacing warnings for unsupported tags.
 */
export function parseAss(input: string): AssParseResult {
  const cleaned = input.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  if (cleaned.trim().length === 0) {
    return { cues: [], errors: [], warnings: [], styleGroups: [] };
  }

  const lines = cleaned.split('\n');
  let section = '';
  let styleFields: string[] = [];
  let eventFields: string[] = [];

  const stylesMap = new Map<string, SubtitleStyling>();
  const cues: SubtitleCue[] = [];
  const cuesByStyle = new Map<string, SubtitleCue[]>();
  const errors: SubtitleParseDiagnostic[] = [];
  const warnings: string[] = [];
  let warnedComplexTags = false;

  for (let i = 0; i < lines.length; i += 1) {
    const lineNum = i + 1;
    const trimmed = (lines[i] ?? '').trim();
    if (!trimmed || trimmed.startsWith(';')) continue;

    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      section = trimmed.toLowerCase();
      continue;
    }

    if (section === '[v4+ styles]' || section === '[v4 styles]') {
      if (trimmed.toLowerCase().startsWith('format:')) {
        styleFields = trimmed
          .slice(7)
          .split(',')
          .map((f) => f.trim().toLowerCase());
      } else if (trimmed.toLowerCase().startsWith('style:')) {
        const values = trimmed
          .slice(6)
          .split(',')
          .map((v) => v.trim());
        const getField = (name: string): string | undefined => {
          const idx = styleFields.indexOf(name);
          return idx >= 0 ? values[idx] : undefined;
        };
        const styleName = getField('name') ?? 'Default';
        const fontName = getField('fontname');
        const fontSize = Number(getField('fontsize'));
        const primary = assColorToHexAndOpacity(getField('primarycolour'));
        const outline = assColorToHexAndOpacity(getField('outlinecolour'));
        const back = assColorToHexAndOpacity(getField('backcolour'));
        const bold = getField('bold') === '-1' || getField('bold') === '1';
        const italic = getField('italic') === '-1' || getField('italic') === '1';
        const underline =
          getField('underline') === '-1' || getField('underline') === '1';
        const alignNum = Number(getField('alignment') ?? '2');
        const mappedPos = mapAssAlignmentToPosition(
          Number.isFinite(alignNum) ? alignNum : 2
        );

        stylesMap.set(styleName, {
          ...DEFAULT_SUBTITLE_STYLING,
          ...(fontName ? { fontFamily: fontName } : {}),
          ...(Number.isFinite(fontSize) && fontSize >= 12 && fontSize <= 72
            ? { fontSizePx: Math.round(fontSize) }
            : {}),
          textColor: primary.hex,
          outlineColor: outline.hex,
          backgroundColor: back.hex,
          backgroundOpacity: back.opacity,
          fontWeight: bold ? 'bold' : 'medium',
          italic,
          underline,
          ...mappedPos,
        });
      }
      continue;
    }

    if (section === '[events]') {
      if (trimmed.toLowerCase().startsWith('format:')) {
        eventFields = trimmed
          .slice(7)
          .split(',')
          .map((f) => f.trim().toLowerCase());
      } else if (trimmed.toLowerCase().startsWith('dialogue:')) {
        if (eventFields.length === 0) {
          eventFields = [
            'layer',
            'start',
            'end',
            'style',
            'name',
            'marginl',
            'marginr',
            'marginv',
            'effect',
            'text',
          ];
        }
        const rawBody = trimmed.slice(9).trimStart();
        const parts: string[] = [];
        let cursor = 0;
        for (let f = 0; f < eventFields.length - 1; f += 1) {
          const commaIdx = rawBody.indexOf(',', cursor);
          if (commaIdx === -1) break;
          parts.push(rawBody.slice(cursor, commaIdx).trim());
          cursor = commaIdx + 1;
        }
        parts.push(rawBody.slice(cursor));

        const getEventField = (name: string): string => {
          const idx = eventFields.indexOf(name);
          return idx >= 0 ? (parts[idx] ?? '') : '';
        };

        const startMs = parseAssTimestamp(getEventField('start'));
        const endMs = parseAssTimestamp(getEventField('end'));
        if (startMs === null || endMs === null) {
          errors.push({
            line: lineNum,
            message: `Invalid ASS/SSA timestamp in dialogue line.`,
          });
          continue;
        }
        if (startMs >= endMs) {
          errors.push({
            line: lineNum,
            message: `Start timestamp must be less than end timestamp.`,
          });
          continue;
        }

        const styleName = getEventField('style') || 'Default';
        const speaker = getEventField('name').trim();
        const rawText = getEventField('text');
        const extracted = stripAssOverrideTags(rawText);

        if (extracted.hasComplexTags && !warnedComplexTags) {
          warnedComplexTags = true;
          warnings.push(
            'Complex ASS animation/karaoke override tags (e.g. \\k, \\move, \\fad, \\clip) were detected and cannot be preserved in plain cue text.'
          );
        }

        if (!extracted.text) {
          continue;
        }

        const cue: SubtitleCue = {
          id: `ass-cue-${cues.length + 1}`,
          startMs,
          endMs,
          text: extracted.text,
          ...(speaker ? { speaker } : {}),
          ...(extracted.formatting ? { formatting: extracted.formatting } : {}),
        };
        cues.push(cue);

        const group = cuesByStyle.get(styleName) ?? [];
        group.push(cue);
        cuesByStyle.set(styleName, group);
      }
    }
  }

  const styleGroups: AssParsedTrackGroup[] = Array.from(
    cuesByStyle.entries()
  ).map(([styleName, groupCues]) => ({
    styleName,
    cues: groupCues,
    styling: stylesMap.get(styleName) ?? DEFAULT_SUBTITLE_STYLING,
  }));

  return { cues, errors, warnings, styleGroups };
}
