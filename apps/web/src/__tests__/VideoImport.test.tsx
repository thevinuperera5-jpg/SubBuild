import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createVideoImportError } from '@subly/core';
import {
  BrowserVideoAdapter,
  type VideoImportAdapter,
  VideoImportException,
  type VideoProbeElement,
} from '@subly/media';
import { VideoImport } from '../components/video-import/VideoImport.js';

function createMockProbeAdapter(options: {
  createObjectURL?: (blob: Blob) => string;
  revokeObjectURL?: (url: string) => void;
  onProbe?: (el: VideoProbeElement) => void;
  canPlay?: '' | 'maybe' | 'probably';
}) {
  const createObjectURL =
    options.createObjectURL ?? vi.fn(() => 'blob:subly/mock-1');
  const revokeObjectURL = options.revokeObjectURL ?? vi.fn();

  const adapter = new BrowserVideoAdapter({
    createObjectURL,
    revokeObjectURL,
    generateId: () => 'vid-test-1',
    createVideoElement: () => {
      const listeners: Record<'loadedmetadata' | 'error', Set<() => void>> = {
        loadedmetadata: new Set(),
        error: new Set(),
      };
      const el: VideoProbeElement = {
        preload: '',
        duration: 0,
        videoWidth: 0,
        videoHeight: 0,
        error: null,
        canPlayType: () => options.canPlay ?? 'probably',
        addEventListener: (ev, fn) => listeners[ev].add(fn),
        removeEventListener: (ev, fn) => listeners[ev].delete(fn),
        removeAttribute: () => {
          // no-op
        },
        load: () => {
          // no-op
        },
        get src() {
          return '';
        },
        set src(val: string) {
          if (val) {
            queueMicrotask(() => {
              options.onProbe?.(el);
              for (const fn of listeners[el.error ? 'error' : 'loadedmetadata']) {
                fn();
              }
            });
          }
        },
      };
      return el;
    },
  });

  return { adapter, createObjectURL, revokeObjectURL };
}

describe('VideoImport component', () => {
  it('imports a valid video via file picker and displays metadata', async () => {
    const { adapter } = createMockProbeAdapter({
      onProbe: (el) => {
        el.duration = 125;
        el.videoWidth = 1920;
        el.videoHeight = 1080;
      },
    });

    render(<VideoImport adapter={adapter} />);

    const input = screen.getByTestId('video-file-input');
    const file = new File(['video-data'], 'demo.mp4', { type: 'video/mp4' });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByTestId('video-metadata-card')).toBeInTheDocument();
    });

    expect(screen.getByText('demo.mp4')).toBeInTheDocument();
    expect(screen.getByText('Playback Supported')).toBeInTheDocument();
    expect(screen.getByText('2:05')).toBeInTheDocument();
    expect(screen.getByText('1920 × 1080')).toBeInTheDocument();
  });

  it('supports drag-and-drop and shows clear error for invalid files', async () => {
    const { adapter } = createMockProbeAdapter({});
    render(<VideoImport adapter={adapter} />);

    const dropzone = screen.getByTestId('video-dropzone');
    const badFile = new File(['hello'], 'readme.txt', { type: 'text/plain' });

    fireEvent.drop(dropzone, {
      dataTransfer: { files: [badFile] },
    });

    await waitFor(() => {
      expect(screen.getByTestId('video-import-error')).toBeInTheDocument();
    });
    expect(screen.getByText(/Unsupported file type/i)).toBeInTheDocument();
  });

  it('shows clear validation error for empty files', async () => {
    const { adapter } = createMockProbeAdapter({});
    render(<VideoImport adapter={adapter} />);

    const input = screen.getByTestId('video-file-input');
    const emptyFile = new File([], 'empty.mp4', { type: 'video/mp4' });
    fireEvent.change(input, { target: { files: [emptyFile] } });

    await waitFor(() => {
      expect(screen.getByTestId('video-import-error')).toBeInTheDocument();
    });
    expect(screen.getByText(/is empty \(0 bytes\)/i)).toBeInTheDocument();
  });

  it('imports large videos without reading bytes into JS memory', async () => {
    const { adapter } = createMockProbeAdapter({
      onProbe: (el) => {
        el.duration = 3600;
        el.videoWidth = 3840;
        el.videoHeight = 2160;
      },
    });
    render(<VideoImport adapter={adapter} />);

    const arrayBufferSpy = vi.fn();
    const largeFile = new File(['stub'], 'feature.mp4', { type: 'video/mp4' });
    Object.defineProperty(largeFile, 'size', { value: 5 * 1024 * 1024 * 1024 });
    Object.defineProperty(largeFile, 'arrayBuffer', { value: arrayBufferSpy });

    const input = screen.getByTestId('video-file-input');
    fireEvent.change(input, { target: { files: [largeFile] } });

    await waitFor(() => {
      expect(screen.getByText('feature.mp4')).toBeInTheDocument();
    });

    expect(screen.getByText('5.00 GB')).toBeInTheDocument();
    expect(arrayBufferSpy).not.toHaveBeenCalled();
  });

  it('handles unsupported codec and surfaces browser limitation warning', async () => {
    const revokeObjectURL = vi.fn();
    const { adapter } = createMockProbeAdapter({
      revokeObjectURL,
      canPlay: '',
      onProbe: (el) => {
        el.error = { code: 4 }; // MEDIA_ERR_SRC_NOT_SUPPORTED
      },
    });

    render(<VideoImport adapter={adapter} />);

    const input = screen.getByTestId('video-file-input');
    const mkvFile = new File(['mkv'], 'anime.mkv', {
      type: 'video/x-matroska',
    });
    fireEvent.change(input, { target: { files: [mkvFile] } });

    await waitFor(() => {
      expect(screen.getByTestId('codec-warning')).toBeInTheDocument();
    });

    expect(screen.getByText('Unsupported Browser Codec')).toBeInTheDocument();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:subly/mock-1');
  });

  it('allows cancelling an in-flight import', async () => {
    const pendingAdapter: VideoImportAdapter = {
      platform: 'browser',
      importVideo: (_input, options) =>
        new Promise((_resolve, reject) => {
          options?.onStageChange?.('probing');
          options?.signal?.addEventListener(
            'abort',
            () => {
              reject(
                new VideoImportException(
                  createVideoImportError('CANCELLED', 'Video import was cancelled.')
                )
              );
            },
            { once: true }
          );
        }),
    };

    render(<VideoImport adapter={pendingAdapter} />);

    const input = screen.getByTestId('video-file-input');
    const file = new File(['bytes'], 'slow.mp4', { type: 'video/mp4' });
    fireEvent.change(input, { target: { files: [file] } });

    const cancelBtn = await screen.findByRole('button', {
      name: /cancel video import/i,
    });
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(screen.getByText('Import Cancelled')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('video-metadata-card')).not.toBeInTheDocument();
  });

  it('revokes previous object URL when replacing an imported video', async () => {
    let urlCounter = 0;
    const createObjectURL = vi.fn(() => `blob:subly/video-${++urlCounter}`);
    const revokeObjectURL = vi.fn();

    const { adapter } = createMockProbeAdapter({
      createObjectURL,
      revokeObjectURL,
      onProbe: (el) => {
        el.duration = 42;
        el.videoWidth = 1280;
        el.videoHeight = 720;
      },
    });

    render(<VideoImport adapter={adapter} />);

    const input = screen.getByTestId('video-file-input');

    fireEvent.change(input, {
      target: {
        files: [new File(['v1'], 'first.mp4', { type: 'video/mp4' })],
      },
    });

    await waitFor(() => {
      expect(screen.getByText('first.mp4')).toBeInTheDocument();
    });
    expect(revokeObjectURL).not.toHaveBeenCalled();

    fireEvent.change(input, {
      target: {
        files: [new File(['v2'], 'second.mp4', { type: 'video/mp4' })],
      },
    });

    await waitFor(() => {
      expect(screen.getByText('second.mp4')).toBeInTheDocument();
    });
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:subly/video-1');
  });

  it('cleans up active object URL on Remove and on unmount', async () => {
    let urlCounter = 0;
    const createObjectURL = vi.fn(() => `blob:subly/cleanup-${++urlCounter}`);
    const revokeObjectURL = vi.fn();

    const { adapter } = createMockProbeAdapter({
      createObjectURL,
      revokeObjectURL,
      onProbe: (el) => {
        el.duration = 15;
        el.videoWidth = 1280;
        el.videoHeight = 720;
      },
    });

    const { unmount } = render(<VideoImport adapter={adapter} />);
    const input = screen.getByTestId('video-file-input');

    fireEvent.change(input, {
      target: {
        files: [new File(['v1'], 'cleanup1.mp4', { type: 'video/mp4' })],
      },
    });
    await waitFor(() => {
      expect(screen.getByText('cleanup1.mp4')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /remove/i }));
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:subly/cleanup-1');

    fireEvent.change(input, {
      target: {
        files: [new File(['v2'], 'cleanup2.mp4', { type: 'video/mp4' })],
      },
    });
    await waitFor(() => {
      expect(screen.getByText('cleanup2.mp4')).toBeInTheDocument();
    });

    unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:subly/cleanup-2');
  });
});
