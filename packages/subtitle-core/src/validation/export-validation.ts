import type { SubtitleTrack } from '../models/subtitle.js';
import {
  detectOverlappingCues,
  validateCueTimestamps,
} from './cue-validation.js';

export interface ExportValidationReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

// Disallow ASCII control characters except \t (0x09), \n (0x0A), \r (0x0D)
// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/**
 * Validates a SubtitleTrack prior to export without modifying or deleting any cues.
 * Intentional overlaps and empty cues are surfaced as warnings.
 */
export function validateTrackForExport(
  track: SubtitleTrack
): ExportValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (track.cues.length === 0) {
    warnings.push(`Track "${track.name}" has no subtitle cues.`);
  }

  let emptyCueCount = 0;
  let controlCharCount = 0;
  let unbalancedBraceCount = 0;

  for (let i = 0; i < track.cues.length; i += 1) {
    const cue = track.cues[i]!;
    const ts = validateCueTimestamps(cue.startMs, cue.endMs);
    if (!ts.valid) {
      errors.push(`Cue #${i + 1}: ${ts.errors.join(' ')}`);
    }

    if (cue.text.trim().length === 0) {
      emptyCueCount += 1;
    }

    if (CONTROL_CHAR_RE.test(cue.text)) {
      controlCharCount += 1;
    }

    const openBraces = (cue.text.match(/\{/g) ?? []).length;
    const closeBraces = (cue.text.match(/\}/g) ?? []).length;
    if (openBraces !== closeBraces) {
      unbalancedBraceCount += 1;
    }
  }

  if (emptyCueCount > 0) {
    warnings.push(
      `${emptyCueCount} cue(s) have empty text and may be skipped by some players.`
    );
  }
  if (controlCharCount > 0) {
    warnings.push(
      `${controlCharCount} cue(s) contain non-printable control characters.`
    );
  }
  if (unbalancedBraceCount > 0) {
    warnings.push(
      `${unbalancedBraceCount} cue(s) contain unbalanced formatting braces "{ }".`
    );
  }

  const overlaps = detectOverlappingCues(track.cues);
  if (overlaps.length > 0) {
    warnings.push(
      `${overlaps.length} overlapping cue pair(s) detected (preserved as-is).`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
