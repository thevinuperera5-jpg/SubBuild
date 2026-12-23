import {
  type AudioExtractionError,
  type AudioExtractionOptions,
  AudioExtractionOptionsSchema,
  type AudioExtractionProgress,
  type AudioOutputFormat,
  type ExtractedAudioResult,
  ExtractedAudioResultSchema,
  type VideoMetadata,
  createAudioExtractionError,
} from '@subly/shared';

export type AudioExtractionInput =
  | {
      kind: 'browser-file';
      file: File;
      video: VideoMetadata;
    }
  | {
      kind: 'desktop-path';
      path: string;
      video: VideoMetadata;
    };

export interface ExtractedAudioHandle {
  result: ExtractedAudioResult;
  dispose: () => Promise<void> | void;
}

export interface AudioExtractionRunOptions {
  extraction: Partial<AudioExtractionOptions>;
  signal?: AbortSignal;
  onProgress?: (progress: AudioExtractionProgress) => void;
}

export interface AudioExtractorAdapter {
  readonly platform: 'browser' | 'desktop';
  extractAudio(
    input: AudioExtractionInput,
    options: AudioExtractionRunOptions
  ): Promise<ExtractedAudioHandle>;
}

export class AudioExtractionException extends Error {
  readonly extractionError: AudioExtractionError;

  constructor(extractionError: AudioExtractionError) {
    super(extractionError.message);
    this.name = 'AudioExtractionException';
    this.extractionError = extractionError;
  }
}

export function throwIfExtractionAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new AudioExtractionException(
      createAudioExtractionError('CANCELLED', 'Audio extraction was cancelled.')
    );
  }
}

export function getAudioOutputMimeType(format: AudioOutputFormat): string {
  switch (format) {
    case 'wav':
      return 'audio/wav';
    case 'mp3':
      return 'audio/mpeg';
    case 'm4a':
      return 'audio/mp4';
    case 'flac':
      return 'audio/flac';
  }
}

export function buildExtractedAudioFileName(
  videoName: string,
  format: AudioOutputFormat,
  trackIndex: number
): string {
  const trimmed = videoName.trim() || 'audio';
  const lastDot = trimmed.lastIndexOf('.');
  const baseName = lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed;
  return `${baseName}.track${trackIndex}.${format}`;
}

export function validateExtractionPreconditions(
  video: VideoMetadata,
  rawOptions: Partial<AudioExtractionOptions>
): AudioExtractionOptions {
  const options = AudioExtractionOptionsSchema.parse(rawOptions);

  if (video.hasAudio === false) {
    throw new AudioExtractionException(
      createAudioExtractionError(
        'NO_AUDIO_TRACK',
        'This video does not contain an audio track to extract.'
      )
    );
  }

  if (
    video.audioTracks.length > 0 &&
    options.trackIndex >= video.audioTracks.length
  ) {
    throw new AudioExtractionException(
      createAudioExtractionError(
        'INVALID_TRACK_INDEX',
        `Audio track #${options.trackIndex + 1} does not exist. Available tracks: ${video.audioTracks.length}.`
      )
    );
  }

  return options;
}

/**
 * Builds deterministic FFmpeg arguments shared by browser FFmpeg.wasm and desktop native FFmpeg.
 */
export function buildFfmpegAudioArgs(
  inputPath: string,
  outputPath: string,
  options: AudioExtractionOptions
): string[] {
  const channelCount = options.channels === 'mono' ? '1' : '2';
  const args = [
    '-y',
    '-i',
    inputPath,
    '-vn',
    '-map',
    `0:a:${options.trackIndex}`,
    '-ar',
    String(options.sampleRateHz),
    '-ac',
    channelCount,
  ];

  switch (options.format) {
    case 'wav':
      args.push('-c:a', 'pcm_s16le');
      break;
    case 'mp3':
      args.push(
        '-c:a',
        'libmp3lame',
        '-b:a',
        `${options.bitrateKbps ?? 192}k`
      );
      break;
    case 'm4a':
      args.push('-c:a', 'aac', '-b:a', `${options.bitrateKbps ?? 192}k`);
      break;
    case 'flac':
      args.push('-c:a', 'flac');
      break;
  }

  args.push(outputPath);
  return args;
}

export function assertValidExtractedAudioResult(
  result: ExtractedAudioResult
): ExtractedAudioResult {
  return ExtractedAudioResultSchema.parse(result);
}
