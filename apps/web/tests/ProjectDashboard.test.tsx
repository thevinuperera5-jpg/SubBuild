import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VideoImportAdapter } from '@subly/video-engine';
import { ProjectDashboard } from '../src/features/project-management/ProjectDashboard.js';
import { useSubtitleStore } from '../src/stores/subtitle-store.js';

describe('ProjectDashboard & media relinking', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined' && typeof localStorage.clear === 'function') {
      localStorage.clear();
    }
    useSubtitleStore.getState().resetStoreForTests();
  });

  it('creates, saves, renames, duplicates, searches, and deletes local projects', async () => {
    render(<ProjectDashboard />);

    const nameInput = screen.getByTestId('project-name-input') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Interview Edit' } });
    fireEvent.blur(nameInput);

    fireEvent.click(screen.getByTestId('save-project-button'));
    await waitFor(() => {
      expect(screen.getByText('Interview Edit')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('duplicate-project-button'));
    await waitFor(() => {
      expect(screen.getByText('Interview Edit (Copy)')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByTestId('project-search-input'), {
      target: { value: 'Copy' },
    });
    expect(screen.getByText('Interview Edit (Copy)')).toBeInTheDocument();
    expect(screen.queryByText('Interview Edit')).not.toBeInTheDocument();

    fireEvent.change(screen.getByTestId('project-search-input'), {
      target: { value: '' },
    });

    const deleteBtn = screen.getByRole('button', {
      name: 'Delete project Interview Edit (Copy)',
    });
    fireEvent.click(deleteBtn);

    await waitFor(() => {
      expect(
        screen.queryByText('Interview Edit (Copy)')
      ).not.toBeInTheDocument();
    });
  });

  it('allows configuring auto-save interval', () => {
    render(<ProjectDashboard />);
    fireEvent.change(screen.getByTestId('autosave-interval-select'), {
      target: { value: '5000' },
    });
    expect(useSubtitleStore.getState().autosaveIntervalMs).toBe(5000);
  });

  it('shows missing media warning on reopen and relinks video preserving subtitles', async () => {
    act(() => {
      useSubtitleStore.getState().addCue({
        startMs: 0,
        endMs: 2000,
        text: 'Preserved subtitle line',
      });
    });

    const exported = useSubtitleStore.getState().exportCurrentProjectJson();
    const withVideo = JSON.parse(exported);
    withVideo.videoRef = {
      id: 'v-old',
      name: 'source.mp4',
      sizeBytes: 1024,
      mimeType: 'video/mp4',
      extension: 'mp4',
      containerFormat: 'mp4',
      durationSeconds: 10,
      width: 1280,
      height: 720,
      frameRate: 30,
      videoCodec: 'h264',
      bitrateBps: null,
      hasAudio: true,
      audioTrackCount: 1,
      audioTracks: [],
      codecSupport: 'supported',
      codecWarning: null,
      sourceType: 'browser-file',
      previewUrl: null,
      filePath: null,
    };

    await act(async () => {
      await useSubtitleStore
        .getState()
        .importProjectFromJson(JSON.stringify(withVideo));
    });

    const mockAdapter: VideoImportAdapter = {
      platform: 'browser',
      importVideo: vi.fn(async () => ({
        metadata: {
          ...withVideo.videoRef,
          previewUrl: 'blob:subly/relinked',
        },
        dispose: vi.fn(),
      })),
    };
    const onMediaRelinked = vi.fn();

    render(
      <ProjectDashboard
        videoAdapter={mockAdapter}
        onMediaRelinked={onMediaRelinked}
      />
    );

    expect(screen.getByTestId('media-relink-banner')).toBeInTheDocument();

    const relinkInput = screen.getByTestId('relink-media-input');
    fireEvent.change(relinkInput, {
      target: {
        files: [new File(['vid'], 'source.mp4', { type: 'video/mp4' })],
      },
    });

    await waitFor(() => {
      expect(onMediaRelinked).toHaveBeenCalledTimes(1);
    });
    expect(
      useSubtitleStore.getState().project.tracks[0]?.cues[0]?.text
    ).toBe('Preserved subtitle line');
  });
});
