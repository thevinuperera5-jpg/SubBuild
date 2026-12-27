import { z } from 'zod';
import type { VideoMetadata } from '@subly/shared';
import {
  type SubtitleProject,
  SubtitleProjectSchema,
  createTrack,
} from '@subly/subtitle-core';

export const CURRENT_PROJECT_SCHEMA_VERSION = 1 as const;

export type SublyProject = SubtitleProject;
export const SublyProjectSchema = SubtitleProjectSchema;

export const ProjectSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  schemaVersion: z.number().int().positive(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  trackCount: z.number().int().nonnegative(),
  cueCount: z.number().int().nonnegative(),
  videoName: z.string().nullable(),
  videoDurationMs: z.number().int().nonnegative().nullable(),
  thumbnailDataUrl: z.string().nullable(),
  hasRecoverySnapshot: z.boolean().default(false),
});

export type ProjectSummary = z.infer<typeof ProjectSummarySchema>;

export type ProjectStorageErrorCode =
  | 'QUOTA_EXCEEDED'
  | 'CORRUPTED_PROJECT'
  | 'INCOMPATIBLE_VERSION'
  | 'FILESYSTEM_ERROR'
  | 'NOT_FOUND'
  | 'INVALID_PROJECT';

export class ProjectStorageException extends Error {
  readonly code: ProjectStorageErrorCode;
  readonly recoverable: boolean;

  constructor(
    code: ProjectStorageErrorCode,
    message: string,
    recoverable: boolean = true
  ) {
    super(message);
    this.name = 'ProjectStorageException';
    this.code = code;
    this.recoverable = recoverable;
  }
}

export interface ProjectStorageAdapter {
  saveProject(project: SublyProject): Promise<void>;
  loadProject(id: string): Promise<SublyProject | null>;
  listProjects(): Promise<ProjectSummary[]>;
  deleteProject(id: string): Promise<void>;
  saveRecoverySnapshot(project: SublyProject): Promise<void>;
  loadRecoverySnapshot(id: string): Promise<SublyProject | null>;
  clearRecoverySnapshot(id: string): Promise<void>;
  loadBackup(id: string): Promise<SublyProject | null>;
  restoreFromBackup(id: string): Promise<SublyProject | null>;
}

export function generateProjectId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `proj-${crypto.randomUUID()}`;
  }
  return `proj-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createInitialProject(options: {
  id?: string;
  name: string;
  video?: VideoMetadata | null;
}): SublyProject {
  const id = options.id?.trim() || generateProjectId();
  const now = Date.now();
  const defaultTrack = createTrack({
    id: `${id}-track-1`,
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
    id,
    schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION,
    name: options.name.trim() || 'Untitled Subly Project',
    videoRef: options.video ?? null,
    videoDurationMs,
    tracks: [defaultTrack],
    activeTrackId: defaultTrack.id,
    exportPreferences: {
      format: 'ass',
      includeStyling: true,
    },
    metadata: {
      createdAt: now,
      appVersion: '0.1.0',
      thumbnailDataUrl: null,
    },
    updatedAt: now,
  });
}

export function summarizeProject(
  project: SublyProject,
  hasRecoverySnapshot: boolean = false
): ProjectSummary {
  const cueCount = project.tracks.reduce(
    (sum, track) => sum + track.cues.length,
    0
  );
  return {
    id: project.id,
    name: project.name,
    schemaVersion: project.schemaVersion,
    createdAt: project.metadata.createdAt,
    updatedAt: project.updatedAt,
    trackCount: project.tracks.length,
    cueCount,
    videoName: project.videoRef?.name ?? null,
    videoDurationMs: project.videoDurationMs,
    thumbnailDataUrl: project.metadata.thumbnailDataUrl ?? null,
    hasRecoverySnapshot,
  };
}

/**
 * Validates and migrates raw parsed project data, rejecting incompatible future versions
 * and corrupted payloads with structured ProjectStorageException errors.
 */
export function migrateAndValidateProject(raw: unknown): SublyProject {
  if (typeof raw !== 'object' || raw === null) {
    throw new ProjectStorageException(
      'CORRUPTED_PROJECT',
      'Project data is corrupted or not an object.'
    );
  }

  const record = raw as Record<string, unknown>;
  const rawVersion = record.schemaVersion;
  if (
    typeof rawVersion === 'number' &&
    rawVersion > CURRENT_PROJECT_SCHEMA_VERSION
  ) {
    throw new ProjectStorageException(
      'INCOMPATIBLE_VERSION',
      `Project schema version ${rawVersion} is newer than supported version ${CURRENT_PROJECT_SCHEMA_VERSION}. Please update Subly.`,
      false
    );
  }

  const parsed = SublyProjectSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ProjectStorageException(
      'CORRUPTED_PROJECT',
      `Project file failed validation: ${parsed.error.issues[0]?.message ?? 'Invalid schema'}`
    );
  }

  return parsed.data;
}

export function duplicateProjectData(
  source: SublyProject,
  newName?: string
): SublyProject {
  const now = Date.now();
  const newId = generateProjectId();
  return SublyProjectSchema.parse({
    ...source,
    id: newId,
    name: newName?.trim() || `${source.name} (Copy)`,
    tracks: source.tracks.map((track) => ({
      ...track,
      cues: track.cues.map((cue) => ({ ...cue })),
    })),
    metadata: {
      ...source.metadata,
      createdAt: now,
    },
    updatedAt: now,
  });
}

export function renameProjectData(
  project: SublyProject,
  name: string
): SublyProject {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new ProjectStorageException(
      'INVALID_PROJECT',
      'Project name cannot be empty.'
    );
  }
  return {
    ...project,
    name: trimmed,
    updatedAt: Date.now(),
  };
}

export function exportProjectJson(project: SublyProject): string {
  const validated = SublyProjectSchema.parse(project);
  // Never persist ephemeral browser blob: URLs in exported project files.
  const sanitized: SublyProject =
    validated.videoRef?.sourceType === 'browser-file'
      ? {
          ...validated,
          videoRef: {
            ...validated.videoRef,
            previewUrl: null,
          },
        }
      : validated;
  return JSON.stringify(sanitized, null, 2);
}

export function importProjectJson(rawJson: string): SublyProject {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new ProjectStorageException(
      'CORRUPTED_PROJECT',
      'Imported project file contains invalid JSON.'
    );
  }
  return migrateAndValidateProject(parsed);
}
