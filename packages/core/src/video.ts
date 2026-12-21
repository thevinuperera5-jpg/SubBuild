import { z } from 'zod';

export const VideoContainerFormatSchema = z.enum([
  'mp4',
  'webm',
  'mkv',
  'mov',
  'avi',
  'm4v',
  'ogg',
  'unknown',
]);

export type VideoContainerFormat = z.infer<typeof VideoContainerFormatSchema>;

export const CodecSupportStatusSchema = z.enum([
  'supported',
  'unsupported_codec',
  'unverified',
]);

export type CodecSupportStatus = z.infer<typeof CodecSupportStatusSchema>;

export const VideoSourceTypeSchema = z.enum(['browser-file', 'desktop-path']);

export type VideoSourceType = z.infer<typeof VideoSourceTypeSchema>;

export const VideoMetadataSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  mimeType: z.string(),
  extension: z.string(),
  containerFormat: VideoContainerFormatSchema,
  durationSeconds: z.number().nonnegative().nullable(),
  width: z.number().int().nonnegative().nullable(),
  height: z.number().int().nonnegative().nullable(),
  codecSupport: CodecSupportStatusSchema,
  codecWarning: z.string().nullable(),
  sourceType: VideoSourceTypeSchema,
  previewUrl: z.string().min(1).nullable(),
  filePath: z.string().min(1).nullable(),
});

export type VideoMetadata = z.infer<typeof VideoMetadataSchema>;

export const VideoImportErrorCodeSchema = z.enum([
  'EMPTY_FILE',
  'INVALID_FILE_TYPE',
  'UNSUPPORTED_CODEC',
  'CORRUPT_OR_UNREADABLE',
  'CANCELLED',
  'MULTIPLE_FILES',
  'ADAPTER_ERROR',
]);

export type VideoImportErrorCode = z.infer<typeof VideoImportErrorCodeSchema>;

export const VideoImportErrorSchema = z.object({
  code: VideoImportErrorCodeSchema,
  message: z.string().min(1),
  details: z.string().optional(),
  recoverable: z.boolean(),
});

export type VideoImportError = z.infer<typeof VideoImportErrorSchema>;

export type VideoImportStatus =
  | 'idle'
  | 'validating'
  | 'probing'
  | 'ready'
  | 'error'
  | 'cancelled';

export function createVideoImportError(
  code: VideoImportErrorCode,
  message: string,
  options?: { details?: string; recoverable?: boolean }
): VideoImportError {
  return {
    code,
    message,
    ...(options?.details !== undefined ? { details: options.details } : {}),
    recoverable: options?.recoverable ?? true,
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  const units = ['KB', 'MB', 'GB', 'TB'] as const;
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const unit = units[unitIndex] ?? 'TB';
  return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${unit}`;
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return 'Unknown';
  }
  const totalSeconds = Math.floor(seconds);
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
