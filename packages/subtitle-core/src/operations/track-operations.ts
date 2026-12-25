import {
  DEFAULT_SUBTITLE_STYLING,
  type SubtitleCue,
  type SubtitleFormat,
  type SubtitleStyling,
  SubtitleStylingSchema,
  type SubtitleTrack,
  SubtitleTrackSchema,
  type SubtitleTrackType,
} from '../models/subtitle.js';

function generateTrackId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `track-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface CreateTrackInput {
  id?: string;
  name: string;
  language?: string;
  type?: SubtitleTrackType;
  format?: SubtitleFormat;
  cues?: SubtitleCue[];
}

export function createTrack(input: CreateTrackInput): SubtitleTrack {
  return SubtitleTrackSchema.parse({
    id: input.id?.trim() || generateTrackId(),
    name: input.name.trim() || 'Untitled Track',
    language: input.language?.trim() || 'en',
    type: input.type ?? 'original',
    format: input.format ?? 'srt',
    visible: true,
    locked: false,
    cues: input.cues ?? [],
    styling: DEFAULT_SUBTITLE_STYLING,
  });
}

export function renameTrack(
  tracks: readonly SubtitleTrack[],
  trackId: string,
  name: string
): SubtitleTrack[] {
  const trimmed = name.trim();
  if (!trimmed) return [...tracks];
  return tracks.map((t) => (t.id === trackId ? { ...t, name: trimmed } : t));
}

export function setTrackVisibility(
  tracks: readonly SubtitleTrack[],
  trackId: string,
  visible: boolean
): SubtitleTrack[] {
  return tracks.map((t) => (t.id === trackId ? { ...t, visible } : t));
}

export function setTrackLocked(
  tracks: readonly SubtitleTrack[],
  trackId: string,
  locked: boolean
): SubtitleTrack[] {
  return tracks.map((t) => (t.id === trackId ? { ...t, locked } : t));
}

export function setTrackLanguage(
  tracks: readonly SubtitleTrack[],
  trackId: string,
  language: string
): SubtitleTrack[] {
  const trimmed = language.trim();
  if (!trimmed) return [...tracks];
  return tracks.map((t) =>
    t.id === trackId ? { ...t, language: trimmed } : t
  );
}

export function duplicateTrack(
  tracks: readonly SubtitleTrack[],
  trackId: string
): { tracks: SubtitleTrack[]; duplicatedTrackId: string | null } {
  const source = tracks.find((t) => t.id === trackId);
  if (!source) return { tracks: [...tracks], duplicatedTrackId: null };

  const newId = generateTrackId();
  const copy: SubtitleTrack = {
    ...source,
    id: newId,
    name: `${source.name} (Copy)`,
    locked: false,
    cues: source.cues.map((cue) => ({ ...cue })),
  };

  return {
    tracks: [...tracks, copy],
    duplicatedTrackId: newId,
  };
}

export function deleteTrack(
  tracks: readonly SubtitleTrack[],
  trackId: string
): SubtitleTrack[] {
  if (tracks.length <= 1) {
    return [...tracks];
  }
  return tracks.filter((t) => t.id !== trackId);
}

export function updateTrackStyling(
  tracks: readonly SubtitleTrack[],
  trackId: string,
  patch: Partial<SubtitleStyling>
): SubtitleTrack[] {
  return tracks.map((t) => {
    if (t.id !== trackId) return t;
    const nextStyling = SubtitleStylingSchema.parse({
      ...t.styling,
      ...patch,
    });
    return { ...t, styling: nextStyling };
  });
}
