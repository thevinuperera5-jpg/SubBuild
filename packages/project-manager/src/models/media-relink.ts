import type { VideoMetadata } from '@subly/shared';
import type { SublyProject } from './project.js';

export type MediaLinkStatus =
  | 'no_video'
  | 'linked'
  | 'missing_browser_handle'
  | 'missing_file';

export interface MediaRelinkValidation {
  compatible: boolean;
  warnings: string[];
}

export function checkMediaLinkStatus(
  project: SublyProject,
  options: { hasActiveHandle: boolean }
): MediaLinkStatus {
  if (!project.videoRef) {
    return 'no_video';
  }
  if (project.videoRef.sourceType === 'browser-file') {
    return options.hasActiveHandle && project.videoRef.previewUrl
      ? 'linked'
      : 'missing_browser_handle';
  }
  return options.hasActiveHandle ? 'linked' : 'missing_file';
}

/**
 * Validates whether a newly selected video matches the project's previous video reference
 * without silently overwriting or losing any subtitle tracks/cues.
 */
export function validateRelinkCandidate(
  originalRef: VideoMetadata | null,
  candidate: VideoMetadata
): MediaRelinkValidation {
  if (!originalRef) {
    return { compatible: true, warnings: [] };
  }

  const warnings: string[] = [];

  if (originalRef.name !== candidate.name) {
    warnings.push(
      `Filename differs from original ("${originalRef.name}" vs "${candidate.name}").`
    );
  }

  if (
    originalRef.durationSeconds !== null &&
    candidate.durationSeconds !== null
  ) {
    const diff = Math.abs(
      originalRef.durationSeconds - candidate.durationSeconds
    );
    if (diff > 2) {
      warnings.push(
        `Video duration differs by ${diff.toFixed(1)}s from the original video; subtitle timings may need adjustment.`
      );
    }
  }

  return {
    compatible: warnings.length === 0,
    warnings,
  };
}
