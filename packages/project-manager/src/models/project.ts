import type { VideoMetadata } from '@subly/shared';
import {
  type SubtitleProject,
  SubtitleProjectSchema,
  createTrack,
} from '@subly/subtitle-core';

export type SublyProject = SubtitleProject;
export const SublyProjectSchema = SubtitleProjectSchema;

export interface ProjectStorageAdapter {
  saveProject(project: SublyProject): Promise<void>;
  loadProject(id: string): Promise<SublyProject | null>;
  saveRecoverySnapshot(project: SublyProject): Promise<void>;
  loadRecoverySnapshot(id: string): Promise<SublyProject | null>;
  clearRecoverySnapshot(id: string): Promise<void>;
}

export function createInitialProject(options: {
  id: string;
  name: string;
  video?: VideoMetadata | null;
}): SublyProject {
  const now = Date.now();
  const defaultTrack = createTrack({
    id: `${options.id}-track-1`,
    name: 'Subtitle Track 1',
    language: 'en',
    type: 'original',
    format: 'srt',
  });

  const videoDurationMs =
    options.video?.durationSeconds != null
      ? Math.round(options.video.durationSeconds * 1000)
      : null;

  return SublyProjectSchema.parse({
    id: options.id,
    name: options.name,
    videoRef: options.video ?? null,
    videoDurationMs,
    tracks: [defaultTrack],
    activeTrackId: defaultTrack.id,
    metadata: {
      createdAt: now,
      appVersion: '0.1.0',
    },
    updatedAt: now,
  });
}
