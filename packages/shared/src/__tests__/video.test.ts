import { describe, expect, it } from 'vitest';
import {
  VideoMetadataSchema,
  createVideoImportError,
  formatDuration,
  formatFileSize,
} from '../index.js';

describe('@subly/shared video schemas and formatters', () => {
  it('validates a complete VideoMetadata object with Zod', () => {
    const parsed = VideoMetadataSchema.parse({
      id: 'vid-1',
      name: 'sample.mp4',
      sizeBytes: 1048576,
      mimeType: 'video/mp4',
      extension: 'mp4',
      containerFormat: 'mp4',
      durationSeconds: 125.4,
      width: 1920,
      height: 1080,
      codecSupport: 'supported',
      codecWarning: null,
      sourceType: 'browser-file',
      previewUrl: 'blob:http://localhost/123',
      filePath: null,
    });

    expect(parsed.containerFormat).toBe('mp4');
    expect(parsed.codecSupport).toBe('supported');
  });

  it('rejects negative file sizes in VideoMetadataSchema', () => {
    const result = VideoMetadataSchema.safeParse({
      id: 'vid-bad',
      name: 'sample.mp4',
      sizeBytes: -10,
      mimeType: 'video/mp4',
      extension: 'mp4',
      containerFormat: 'mp4',
      durationSeconds: null,
      width: null,
      height: null,
      codecSupport: 'unverified',
      codecWarning: null,
      sourceType: 'browser-file',
      previewUrl: null,
      filePath: null,
    });

    expect(result.success).toBe(false);
  });

  it('formats file sizes accurately across units', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(1536)).toBe('1.50 KB');
    expect(formatFileSize(5 * 1024 * 1024)).toBe('5.00 MB');
    expect(formatFileSize(3.5 * 1024 * 1024 * 1024)).toBe('3.50 GB');
  });

  it('formats durations accurately', () => {
    expect(formatDuration(null)).toBe('Unknown');
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3661)).toBe('1:01:01');
  });

  it('creates structured VideoImportError values', () => {
    const err = createVideoImportError('EMPTY_FILE', 'File is empty.', {
      recoverable: true,
    });
    expect(err).toEqual({
      code: 'EMPTY_FILE',
      message: 'File is empty.',
      recoverable: true,
    });
  });
});
