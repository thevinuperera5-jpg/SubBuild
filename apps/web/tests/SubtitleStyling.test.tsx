import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { findActiveCuesAtTime } from '@subly/subtitle-core';
import { SubtitleStylingPanel } from '../src/features/subtitle-styling/SubtitleStylingPanel.js';
import { VideoPlayer } from '../src/features/video-player/VideoPlayer.js';
import { useSubtitleStore } from '../src/stores/subtitle-store.js';

describe('SubtitleStylingPanel, live preview, presets, and export compatibility', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLMediaElement.prototype, 'load', {
      configurable: true,
      value: vi.fn(),
    });
    Object.defineProperty(HTMLMediaElement.prototype, 'pause', {
      configurable: true,
      value: vi.fn(),
    });
    useSubtitleStore.getState().resetStoreForTests();
  });

  it('applies typography, color, and position changes to live VideoPlayer preview', () => {
    useSubtitleStore.getState().addCue({
      startMs: 0,
      endMs: 4000,
      text: 'ආයුබෝවන් · வணக்கம் · こんにちは · 안녕하세요 · 你好',
    });

    const Harness = () => {
      const tracks = useSubtitleStore((s) => s.project.tracks);
      const timeMs = useSubtitleStore((s) => s.playbackTimeMs);
      const layers = tracks
        .filter((t) => t.visible)
        .map((t) => ({
          trackId: t.id,
          cues: findActiveCuesAtTime(t.cues, timeMs),
          styling: t.styling,
        }))
        .filter((l) => l.cues.length > 0);
      return (
        <>
          <VideoPlayer video={null} overlayTracks={layers} />
          <SubtitleStylingPanel />
        </>
      );
    };

    render(<Harness />);

    fireEvent.change(screen.getByTestId('style-font-size'), {
      target: { value: '32' },
    });
    fireEvent.click(screen.getByTestId('style-italic-toggle'));
    fireEvent.click(screen.getByTestId('style-underline-toggle'));
    fireEvent.change(screen.getByTestId('style-position'), {
      target: { value: 'top' },
    });

    const overlay = screen.getByTestId('video-subtitle-overlay');
    const cueEl = overlay.querySelector('p') as HTMLElement;
    expect(cueEl).toHaveTextContent('ආයුබෝවන්');
    expect(cueEl.style.fontSize).toBe('32px');
    expect(cueEl.style.fontStyle).toBe('italic');
    expect(cueEl.style.textDecoration).toBe('underline');
  });

  it('renders multiple visible tracks with independent styling', () => {
    act(() => {
      const store = useSubtitleStore.getState();
      store.addCue({ startMs: 0, endMs: 4000, text: 'Track 1 English' });
      store.updateActiveTrackStyling({ textColor: '#ffffff', position: 'bottom' });

      store.addTrack('Japanese', 'ja');
      store.addCue({ startMs: 0, endMs: 4000, text: 'Track 2 日本語' });
      store.updateActiveTrackStyling({ textColor: '#fde047', position: 'top' });
    });

    const tracks = useSubtitleStore.getState().project.tracks;
    const layers = tracks.map((t) => ({
      trackId: t.id,
      cues: t.cues,
      styling: t.styling,
    }));

    render(<VideoPlayer video={null} overlayTracks={layers} />);
    const overlays = screen.getAllByTestId('video-subtitle-overlay');
    expect(overlays).toHaveLength(2);
    expect(overlays[0]).toHaveTextContent('Track 1 English');
    expect(overlays[1]).toHaveTextContent('Track 2 日本語');
  });

  it('applies built-in presets and creates/deletes custom presets locally', () => {
    render(<SubtitleStylingPanel />);

    fireEvent.click(screen.getByTestId('preset-high-contrast'));
    const trackAfterPreset = useSubtitleStore.getState().project.tracks[0]!;
    expect(trackAfterPreset.styling.textColor).toBe('#ffff00');

    fireEvent.change(screen.getByTestId('custom-preset-name-input'), {
      target: { value: 'My Studio Style' },
    });
    fireEvent.click(screen.getByTestId('save-custom-preset-button'));

    expect(
      screen.getByTestId('custom-preset-My Studio Style')
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete preset My Studio Style' })
    );
    expect(
      screen.queryByTestId('custom-preset-My Studio Style')
    ).not.toBeInTheDocument();
  });

  it('displays styling limitation notices when SRT or VTT export is selected', () => {
    render(<SubtitleStylingPanel />);

    expect(
      screen.queryByTestId('export-styling-limitation')
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByTestId('styled-export-format'), {
      target: { value: 'srt' },
    });
    expect(
      screen.getByTestId('export-styling-limitation')
    ).toHaveTextContent(/SRT is a plain-text/i);

    fireEvent.change(screen.getByTestId('styled-export-format'), {
      target: { value: 'vtt' },
    });
    expect(
      screen.getByTestId('export-styling-limitation')
    ).toHaveTextContent(/WebVTT/i);
  });
});
