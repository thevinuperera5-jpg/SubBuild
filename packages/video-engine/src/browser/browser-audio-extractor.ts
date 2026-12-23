import { createAudioExtractionError } from '@subly/shared';
import {
  type AudioExtractionInput,
  type AudioExtractionRunOptions,
  type AudioExtractorAdapter,
  AudioExtractionException,
  type ExtractedAudioHandle,
  assertValidExtractedAudioResult,
  buildExtractedAudioFileName,
  throwIfExtractionAborted,
  validateExtractionPreconditions,
} from '../audio/audio-extractor.js';
import type {
  WorkerRequestMessage,
  WorkerResponseMessage,
} from '../workers/ffmpeg-audio.worker.js';

export interface ExtractionWorkerLike {
  postMessage: (message: WorkerRequestMessage) => void;
  terminate: () => void;
  onmessage: ((event: MessageEvent<WorkerResponseMessage>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
}

export interface BrowserAudioExtractorDeps {
  createWorker?: () => ExtractionWorkerLike;
  createObjectURL?: (blob: Blob) => string;
  revokeObjectURL?: (url: string) => void;
  generateId?: () => string;
}

function defaultCreateWorker(): ExtractionWorkerLike {
  return new Worker(
    new URL('../workers/ffmpeg-audio.worker.ts', import.meta.url),
    { type: 'module' }
  ) as unknown as ExtractionWorkerLike;
}

function defaultGenerateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `audio-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Browser local audio extractor powered by FFmpeg.wasm inside a Web Worker.
 * Original video files never leave the browser and are never read in full into JS memory.
 */
export class BrowserAudioExtractor implements AudioExtractorAdapter {
  readonly platform = 'browser' as const;
  private readonly createWorker: () => ExtractionWorkerLike;
  private readonly createObjectURL: (blob: Blob) => string;
  private readonly revokeObjectURL: (url: string) => void;
  private readonly generateId: () => string;

  constructor(deps: BrowserAudioExtractorDeps = {}) {
    this.createWorker = deps.createWorker ?? defaultCreateWorker;
    this.createObjectURL =
      deps.createObjectURL ?? ((blob: Blob) => URL.createObjectURL(blob));
    this.revokeObjectURL =
      deps.revokeObjectURL ?? ((url: string) => URL.revokeObjectURL(url));
    this.generateId = deps.generateId ?? defaultGenerateId;
  }

  async extractAudio(
    input: AudioExtractionInput,
    runOptions: AudioExtractionRunOptions
  ): Promise<ExtractedAudioHandle> {
    if (input.kind !== 'browser-file') {
      throw new AudioExtractionException(
        createAudioExtractionError(
          'EXTRACTION_FAILED',
          'BrowserAudioExtractor requires a browser File input.'
        )
      );
    }

    throwIfExtractionAborted(runOptions.signal);
    const options = validateExtractionPreconditions(
      input.video,
      runOptions.extraction
    );

    const outputFileName = buildExtractedAudioFileName(
      input.video.name,
      options.format,
      options.trackIndex
    );

    const selectedTrack = input.video.audioTracks[options.trackIndex];
    const worker = this.createWorker();

    return new Promise<ExtractedAudioHandle>((resolve, reject) => {
      let settled = false;

      const cleanupWorker = (): void => {
        runOptions.signal?.removeEventListener('abort', onAbort);
        worker.onmessage = null;
        worker.onerror = null;
        worker.terminate();
      };

      const onAbort = (): void => {
        if (settled) return;
        settled = true;
        try {
          worker.postMessage({ type: 'cancel' });
        } catch {
          // ignore postMessage errors during termination
        }
        cleanupWorker();
        reject(
          new AudioExtractionException(
            createAudioExtractionError(
              'CANCELLED',
              'Audio extraction was cancelled.'
            )
          )
        );
      };

      runOptions.signal?.addEventListener('abort', onAbort, { once: true });

      worker.onerror = (errEvent) => {
        if (settled) return;
        settled = true;
        cleanupWorker();
        reject(
          new AudioExtractionException(
            createAudioExtractionError(
              'FFMPEG_UNAVAILABLE',
              errEvent.message || 'FFmpeg.wasm worker failed to initialize.'
            )
          )
        );
      };

      worker.onmessage = (event) => {
        if (settled) return;
        const msg = event.data;

        if (msg.type === 'progress') {
          runOptions.onProgress?.({
            stage: msg.stage,
            progress: msg.progress,
            message: msg.message,
          });
          return;
        }

        if (msg.type === 'error') {
          settled = true;
          cleanupWorker();
          reject(
            new AudioExtractionException(
              createAudioExtractionError(msg.code, msg.message)
            )
          );
          return;
        }

        if (msg.type === 'complete') {
          settled = true;
          cleanupWorker();

          const blob = new Blob([msg.buffer], { type: msg.mimeType });
          const objectUrl = this.createObjectURL(blob);
          let revoked = false;

          const dispose = (): void => {
            if (!revoked) {
              revoked = true;
              this.revokeObjectURL(objectUrl);
            }
          };

          try {
            const result = assertValidExtractedAudioResult({
              id: this.generateId(),
              sourceVideoId: input.video.id,
              fileName: outputFileName,
              format: options.format,
              mimeType: msg.mimeType,
              sizeBytes: msg.sizeBytes,
              sampleRateHz: options.sampleRateHz,
              channels: options.channels === 'mono' ? 1 : 2,
              durationSeconds: input.video.durationSeconds,
              trackIndex: options.trackIndex,
              language: selectedTrack?.language ?? null,
              sourceType: 'browser-blob',
              objectUrl,
              filePath: null,
            });

            resolve({ result, dispose });
          } catch (validationErr) {
            dispose();
            reject(
              new AudioExtractionException(
                createAudioExtractionError(
                  'EXTRACTION_FAILED',
                  validationErr instanceof Error
                    ? validationErr.message
                    : 'Extracted audio metadata failed validation.'
                )
              )
            );
          }
        }
      };

      worker.postMessage({
        type: 'extract',
        file: input.file,
        options,
        outputFileName,
      });
    });
  }
}
