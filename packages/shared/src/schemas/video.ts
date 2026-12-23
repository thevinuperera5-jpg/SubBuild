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

export const AudioTrackInfoSchema = z.object({
  index: z.number().int().nonnegative(),
  streamIndex: z.number().int().nonnegative().nullable().default(null),
  codec: z.string().nullable().default(null),
  sampleRateHz: z.number().int().positive().nullable().default(null),
  channels: z.number().int().positive().nullable().default(null),
  channelLayout: z.string().nullable().default(null),
  language: z.string().nullable().default(null),
  title: z.string().nullable().default(null),
  bitrateBps: z.number().int().nonnegative().nullable().default(null),
  isDefault: z.boolean().default(false),
});

export type AudioTrackInfo = z.infer<typeof AudioTrackInfoSchema>;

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
  frameRate: z.number().positive().nullable().default(null),
  videoCodec: z.string().nullable().default(null),
  bitrateBps: z.number().int().nonnegative().nullable().default(null),
  hasAudio: z.boolean().nullable().default(null),
  audioTrackCount: z.number().int().nonnegative().default(0),
  audioTracks: z.array(AudioTrackInfoSchema).default([]),
  codecSupport: CodecSupportStatusSchema,
  codecWarning: z.string().nullable(),
  sourceType: VideoSourceTypeSchema,
  previewUrl: z.string().min(1).nullable(),
  filePath: z.string().min(1).nullable(),
});

export type VideoMetadata = z.infer<typeof VideoMetadataSchema>;
