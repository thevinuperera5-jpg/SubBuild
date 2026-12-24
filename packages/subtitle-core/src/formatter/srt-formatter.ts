import type { SubtitleCue } from '../models/subtitle.js';
import { formatSrtTimestamp } from '../timing/timestamp.js';

/**
 * Serializes SubtitleCue[] into canonical UTF-8 SRT format,
 * preserving cue ordering, timestamps, multiline text, and all Unicode characters.
 */
export function serializeSrt(cues: readonly SubtitleCue[]): string {
  if (cues.length === 0) {
    return '';
  }

  const blocks = cues.map((cue, index) => {
    const start = formatSrtTimestamp(cue.startMs);
    const end = formatSrtTimestamp(cue.endMs);
    return `${index + 1}\n${start} --> ${end}\n${cue.text}`;
  });

  return `${blocks.join('\n\n')}\n`;
}
