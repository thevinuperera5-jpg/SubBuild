import { z } from 'zod';
import {
  type AudioExtractionOptions,
  createAudioExtractionError,
} from '@subly/shared';
import {
  type AudioExtractionInput,
  type AudioExtractionRunOptions,
  type AudioExtractorAdapter,
  AudioExtractionException,
  type ExtractedAudioHandle,
  assertValidExtractedAudioResult,
  buildExtractedAudioFileName,
  getAudioOutputMimeType,
  throwIfExtractionAborted,
  validateExtractionPreconditions,
} from '../audio/audio-extractor.js';

export const DesktopAudioExtractionResponseSchema = z.object({
  filePath: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  durationSeconds: z.number().nonnegative().nullable().default(null),
});

export type DesktopAudioExtractionResponse = z.infer<
  typeof DesktopAudioExtractionResponseSchema
>;

export interface DesktopAudioBridge {
  extractAudioFromVideo: (params: {
    jobId: string;
    filePath: string;
    options: AudioExtractionOptions;
    outputFileName: string;
  }) => Promise<DesktopAudioExtractionResponse>;
  cancelAudioExtraction: (jobId: string) => Promise<void>;
  cleanupTempAudio: (filePath: string) => Promise<void>;
}

export interface DesktopAudioExtractorDeps {
  bridge: DesktopAudioBridge;
  generateId?: () => string;
}

function defaultGenerateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `desk-audio-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Desktop (Tauri 2) local audio extractor powered by native FFmpeg.
 * Cleans up temporary extracted audio files on dispose or cancellation.
 */
export class DesktopAudioExtractor implements AudioExtractorAdapter {
  readonly platform = 'desktop' as const;
  private readonly bridge: DesktopAudioBridge;
  private readonly generateId: () => string;

  constructor(deps: DesktopAudioExtractorDeps) {
    this.bridge = deps.bridge;
    this.generateId = deps.generateId ?? defaultGenerateId;
  }

  async extractAudio(
    input: AudioExtractionInput,
    runOptions: AudioExtractionRunOptions
  ): Promise<ExtractedAudioHandle> {
    if (input.kind !== 'desktop-path') {
      throw new AudioExtractionException(
        createAudioExtractionError(
          'EXTRACTION_FAILED',
          'DesktopAudioExtractor requires a native filesystem path input.'
        )
      );
    }

    throwIfExtractionAborted(runOptions.signal);
    const options = validateExtractionPreconditions(
      input.video,
      runOptions.extraction
    );

    const jobId = this.generateId();
    const outputFileName = buildExtractedAudioFileName(
      input.video.name,
      options.format,
      options.trackIndex
    );
    const selectedTrack = input.video.audioTracks[options.trackIndex];

    runOptions.onProgress?.({
      stage: 'extracting',
      progress: 15,
      message: 'Extracting audio locally with native FFmpeg...',
    });

    const onAbort = (): void => {
      void this.bridge.cancelAudioExtraction(jobId).catch(() => {
        // ignore cancel IPC errors
      });
    };

    runOptions.signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const rawResponse = await this.bridge.extractAudioFromVideo({
        jobId,
        filePath: input.path,
        options,
        outputFileName,
      });

      throwIfExtractionAborted(runOptions.signal);

      const parsed = DesktopAudioExtractionResponseSchema.safeParse(rawResponse);
      if (!parsed.success) {
        throw new AudioExtractionException(
          createAudioExtractionError(
            'EXTRACTION_FAILED',
            'Desktop audio bridge returned invalid extraction metadata.'
          )
        );
      }

      runOptions.onProgress?.({
        stage: 'finalizing',
        progress: 100,
        message: 'Audio extraction complete.',
      });

      const extractedPath = parsed.data.filePath;
      let cleanedUp = false;

      const dispose = async (): Promise<void> => {
        if (!cleanedUp) {
          cleanedUp = true;
          await this.bridge.cleanupTempAudio(extractedPath);
        }
      };

      const result = assertValidExtractedAudioResult({
        id: jobId,
        sourceVideoId: input.video.id,
        fileName: outputFileName,
        format: options.format,
        mimeType: getAudioOutputMimeType(options.format),
        sizeBytes: parsed.data.sizeBytes,
        sampleRateHz: options.sampleRateHz,
        channels: options.channels === 'mono' ? 1 : 2,
        durationSeconds:
          parsed.data.durationSeconds ?? input.video.durationSeconds,
        trackIndex: options.trackIndex,
        language: selectedTrack?.language ?? null,
        sourceType: 'desktop-path',
        objectUrl: null,
        filePath: extractedPath,
      });

      return { result, dispose };
    } catch (err) {
      if (err instanceof AudioExtractionException) {
        throw err;
      }
      const message = err instanceof Error ? err.message : String(err);
      const lower = message.toLowerCase();
      if (lower.includes('cancel')) {
        throw new AudioExtractionException(
          createAudioExtractionError(
            'CANCELLED',
            'Audio extraction was cancelled.'
          )
        );
      }
      if (lower.includes('no space') || lower.includes('enospc')) {
        throw new AudioExtractionException(
          createAudioExtractionError(
            'INSUFFICIENT_DISK_SPACE',
            'Insufficient disk space in temporary directory for audio extraction.'
          )
        );
      }
      throw new AudioExtractionException(
        createAudioExtractionError('EXTRACTION_FAILED', message)
      );
    } finally {
      runOptions.signal?.removeEventListener('abort', onAbort);
    }
  }
}
