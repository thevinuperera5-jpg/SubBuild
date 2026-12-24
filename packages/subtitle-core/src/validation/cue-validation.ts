import { type SubtitleCue, SubtitleCueSchema } from '../models/subtitle.js';

export interface CueOverlap {
  firstCueId: string;
  secondCueId: string;
  overlapMs: number;
}

export interface CueValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateCueTimestamps(
  startMs: number,
  endMs: number
): CueValidationResult {
  const errors: string[] = [];
  if (!Number.isInteger(startMs) || startMs < 0) {
    errors.push('Start timestamp must be a non-negative integer (ms).');
  }
  if (!Number.isInteger(endMs) || endMs <= 0) {
    errors.push('End timestamp must be a positive integer (ms).');
  }
  if (Number.isFinite(startMs) && Number.isFinite(endMs) && startMs >= endMs) {
    errors.push('Start timestamp must be less than end timestamp.');
  }
  return { valid: errors.length === 0, errors };
}

export function validateCue(cue: SubtitleCue): CueValidationResult {
  const parsed = SubtitleCueSchema.safeParse(cue);
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map((issue) => issue.message),
    };
  }
  if (cue.text.trim().length === 0) {
    return {
      valid: false,
      errors: ['Subtitle text cannot be empty.'],
    };
  }
  return { valid: true, errors: [] };
}

export function hasUniqueCueIds(cues: readonly SubtitleCue[]): boolean {
  const seen = new Set<string>();
  for (const cue of cues) {
    if (seen.has(cue.id)) return false;
    seen.add(cue.id);
  }
  return true;
}

/**
 * Detects overlapping cues without modifying or deleting any cues.
 */
export function detectOverlappingCues(
  cues: readonly SubtitleCue[]
): CueOverlap[] {
  if (cues.length < 2) return [];
  const sorted = [...cues].sort(
    (a, b) => a.startMs - b.startMs || a.endMs - b.endMs
  );
  const overlaps: CueOverlap[] = [];

  for (let i = 0; i < sorted.length; i += 1) {
    const current = sorted[i];
    if (!current) continue;
    for (let j = i + 1; j < sorted.length; j += 1) {
      const next = sorted[j];
      if (!next) continue;
      if (next.startMs >= current.endMs) {
        break;
      }
      const overlapMs = Math.min(current.endMs, next.endMs) - next.startMs;
      if (overlapMs > 0) {
        overlaps.push({
          firstCueId: current.id,
          secondCueId: next.id,
          overlapMs,
        });
      }
    }
  }

  return overlaps;
}
