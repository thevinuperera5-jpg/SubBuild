import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  type VideoExportAdapter,
  VideoExportException,
} from '@subly/export-engine';
import type { VideoMetadata } from '@subly/shared';
import { createCue, createTrack } from '@subly/subtitle-core';
import { VideoExportDialog } from '../src/features/video-export/VideoExportDialog.js';

const sampleVideo: VideoMetadata = {
  id: 'vid-1',
  name: 'lecture.mp4',
  sizeBytes: 30_000_000,
  mimeType: 'video/mp4',
  extension: 'mp4',
  containerFormat: 'mp4',
  durationSeconds: 90,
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
  previewUrl: 'blob:subly/lecture',
  filePath: null,
};

const tracks = [
  createTrack({
    id: 't1',
    name: 'English',
    language: 'en',
    cues: createCue([], {
      id: 'c1',
      startMs: 500,
      endMs: 3000,
      text: 'Hello Subly',
    }),
  }),
];

const fileInput = {
  kind: 'browser-file' as const,
  file: new File(['vid'], 'lecture.mp4', { type: 'video/mp4' }),
};

describe('VideoExportDialog', () => {
  it('renders empty state when no video is imported', () => {
    render(
      <VideoExportDialog
        video={null}
        videoInput={null}
        tracks={tracks}
        activeTrackId="t1"
      />
    );
    expect(screen.getByTestId('video-export-empty')).toBeInTheDocument();
  });

  it('shows soft-subtitle compatibility notice and exports video with preview', async () => {
    const dispose = vi.fn();
    const exportVideo = vi.fn(async (_input, opts) => {
      opts.onProgress?.({
        stage: 'rendering',
        progress: 50,
        message: 'Rendering video...',
      });
      return {
        result: {
          id: 'exp-1',
          fileName: 'lecture-subtitled.mp4',
          container: 'mp4' as const,
          mimeType: 'video/mp4',
          sizeBytes: 12_000_000,
          durationSeconds: 90,
          encoderUsed: 'h264 (wasm)',
          objectUrl: 'blob:subly/exported-mp4',
          filePath: null,
          warnings: [],
        },
        dispose,
      };
    });

    const exporter: VideoExportAdapter = {
      platform: 'browser',
      exportVideo,
    };

    const { unmount } = render(
      <VideoExportDialog
        video={sampleVideo}
        videoInput={fileInput}
        tracks={tracks}
        activeTrackId="t1"
        exporter={exporter}
      />
    );

    fireEvent.change(screen.getByTestId('export-embed-mode-select'), {
      target: { value: 'soft' },
    });
    expect(
      screen.getByTestId('export-compatibility-warning')
    ).toHaveTextContent(/mov_text/i);

    fireEvent.change(screen.getByTestId('export-embed-mode-select'), {
      target: { value: 'hard' },
    });
    fireEvent.change(screen.getByTestId('export-resolution-select'), {
      target: { value: '720p' },
    });
    fireEvent.change(screen.getByTestId('export-fps-select'), {
      target: { value: '30' },
    });

    fireEvent.click(screen.getByTestId('start-video-export-button'));

    await waitFor(() => {
      expect(screen.getByTestId('video-export-complete')).toBeInTheDocument();
    });

    const preview = screen.getByTestId(
      'exported-video-preview'
    ) as HTMLVideoElement;
    expect(preview.getAttribute('src')).toBe('blob:subly/exported-mp4');

    unmount();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('supports cancelling an in-flight video render', async () => {
    const exporter: VideoExportAdapter = {
      platform: 'browser',
      exportVideo: (_input, opts) =>
        new Promise((_resolve, reject) => {
          opts.onProgress?.({
            stage: 'rendering',
            progress: 20,
            message: 'Rendering...',
          });
          opts.signal?.addEventListener(
            'abort',
            () => {
              reject(
                new VideoExportException(
                  'CANCELLED',
                  'Video export was cancelled.'
                )
              );
            },
            { once: true }
          );
        }),
    };

    render(
      <VideoExportDialog
        video={sampleVideo}
        videoInput={fileInput}
        tracks={tracks}
        activeTrackId="t1"
        exporter={exporter}
      />
    );

    fireEvent.click(screen.getByTestId('start-video-export-button'));

    const cancelBtn = await screen.findByTestId('cancel-video-export-button');
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(screen.getByTestId('video-export-error')).toBeInTheDocument();
    });
    expect(screen.getByText('Export Cancelled')).toBeInTheDocument();
  });
});
