import { z } from 'zod';

export const AudioOutputFormatSchema = z.enum(['wav', 'mp3', 'm4a', 'flac']);

export type AudioOutputFormat = z.infer<typeof AudioOutputFormatSchema>;

export const AudioChannelModeSchema = z.enum(['mono', 'stereo']);

export type AudioChannelMode = z.infer<typeof AudioChannelModeSchema>;

export const AudioSampleRateSchema = z.union([
  z.literal(16000),
  z.literal(22050),
  z.literal(44100),
  z.literal(48000),
]);

export type AudioSampleRate = z.infer<typeof AudioSampleRateSchema>;

export const AUDIO_SAMPLE_RATES = [16000, 22050, 44100, 48000] as const;
export const AUDIO_OUTPUT_FORMATS = ['wav', 'mp3', 'm4a', 'flac'] as const;

export const AudioExtractionOptionsSchema = z.object({
  format: AudioOutputFormatSchema.default('wav'),
  sampleRateHz: AudioSampleRateSchema.default(16000),
  channels: AudioChannelModeSchema.default('mono'),
  trackIndex: z.number().int().nonnegative().default(0),
  bitrateKbps: z.number().int().positive().max(512).optional(),
});

export type AudioExtractionOptions = z.infer<
  typeof AudioExtractionOptionsSchema
>;

export const DEFAULT_TRANSCRIPTION_AUDIO_OPTIONS: AudioExtractionOptions = {
  format: 'wav',
  sampleRateHz: 16000,
  channels: 'mono',
  trackIndex: 0,
};

export const ExtractedAudioSourceTypeSchema = z.enum([
  'browser-blob',
  'desktop-path',
]);

export type ExtractedAudioSourceType = z.infer<
  typeof ExtractedAudioSourceTypeSchema
>;

export const ExtractedAudioResultSchema = z.object({
  id: z.string().min(1),
  sourceVideoId: z.string().min(1),
  fileName: z.string().min(1),
  format: AudioOutputFormatSchema,
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  sampleRateHz: z.number().int().positive(),
  channels: z.number().int().positive(),
  durationSeconds: z.number().nonnegative().nullable(),
  trackIndex: z.number().int().nonnegative(),
  language: z.string().nullable(),
  sourceType: ExtractedAudioSourceTypeSchema,
  objectUrl: z.string().min(1).nullable(),
  filePath: z.string().min(1).nullable(),
});

export type ExtractedAudioResult = z.infer<typeof ExtractedAudioResultSchema>;

export const AudioExtractionErrorCodeSchema = z.enum([
  'NO_AUDIO_TRACK',
  'INVALID_TRACK_INDEX',
  'UNSUPPORTED_CODEC',
  'INSUFFICIENT_DISK_SPACE',
  'CANCELLED',
  'EXTRACTION_FAILED',
  'INVALID_PATH',
  'FFMPEG_UNAVAILABLE',
]);

export type AudioExtractionErrorCode = z.infer<
  typeof AudioExtractionErrorCodeSchema
>;

export const AudioExtractionErrorSchema = z.object({
  code: AudioExtractionErrorCodeSchema,
  message: z.string().min(1),
  details: z.string().optional(),
  recoverable: z.boolean(),
});

export type AudioExtractionError = z.infer<typeof AudioExtractionErrorSchema>;

export type AudioExtractionStage =
  | 'idle'
  | 'preparing'
  | 'probing'
  | 'extracting'
  | 'finalizing'
  | 'ready'
  | 'error'
  | 'cancelled';

export interface AudioExtractionProgress {
  stage: Exclude<AudioExtractionStage, 'idle' | 'ready' | 'error' | 'cancelled'>;
  progress: number;
  message: string;
}

export function createAudioExtractionError(
  code: AudioExtractionErrorCode,
  message: string,
  options?: { details?: string; recoverable?: boolean }
): AudioExtractionError {
  return {
    code,
    message,
    ...(options?.details !== undefined ? { details: options.details } : {}),
    recoverable: options?.recoverable ?? true,
  };
}
