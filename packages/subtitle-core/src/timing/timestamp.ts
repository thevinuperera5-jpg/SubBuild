/**
 * Formats integer milliseconds into canonical SRT timestamp: HH:MM:SS,mmm
 */
export function formatSrtTimestamp(ms: number): string {
  const safeMs = Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : 0;
  const hours = Math.floor(safeMs / 3_600_000);
  const minutes = Math.floor((safeMs % 3_600_000) / 60_000);
  const seconds = Math.floor((safeMs % 60_000) / 1_000);
  const millis = safeMs % 1_000;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

/**
 * Formats integer milliseconds into editor display timestamp: HH:MM:SS.mmm
 */
export function formatEditorTimestamp(ms: number): string {
  const safeMs = Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : 0;
  const hours = Math.floor(safeMs / 3_600_000);
  const minutes = Math.floor((safeMs % 3_600_000) / 60_000);
  const seconds = Math.floor((safeMs % 60_000) / 1_000);
  const millis = safeMs % 1_000;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

const SRT_TIMESTAMP_RE = /^(\d{1,3}):([0-5]\d):([0-5]\d)[,.](\d{1,3})$/;

/**
 * Parses SRT/VTT-style timestamp (HH:MM:SS,mmm or HH:MM:SS.mmm) into integer milliseconds.
 * Returns null for invalid timestamps.
 */
export function parseSrtTimestamp(raw: string): number | null {
  const match = SRT_TIMESTAMP_RE.exec(raw.trim());
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const millisRaw = match[4] ?? '0';
  const millis = Number(millisRaw.padEnd(3, '0'));

  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    !Number.isInteger(seconds) ||
    !Number.isInteger(millis)
  ) {
    return null;
  }

  return hours * 3_600_000 + minutes * 60_000 + seconds * 1_000 + millis;
}

/**
 * Parses editor timestamp strings (HH:MM:SS.mmm, HH:MM:SS,mmm, or MM:SS.mmm) into integer ms.
 */
export function parseEditorTimestamp(raw: string): number | null {
  const trimmed = raw.trim();
  const full = parseSrtTimestamp(trimmed);
  if (full !== null) return full;

  const shortMatch = /^([0-5]?\d):([0-5]\d)(?:[.,](\d{1,3}))?$/.exec(trimmed);
  if (!shortMatch) return null;

  const minutes = Number(shortMatch[1]);
  const seconds = Number(shortMatch[2]);
  const millis = Number((shortMatch[3] ?? '0').padEnd(3, '0'));
  return minutes * 60_000 + seconds * 1_000 + millis;
}
