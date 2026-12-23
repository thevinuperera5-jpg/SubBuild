import { describe, expect, it } from 'vitest';
import type { VideoMetadata } from '@subly/shared';
import {
  clampSeekTime,
  clampVolume,
  isValidPlaybackSpeed,
  mapMediaErrorToPlaybackError,
  resolvePlaybackSource,
  stepFrameTime,
} from '../core/playback-source.js';

const baseVideo: VideoMetadata = {
  id: 'vid-1',
  name: 'sample.mp4',
  sizeBytes: 1_000_000,
  mimeType: 'video/mp4',
  extension: 'mp4',
  containerFormat: 'mp4',
  durationSeconds: 120,
  width: 1920,
  height: 1080,
  frameRate: 30,
  videoCodec: 'h264',
  bitrateBps: 2_000_000,
  hasAudio: true,
  audioTrackCount: 1,
  audioTracks: [],
  codecSupport: 'supported',
  codecWarning: null,
  sourceType: 'browser-file',
  previewUrl: 'blob:http://localhost/video-1',
  filePath: null,
};

describe('playback-source helpers', () => {
  it('returns none when video is null', () => {
    expect(resolvePlaybackSource(null)).toEqual({ kind: 'none' });
  });

  it('resolves browser previewUrl without copying bytes', () => {
    expect(resolvePlaybackSource(baseVideo)).toEqual({
      kind: 'ready',
      src: 'blob:http://localhost/video-1',
      sourceType: 'browser-file',
    });
  });

  it('resolves desktop filePath via convertDesktopFileSrc', () => {
    const desktopVideo: VideoMetadata = {
      ...baseVideo,
      sourceType: 'desktop-path',
      previewUrl: null,
      filePath: 'C:/Videos/sample.mkv',
    };

    expect(
      resolvePlaybackSource(desktopVideo, {
        convertDesktopFileSrc: (path) => `asset://localhost/${encodeURIComponent(path)}`,
      })
    ).toEqual({
      kind: 'ready',
      src: 'asset://localhost/C%3A%2FVideos%2Fsample.mkv',
      sourceType: 'desktop-path',
    });
  });

  it('returns unavailable when codec is unsupported or desktop resolver is missing', () => {
    const unsupported: VideoMetadata = {
      ...baseVideo,
      codecSupport: 'unsupported_codec',
      codecWarning: 'HEVC not supported.',
      previewUrl: null,
    };
    expect(resolvePlaybackSource(unsupported)).toEqual({
      kind: 'unavailable',
      reason: 'HEVC not supported.',
    });

    const desktopMissingResolver: VideoMetadata = {
      ...baseVideo,
      sourceType: 'desktop-path',
      previewUrl: null,
      filePath: '/tmp/a.mp4',
    };
    expect(resolvePlaybackSource(desktopMissingResolver).kind).toBe(
      'unavailable'
    );
  });

  it('clamps seek time, volume, and steps frames accurately', () => {
    expect(clampSeekTime(-5, 100)).toBe(0);
    expect(clampSeekTime(150, 100)).toBe(100);
    expect(clampSeekTime(42, 100)).toBe(42);

    expect(clampVolume(-0.2)).toBe(0);
    expect(clampVolume(1.5)).toBe(1);
    expect(clampVolume(0.65)).toBe(0.65);

    const next = stepFrameTime(10, 1, 100, 25);
    expect(next).toBeCloseTo(10.04, 5);
    const prev = stepFrameTime(0.01, -1, 100, 25);
    expect(prev).toBe(0);
  });

  it('validates playback speeds and maps media errors', () => {
    expect(isValidPlaybackSpeed(0.25)).toBe(true);
    expect(isValidPlaybackSpeed(2)).toBe(true);
    expect(isValidPlaybackSpeed(3)).toBe(false);

    expect(mapMediaErrorToPlaybackError(3).code).toBe('MEDIA_DECODE');
    expect(mapMediaErrorToPlaybackError(4).code).toBe('MEDIA_SRC_NOT_SUPPORTED');
    expect(mapMediaErrorToPlaybackError(undefined).code).toBe('PLAYBACK_FAILED');
  });
});
