import {
  type VideoContainerFormat,
  type VideoImportError,
  createVideoImportError,
} from '@subly/core';

export const ACCEPTED_VIDEO_EXTENSIONS = [
  'mp4',
  'm4v',
  'webm',
  'mkv',
  'mov',
  'avi',
  'ogv',
] as const;

export const ACCEPTED_VIDEO_MIME_TYPES = [
  'video/mp4',
  'video/webm',
  'video/x-matroska',
  'application/x-matroska',
  'video/quicktime',
  'video/x-msvideo',
  'video/ogg',
  'video/x-m4v',
] as const;

export const VIDEO_FILE_INPUT_ACCEPT = [
  'video/*',
  '.mp4',
  '.m4v',
  '.webm',
  '.mkv',
  '.mov',
  '.avi',
  '.ogv',
].join(',');

export interface VideoValidationCandidate {
  name: string;
  sizeBytes: number;
  mimeType: string;
}

export interface ValidatedVideoCandidate {
  name: string;
  sizeBytes: number;
  mimeType: string;
  extension: string;
  containerFormat: VideoContainerFormat;
}

const EXTENSION_TO_CONTAINER: Record<string, VideoContainerFormat> = {
  mp4: 'mp4',
  m4v: 'm4v',
  webm: 'webm',
  mkv: 'mkv',
  mov: 'mov',
  avi: 'avi',
  ogv: 'ogg',
};

const MIME_TO_CONTAINER: Record<string, VideoContainerFormat> = {
  'video/mp4': 'mp4',
  'video/x-m4v': 'm4v',
  'video/webm': 'webm',
  'video/x-matroska': 'mkv',
  'application/x-matroska': 'mkv',
  'video/quicktime': 'mov',
  'video/x-msvideo': 'avi',
  'video/ogg': 'ogg',
};

export function extractFileExtension(fileName: string): string {
  const trimmed = fileName.trim();
  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === trimmed.length - 1) {
    return '';
  }
  return trimmed.slice(lastDot + 1).toLowerCase();
}

export function inferContainerFormat(
  extension: string,
  mimeType: string
): VideoContainerFormat {
  const normalizedMime = mimeType.trim().toLowerCase().split(';')[0] ?? '';
  if (normalizedMime in MIME_TO_CONTAINER) {
    return MIME_TO_CONTAINER[normalizedMime] ?? 'unknown';
  }
  if (extension in EXTENSION_TO_CONTAINER) {
    return EXTENSION_TO_CONTAINER[extension] ?? 'unknown';
  }
  return 'unknown';
}

/**
 * Validates that a candidate file is non-empty and appears to be a video container.
 * Note: Passing container validation does NOT guarantee codec playback support;
 * runtime probing is still required to verify codec compatibility.
 */
export function validateVideoCandidate(
  candidate: VideoValidationCandidate
):
  | { ok: true; value: ValidatedVideoCandidate }
  | { ok: false; error: VideoImportError } {
  const name = candidate.name.trim();
  if (!name) {
    return {
      ok: false,
      error: createVideoImportError(
        'INVALID_FILE_TYPE',
        'Selected file has an invalid or empty filename.'
      ),
    };
  }

  if (!Number.isFinite(candidate.sizeBytes) || candidate.sizeBytes <= 0) {
    return {
      ok: false,
      error: createVideoImportError(
        'EMPTY_FILE',
        `The file "${name}" is empty (0 bytes) and cannot be imported.`
      ),
    };
  }

  const extension = extractFileExtension(name);
  const normalizedMime = candidate.mimeType.trim().toLowerCase();
  const baseMime = normalizedMime.split(';')[0] ?? '';

  const hasVideoMime =
    baseMime.startsWith('video/') || baseMime === 'application/x-matroska';
  const hasKnownExtension = extension in EXTENSION_TO_CONTAINER;

  // Reject explicitly non-video MIME types even if the filename was renamed.
  if (baseMime && !hasVideoMime && baseMime !== 'application/octet-stream') {
    return {
      ok: false,
      error: createVideoImportError(
        'INVALID_FILE_TYPE',
        `Unsupported file type (${baseMime}). Please select a valid video file.`,
        { details: `File "${name}" has non-video MIME type "${baseMime}".` }
      ),
    };
  }

  if (!hasVideoMime && !hasKnownExtension) {
    return {
      ok: false,
      error: createVideoImportError(
        'INVALID_FILE_TYPE',
        `Unsupported file "${name}". Supported containers: ${ACCEPTED_VIDEO_EXTENSIONS.join(', ')}.`
      ),
    };
  }

  const containerFormat = inferContainerFormat(extension, normalizedMime);

  return {
    ok: true,
    value: {
      name,
      sizeBytes: candidate.sizeBytes,
      mimeType: normalizedMime,
      extension,
      containerFormat,
    },
  };
}
