import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SubtitleImportExportDialog } from '../src/features/subtitle-import-export/SubtitleImportExportDialog.js';
import { useSubtitleStore } from '../src/stores/subtitle-store.js';

describe('SubtitleImportExportDialog', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined' && typeof localStorage.clear === 'function') {
      localStorage.clear();
    }
    useSubtitleStore.getState().resetStoreForTests();
  });

  it('rejects empty and invalid subtitle files cleanly', async () => {
    render(<SubtitleImportExportDialog />);

    const input = screen.getByTestId('subtitle-engine-import-input');
    fireEvent.change(input, {
      target: { files: [new File([], 'empty.srt', { type: 'text/plain' })] },
    });
    await waitFor(() => {
      expect(screen.getByTestId('subtitle-import-error')).toBeInTheDocument();
    });

    fireEvent.change(input, {
      target: {
        files: [
          new File(['not subtitles'], 'notes.pdf', { type: 'application/pdf' }),
        ],
      },
    });
    await waitFor(() => {
      expect(screen.getByTestId('subtitle-import-error')).toHaveTextContent(
        /Unsupported subtitle format/i
      );
    });
  });

  it('previews and imports Unicode VTT via drag-and-drop into current or new project', async () => {
    render(<SubtitleImportExportDialog />);

    const vttContent = [
      'WEBVTT',
      '',
      '1',
      '00:00:01.000 --> 00:00:03.000',
      'ආයුබෝවන් · வணக்கம்',
    ].join('\n');
    const file = new File([vttContent], 'sinhala.vtt', { type: 'text/vtt' });
    Object.defineProperty(file, 'text', { value: async () => vttContent });

    const dropzone = screen.getByTestId('subtitle-import-dropzone');
    fireEvent.drop(dropzone, { dataTransfer: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByTestId('subtitle-import-preview')).toBeInTheDocument();
    });
    expect(screen.getByText('1 cues')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('confirm-import-track-button'));
    expect(useSubtitleStore.getState().project.tracks).toHaveLength(2);
  });

  it('exports subtitles via browser download or desktop save callback', async () => {
    useSubtitleStore.getState().addCue({
      startMs: 0,
      endMs: 2500,
      text: 'こんにちは · 안녕하세요 · 你好',
    });

    const onSaveSubtitleFile = vi.fn(async () => undefined);
    render(
      <SubtitleImportExportDialog onSaveSubtitleFile={onSaveSubtitleFile} />
    );

    fireEvent.change(screen.getByTestId('sub-export-format-select'), {
      target: { value: 'ssa' },
    });
    fireEvent.click(screen.getByTestId('sub-export-button'));

    await waitFor(() => {
      expect(onSaveSubtitleFile).toHaveBeenCalledTimes(1);
    });
    expect(onSaveSubtitleFile).toHaveBeenCalledWith(
      expect.stringMatching(/\.ssa$/),
      expect.stringContaining('[V4 Styles]')
    );
    expect(screen.getByTestId('sub-export-success')).toBeInTheDocument();
  });
});
