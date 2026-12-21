import { z } from 'zod';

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
