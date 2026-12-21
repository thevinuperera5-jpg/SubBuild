import { describe, expect, it, vi } from 'vitest';
import {
  BrowserVideoAdapter,
  type VideoProbeElement,
} from '../browser-video-adapter.js';
import { VideoImportException } from '../video-adapter.js';

class MockVideoElement implements VideoProbeElement {
  preload = '';
  private _src = '';
  duration = 0;
  videoWidth = 0;
  videoHeight = 0;
  error: { code: number; message?: string } | null = null;
  private listeners: Record<'loadedmetadata' | 'error', Set<() => void>> = {
    loadedmetadata: new Set(),
    error: new Set(),
  };

  constructor(
    private readonly onSrcAssigned: (el: MockVideoElement) => void,
    private readonly canPlayResult: '' | 'maybe' | 'probably' = 'probably'
  ) {}

  get src(): string {
    return this._src;
  }

  set src(value: string) {
    this._src = value;
    if (value) {
      this.onSrcAssigned(this);
    }
  }

  canPlayType(): '' | 'maybe' | 'probably' {
    return this.canPlayResult;
  }

  addEventListener(event: 'loadedmetadata' | 'error', handler: () => void): void {
    this.listeners[event].add(handler);
  }

  removeEventListener(
    event: 'loadedmetadata' | 'error',
    handler: () => void
  ): void {
    this.listeners[event].delete(handler);
  }

  removeAttribute(name: string): void {
    if (name === 'src') {
      this._src = '';
    }
  }

  load(): void {
    // no-op
  }

  emit(event: 'loadedmetadata' | 'error'): void {
    for (const handler of this.listeners[event]) {
      handler();
    }
  }
}

describe('BrowserVideoAdapter', () => {
  it('imports a valid video and revokes object URL on dispose', async () => {
    const createObjectURL = vi.fn(() => 'blob:subly/video-1');
    const revokeObjectURL = vi.fn();

    const adapter = new BrowserVideoAdapter({
      createObjectURL,
      revokeObjectURL,
      generateId: () => 'vid-1',
      createVideoElement: () =>
        new MockVideoElement((el) => {
          queueMicrotask(() => {
            el.duration = 90.5;
            el.videoWidth = 1920;
            el.videoHeight = 1080;
            el.emit('loadedmetadata');
          });
        }),
    });

    const file = new File(['stub'], 'clip.mp4', { type: 'video/mp4' });
    const handle = await adapter.importVideo({ kind: 'browser-file', file });

    expect(handle.metadata).toMatchObject({
      id: 'vid-1',
      name: 'clip.mp4',
      containerFormat: 'mp4',
      durationSeconds: 90.5,
      width: 1920,
      height: 1080,
      codecSupport: 'supported',
      previewUrl: 'blob:subly/video-1',
    });
    expect(revokeObjectURL).not.toHaveBeenCalled();

    handle.dispose();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:subly/video-1');
  });

  it('handles large videos without reading file bytes into memory', async () => {
    const createObjectURL = vi.fn(() => 'blob:subly/large-video');
    const revokeObjectURL = vi.fn();
    const arrayBufferSpy = vi.fn();

    const largeFileLike = {
      name: '4k-feature.mp4',
      size: 6 * 1024 * 1024 * 1024, // 6 GB
      type: 'video/mp4',
      arrayBuffer: arrayBufferSpy,
    } as unknown as File;

    const adapter = new BrowserVideoAdapter({
      createObjectURL,
      revokeObjectURL,
      createVideoElement: () =>
        new MockVideoElement((el) => {
          queueMicrotask(() => {
            el.duration = 5400;
            el.videoWidth = 3840;
            el.videoHeight = 2160;
            el.emit('loadedmetadata');
          });
        }),
    });

    const handle = await adapter.importVideo({
      kind: 'browser-file',
      file: largeFileLike,
    });

    expect(arrayBufferSpy).not.toHaveBeenCalled();
    expect(handle.metadata.sizeBytes).toBe(6 * 1024 * 1024 * 1024);
    handle.dispose();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:subly/large-video');
  });

  it('detects unsupported codec instead of claiming support from extension', async () => {
    const createObjectURL = vi.fn(() => 'blob:subly/unsupported');
    const revokeObjectURL = vi.fn();

    const adapter = new BrowserVideoAdapter({
      createObjectURL,
      revokeObjectURL,
      createVideoElement: () =>
        new MockVideoElement((el) => {
          queueMicrotask(() => {
            el.error = { code: 4 }; // MEDIA_ERR_SRC_NOT_SUPPORTED
            el.emit('error');
          });
        }, ''),
    });

    const file = new File(['mkv-bytes'], 'movie.mkv', {
      type: 'video/x-matroska',
    });
    const handle = await adapter.importVideo({ kind: 'browser-file', file });

    expect(handle.metadata.containerFormat).toBe('mkv');
    expect(handle.metadata.codecSupport).toBe('unsupported_codec');
    expect(handle.metadata.codecWarning).toBeTruthy();
    expect(handle.metadata.previewUrl).toBeNull();
    // Unplayable object URL must be revoked immediately.
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:subly/unsupported');
  });

  it('cancels probing via AbortSignal and revokes object URL immediately', async () => {
    const createObjectURL = vi.fn(() => 'blob:subly/cancelled');
    const revokeObjectURL = vi.fn();
    const controller = new AbortController();

    const adapter = new BrowserVideoAdapter({
      createObjectURL,
      revokeObjectURL,
      createVideoElement: () =>
        new MockVideoElement(() => {
          // Never emits loadedmetadata before abort
        }),
    });

    const file = new File(['bytes'], 'slow.mp4', { type: 'video/mp4' });
    const promise = adapter.importVideo(
      { kind: 'browser-file', file },
      { signal: controller.signal }
    );

    controller.abort();

    await expect(promise).rejects.toBeInstanceOf(VideoImportException);
    await expect(promise).rejects.toMatchObject({
      importError: { code: 'CANCELLED' },
    });
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:subly/cancelled');
  });
});
