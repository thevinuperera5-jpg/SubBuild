import {
  type SubtitleFormat,
  type SubtitleTrack,
  formatSrtTimestamp,
  serializeSrt,
  validateTrackForExport,
} from '@subly/subtitle-core';
import { serializeAss } from './ass-exporter.js';
import { serializeVtt } from './vtt-exporter.js';

export interface SrtExportSettings {
  includeNumbering?: boolean;
  lineBreak?: 'lf' | 'crlf';
  timestampPrecision?: 'ms' | 'cs';
}

export interface VttExportOptions {
  includeCueIdentifiers?: boolean;
  includeCueSettings?: boolean;
}

export interface AssExportSettings {
  playResX?: number;
  playResY?: number;
  includeStyleDefinitions?: boolean;
}

export interface SubtitleExportSettings {
  srt?: SrtExportSettings;
  vtt?: VttExportOptions;
  ass?: AssExportSettings;
}

export interface SubtitleExportOptions {
  format: SubtitleFormat;
  track: SubtitleTrack;
  settings?: SubtitleExportSettings;
}

export interface SubtitleExportResult {
  content: string;
  mimeType: string;
  fileExtension: SubtitleFormat;
  stylingWarnings: string[];
  validationErrors: string[];
}

export function getStylingLimitations(format: SubtitleFormat): string[] {
  switch (format) {
    case 'ass':
      return [];
    case 'ssa':
      return [
        'SSA (v4.00) preserves font, size, colors, bold/italic, outline, shadow, and alignment, but does not include ASS v4+ underline or letter-spacing style columns.',
      ];
    case 'vtt':
      return [
        'WebVTT preserves basic cue alignment and top/middle/bottom positioning, but custom font family, outline thickness, shadow, and background opacity are not embedded in standard .vtt cue output.',
      ];
    case 'srt':
      return [
        'SRT is a plain-text subtitle format: typography (font, size, weight), colors, outlines, shadows, background boxes, and custom positioning are not preserved in .srt exports. Use ASS for full styling.',
      ];
  }
}

function serializeCustomSrt(
  track: SubtitleTrack,
  settings: SrtExportSettings = {}
): string {
  const includeNumbering = settings.includeNumbering ?? true;
  const lineBreak = settings.lineBreak === 'crlf' ? '\r\n' : '\n';
  const precision = settings.timestampPrecision ?? 'ms';

  if (
    includeNumbering &&
    lineBreak === '\n' &&
    precision === 'ms'
  ) {
    return serializeSrt(track.cues);
  }

  if (track.cues.length === 0) return '';

  const formatTs = (ms: number): string => {
    const rounded = precision === 'cs' ? Math.round(ms / 10) * 10 : ms;
    return formatSrtTimestamp(rounded);
  };

  const blocks = track.cues.map((cue, index) => {
    const timing = `${formatTs(cue.startMs)} --> ${formatTs(cue.endMs)}`;
    const normalizedText = cue.text.replace(/\r?\n/g, lineBreak);
    return includeNumbering
      ? `${index + 1}${lineBreak}${timing}${lineBreak}${normalizedText}`
      : `${timing}${lineBreak}${normalizedText}`;
  });

  return `${blocks.join(`${lineBreak}${lineBreak}`)}${lineBreak}`;
}

export function exportSubtitleTrack(
  track: SubtitleTrack,
  format: SubtitleFormat,
  settings: SubtitleExportSettings = {}
): SubtitleExportResult {
  const validation = validateTrackForExport(track);
  const stylingWarnings = [
    ...validation.warnings,
    ...getStylingLimitations(format),
  ];

  switch (format) {
    case 'ass':
      return {
        content: serializeAss(track, {
          ...settings.ass,
          variant: 'ass',
        }),
        mimeType: 'text/plain;charset=utf-8',
        fileExtension: 'ass',
        stylingWarnings,
        validationErrors: validation.errors,
      };
    case 'ssa':
      return {
        content: serializeAss(track, {
          ...settings.ass,
          variant: 'ssa',
        }),
        mimeType: 'text/plain;charset=utf-8',
        fileExtension: 'ssa',
        stylingWarnings,
        validationErrors: validation.errors,
      };
    case 'vtt':
      return {
        content: serializeVtt(track, settings.vtt),
        mimeType: 'text/vtt;charset=utf-8',
        fileExtension: 'vtt',
        stylingWarnings,
        validationErrors: validation.errors,
      };
    case 'srt':
      return {
        content: serializeCustomSrt(track, settings.srt),
        mimeType: 'text/plain;charset=utf-8',
        fileExtension: 'srt',
        stylingWarnings,
        validationErrors: validation.errors,
      };
  }
}

export function exportMultipleSubtitleTracks(
  tracks: readonly SubtitleTrack[],
  format: SubtitleFormat,
  settings: SubtitleExportSettings = {}
): Array<{
  trackId: string;
  trackName: string;
  language: string;
  result: SubtitleExportResult;
}> {
  return tracks.map((track) => ({
    trackId: track.id,
    trackName: track.name,
    language: track.language,
    result: exportSubtitleTrack(track, format, settings),
  }));
}
