import { z } from 'zod';
import type { VideoMetadata } from '@subly/shared';
import { type SubtitleTrack, serializeSrt } from '@subly/subtitle-core';
import { serializeAss } from '../subtitle-export/ass-exporter.js';
import { serializeVtt } from '../subtitle-export/vtt-exporter.js';

export const VideoExportContainerSchema = z.enum(['mp4', 'mkv', 'webm']);
export type VideoExportContainer = z.infer<typeof VideoExportContainerSchema>;

export const VideoExportResolutionSchema = z.enum([
  'original',
  '480p',
  '720p',
  '1080p',
  '1440p',
  '4k',
]);
export type VideoExportResolution = z.infer<typeof VideoExportResolutionSchema>;

export const VideoExportFrameRateSchema = z.union([
  z.literal('original'),
  z.literal(24),
  z.literal(25),
  z.literal(30),
  z.literal(50),
  z.literal(60),
]);
export type VideoExportFrameRate = z.infer<typeof VideoExportFrameRateSchema>;

export const VideoExportCodecSchema = z.enum(['h264', 'h265', 'vp9']);
export type VideoExportCodec = z.infer<typeof VideoExportCodecSchema>;

export const AudioExportCodecSchema = z.enum([
  'preserve',
  'aac',
  'opus',
  'mp3',
]);
export type AudioExportCodec = z.infer<typeof AudioExportCodecSchema>;

export const SubtitleEmbedModeSchema = z.enum(['hard', 'soft', 'none']);
export type SubtitleEmbedMode = z.infer<typeof SubtitleEmbedModeSchema>;

export const VideoExportConfigSchema = z.object({
  outputFileName: z.string().min(1),
  outputDir: z.string().nullable().default(null),
  container: VideoExportContainerSchema.default('mp4'),
  resolution: VideoExportResolutionSchema.default('original'),
  frameRate: VideoExportFrameRateSchema.default('original'),
  videoCodec: VideoExportCodecSchema.default('h264'),
  audioCodec: AudioExportCodecSchema.default('preserve'),
  audioBitrateKbps: z.number().int().min(64).max(512).default(192),
  embedMode: SubtitleEmbedModeSchema.default('hard'),
  trackId: z.string().nullable().default(null),
  useHardwareAcceleration: z.boolean().default(true),
});

export type VideoExportConfig = z.infer<typeof VideoExportConfigSchema>;

export interface ExportPlatformCapabilities {
  platform: 'browser' | 'desktop';
  containers: readonly VideoExportContainer[];
  codecsByContainer: Record<VideoExportContainer, readonly VideoExportCodec[]>;
  resolutions: readonly VideoExportResolution[];
  frameRates: readonly VideoExportFrameRate[];
  supportsHardwareAcceleration: boolean;
  maxRecommendedBrowserSizeBytes: number | null;
}

export function getExportCapabilities(
  platform: 'browser' | 'desktop'
): ExportPlatformCapabilities {
  if (platform === 'browser') {
    return {
      platform: 'browser',
      containers: ['mp4', 'webm'],
      codecsByContainer: {
        mp4: ['h264'],
        mkv: [],
        webm: ['vp9'],
      },
      resolutions: ['original', '480p', '720p', '1080p'],
      frameRates: ['original', 24, 25, 30, 50, 60],
      supportsHardwareAcceleration: false,
      maxRecommendedBrowserSizeBytes: 512 * 1024 * 1024, // 512 MB safe WASM threshold
    };
  }

  return {
    platform: 'desktop',
    containers: ['mp4', 'mkv', 'webm'],
    codecsByContainer: {
      mp4: ['h264', 'h265'],
      mkv: ['h264', 'h265', 'vp9'],
      webm: ['vp9'],
    },
    resolutions: ['original', '480p', '720p', '1080p', '1440p', '4k'],
    frameRates: ['original', 24, 25, 30, 50, 60],
    supportsHardwareAcceleration: true,
    maxRecommendedBrowserSizeBytes: null,
  };
}

export interface ExportConfigValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateVideoExportConfig(
  rawConfig: VideoExportConfig,
  video: VideoMetadata | null,
  platform: 'browser' | 'desktop'
): ExportConfigValidation {
  const parsed = VideoExportConfigSchema.safeParse(rawConfig);
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map((i) => i.message),
      warnings: [],
    };
  }

  const config = parsed.data;
  const caps = getExportCapabilities(platform);
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!video) {
    errors.push('Import a video before exporting.');
  }

  if (!caps.containers.includes(config.container)) {
    errors.push(
      `Container "${config.container.toUpperCase()}" is not supported on ${platform}.`
    );
  }

  const allowedCodecs = caps.codecsByContainer[config.container] ?? [];
  if (!allowedCodecs.includes(config.videoCodec)) {
    errors.push(
      `Video codec "${config.videoCodec}" is not supported inside ${config.container.toUpperCase()} on ${platform}.`
    );
  }

  if (!caps.resolutions.includes(config.resolution)) {
    errors.push(
      `Resolution "${config.resolution}" is not supported on ${platform}.`
    );
  }

  if (config.container === 'webm' && config.audioCodec === 'aac') {
    errors.push('WebM container does not support AAC audio; use Opus or Preserve.');
  }

  if (config.embedMode === 'soft') {
    if (config.container === 'mp4') {
      warnings.push(
        'MP4 soft-subtitles use mov_text: custom fonts, outlines, shadows, and ASS positioning are not preserved. Use MKV soft-subtitles or Hard-subtitles for full styling.'
      );
    } else if (config.container === 'webm') {
      warnings.push(
        'WebM soft-subtitles use WebVTT: custom fonts, outlines, and ASS positioning are not preserved.'
      );
    }
  }

  if (
    platform === 'browser' &&
    video &&
    caps.maxRecommendedBrowserSizeBytes &&
    video.sizeBytes > caps.maxRecommendedBrowserSizeBytes
  ) {
    warnings.push(
      'Large video detected: browser FFmpeg.wasm encoding may hit memory limits. Consider using the Subly desktop app for native FFmpeg rendering.'
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function getResolutionTargetDimensions(
  resolution: VideoExportResolution,
  sourceWidth?: number | null,
  sourceHeight?: number | null
): { width: number; height: number } {
  switch (resolution) {
    case '480p':
      return { width: 854, height: 480 };
    case '720p':
      return { width: 1280, height: 720 };
    case '1080p':
      return { width: 1920, height: 1080 };
    case '1440p':
      return { width: 2560, height: 1440 };
    case '4k':
      return { width: 3840, height: 2160 };
    case 'original':
    default:
      return {
        width: sourceWidth ?? 1920,
        height: sourceHeight ?? 1080,
      };
  }
}

export function estimateOutputSizeBytes(
  config: VideoExportConfig,
  video: VideoMetadata | null
): number | null {
  if (!video || !video.durationSeconds || video.durationSeconds <= 0) {
    return null;
  }

  const videoKbpsMap: Record<VideoExportResolution, number> = {
    '480p': 1200,
    '720p': 2800,
    '1080p': 5500,
    '1440p': 10000,
    '4k': 20000,
    original: video.bitrateBps ? Math.round(video.bitrateBps / 1000) : 4500,
  };

  let videoKbps = videoKbpsMap[config.resolution];
  if (config.videoCodec === 'h265' || config.videoCodec === 'vp9') {
    videoKbps = Math.round(videoKbps * 0.72);
  }
  if (config.embedMode === 'soft') {
    // Soft-subtitle embedding copies video stream without re-encoding.
    videoKbps = video.bitrateBps ? Math.round(video.bitrateBps / 1000) : videoKbps;
  }

  const audioKbps =
    config.audioCodec === 'preserve' ? 192 : config.audioBitrateKbps;

  const totalBytes = ((videoKbps + audioKbps) * 1000 * video.durationSeconds) / 8;
  return Math.round(totalBytes);
}

export interface PreparedSubtitleAsset {
  fileName: string;
  content: string;
  softCodec: string | null;
}

export function prepareSubtitleForExport(
  track: SubtitleTrack,
  config: VideoExportConfig,
  video: VideoMetadata | null
): PreparedSubtitleAsset | null {
  if (config.embedMode === 'none' || track.cues.length === 0) {
    return null;
  }

  if (config.embedMode === 'hard') {
    const dims = getResolutionTargetDimensions(
      config.resolution,
      video?.width,
      video?.height
    );
    return {
      fileName: 'subtitles.ass',
      content: serializeAss(track, {
        playResX: dims.width,
        playResY: dims.height,
      }),
      softCodec: null,
    };
  }

  // Soft-subtitle embedding format depends on container
  if (config.container === 'mp4') {
    return {
      fileName: 'subtitles.srt',
      content: serializeSrt(track.cues),
      softCodec: 'mov_text',
    };
  }
  if (config.container === 'webm') {
    return {
      fileName: 'subtitles.vtt',
      content: serializeVtt(track),
      softCodec: 'webvtt',
    };
  }
  // MKV supports full ASS soft-subtitles
  return {
    fileName: 'subtitles.ass',
    content: serializeAss(track),
    softCodec: 'ass',
  };
}

function escapeFilterPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

/**
 * Shared deterministic FFmpeg argument builder for both FFmpeg.wasm and native FFmpeg.
 */
export function buildFfmpegVideoExportArgs(params: {
  videoInputPath: string;
  subtitleInputPath: string | null;
  softSubtitleCodec: string | null;
  outputPath: string;
  config: VideoExportConfig;
  videoEncoderOverride?: string;
}): string[] {
  const {
    videoInputPath,
    subtitleInputPath,
    softSubtitleCodec,
    outputPath,
    config,
    videoEncoderOverride,
  } = params;

  const args: string[] = ['-y', '-i', videoInputPath];

  if (config.embedMode === 'soft' && subtitleInputPath && softSubtitleCodec) {
    args.push('-i', subtitleInputPath);
    args.push('-map', '0:v:0', '-map', '0:a?', '-map', '1:0');
    args.push('-c:v', 'copy', '-c:a', 'copy', '-c:s', softSubtitleCodec);
    args.push(outputPath);
    return args;
  }

  // Hard-subtitles or transcode
  const filters: string[] = [];
  if (config.resolution !== 'original') {
    const dims = getResolutionTargetDimensions(config.resolution);
    filters.push(`scale=-2:${dims.height}`);
  }
  if (config.embedMode === 'hard' && subtitleInputPath) {
    filters.push(`ass='${escapeFilterPath(subtitleInputPath)}'`);
  }

  if (filters.length > 0) {
    args.push('-vf', filters.join(','));
  }

  if (config.frameRate !== 'original') {
    args.push('-r', String(config.frameRate));
  }

  if (videoEncoderOverride) {
    args.push('-c:v', videoEncoderOverride);
  } else {
    switch (config.videoCodec) {
      case 'h264':
        args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21');
        break;
      case 'h265':
        args.push('-c:v', 'libx265', '-preset', 'medium', '-crf', '24');
        break;
      case 'vp9':
        args.push('-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', '0');
        break;
    }
  }

  args.push('-pix_fmt', 'yuv420p');

  switch (config.audioCodec) {
    case 'preserve':
      args.push('-c:a', 'copy');
      break;
    case 'aac':
      args.push('-c:a', 'aac', '-b:a', `${config.audioBitrateKbps}k`);
      break;
    case 'opus':
      args.push('-c:a', 'libopus', '-b:a', `${config.audioBitrateKbps}k`);
      break;
    case 'mp3':
      args.push('-c:a', 'libmp3lame', '-b:a', `${config.audioBitrateKbps}k`);
      break;
  }

  if (config.container === 'mp4') {
    args.push('-movflags', '+faststart');
  }

  args.push(outputPath);
  return args;
}
