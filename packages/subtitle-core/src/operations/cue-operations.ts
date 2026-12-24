import { type SubtitleCue, SubtitleCueSchema } from '../models/subtitle.js';
import { validateCueTimestamps } from '../validation/cue-validation.js';

function generateCueId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `cue-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface CreateCueInput {
  id?: string;
  startMs: number;
  endMs: number;
  text: string;
  speaker?: string;
}

export function sortCues(cues: readonly SubtitleCue[]): SubtitleCue[] {
  return [...cues].sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
}

export function createCue(
  cues: readonly SubtitleCue[],
  input: CreateCueInput
): SubtitleCue[] {
  const startMs = Math.round(input.startMs);
  const endMs = Math.round(input.endMs);
  const tsCheck = validateCueTimestamps(startMs, endMs);
  if (!tsCheck.valid) {
    throw new Error(tsCheck.errors.join(' '));
  }

  let id = input.id?.trim() || generateCueId();
  const existingIds = new Set(cues.map((c) => c.id));
  while (existingIds.has(id)) {
    id = generateCueId();
  }

  const cue = SubtitleCueSchema.parse({
    id,
    startMs,
    endMs,
    text: input.text,
    ...(input.speaker ? { speaker: input.speaker } : {}),
  });

  return sortCues([...cues, cue]);
}

export function updateCue(
  cues: readonly SubtitleCue[],
  cueId: string,
  patch: Partial<Omit<SubtitleCue, 'id'>>
): SubtitleCue[] {
  return cues.map((cue) => {
    if (cue.id !== cueId) return cue;
    const nextStart =
      patch.startMs !== undefined ? Math.round(patch.startMs) : cue.startMs;
    const nextEnd =
      patch.endMs !== undefined ? Math.round(patch.endMs) : cue.endMs;
    const tsCheck = validateCueTimestamps(nextStart, nextEnd);
    if (!tsCheck.valid) {
      throw new Error(tsCheck.errors.join(' '));
    }
    return SubtitleCueSchema.parse({
      ...cue,
      ...patch,
      id: cue.id,
      startMs: nextStart,
      endMs: nextEnd,
    });
  });
}

export function deleteCue(
  cues: readonly SubtitleCue[],
  cueId: string
): SubtitleCue[] {
  return cues.filter((cue) => cue.id !== cueId);
}

export function duplicateCue(
  cues: readonly SubtitleCue[],
  cueId: string,
  newId?: string
): SubtitleCue[] {
  const index = cues.findIndex((c) => c.id === cueId);
  if (index === -1) return [...cues];
  const target = cues[index];
  if (!target) return [...cues];

  const existingIds = new Set(cues.map((c) => c.id));
  let id = newId?.trim() || generateCueId();
  while (existingIds.has(id)) {
    id = generateCueId();
  }

  const copy: SubtitleCue = {
    ...target,
    id,
  };

  const next = [...cues];
  next.splice(index + 1, 0, copy);
  return next;
}

export function splitCue(
  cues: readonly SubtitleCue[],
  cueId: string,
  splitMs?: number
): SubtitleCue[] {
  const index = cues.findIndex((c) => c.id === cueId);
  if (index === -1) return [...cues];
  const target = cues[index];
  if (!target) return [...cues];

  const duration = target.endMs - target.startMs;
  if (duration < 2) {
    throw new Error('Cue duration is too short to split.');
  }

  const midpoint = Math.round(target.startMs + duration / 2);
  const effectiveSplit =
    splitMs !== undefined &&
    splitMs > target.startMs &&
    splitMs < target.endMs
      ? Math.round(splitMs)
      : midpoint;

  const lines = target.text.split(/\r?\n/);
  let firstText = target.text;
  let secondText = target.text;
  if (lines.length > 1) {
    const midLine = Math.ceil(lines.length / 2);
    firstText = lines.slice(0, midLine).join('\n');
    secondText = lines.slice(midLine).join('\n');
  } else {
    const words = target.text.trim().split(/\s+/);
    if (words.length > 1) {
      const midWord = Math.ceil(words.length / 2);
      firstText = words.slice(0, midWord).join(' ');
      secondText = words.slice(midWord).join(' ');
    }
  }

  const firstCue: SubtitleCue = {
    ...target,
    endMs: effectiveSplit,
    text: firstText,
  };
  const secondCue: SubtitleCue = {
    ...target,
    id: generateCueId(),
    startMs: effectiveSplit,
    text: secondText,
  };

  const next = [...cues];
  next.splice(index, 1, firstCue, secondCue);
  return next;
}

export function mergeCues(
  cues: readonly SubtitleCue[],
  firstCueId: string,
  secondCueId: string
): SubtitleCue[] {
  if (firstCueId === secondCueId) return [...cues];
  const first = cues.find((c) => c.id === firstCueId);
  const second = cues.find((c) => c.id === secondCueId);
  if (!first || !second) return [...cues];

  const ordered =
    first.startMs <= second.startMs ? [first, second] : [second, first];
  const earlier = ordered[0]!;
  const later = ordered[1]!;

  const merged: SubtitleCue = {
    ...earlier,
    startMs: Math.min(earlier.startMs, later.startMs),
    endMs: Math.max(earlier.endMs, later.endMs),
    text: [earlier.text, later.text].filter(Boolean).join('\n'),
  };

  return cues
    .filter((c) => c.id !== later.id)
    .map((c) => (c.id === earlier.id ? merged : c));
}

export function changeCueStartTime(
  cues: readonly SubtitleCue[],
  cueId: string,
  startMs: number
): SubtitleCue[] {
  return sortCues(updateCue(cues, cueId, { startMs }));
}

export function changeCueEndTime(
  cues: readonly SubtitleCue[],
  cueId: string,
  endMs: number
): SubtitleCue[] {
  return sortCues(updateCue(cues, cueId, { endMs }));
}

export function shiftCuesTiming(
  cues: readonly SubtitleCue[],
  deltaMs: number,
  cueIds?: readonly string[]
): SubtitleCue[] {
  const roundedDelta = Math.round(deltaMs);
  const targetSet = cueIds ? new Set(cueIds) : null;

  return sortCues(
    cues.map((cue) => {
      if (targetSet && !targetSet.has(cue.id)) return cue;
      const duration = cue.endMs - cue.startMs;
      const nextStart = Math.max(0, cue.startMs + roundedDelta);
      const nextEnd = nextStart + duration;
      return {
        ...cue,
        startMs: nextStart,
        endMs: nextEnd,
      };
    })
  );
}

export interface SubtitleSearchMatch {
  cueId: string;
  cueIndex: number;
}

export function searchCues(
  cues: readonly SubtitleCue[],
  query: string,
  options: { caseSensitive?: boolean } = {}
): SubtitleSearchMatch[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const needle = options.caseSensitive ? trimmed : trimmed.toLowerCase();

  const matches: SubtitleSearchMatch[] = [];
  for (let i = 0; i < cues.length; i += 1) {
    const cue = cues[i];
    if (!cue) continue;
    const haystack = options.caseSensitive ? cue.text : cue.text.toLowerCase();
    if (haystack.includes(needle)) {
      matches.push({ cueId: cue.id, cueIndex: i });
    }
  }
  return matches;
}

export function replaceCueText(
  cues: readonly SubtitleCue[],
  search: string,
  replacement: string,
  options: { cueId?: string; caseSensitive?: boolean } = {}
): SubtitleCue[] {
  if (!search) return [...cues];
  const flags = options.caseSensitive ? 'g' : 'gi';
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(escaped, flags);

  return cues.map((cue) => {
    if (options.cueId && cue.id !== options.cueId) return cue;
    return {
      ...cue,
      text: cue.text.replace(regex, replacement),
    };
  });
}

/**
 * Returns all cues active at the given playback timestamp (startMs <= timeMs < endMs).
 */
export function findActiveCuesAtTime(
  cues: readonly SubtitleCue[],
  timeMs: number
): SubtitleCue[] {
  if (!Number.isFinite(timeMs) || timeMs < 0 || cues.length === 0) {
    return [];
  }
  return cues.filter((cue) => timeMs >= cue.startMs && timeMs < cue.endMs);
}
