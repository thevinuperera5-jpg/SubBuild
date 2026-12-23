import { z } from 'zod';
import { type AudioTrackInfo, AudioTrackInfoSchema } from '@subly/shared';

const FfprobeStreamSchema = z
  .object({
    index: z.number().int().nonnegative().optional(),
    codec_type: z.string().optional(),
    codec_name: z.string().optional(),
    width: z.number().int().nonnegative().optional(),
    height: z.number().int().nonnegative().optional(),
    avg_frame_rate: z.string().optional(),
    r_frame_rate: z.string().optional(),
    sample_rate: z.union([z.string(), z.number()]).optional(),
    channels: z.number().int().positive().optional(),
    channel_layout: z.string().optional(),
    bit_rate: z.union([z.string(), z.number()]).optional(),
    tags: z.record(z.string()).optional(),
    disposition: z
      .object({
        default: z.number().optional(),
      })
      .optional(),
  })
  .passthrough();

const FfprobeJsonSchema = z
  .object({
    format: z
      .object({
        duration: z.union([z.string(), z.number()]).optional(),
        bit_rate: z.union([z.string(), z.number()]).optional(),
        format_name: z.string().optional(),
      })
      .passthrough()
      .optional(),
    streams: z.array(FfprobeStreamSchema).optional(),
  })
  .passthrough();

export interface ParsedFfprobeMetadata {
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  frameRate: number | null;
  videoCodec: string | null;
  bitrateBps: number | null;
  hasAudio: boolean;
  audioTracks: AudioTrackInfo[];
}

export function parseFrameRateRatio(ratio: string | undefined): number | null {
  if (!ratio) return null;
  const trimmed = ratio.trim();
  if (!trimmed || trimmed === '0/0') return null;

  if (trimmed.includes('/')) {
    const [numStr, denStr] = trimmed.split('/');
    const num = Number(numStr);
    const den = Number(denStr);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0 && num > 0) {
      return Number((num / den).toFixed(3));
    }
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? Number(parsed.toFixed(3)) : null;
}

function parsePositiveInt(value: string | number | undefined): number | null {
  if (value === undefined) return null;
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
}

function parseNonNegativeFloat(value: string | number | undefined): number | null {
  if (value === undefined) return null;
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export function parseFfprobeJson(raw: unknown): ParsedFfprobeMetadata {
  const parsed = FfprobeJsonSchema.parse(raw);
  const streams = parsed.streams ?? [];

  const videoStream = streams.find((s) => s.codec_type === 'video');
  const audioStreams = streams.filter((s) => s.codec_type === 'audio');

  const durationSeconds = parseNonNegativeFloat(parsed.format?.duration);
  const bitrateBps = parsePositiveInt(parsed.format?.bit_rate);

  const frameRate =
    parseFrameRateRatio(videoStream?.avg_frame_rate) ??
    parseFrameRateRatio(videoStream?.r_frame_rate);

  const audioTracks: AudioTrackInfo[] = audioStreams.map((stream, audioIdx) =>
    AudioTrackInfoSchema.parse({
      index: audioIdx,
      streamIndex: stream.index ?? null,
      codec: stream.codec_name ?? null,
      sampleRateHz: parsePositiveInt(stream.sample_rate),
      channels: stream.channels ?? null,
      channelLayout: stream.channel_layout ?? null,
      language:
        stream.tags?.language ??
        stream.tags?.LANGUAGE ??
        stream.tags?.lang ??
        null,
      title: stream.tags?.title ?? stream.tags?.TITLE ?? null,
      bitrateBps: parsePositiveInt(stream.bit_rate),
      isDefault: stream.disposition?.default === 1 || audioIdx === 0,
    })
  );

  return {
    durationSeconds,
    width: videoStream?.width ?? null,
    height: videoStream?.height ?? null,
    frameRate,
    videoCodec: videoStream?.codec_name ?? null,
    bitrateBps,
    hasAudio: audioTracks.length > 0,
    audioTracks,
  };
}
