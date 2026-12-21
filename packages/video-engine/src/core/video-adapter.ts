import {
  type VideoImportError,
  type VideoMetadata,
  VideoMetadataSchema,
  createVideoImportError,
} from '@subly/shared';

export type VideoImportInput =
  | {
      kind: 'browser-file';
      file: File;
    }
  | {
      kind: 'desktop-path';
      path: string;
      name?: string;
      sizeBytes?: number;
      mimeType?: string;
    };

export interface ImportedVideoHandle {
  metadata: VideoMetadata;
  dispose: () => void;
}

export interface VideoImportOptions {
  signal?: AbortSignal;
  onStageChange?: (stage: 'validating' | 'probing') => void;
}

export interface VideoImportAdapter {
  readonly platform: 'browser' | 'desktop';
  importVideo(
    input: VideoImportInput,
    options?: VideoImportOptions
  ): Promise<ImportedVideoHandle>;
}

export class VideoImportException extends Error {
  readonly importError: VideoImportError;

  constructor(importError: VideoImportError) {
    super(importError.message);
    this.name = 'VideoImportException';
    this.importError = importError;
  }
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new VideoImportException(
      createVideoImportError('CANCELLED', 'Video import was cancelled.')
    );
  }
}

export function assertValidVideoMetadata(metadata: VideoMetadata): VideoMetadata {
  return VideoMetadataSchema.parse(metadata);
}
