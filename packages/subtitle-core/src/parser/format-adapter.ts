import type { SubtitleCue, SubtitleFormat } from '../models/subtitle.js';

export interface SubtitleParseDiagnostic {
  line: number;
  message: string;
}

export interface SubtitleParseResult {
  cues: SubtitleCue[];
  errors: SubtitleParseDiagnostic[];
}

export interface SubtitleFormatAdapter {
  readonly format: SubtitleFormat;
  parse(input: string): SubtitleParseResult;
  serialize(cues: readonly SubtitleCue[]): string;
}
