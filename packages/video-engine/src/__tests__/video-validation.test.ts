import { describe, expect, it } from 'vitest';
import { validateVideoCandidate } from '../metadata/video-validation.js';

describe('validateVideoCandidate', () => {
  it('accepts a valid non-empty MP4 video candidate', () => {
    const result = validateVideoCandidate({
      name: 'lecture.mp4',
      sizeBytes: 12_345_678,
      mimeType: 'video/mp4',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.containerFormat).toBe('mp4');
      expect(result.value.extension).toBe('mp4');
      expect(result.value.sizeBytes).toBe(12_345_678);
    }
  });

  it('rejects an empty (0-byte) file', () => {
    const result = validateVideoCandidate({
      name: 'empty.mp4',
      sizeBytes: 0,
      mimeType: 'video/mp4',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('EMPTY_FILE');
    }
  });

  it('rejects non-video files by MIME type and extension', () => {
    const textResult = validateVideoCandidate({
      name: 'notes.txt',
      sizeBytes: 1024,
      mimeType: 'text/plain',
    });
    expect(textResult.ok).toBe(false);
    if (!textResult.ok) {
      expect(textResult.error.code).toBe('INVALID_FILE_TYPE');
    }

    const disguisedResult = validateVideoCandidate({
      name: 'fake.mp4',
      sizeBytes: 2048,
      mimeType: 'image/png',
    });
    expect(disguisedResult.ok).toBe(false);
    if (!disguisedResult.ok) {
      expect(disguisedResult.error.code).toBe('INVALID_FILE_TYPE');
    }
  });
});
