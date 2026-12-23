import { describe, expect, it, vi } from 'vitest';
import type { VideoMetadata } from '@subly/shared';
import {
  AudioExtractionException,
  buildFfmpegAudioArgs,
} from '../audio/audio-extractor.js';
import {
  BrowserAudioExtractor,
  type ExtractionWorkerLike,
} from '../browser/browser-audio-extractor.js';
import { DesktopAudioExtractor } from '../desktop/desktop-audio-extractor.js';
import type { WorkerResponseMessage } from '../workers/ffmpeg-audio.worker.js';

const baseVideo: VideoMetadata = {
  id: 'vid-1',
  name: 'interview.mkv',
  sizeBytes: 2_000_000_000,
  mimeType: 'video/x-matroska',
  extension: 'mkv',
  containerFormat: 'mkv',
  durationSeconds: 180,
  width: 1920,
  height: 1080,
  frameRate: 24,
  videoCodec: 'h264',
  bitrateBps: 4_000_000,
  hasAudio: true,
  audioTrackCount: 2,
  audioTracks: [
    {
      index: 0,
      streamIndex: 1,
      codec: 'aac',
      sampleRateHz: 48000,
      channels: 2,
      channelLayout: 'stereo',
      language: 'eng',
      title: 'English',
      bitrateBps: 192000,
      isDefault: true,
    },
    {
      index: 1,
      streamIndex: 2,
      codec: 'opus',
      sampleRateHz: 48000,
      channels: 2,
      channelLayout: 'stereo',
      language: 'spa',
      title: 'Spanish',
      bitrateBps: 128000,
      isDefault: false,
    },
  ],
  codecSupport: 'supported',
  codecWarning: null,
  sourceType: 'browser-file',
  previewUrl: 'blob:subly/video',
  filePath: null,
};

describe('buildFfmpegAudioArgs', () => {
  it('builds deterministic args for WAV, MP3, M4A, and FLAC with track mapping', () => {
    expect(
      buildFfmpegAudioArgs('/in.mkv', '/out.wav', {
        format: 'wav',
        sampleRateHz: 16000,
        channels: 'mono',
        trackIndex: 1,
      })
    ).toEqual([
      '-y',
      '-i',
      '/in.mkv',
      '-vn',
      '-map',
      '0:a:1',
      '-ar',
      '16000',
      '-ac',
      '1',
      '-c:a',
      'pcm_s16le',
      '/out.wav',
    ]);

    expect(
      buildFfmpegAudioArgs('/in.mp4', '/out.mp3', {
        format: 'mp3',
        sampleRateHz: 44100,
        channels: 'stereo',
        trackIndex: 0,
        bitrateKbps: 256,
      })
    ).toContain('libmp3lame');

    expect(
      buildFfmpegAudioArgs('/in.mp4', '/out.m4a', {
        format: 'm4a',
        sampleRateHz: 48000,
        channels: 'mono',
        trackIndex: 0,
      })
    ).toContain('aac');

    expect(
      buildFfmpegAudioArgs('/in.mp4', '/out.flac', {
        format: 'flac',
        sampleRateHz: 48000,
        channels: 'stereo',
        trackIndex: 0,
      })
    ).toContain('flac');
  });
});

describe('BrowserAudioExtractor', () => {
  it('extracts audio in a Web Worker, reports progress, and revokes Object URL on dispose', async () => {
    const createObjectURL = vi.fn(() => 'blob:subly/extracted-audio');
    const revokeObjectURL = vi.fn();
    const terminate = vi.fn();

    const worker: ExtractionWorkerLike = {
      onmessage: null,
      onerror: null,
      terminate,
      postMessage: vi.fn((msg) => {
        if (msg.type === 'extract') {
          queueMicrotask(() => {
            worker.onmessage?.({
              data: {
                type: 'progress',
                stage: 'extracting',
                progress: 50,
                message: 'Extracting...',
              } satisfies WorkerResponseMessage,
            } as MessageEvent<WorkerResponseMessage>);

            const buf = new Uint8Array([82, 73, 70, 70]).buffer;
            worker.onmessage?.({
              data: {
                type: 'complete',
                buffer: buf,
                mimeType: 'audio/wav',
                sizeBytes: 4,
              } satisfies WorkerResponseMessage,
            } as MessageEvent<WorkerResponseMessage>);
          });
        }
      }),
    };

    const extractor = new BrowserAudioExtractor({
      createWorker: () => worker,
      createObjectURL,
      revokeObjectURL,
      generateId: () => 'audio-1',
    });

    const progressEvents: number[] = [];
    const file = new File(['stub'], 'interview.mkv', {
      type: 'video/x-matroska',
    });

    const handle = await extractor.extractAudio(
      { kind: 'browser-file', file, video: baseVideo },
      {
        extraction: {
          format: 'wav',
          sampleRateHz: 16000,
          channels: 'mono',
          trackIndex: 1,
        },
        onProgress: (p) => progressEvents.push(p.progress),
      }
    );

    expect(progressEvents).toEqual([50]);
    expect(handle.result).toMatchObject({
      id: 'audio-1',
      format: 'wav',
      mimeType: 'audio/wav',
      sampleRateHz: 16000,
      channels: 1,
      trackIndex: 1,
      language: 'spa',
      objectUrl: 'blob:subly/extracted-audio',
    });
    expect(terminate).toHaveBeenCalledTimes(1);

    await handle.dispose();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:subly/extracted-audio');
  });

  it('rejects videos without audio before spawning worker', async () => {
    const createWorker = vi.fn();
    const extractor = new BrowserAudioExtractor({ createWorker });

    await expect(
      extractor.extractAudio(
        {
          kind: 'browser-file',
          file: new File(['x'], 'silent.mp4', { type: 'video/mp4' }),
          video: { ...baseVideo, hasAudio: false, audioTracks: [], audioTrackCount: 0 },
        },
        { extraction: { format: 'wav' } }
      )
    ).rejects.toMatchObject({
      extractionError: { code: 'NO_AUDIO_TRACK' },
    });
    expect(createWorker).not.toHaveBeenCalled();
  });

  it('cancels extraction via AbortSignal and terminates worker', async () => {
    const terminate = vi.fn();
    const postMessage = vi.fn();
    const worker: ExtractionWorkerLike = {
      onmessage: null,
      onerror: null,
      terminate,
      postMessage,
    };

    const controller = new AbortController();
    const extractor = new BrowserAudioExtractor({
      createWorker: () => worker,
    });

    const promise = extractor.extractAudio(
      {
        kind: 'browser-file',
        file: new File(['x'], 'long.mp4', { type: 'video/mp4' }),
        video: baseVideo,
      },
      {
        extraction: { format: 'mp3', sampleRateHz: 44100, channels: 'stereo' },
        signal: controller.signal,
      }
    );

    controller.abort();

    await expect(promise).rejects.toBeInstanceOf(AudioExtractionException);
    await expect(promise).rejects.toMatchObject({
      extractionError: { code: 'CANCELLED' },
    });
    expect(postMessage).toHaveBeenCalledWith({ type: 'cancel' });
    expect(terminate).toHaveBeenCalledTimes(1);
  });

  it('surfaces unsupported codec errors from worker', async () => {
    const worker: ExtractionWorkerLike = {
      onmessage: null,
      onerror: null,
      terminate: vi.fn(),
      postMessage: vi.fn(() => {
        queueMicrotask(() => {
          worker.onmessage?.({
            data: {
              type: 'error',
              code: 'UNSUPPORTED_CODEC',
              message: 'Unsupported audio codec.',
            } satisfies WorkerResponseMessage,
          } as MessageEvent<WorkerResponseMessage>);
        });
      }),
    };

    const extractor = new BrowserAudioExtractor({ createWorker: () => worker });
    await expect(
      extractor.extractAudio(
        {
          kind: 'browser-file',
          file: new File(['x'], 'bad.avi', { type: 'video/x-msvideo' }),
          video: baseVideo,
        },
        { extraction: { format: 'wav' } }
      )
    ).rejects.toMatchObject({
      extractionError: { code: 'UNSUPPORTED_CODEC' },
    });
  });
});

describe('DesktopAudioExtractor', () => {
  it('extracts audio via native Tauri bridge and cleans up temp file on dispose', async () => {
    const extractAudioFromVideo = vi.fn(async () => ({
      filePath: 'C:/Temp/subly-audio/job1-interview.track0.flac',
      sizeBytes: 4_500_000,
      durationSeconds: 180,
    }));
    const cleanupTempAudio = vi.fn(async () => undefined);
    const cancelAudioExtraction = vi.fn(async () => undefined);

    const extractor = new DesktopAudioExtractor({
      bridge: {
        extractAudioFromVideo,
        cleanupTempAudio,
        cancelAudioExtraction,
      },
      generateId: () => 'job1',
    });

    const desktopVideo: VideoMetadata = {
      ...baseVideo,
      sourceType: 'desktop-path',
      previewUrl: null,
      filePath: 'C:/Videos/interview.mkv',
    };

    const handle = await extractor.extractAudio(
      { kind: 'desktop-path', path: 'C:/Videos/interview.mkv', video: desktopVideo },
      {
        extraction: {
          format: 'flac',
          sampleRateHz: 48000,
          channels: 'stereo',
          trackIndex: 0,
        },
      }
    );

    expect(handle.result).toMatchObject({
      format: 'flac',
      mimeType: 'audio/flac',
      sizeBytes: 4_500_000,
      sourceType: 'desktop-path',
      filePath: 'C:/Temp/subly-audio/job1-interview.track0.flac',
      objectUrl: null,
    });

    await handle.dispose();
    expect(cleanupTempAudio).toHaveBeenCalledWith(
      'C:/Temp/subly-audio/job1-interview.track0.flac'
    );
  });

  it('maps insufficient disk space errors cleanly', async () => {
    const extractor = new DesktopAudioExtractor({
      bridge: {
        extractAudioFromVideo: async () => {
          throw new Error('ENOSPC: No space left on device');
        },
        cancelAudioExtraction: async () => undefined,
        cleanupTempAudio: async () => undefined,
      },
    });

    await expect(
      extractor.extractAudio(
        { kind: 'desktop-path', path: 'C:/Videos/big.mp4', video: baseVideo },
        { extraction: { format: 'wav' } }
      )
    ).rejects.toMatchObject({
      extractionError: { code: 'INSUFFICIENT_DISK_SPACE' },
    });
  });
});
