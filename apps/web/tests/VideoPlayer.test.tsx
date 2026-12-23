import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VideoMetadata } from '@subly/shared';
import { VideoPlayer } from '../src/features/video-player/VideoPlayer.js';

const browserVideo: VideoMetadata = {
  id: 'vid-browser-1',
  name: 'sample-browser.mp4',
  sizeBytes: 10_485_760,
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
  previewUrl: 'blob:http://localhost/sample-browser',
  filePath: null,
};

const desktopVideo: VideoMetadata = {
  id: 'vid-desktop-1',
  name: 'sample-desktop.mkv',
  sizeBytes: 500_000_000,
  mimeType: 'video/x-matroska',
  extension: 'mkv',
  containerFormat: 'mkv',
  durationSeconds: 300,
  width: 1920,
  height: 1080,
  frameRate: 24,
  videoCodec: 'hevc',
  bitrateBps: 5_000_000,
  hasAudio: true,
  audioTrackCount: 1,
  audioTracks: [],
  codecSupport: 'supported',
  codecWarning: null,
  sourceType: 'desktop-path',
  previewUrl: null,
  filePath: 'C:/Videos/sample-desktop.mkv',
};

describe('VideoPlayer', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(HTMLMediaElement.prototype, 'load', {
      configurable: true,
      value: vi.fn(),
    });
    Object.defineProperty(HTMLMediaElement.prototype, 'pause', {
      configurable: true,
      value: vi.fn(),
    });
    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true,
      value: vi.fn().mockResolvedValue(undefined),
    });
  });

  it('renders empty state when video source is missing', () => {
    render(<VideoPlayer video={null} />);

    expect(screen.getByTestId('video-player-empty')).toBeInTheDocument();
    expect(screen.getByTestId('video-play-toggle')).toBeDisabled();
    expect(screen.getByTestId('video-seek-bar')).toBeDisabled();
  });

  it('renders unavailable notice for unsupported codec videos', () => {
    render(
      <VideoPlayer
        video={{
          ...browserVideo,
          codecSupport: 'unsupported_codec',
          codecWarning: 'HEVC codec is unsupported in this browser.',
          previewUrl: null,
        }}
      />
    );

    expect(screen.getByTestId('video-player-unavailable')).toBeInTheDocument();
    expect(
      screen.getByText('HEVC codec is unsupported in this browser.')
    ).toBeInTheDocument();
    expect(screen.getByTestId('video-play-toggle')).toBeDisabled();
  });

  it('loads browser video, shows loading state, and transitions to ready', () => {
    render(<VideoPlayer video={browserVideo} />);

    const videoEl = screen.getByTestId(
      'video-player-element'
    ) as HTMLVideoElement;
    expect(videoEl.getAttribute('src')).toBe('blob:http://localhost/sample-browser');
    expect(screen.getByTestId('video-player-loading')).toBeInTheDocument();

    Object.defineProperty(videoEl, 'duration', {
      configurable: true,
      value: 120,
    });
    fireEvent(videoEl, new Event('loadedmetadata'));

    expect(screen.queryByTestId('video-player-loading')).not.toBeInTheDocument();
    expect(screen.getByTestId('video-duration')).toHaveTextContent('02:00');
  });

  it('loads desktop video via convertDesktopFileSrc without reading bytes into JS', () => {
    const convertDesktopFileSrc = vi.fn(
      (path: string) => `asset://localhost/${encodeURIComponent(path)}`
    );

    render(
      <VideoPlayer
        video={desktopVideo}
        convertDesktopFileSrc={convertDesktopFileSrc}
      />
    );

    const videoEl = screen.getByTestId(
      'video-player-element'
    ) as HTMLVideoElement;
    expect(convertDesktopFileSrc).toHaveBeenCalledWith(
      'C:/Videos/sample-desktop.mkv'
    );
    expect(videoEl.getAttribute('src')).toBe(
      'asset://localhost/C%3A%2FVideos%2Fsample-desktop.mkv'
    );
  });

  it('supports play, pause, ended replay, and frame navigation', async () => {
    let pausedState = true;
    const playMock = vi.fn(async () => {
      pausedState = false;
    });
    const pauseMock = vi.fn(() => {
      pausedState = true;
    });

    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true,
      value: playMock,
    });
    Object.defineProperty(HTMLMediaElement.prototype, 'pause', {
      configurable: true,
      value: pauseMock,
    });

    render(<VideoPlayer video={browserVideo} />);

    const videoEl = screen.getByTestId(
      'video-player-element'
    ) as HTMLVideoElement;
    Object.defineProperty(videoEl, 'paused', {
      configurable: true,
      get: () => pausedState,
    });
    Object.defineProperty(videoEl, 'duration', {
      configurable: true,
      value: 120,
    });
    fireEvent(videoEl, new Event('loadedmetadata'));

    const playBtn = screen.getByTestId('video-play-toggle');
    fireEvent.click(playBtn);
    await waitFor(() => {
      expect(playMock).toHaveBeenCalledTimes(1);
    });
    fireEvent(videoEl, new Event('playing'));
    expect(screen.getByText('Pause')).toBeInTheDocument();

    fireEvent.click(playBtn);
    expect(pauseMock).toHaveBeenCalledTimes(1);
    fireEvent(videoEl, new Event('pause'));
    expect(screen.getByText('Play')).toBeInTheDocument();

    // Frame stepping
    videoEl.currentTime = 10;
    fireEvent.click(screen.getByRole('button', { name: 'Next frame' }));
    expect(videoEl.currentTime).toBeGreaterThan(10);

    fireEvent.click(screen.getByRole('button', { name: 'Previous frame' }));
    expect(videoEl.currentTime).toBeCloseTo(10, 4);

    // Ended -> Replay
    fireEvent(videoEl, new Event('ended'));
    expect(screen.getByText('Replay')).toBeInTheDocument();
  });

  it('supports seeking, volume adjustment, mute/unmute, and playback speed', () => {
    render(<VideoPlayer video={browserVideo} />);

    const videoEl = screen.getByTestId(
      'video-player-element'
    ) as HTMLVideoElement;
    Object.defineProperty(videoEl, 'duration', {
      configurable: true,
      value: 120,
    });
    fireEvent(videoEl, new Event('loadedmetadata'));

    const seekBar = screen.getByTestId('video-seek-bar');
    fireEvent.change(seekBar, { target: { value: '65' } });
    expect(videoEl.currentTime).toBe(65);
    expect(screen.getByTestId('video-current-time')).toHaveTextContent('01:05');

    const volumeSlider = screen.getByTestId('video-volume-slider');
    fireEvent.change(volumeSlider, { target: { value: '0.4' } });
    expect(videoEl.volume).toBe(0.4);

    const muteBtn = screen.getByTestId('video-mute-toggle');
    fireEvent.click(muteBtn);
    expect(videoEl.muted).toBe(true);
    fireEvent.click(muteBtn);
    expect(videoEl.muted).toBe(false);
    expect(videoEl.volume).toBe(0.4);

    const speedSelect = screen.getByTestId('video-speed-select');
    fireEvent.change(speedSelect, { target: { value: '1.5' } });
    expect(videoEl.playbackRate).toBe(1.5);
  });

  it('toggles fullscreen mode cleanly', async () => {
    render(<VideoPlayer video={browserVideo} />);

    const container = screen.getByTestId('video-player-card');
    const requestFullscreen = vi.fn().mockResolvedValue(undefined);
    const exitFullscreen = vi.fn().mockResolvedValue(undefined);

    Object.defineProperty(container, 'requestFullscreen', {
      configurable: true,
      value: requestFullscreen,
    });
    Object.defineProperty(document, 'exitFullscreen', {
      configurable: true,
      value: exitFullscreen,
    });

    const fsBtn = screen.getByTestId('video-fullscreen-toggle');
    fireEvent.click(fsBtn);

    await waitFor(() => {
      expect(requestFullscreen).toHaveBeenCalledTimes(1);
    });

    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: container,
    });
    fireEvent(document, new Event('fullscreenchange'));

    fireEvent.click(fsBtn);
    await waitFor(() => {
      expect(exitFullscreen).toHaveBeenCalledTimes(1);
    });
  });

  it('displays structured playback error on invalid/corrupt media', () => {
    render(<VideoPlayer video={browserVideo} />);

    const videoEl = screen.getByTestId(
      'video-player-element'
    ) as HTMLVideoElement;
    Object.defineProperty(videoEl, 'error', {
      configurable: true,
      value: { code: 3 }, // MEDIA_ERR_DECODE
    });
    fireEvent(videoEl, new Event('error'));

    expect(screen.getByTestId('video-player-error')).toBeInTheDocument();
    expect(screen.getByText(/Unable to decode this video stream/i)).toBeInTheDocument();
  });

  it('updates source on video replacement and cleans up media resources on unmount', () => {
    const loadSpy = vi.fn();
    Object.defineProperty(HTMLMediaElement.prototype, 'load', {
      configurable: true,
      value: loadSpy,
    });

    const { rerender, unmount } = render(<VideoPlayer video={browserVideo} />);

    const videoEl = screen.getByTestId(
      'video-player-element'
    ) as HTMLVideoElement;
    const removeListenerSpy = vi.spyOn(videoEl, 'removeEventListener');

    expect(videoEl.getAttribute('src')).toBe('blob:http://localhost/sample-browser');

    const replacement: VideoMetadata = {
      ...browserVideo,
      id: 'vid-browser-2',
      name: 'second.mp4',
      previewUrl: 'blob:http://localhost/second',
    };
    rerender(<VideoPlayer video={replacement} />);
    expect(videoEl.getAttribute('src')).toBe('blob:http://localhost/second');

    unmount();
    expect(videoEl.hasAttribute('src')).toBe(false);
    expect(loadSpy).toHaveBeenCalled();
    expect(removeListenerSpy).toHaveBeenCalled();
  });
});
