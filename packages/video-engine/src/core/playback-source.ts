import {
  PLAYBACK_SPEEDS,
  type PlaybackSpeed,
  type VideoMetadata,
  type VideoPlaybackError,
  type VideoSourceType,
} from '@subly/shared';

export type PlaybackSourceResolution =
  | {
      kind: 'ready';
      src: string;
      sourceType: VideoSourceType;
    }
  | {
      kind: 'unavailable';
      reason: string;
    }
  | {
      kind: 'none';
    };

export interface ResolvePlaybackSourceOptions {
  convertDesktopFileSrc?: (filePath: string) => string;
}

const DEFAULT_FRAME_RATE = 30;

/**
 * Resolves a local VideoMetadata handle into a playable URL without loading video bytes into memory.
 */
export function resolvePlaybackSource(
  video: VideoMetadata | null,
  options: ResolvePlaybackSourceOptions = {}
): PlaybackSourceResolution {
  if (!video) {
    return { kind: 'none' };
  }

  if (video.codecSupport === 'unsupported_codec') {
    return {
      kind: 'unavailable',
      reason:
        video.codecWarning ??
        'This video codec or container is not supported for native playback in this environment.',
    };
  }

  if (video.sourceType === 'browser-file') {
    if (!video.previewUrl) {
      return {
        kind: 'unavailable',
        reason:
          video.codecWarning ??
          'No local browser preview URL is available for this video.',
      };
    }
    return {
      kind: 'ready',
      src: video.previewUrl,
      sourceType: 'browser-file',
    };
  }

  if (!video.filePath) {
    return {
      kind: 'unavailable',
      reason: 'Desktop video file path is missing.',
    };
  }

  if (!options.convertDesktopFileSrc) {
    return {
      kind: 'unavailable',
      reason:
        'Desktop asset resolver is unavailable; cannot stream local file path.',
    };
  }

  return {
    kind: 'ready',
    src: options.convertDesktopFileSrc(video.filePath),
    sourceType: 'desktop-path',
  };
}

export function clampSeekTime(timeSeconds: number, durationSeconds: number): number {
  if (!Number.isFinite(timeSeconds) || timeSeconds < 0) {
    return 0;
  }
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return timeSeconds;
  }
  return Math.min(timeSeconds, durationSeconds);
}

export function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) {
    return 1;
  }
  return Math.min(1, Math.max(0, volume));
}

export function stepFrameTime(
  currentTimeSeconds: number,
  direction: -1 | 1,
  durationSeconds: number,
  fps: number = DEFAULT_FRAME_RATE
): number {
  const safeFps = Number.isFinite(fps) && fps > 0 ? fps : DEFAULT_FRAME_RATE;
  const frameDuration = 1 / safeFps;
  return clampSeekTime(
    currentTimeSeconds + direction * frameDuration,
    durationSeconds
  );
}

export function isValidPlaybackSpeed(speed: number): speed is PlaybackSpeed {
  return (PLAYBACK_SPEEDS as readonly number[]).includes(speed);
}

export function mapMediaErrorToPlaybackError(
  errorCode: number | undefined
): VideoPlaybackError {
  switch (errorCode) {
    case 1:
      return {
        code: 'MEDIA_ABORTED',
        message: 'Video playback was aborted.',
      };
    case 2:
      return {
        code: 'MEDIA_NETWORK',
        message: 'A local stream error interrupted video loading.',
      };
    case 3:
      return {
        code: 'MEDIA_DECODE',
        message:
          'Unable to decode this video stream. The file may be corrupted or use an unsupported codec.',
      };
    case 4:
      return {
        code: 'MEDIA_SRC_NOT_SUPPORTED',
        message:
          'This video format or codec is not supported by the current runtime.',
      };
    default:
      return {
        code: 'PLAYBACK_FAILED',
        message: 'An unexpected error occurred during video playback.',
      };
  }
}
