import { describe, expect, it, vi } from 'vitest';
import type { VideoMetadata } from '@subly/shared';
import { createCue, createTrack } from '@subly/subtitle-core';
import {
  BrowserVideoExporter,
  DesktopVideoExporter,
  VideoExportException,
  type VideoExportWorkerLike,
  buildFfmpegVideoExportArgs,
  estimateOutputSizeBytes,
  getExportCapabilities,
  prepareSubtitleForExport,
  validateVideoExportConfig,
} from '../index.js';
import type { VideoExportWorkerResponse } from '../workers/ffmpeg-video-export.worker.js';

const sampleVideo: VideoMetadata = {
  id: 'vid-1',
  name: 'demo.mp4',
  sizeBytes: 25_000_000,
  mimeType: 'video/mp4',
  extension: 'mp4',
  containerFormat: 'mp4',
  durationSeconds: 60,
  width: 1920,
  height: 1080,
  frameRate: 30,
  videoCodec: 'h264',
  bitrateBps: 3_000_000,
  hasAudio: true,
  audioTrackCount: 1,
  audioTracks: [],
  codecSupport: 'supported',
  codecWarning: null,
  sourceType: 'browser-file',
  previewUrl: 'blob:subly/demo',
  filePath: null,
};

const unicodeTrack = createTrack({
  id: 't1',
  name: 'Multilingual',
  language: 'si',
  cues: createCue([], {
    id: 'c1',
    startMs: 1000,
    endMs: 4000,
    text: 'ආයුබෝවන් · வணக்கம் · こんにちは',
  }),
});

describe('video export config, capabilities, and FFmpeg args', () => {
  it('enforces platform-specific capabilities (no 4K/H.265/MKV on browser)', () => {
    const browserCaps = getExportCapabilities('browser');
    expect(browserCaps.resolutions).not.toContain('4k');
    expect(browserCaps.containers).not.toContain('mkv');

    const desktopCaps = getExportCapabilities('desktop');
    expect(desktopCaps.resolutions).toContain('4k');
    expect(desktopCaps.containers).toContain('mkv');
    expect(desktopCaps.codecsByContainer.mp4).toContain('h265');

    const invalidBrowser = validateVideoExportConfig(
      {
        outputFileName: 'out.mp4',
        outputDir: null,
        container: 'mp4',
        resolution: '4k',
        frameRate: 60,
        videoCodec: 'h265',
        audioCodec: 'preserve',
        audioBitrateKbps: 192,
        embedMode: 'hard',
        trackId: 't1',
        useHardwareAcceleration: false,
      },
      sampleVideo,
      'browser'
    );
    expect(invalidBrowser.valid).toBe(false);
    expect(invalidBrowser.errors.length).toBeGreaterThanOrEqual(2);
  });

  it('prepares ASS hard-subtitles with Unicode and soft-subtitles per container', () => {
    const hardAsset = prepareSubtitleForExport(
      unicodeTrack,
      {
        outputFileName: 'out.mp4',
        outputDir: null,
        container: 'mp4',
        resolution: '720p',
        frameRate: 30,
        videoCodec: 'h264',
        audioCodec: 'aac',
        audioBitrateKbps: 192,
        embedMode: 'hard',
        trackId: 't1',
        useHardwareAcceleration: false,
      },
      sampleVideo
    );
    expect(hardAsset?.fileName).toBe('subtitles.ass');
    expect(hardAsset?.content).toContain('ආයුබෝවන්');
    expect(hardAsset?.content).toContain('PlayResY: 720');

    const softMp4 = prepareSubtitleForExport(
      unicodeTrack,
      {
        outputFileName: 'out.mp4',
        outputDir: null,
        container: 'mp4',
        resolution: 'original',
        frameRate: 'original',
        videoCodec: 'h264',
        audioCodec: 'preserve',
        audioBitrateKbps: 192,
        embedMode: 'soft',
        trackId: 't1',
        useHardwareAcceleration: false,
      },
      sampleVideo
    );
    expect(softMp4?.softCodec).toBe('mov_text');
  });

  it('builds deterministic FFmpeg args for hard-subtitles and soft-subtitles', () => {
    const hardArgs = buildFfmpegVideoExportArgs({
      videoInputPath: '/in/demo.mp4',
      subtitleInputPath: '/tmp/subtitles.ass',
      softSubtitleCodec: null,
      outputPath: '/out/final.mp4',
      config: {
        outputFileName: 'final.mp4',
        outputDir: null,
        container: 'mp4',
        resolution: '720p',
        frameRate: 24,
        videoCodec: 'h264',
        audioCodec: 'aac',
        audioBitrateKbps: 192,
        embedMode: 'hard',
        trackId: 't1',
        useHardwareAcceleration: false,
      },
    });
    expect(hardArgs).toContain('-vf');
    expect(hardArgs.join(' ')).toContain('scale=-2:720');
    expect(hardArgs.join(' ')).toContain("ass='/tmp/subtitles.ass'");
    expect(hardArgs).toContain('24');

    const softArgs = buildFfmpegVideoExportArgs({
      videoInputPath: '/in/demo.mp4',
      subtitleInputPath: '/tmp/subtitles.ass',
      softSubtitleCodec: 'ass',
      outputPath: '/out/final.mkv',
      config: {
        outputFileName: 'final.mkv',
        outputDir: null,
        container: 'mkv',
        resolution: 'original',
        frameRate: 'original',
        videoCodec: 'h264',
        audioCodec: 'preserve',
        audioBitrateKbps: 192,
        embedMode: 'soft',
        trackId: 't1',
        useHardwareAcceleration: false,
      },
    });
    expect(softArgs).toContain('-c:s');
    expect(softArgs).toContain('ass');
    expect(softArgs).toContain('-c:v');
    expect(softArgs).toContain('copy');
  });

  it('estimates output size cleanly', () => {
    const est = estimateOutputSizeBytes(
      {
        outputFileName: 'out.mp4',
        outputDir: null,
        container: 'mp4',
        resolution: '1080p',
        frameRate: 30,
        videoCodec: 'h264',
        audioCodec: 'aac',
        audioBitrateKbps: 192,
        embedMode: 'hard',
        trackId: 't1',
        useHardwareAcceleration: false,
      },
      sampleVideo
    );
    expect(est).toBeGreaterThan(1_000_000);
  });
});

describe('BrowserVideoExporter & DesktopVideoExporter', () => {
  it('renders video in browser worker, reports progress, and revokes Object URL on dispose', async () => {
    const createObjectURL = vi.fn(() => 'blob:subly/exported-video');
    const revokeObjectURL = vi.fn();
    const terminate = vi.fn();

    const worker: VideoExportWorkerLike = {
      onmessage: null,
      onerror: null,
      terminate,
      postMessage: vi.fn((msg) => {
        if (msg.type === 'render') {
          queueMicrotask(() => {
            worker.onmessage?.({
              data: {
                type: 'progress',
                stage: 'rendering',
                progress: 65,
                message: 'Rendering...',
              } satisfies VideoExportWorkerResponse,
            } as MessageEvent<VideoExportWorkerResponse>);

            const buf = new Uint8Array([0, 0, 0, 24]).buffer;
            worker.onmessage?.({
              data: {
                type: 'complete',
                buffer: buf,
                mimeType: 'video/mp4',
                sizeBytes: 4,
              } satisfies VideoExportWorkerResponse,
            } as MessageEvent<VideoExportWorkerResponse>);
          });
        }
      }),
    };

    const exporter = new BrowserVideoExporter({
      createWorker: () => worker,
      createObjectURL,
      revokeObjectURL,
      generateId: () => 'exp-1',
    });

    const handle = await exporter.exportVideo(
      {
        kind: 'browser-file',
        file: new File(['vid'], 'demo.mp4', { type: 'video/mp4' }),
        video: sampleVideo,
        track: unicodeTrack,
      },
      {
        config: {
          outputFileName: 'demo-subtitled.mp4',
          outputDir: null,
          container: 'mp4',
          resolution: '720p',
          frameRate: 30,
          videoCodec: 'h264',
          audioCodec: 'preserve',
          audioBitrateKbps: 192,
          embedMode: 'hard',
          trackId: 't1',
          useHardwareAcceleration: false,
        },
      }
    );

    expect(handle.result.objectUrl).toBe('blob:subly/exported-video');
    await handle.dispose();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:subly/exported-video');
  });

  it('cancels browser export via AbortSignal and terminates worker', async () => {
    const terminate = vi.fn();
    const worker: VideoExportWorkerLike = {
      onmessage: null,
      onerror: null,
      terminate,
      postMessage: vi.fn(),
    };
    const controller = new AbortController();
    const exporter = new BrowserVideoExporter({ createWorker: () => worker });

    const promise = exporter.exportVideo(
      {
        kind: 'browser-file',
        file: new File(['vid'], 'demo.mp4', { type: 'video/mp4' }),
        video: sampleVideo,
        track: unicodeTrack,
      },
      {
        config: {
          outputFileName: 'out.mp4',
          outputDir: null,
          container: 'mp4',
          resolution: 'original',
          frameRate: 'original',
          videoCodec: 'h264',
          audioCodec: 'preserve',
          audioBitrateKbps: 192,
          embedMode: 'hard',
          trackId: 't1',
          useHardwareAcceleration: false,
        },
        signal: controller.signal,
      }
    );

    controller.abort();
    await expect(promise).rejects.toBeInstanceOf(VideoExportException);
    await expect(promise).rejects.toMatchObject({
      exportError: { code: 'CANCELLED' },
    });
    expect(terminate).toHaveBeenCalledTimes(1);
  });

  it('renders via DesktopVideoExporter with hardware encoder detection and disk-space checks', async () => {
    const renderVideoWithSubtitles = vi.fn(async () => ({
      outputPath: 'C:/Exports/demo.mkv',
      sizeBytes: 18_000_000,
      encoderUsed: 'h264_nvenc',
      durationSeconds: 60,
    }));

    const exporter = new DesktopVideoExporter({
      bridge: {
        detectVideoEncoders: async () => ({
          ffmpegAvailable: true,
          availableHardwareEncoders: ['h264_nvenc'],
        }),
        checkDiskSpace: async () => ({ availableBytes: 10_000_000_000 }),
        renderVideoWithSubtitles,
        cancelVideoExport: async () => undefined,
      },
    });

    const handle = await exporter.exportVideo(
      {
        kind: 'desktop-path',
        path: 'C:/Videos/demo.mp4',
        video: { ...sampleVideo, sourceType: 'desktop-path', filePath: 'C:/Videos/demo.mp4' },
        track: unicodeTrack,
      },
      {
        config: {
          outputFileName: 'demo.mkv',
          outputDir: 'C:/Exports',
          container: 'mkv',
          resolution: '1080p',
          frameRate: 60,
          videoCodec: 'h264',
          audioCodec: 'aac',
          audioBitrateKbps: 256,
          embedMode: 'hard',
          trackId: 't1',
          useHardwareAcceleration: true,
        },
      }
    );

    expect(renderVideoWithSubtitles).toHaveBeenCalledWith(
      expect.objectContaining({ preferredEncoder: 'h264_nvenc' })
    );
    expect(handle.result.encoderUsed).toBe('h264_nvenc');
  });
});
