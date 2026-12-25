import {
  type SubtitleFormat,
  type SubtitleTrack,
  serializeSrt,
} from '@subly/subtitle-core';
import { serializeAss } from './ass-exporter.js';
import { serializeVtt } from './vtt-exporter.js';

export interface SubtitleExportOptions {
  format: SubtitleFormat;
  track: SubtitleTrack;
}

export interface SubtitleExportResult {
  content: string;
  mimeType: string;
  fileExtension: SubtitleFormat;
  stylingWarnings: string[];
}

export function getStylingLimitations(format: SubtitleFormat): string[] {
  switch (format) {
    case 'ass':
      return [];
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

export function exportSubtitleTrack(
  track: SubtitleTrack,
  format: SubtitleFormat
): SubtitleExportResult {
  switch (format) {
    case 'ass':
      return {
        content: serializeAss(track),
        mimeType: 'text/plain;charset=utf-8',
        fileExtension: 'ass',
        stylingWarnings: getStylingLimitations('ass'),
      };
    case 'vtt':
      return {
        content: serializeVtt(track),
        mimeType: 'text/vtt;charset=utf-8',
        fileExtension: 'vtt',
        stylingWarnings: getStylingLimitations('vtt'),
      };
    case 'srt':
      return {
        content: serializeSrt(track.cues),
        mimeType: 'text/plain;charset=utf-8',
        fileExtension: 'srt',
        stylingWarnings: getStylingLimitations('srt'),
      };
  }
}
