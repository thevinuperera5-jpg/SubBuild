import type { VideoMetadata } from '@subly/shared';
import type { SubtitleTrack } from '@subly/subtitle-core';

export interface SublyProject {
  id: string;
  name: string;
  video: VideoMetadata | null;
  tracks: SubtitleTrack[];
  updatedAt: number;
}

export interface ProjectStorageAdapter {
  saveProject(project: SublyProject): Promise<void>;
  loadProject(id: string): Promise<SublyProject | null>;
}
