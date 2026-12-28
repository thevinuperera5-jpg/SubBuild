import { z } from 'zod';
import type { VideoMetadata } from '@subly/shared';
import type { SubtitleTrack } from '@subly/subtitle-core';
import type {
  VideoExportConfig,
  VideoExportContainer,
} from './export-config.js';

export const VideoExportErrorCodeSchema = z.enum([
  'INVALID_CONFIG',
  'CANCELLED',
  'INSUFFICIENT_DISK_SPACE',
  'MEMORY_LIMIT_EXCEEDED',
  'FFMPEG_UNAVAILABLE',
  'RENDER_FAILED',
  'OUTPUT_INVALID',
]);

export type VideoExportErrorCode = z.infer<typeof VideoExportErrorCodeSchema>;

export interface VideoExportError {
  code: VideoExportErrorCode;
  message: string;
  recoverable: boolean;
}

export const VideoExportResultSchema = z.object({
  id: z.string().min(1),
  fileName: z.string().min(1),
  container: z.enum(['mp4', 'mkv', 'webm']),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  durationSeconds: z.number().nonnegative().nullable(),
  encoderUsed: z.string().min(1),
  objectUrl: z.string().min(1).nullable(),
  filePath: z.string().min(1).nullable(),
  warnings: z.array(z.string()).default([]),
});

export type VideoExportResult = z.infer<typeof VideoExportResultSchema>;

export interface ExportedVideoHandle {
  result: VideoExportResult;
  dispose: () => Promise<void> | void;
}

export type VideoExportStage =
  | 'idle'
  | 'validating'
  | 'preparing'
  | 'rendering'
  | 'finalizing'
  | 'ready'
  | 'error'
  | 'cancelled';

export interface VideoExportProgress {
  stage: Exclude<VideoExportStage, 'idle' | 'ready' | 'error' | 'cancelled'>;
  progress: number;
  message: string;
}

export type VideoExportInput =
  | {
      kind: 'browser-file';
      file: File;
      video: VideoMetadata;
      track: SubtitleTrack | null;
    }
  | {
      kind: 'desktop-path';
      path: string;
      video: VideoMetadata;
      track: SubtitleTrack | null;
    };

export interface VideoExportRunOptions {
  config: VideoExportConfig;
  signal?: AbortSignal;
  onProgress?: (progress: VideoExportProgress) => void;
}

export interface VideoExportAdapter {
  readonly platform: 'browser' | 'desktop';
  exportVideo(
    input: VideoExportInput,
    options: VideoExportRunOptions
  ): Promise<ExportedVideoHandle>;
}

export class VideoExportException extends Error {
  readonly exportError: VideoExportError;

  constructor(code: VideoExportErrorCode, message: string, recoverable = true) {
    super(message);
    this.name = 'VideoExportException';
    this.exportError = { code, message, recoverable };
  }
}

export function getContainerMimeType(container: VideoExportContainer): string {
  switch (container) {
    case 'mp4':
      return 'video/mp4';
    case 'mkv':
      return 'video/x-matroska';
    case 'webm':
      return 'video/webm';
  }
}

export function throwIfExportAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new VideoExportException('CANCELLED', 'Video export was cancelled.');
  }
}
