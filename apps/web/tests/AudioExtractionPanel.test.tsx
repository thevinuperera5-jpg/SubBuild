import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  type VideoMetadata,
  createAudioExtractionError,
} from '@subly/shared';
import {
  AudioExtractionException,
  type AudioExtractorAdapter,
} from '@subly/video-engine';
import { AudioExtractionPanel } from '../src/features/audio-extraction/AudioExtractionPanel.js';

const multiTrackVideo: VideoMetadata = {
  id: 'vid-mkv-1',
  name: 'anime.mkv',
  sizeBytes: 1_500_000_000,
  mimeType: 'video/x-matroska',
  extension: 'mkv',
  containerFormat: 'mkv',
  durationSeconds: 1420,
  width: 1920,
  height: 1080,
  frameRate: 23.976,
  videoCodec: 'h264',
  bitrateBps: 5_000_000,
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
      language: 'jpn',
      title: 'Japanese',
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
      language: 'eng',
      title: 'English',
      bitrateBps: 128000,
      isDefault: false,
    },
  ],
  codecSupport: 'supported',
  codecWarning: null,
  sourceType: 'browser-file',
  previewUrl: 'blob:subly/anime',
  filePath: null,
};

const browserInput = {
  kind: 'browser-file' as const,
  file: new File(['stub'], 'anime.mkv', { type: 'video/x-matroska' }),
};

describe('AudioExtractionPanel', () => {
  it('displays empty state when no video is imported', () => {
    render(<AudioExtractionPanel video={null} videoInput={null} />);
    expect(screen.getByTestId('audio-panel-empty')).toBeInTheDocument();
  });

  it('shows clear error and disables extraction when video has no audio', () => {
    render(
      <AudioExtractionPanel
        video={{
          ...multiTrackVideo,
          hasAudio: false,
          audioTrackCount: 0,
          audioTracks: [],
        }}
        videoInput={browserInput}
      />
    );

    expect(screen.getByTestId('no-audio-error')).toBeInTheDocument();
    expect(screen.getByTestId('extract-audio-button')).toBeDisabled();
  });

  it('allows track/format/sampleRate selection, extracts audio, and disposes on unmount', async () => {
    const dispose = vi.fn();
    const extractAudio = vi.fn(async (_input, runOptions) => {
      runOptions.onProgress?.({
        stage: 'extracting',
        progress: 60,
        message: 'Extracting audio...',
      });
      return {
        result: {
          id: 'ext-1',
          sourceVideoId: 'vid-mkv-1',
          fileName: 'anime.track1.mp3',
          format: 'mp3' as const,
          mimeType: 'audio/mpeg',
          sizeBytes: 2_048_000,
          sampleRateHz: 44100,
          channels: 2,
          durationSeconds: 1420,
          trackIndex: 1,
          language: 'eng',
          sourceType: 'browser-blob' as const,
          objectUrl: 'blob:subly/extracted-mp3',
          filePath: null,
        },
        dispose,
      };
    });

    const extractor: AudioExtractorAdapter = {
      platform: 'browser',
      extractAudio,
    };

    const { unmount } = render(
      <AudioExtractionPanel
        video={multiTrackVideo}
        videoInput={browserInput}
        extractor={extractor}
      />
    );

    fireEvent.change(screen.getByTestId('audio-track-select'), {
      target: { value: '1' },
    });
    fireEvent.change(screen.getByTestId('audio-format-select'), {
      target: { value: 'mp3' },
    });
    fireEvent.change(screen.getByTestId('audio-samplerate-select'), {
      target: { value: '44100' },
    });
    fireEvent.change(screen.getByTestId('audio-channels-select'), {
      target: { value: 'stereo' },
    });

    fireEvent.click(screen.getByTestId('extract-audio-button'));

    await waitFor(() => {
      expect(screen.getByTestId('extracted-audio-card')).toBeInTheDocument();
    });

    expect(extractAudio).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        extraction: {
          format: 'mp3',
          sampleRateHz: 44100,
          channels: 'stereo',
          trackIndex: 1,
        },
      })
    );
    const audioPlayer = screen.getByTestId(
      'extracted-audio-player'
    ) as HTMLAudioElement;
    expect(audioPlayer.getAttribute('src')).toBe('blob:subly/extracted-mp3');

    unmount();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('supports cancelling in-flight audio extraction', async () => {
    const extractor: AudioExtractorAdapter = {
      platform: 'browser',
      extractAudio: (_input, runOptions) =>
        new Promise((_resolve, reject) => {
          runOptions.onProgress?.({
            stage: 'extracting',
            progress: 25,
            message: 'Extracting...',
          });
          runOptions.signal?.addEventListener(
            'abort',
            () => {
              reject(
                new AudioExtractionException(
                  createAudioExtractionError(
                    'CANCELLED',
                    'Audio extraction was cancelled.'
                  )
                )
              );
            },
            { once: true }
          );
        }),
    };

    render(
      <AudioExtractionPanel
        video={multiTrackVideo}
        videoInput={browserInput}
        extractor={extractor}
      />
    );

    fireEvent.click(screen.getByTestId('extract-audio-button'));

    const cancelBtn = await screen.findByTestId('cancel-extraction-button');
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(screen.getByTestId('extraction-error')).toBeInTheDocument();
    });
    expect(screen.getByText('Extraction Cancelled')).toBeInTheDocument();
  });
});
