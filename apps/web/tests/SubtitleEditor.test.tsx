import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SubtitleEditor } from '../src/features/subtitle-editor/SubtitleEditor.js';
import { VideoPlayer } from '../src/features/video-player/VideoPlayer.js';
import { useSubtitleStore } from '../src/stores/subtitle-store.js';

describe('SubtitleEditor & playback synchronization', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined' && typeof localStorage.clear === 'function') {
      localStorage.clear();
    }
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

  it('creates, edits, duplicates, splits, merges, and deletes subtitle cues', () => {
    render(<SubtitleEditor />);

    expect(screen.getByTestId('subtitle-list-empty')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('add-cue-button'));
    expect(screen.getByTestId('subtitle-cue-row-0')).toBeInTheDocument();

    const editor = screen.getByTestId('cue-text-editor') as HTMLTextAreaElement;
    fireEvent.change(editor, { target: { value: 'Hello world from Subly' } });
    expect(screen.getByTestId('subtitle-cue-row-0')).toHaveTextContent(
      'Hello world from Subly'
    );

    // Split cue into two
    fireEvent.click(screen.getByTestId('split-cue-button'));
    expect(screen.getByTestId('subtitle-cue-row-0')).toBeInTheDocument();
    expect(screen.getByTestId('subtitle-cue-row-1')).toBeInTheDocument();

    // Merge back into one
    fireEvent.click(screen.getByTestId('merge-cue-button'));
    expect(screen.queryByTestId('subtitle-cue-row-1')).not.toBeInTheDocument();

    // Duplicate and delete
    fireEvent.click(screen.getByTestId('duplicate-cue-button'));
    expect(screen.getByTestId('subtitle-cue-row-1')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('delete-cue-button'));
    expect(screen.queryByTestId('subtitle-cue-row-1')).not.toBeInTheDocument();
  });

  it('supports undo and redo in the editor', () => {
    render(<SubtitleEditor />);

    fireEvent.click(screen.getByTestId('add-cue-button'));
    fireEvent.change(screen.getByTestId('cue-text-editor'), {
      target: { value: 'Edited line' },
    });
    expect(screen.getByTestId('subtitle-cue-row-0')).toHaveTextContent(
      'Edited line'
    );

    fireEvent.click(screen.getByTestId('undo-button'));
    expect(screen.getByTestId('subtitle-cue-row-0')).toHaveTextContent(
      'New subtitle'
    );

    fireEvent.click(screen.getByTestId('redo-button'));
    expect(screen.getByTestId('subtitle-cue-row-0')).toHaveTextContent(
      'Edited line'
    );
  });

  it('synchronizes active cue with playback time and seeks video on cue click', () => {
    useSubtitleStore.getState().importSrtText(
      [
        '1',
        '00:00:01,000 --> 00:00:03,000',
        'First cue',
        '',
        '2',
        '00:00:04,000 --> 00:00:06,000',
        'Second cue',
      ].join('\n')
    );

    render(<SubtitleEditor />);

    act(() => {
      useSubtitleStore.getState().setPlaybackTimeMs(4500);
    });
    expect(screen.getByTestId('subtitle-cue-row-1')).toHaveAttribute(
      'data-active',
      'true'
    );
    expect(screen.getByTestId('subtitle-cue-row-0')).toHaveAttribute(
      'data-active',
      'false'
    );

    fireEvent.click(screen.getByTestId('subtitle-cue-row-0'));
    expect(useSubtitleStore.getState().seekRequest?.timeMs).toBe(1000);
  });

  it('supports multiple subtitle tracks and search/replace', () => {
    render(<SubtitleEditor />);

    fireEvent.click(screen.getByTestId('add-cue-button'));
    fireEvent.change(screen.getByTestId('cue-text-editor'), {
      target: { value: 'Original English line' },
    });

    fireEvent.change(screen.getByTestId('subtitle-search-input'), {
      target: { value: 'English' },
    });
    expect(screen.getByTestId('search-match-count')).toHaveTextContent('1 / 1');

    fireEvent.click(screen.getByTestId('add-track-button'));
    const select = screen.getByTestId('track-select') as HTMLSelectElement;
    expect(select.options).toHaveLength(2);
    expect(screen.getByTestId('subtitle-list-empty')).toBeInTheDocument();
  });

  it('renders active subtitle overlay on VideoPlayer and toggles visibility', () => {
    const cues = [
      { id: 'c1', startMs: 0, endMs: 3000, text: 'Overlay subtitle text' },
    ];
    const { rerender } = render(
      <VideoPlayer video={null} activeCues={cues} subtitlesVisible={true} />
    );

    expect(screen.getByTestId('video-subtitle-overlay')).toHaveTextContent(
      'Overlay subtitle text'
    );

    rerender(
      <VideoPlayer video={null} activeCues={cues} subtitlesVisible={false} />
    );
    expect(
      screen.queryByTestId('video-subtitle-overlay')
    ).not.toBeInTheDocument();
  });
});
