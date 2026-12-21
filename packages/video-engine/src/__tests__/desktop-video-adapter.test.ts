import { describe, expect, it, vi } from 'vitest';
import { VideoImportException } from '../core/video-adapter.js';
import { DesktopVideoAdapter } from '../desktop/desktop-video-adapter.js';

describe('DesktopVideoAdapter', () => {
  it('imports a native desktop video path via bridge without object URLs', async () => {
    const probeVideoMetadata = vi.fn(async () => ({
      name: 'interview.mkv',
      sizeBytes: 2_500_000_000,
      mimeType: 'video/x-matroska',
      durationSeconds: 320,
      width: 1920,
      height: 1080,
      codecSupported: true,
      codecWarning: null,
    }));

    const adapter = new DesktopVideoAdapter({
      bridge: { probeVideoMetadata },
      generateId: () => 'desk-1',
    });

    const handle = await adapter.importVideo({
      kind: 'desktop-path',
      path: 'C:/Videos/interview.mkv',
      sizeBytes: 2_500_000_000,
    });

    expect(probeVideoMetadata).toHaveBeenCalledWith(
      'C:/Videos/interview.mkv',
      undefined
    );
    expect(handle.metadata).toMatchObject({
      id: 'desk-1',
      name: 'interview.mkv',
      containerFormat: 'mkv',
      codecSupport: 'supported',
      sourceType: 'desktop-path',
      filePath: 'C:/Videos/interview.mkv',
      previewUrl: null,
    });
  });

  it('rejects empty desktop files before calling native probe', async () => {
    const probeVideoMetadata = vi.fn();
    const adapter = new DesktopVideoAdapter({
      bridge: { probeVideoMetadata },
    });

    await expect(
      adapter.importVideo({
        kind: 'desktop-path',
        path: 'C:/Videos/empty.mp4',
        sizeBytes: 0,
      })
    ).rejects.toThrow(VideoImportException);
    expect(probeVideoMetadata).not.toHaveBeenCalled();
  });

  it('supports cancellation via AbortSignal', async () => {
    const controller = new AbortController();
    const adapter = new DesktopVideoAdapter({
      bridge: {
        probeVideoMetadata: async () => {
          controller.abort();
          return {
            name: 'clip.mp4',
            sizeBytes: 1000,
            mimeType: 'video/mp4',
            durationSeconds: 10,
            width: 1280,
            height: 720,
            codecSupported: true,
            codecWarning: null,
          };
        },
      },
    });

    await expect(
      adapter.importVideo(
        { kind: 'desktop-path', path: 'C:/Videos/clip.mp4' },
        { signal: controller.signal }
      )
    ).rejects.toMatchObject({
      importError: { code: 'CANCELLED' },
    });
  });
});
