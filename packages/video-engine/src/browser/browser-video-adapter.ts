import {
  type CodecSupportStatus,
  type VideoMetadata,
  createVideoImportError,
} from '@subly/shared';
import {
  type ImportedVideoHandle,
  type VideoImportAdapter,
  type VideoImportInput,
  type VideoImportOptions,
  VideoImportException,
  assertValidVideoMetadata,
  throwIfAborted,
} from '../core/video-adapter.js';
import { validateVideoCandidate } from '../metadata/video-validation.js';

export interface VideoProbeElement {
  preload: string;
  src: string;
  duration: number;
  videoWidth: number;
  videoHeight: number;
  error: { code: number; message?: string } | null;
  canPlayType: (type: string) => '' | 'maybe' | 'probably';
  addEventListener: (
    event: 'loadedmetadata' | 'error',
    handler: () => void
  ) => void;
  removeEventListener: (
    event: 'loadedmetadata' | 'error',
    handler: () => void
  ) => void;
  load?: () => void;
  removeAttribute: (name: string) => void;
}

export interface BrowserVideoAdapterDeps {
  createObjectURL?: (blob: Blob) => string;
  revokeObjectURL?: (url: string) => void;
  createVideoElement?: () => VideoProbeElement;
  probeTimeoutMs?: number;
  generateId?: () => string;
}

const DEFAULT_PROBE_TIMEOUT_MS = 10_000;
const MEDIA_ERR_DECODE = 3;
const MEDIA_ERR_SRC_NOT_SUPPORTED = 4;

function defaultCreateVideoElement(): VideoProbeElement {
  if (typeof document === 'undefined') {
    throw new VideoImportException(
      createVideoImportError(
        'ADAPTER_ERROR',
        'Browser video element is unavailable in this environment.'
      )
    );
  }
  return document.createElement('video') as unknown as VideoProbeElement;
}

function defaultGenerateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `video-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Browser video import adapter.
 * Uses File handles + Object URLs so large videos are never loaded into JS memory.
 */
export class BrowserVideoAdapter implements VideoImportAdapter {
  readonly platform = 'browser' as const;
  private readonly createObjectURL: (blob: Blob) => string;
  private readonly revokeObjectURL: (url: string) => void;
  private readonly createVideoElement: () => VideoProbeElement;
  private readonly probeTimeoutMs: number;
  private readonly generateId: () => string;

  constructor(deps: BrowserVideoAdapterDeps = {}) {
    this.createObjectURL =
      deps.createObjectURL ?? ((blob: Blob) => URL.createObjectURL(blob));
    this.revokeObjectURL =
      deps.revokeObjectURL ?? ((url: string) => URL.revokeObjectURL(url));
    this.createVideoElement =
      deps.createVideoElement ?? defaultCreateVideoElement;
    this.probeTimeoutMs = deps.probeTimeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS;
    this.generateId = deps.generateId ?? defaultGenerateId;
  }

  async importVideo(
    input: VideoImportInput,
    options: VideoImportOptions = {}
  ): Promise<ImportedVideoHandle> {
    if (input.kind !== 'browser-file') {
      throw new VideoImportException(
        createVideoImportError(
          'ADAPTER_ERROR',
          'BrowserVideoAdapter only accepts browser File inputs.'
        )
      );
    }

    throwIfAborted(options.signal);
    options.onStageChange?.('validating');

    const validation = validateVideoCandidate({
      name: input.file.name,
      sizeBytes: input.file.size,
      mimeType: input.file.type,
    });

    if (!validation.ok) {
      throw new VideoImportException(validation.error);
    }

    throwIfAborted(options.signal);
    options.onStageChange?.('probing');

    const objectUrl = this.createObjectURL(input.file);
    let urlRevoked = false;

    const revoke = (): void => {
      if (!urlRevoked) {
        urlRevoked = true;
        this.revokeObjectURL(objectUrl);
      }
    };

    try {
      const probeResult = await this.probeVideoMetadata(
        objectUrl,
        validation.value.mimeType,
        options.signal
      );

      if (probeResult.codecSupport !== 'supported') {
        revoke();
      }

      const metadata: VideoMetadata = assertValidVideoMetadata({
        id: this.generateId(),
        name: validation.value.name,
        sizeBytes: validation.value.sizeBytes,
        mimeType: validation.value.mimeType,
        extension: validation.value.extension,
        containerFormat: validation.value.containerFormat,
        durationSeconds: probeResult.durationSeconds,
        width: probeResult.width,
        height: probeResult.height,
        frameRate: null,
        videoCodec: null,
        bitrateBps: null,
        hasAudio: null,
        audioTrackCount: 0,
        audioTracks: [],
        codecSupport: probeResult.codecSupport,
        codecWarning: probeResult.codecWarning,
        sourceType: 'browser-file',
        previewUrl: probeResult.codecSupport === 'supported' ? objectUrl : null,
        filePath: null,
      });

      return {
        metadata,
        dispose: revoke,
      };
    } catch (error) {
      revoke();
      if (error instanceof VideoImportException) {
        throw error;
      }
      throw new VideoImportException(
        createVideoImportError(
          'ADAPTER_ERROR',
          error instanceof Error
            ? error.message
            : 'Unexpected error while probing video metadata.'
        )
      );
    }
  }

  private probeVideoMetadata(
    objectUrl: string,
    mimeType: string,
    signal?: AbortSignal
  ): Promise<{
    durationSeconds: number | null;
    width: number | null;
    height: number | null;
    codecSupport: CodecSupportStatus;
    codecWarning: string | null;
  }> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(
          new VideoImportException(
            createVideoImportError('CANCELLED', 'Video import was cancelled.')
          )
        );
        return;
      }

      const video = this.createVideoElement();
      const canPlay =
        mimeType.trim().length > 0 ? video.canPlayType(mimeType) : '';

      let settled = false;
      let timeoutId: ReturnType<typeof setTimeout> | undefined;

      const cleanupElement = (): void => {
        if (timeoutId !== undefined) {
          clearTimeout(timeoutId);
        }
        video.removeEventListener('loadedmetadata', onLoadedMetadata);
        video.removeEventListener('error', onError);
        signal?.removeEventListener('abort', onAbort);
        video.removeAttribute('src');
        video.load?.();
      };

      const onAbort = (): void => {
        if (settled) return;
        settled = true;
        cleanupElement();
        reject(
          new VideoImportException(
            createVideoImportError('CANCELLED', 'Video import was cancelled.')
          )
        );
      };

      const onLoadedMetadata = (): void => {
        if (settled) return;
        settled = true;
        const duration =
          Number.isFinite(video.duration) && video.duration > 0
            ? video.duration
            : null;
        const width =
          Number.isFinite(video.videoWidth) && video.videoWidth > 0
            ? Math.round(video.videoWidth)
            : null;
        const height =
          Number.isFinite(video.videoHeight) && video.videoHeight > 0
            ? Math.round(video.videoHeight)
            : null;

        cleanupElement();

        if (width === null && height === null) {
          resolve({
            durationSeconds: duration,
            width: null,
            height: null,
            codecSupport: 'unsupported_codec',
            codecWarning:
              'Browser could not decode a video stream for this file. The container may use an unsupported video codec (e.g. HEVC/MKV) or contain audio only.',
          });
          return;
        }

        resolve({
          durationSeconds: duration,
          width,
          height,
          codecSupport: 'supported',
          codecWarning: null,
        });
      };

      const onError = (): void => {
        if (settled) return;
        settled = true;
        const mediaErrorCode = video.error?.code;
        cleanupElement();

        if (mediaErrorCode === MEDIA_ERR_DECODE) {
          reject(
            new VideoImportException(
              createVideoImportError(
                'CORRUPT_OR_UNREADABLE',
                'The video file appears corrupted or could not be decoded.'
              )
            )
          );
          return;
        }

        if (mediaErrorCode === MEDIA_ERR_SRC_NOT_SUPPORTED || canPlay === '') {
          resolve({
            durationSeconds: null,
            width: null,
            height: null,
            codecSupport: 'unsupported_codec',
            codecWarning:
              'This browser cannot natively play this video codec or container. Use the Subly desktop app for full native FFmpeg support, or transcode to MP4 (H.264/AAC).',
          });
          return;
        }

        reject(
          new VideoImportException(
            createVideoImportError(
              'CORRUPT_OR_UNREADABLE',
              'Failed to read video metadata in this browser.'
            )
          )
        );
      };

      timeoutId = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanupElement();
        resolve({
          durationSeconds: null,
          width: null,
          height: null,
          codecSupport: 'unverified',
          codecWarning:
            'Metadata probing timed out. Playback compatibility could not be verified.',
        });
      }, this.probeTimeoutMs);

      signal?.addEventListener('abort', onAbort, { once: true });
      video.addEventListener('loadedmetadata', onLoadedMetadata);
      video.addEventListener('error', onError);
      video.preload = 'metadata';
      video.src = objectUrl;
    });
  }
}
