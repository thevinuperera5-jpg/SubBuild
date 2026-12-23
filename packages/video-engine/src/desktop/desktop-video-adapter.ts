import { z } from 'zod';
import {
  AudioTrackInfoSchema,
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

export const DesktopProbeResultSchema = z.object({
  name: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  mimeType: z.string().default(''),
  durationSeconds: z.number().nonnegative().nullable(),
  width: z.number().int().nonnegative().nullable(),
  height: z.number().int().nonnegative().nullable(),
  frameRate: z.number().positive().nullable().default(null),
  videoCodec: z.string().nullable().default(null),
  bitrateBps: z.number().int().nonnegative().nullable().default(null),
  hasAudio: z.boolean().nullable().default(null),
  audioTracks: z.array(AudioTrackInfoSchema).default([]),
  codecSupported: z.boolean(),
  codecWarning: z.string().nullable().default(null),
});

export type DesktopProbeResult = z.input<typeof DesktopProbeResultSchema>;

export interface DesktopMediaBridge {
  probeVideoMetadata: (
    filePath: string,
    signal?: AbortSignal
  ) => Promise<DesktopProbeResult>;
}

export interface DesktopVideoAdapterDeps {
  bridge: DesktopMediaBridge;
  generateId?: () => string;
}

function defaultGenerateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `desktop-video-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function extractFileNameFromPath(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/');
  const lastSlash = normalized.lastIndexOf('/');
  return lastSlash >= 0 ? normalized.slice(lastSlash + 1) : normalized;
}

/**
 * Desktop (Tauri 2) video import adapter.
 * Delegates metadata probing to the native Rust/FFmpeg bridge without reading video bytes into JS memory.
 */
export class DesktopVideoAdapter implements VideoImportAdapter {
  readonly platform = 'desktop' as const;
  private readonly bridge: DesktopMediaBridge;
  private readonly generateId: () => string;

  constructor(deps: DesktopVideoAdapterDeps) {
    this.bridge = deps.bridge;
    this.generateId = deps.generateId ?? defaultGenerateId;
  }

  async importVideo(
    input: VideoImportInput,
    options: VideoImportOptions = {}
  ): Promise<ImportedVideoHandle> {
    if (input.kind !== 'desktop-path') {
      throw new VideoImportException(
        createVideoImportError(
          'ADAPTER_ERROR',
          'DesktopVideoAdapter requires a native filesystem path input.'
        )
      );
    }

    throwIfAborted(options.signal);
    options.onStageChange?.('validating');

    const fileName = input.name ?? extractFileNameFromPath(input.path);

    if (input.sizeBytes !== undefined) {
      const preValidation = validateVideoCandidate({
        name: fileName,
        sizeBytes: input.sizeBytes,
        mimeType: input.mimeType ?? '',
      });
      if (!preValidation.ok) {
        throw new VideoImportException(preValidation.error);
      }
    }

    throwIfAborted(options.signal);
    options.onStageChange?.('probing');

    const rawProbe = await this.bridge.probeVideoMetadata(
      input.path,
      options.signal
    );
    throwIfAborted(options.signal);

    const parsedProbe = DesktopProbeResultSchema.safeParse(rawProbe);
    if (!parsedProbe.success) {
      throw new VideoImportException(
        createVideoImportError(
          'ADAPTER_ERROR',
          'Desktop media bridge returned invalid metadata.'
        )
      );
    }

    const validation = validateVideoCandidate({
      name: parsedProbe.data.name,
      sizeBytes: parsedProbe.data.sizeBytes,
      mimeType: parsedProbe.data.mimeType,
    });
    if (!validation.ok) {
      throw new VideoImportException(validation.error);
    }

    const metadata: VideoMetadata = assertValidVideoMetadata({
      id: this.generateId(),
      name: validation.value.name,
      sizeBytes: validation.value.sizeBytes,
      mimeType: validation.value.mimeType,
      extension: validation.value.extension,
      containerFormat: validation.value.containerFormat,
      durationSeconds: parsedProbe.data.durationSeconds,
      width: parsedProbe.data.width,
      height: parsedProbe.data.height,
      frameRate: parsedProbe.data.frameRate,
      videoCodec: parsedProbe.data.videoCodec,
      bitrateBps: parsedProbe.data.bitrateBps,
      hasAudio: parsedProbe.data.hasAudio,
      audioTrackCount: parsedProbe.data.audioTracks.length,
      audioTracks: parsedProbe.data.audioTracks,
      codecSupport: parsedProbe.data.codecSupported
        ? 'supported'
        : 'unsupported_codec',
      codecWarning: parsedProbe.data.codecWarning,
      sourceType: 'desktop-path',
      previewUrl: null,
      filePath: input.path,
    });

    return {
      metadata,
      dispose: () => {
        // Native file paths do not allocate browser object URLs.
      },
    };
  }
}
