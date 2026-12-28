import {
  prepareSubtitleForExport,
  validateVideoExportConfig,
} from '../video-export/export-config.js';
import {
  type ExportedVideoHandle,
  type VideoExportAdapter,
  VideoExportException,
  type VideoExportInput,
  VideoExportResultSchema,
  type VideoExportRunOptions,
  throwIfExportAborted,
} from '../video-export/video-exporter.js';
import type {
  VideoExportWorkerRequest,
  VideoExportWorkerResponse,
} from '../workers/ffmpeg-video-export.worker.js';

export interface VideoExportWorkerLike {
  postMessage: (message: VideoExportWorkerRequest) => void;
  terminate: () => void;
  onmessage: ((event: MessageEvent<VideoExportWorkerResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
}

export interface BrowserVideoExporterDeps {
  createWorker?: () => VideoExportWorkerLike;
  createObjectURL?: (blob: Blob) => string;
  revokeObjectURL?: (url: string) => void;
  generateId?: () => string;
}

function defaultCreateWorker(): VideoExportWorkerLike {
  return new Worker(
    new URL('../workers/ffmpeg-video-export.worker.ts', import.meta.url),
    { type: 'module' }
  ) as unknown as VideoExportWorkerLike;
}

function defaultGenerateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `export-${crypto.randomUUID()}`;
  }
  return `export-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeOutputFileName(
  rawName: string,
  container: 'mp4' | 'mkv' | 'webm'
): string {
  const trimmed = rawName.trim() || 'subly-export';
  const dot = trimmed.lastIndexOf('.');
  const base = dot > 0 ? trimmed.slice(0, dot) : trimmed;
  return `${base}.${container}`;
}

export class BrowserVideoExporter implements VideoExportAdapter {
  readonly platform = 'browser' as const;
  private readonly createWorker: () => VideoExportWorkerLike;
  private readonly createObjectURL: (blob: Blob) => string;
  private readonly revokeObjectURL: (url: string) => void;
  private readonly generateId: () => string;

  constructor(deps: BrowserVideoExporterDeps = {}) {
    this.createWorker = deps.createWorker ?? defaultCreateWorker;
    this.createObjectURL =
      deps.createObjectURL ?? ((blob: Blob) => URL.createObjectURL(blob));
    this.revokeObjectURL =
      deps.revokeObjectURL ?? ((url: string) => URL.revokeObjectURL(url));
    this.generateId = deps.generateId ?? defaultGenerateId;
  }

  async exportVideo(
    input: VideoExportInput,
    options: VideoExportRunOptions
  ): Promise<ExportedVideoHandle> {
    if (input.kind !== 'browser-file') {
      throw new VideoExportException(
        'INVALID_CONFIG',
        'BrowserVideoExporter requires a browser File input.'
      );
    }

    throwIfExportAborted(options.signal);

    const validation = validateVideoExportConfig(
      options.config,
      input.video,
      'browser'
    );
    if (!validation.valid) {
      throw new VideoExportException(
        'INVALID_CONFIG',
        validation.errors.join(' ')
      );
    }

    const subtitleFile =
      input.track && options.config.embedMode !== 'none'
        ? prepareSubtitleForExport(input.track, options.config, input.video)
        : null;

    const outputFileName = normalizeOutputFileName(
      options.config.outputFileName,
      options.config.container
    );

    const worker = this.createWorker();

    return new Promise<ExportedVideoHandle>((resolve, reject) => {
      let settled = false;

      const cleanupWorker = (): void => {
        options.signal?.removeEventListener('abort', onAbort);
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
          // ignore
        }
        cleanupWorker();
        reject(
          new VideoExportException('CANCELLED', 'Video export was cancelled.')
        );
      };

      options.signal?.addEventListener('abort', onAbort, { once: true });

      worker.onerror = (err) => {
        if (settled) return;
        settled = true;
        cleanupWorker();
        reject(
          new VideoExportException(
            'FFMPEG_UNAVAILABLE',
            err.message || 'FFmpeg.wasm video export worker failed.'
          )
        );
      };

      worker.onmessage = (event) => {
        if (settled) return;
        const msg = event.data;

        if (msg.type === 'progress') {
          options.onProgress?.({
            stage: msg.stage,
            progress: msg.progress,
            message: msg.message,
          });
          return;
        }

        if (msg.type === 'error') {
          settled = true;
          cleanupWorker();
          reject(new VideoExportException(msg.code, msg.message));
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
            const result = VideoExportResultSchema.parse({
              id: this.generateId(),
              fileName: outputFileName,
              container: options.config.container,
              mimeType: msg.mimeType,
              sizeBytes: msg.sizeBytes,
              durationSeconds: input.video.durationSeconds,
              encoderUsed:
                options.config.embedMode === 'soft'
                  ? 'stream-copy (wasm)'
                  : `${options.config.videoCodec} (wasm)`,
              objectUrl,
              filePath: null,
              warnings: validation.warnings,
            });
            resolve({ result, dispose });
          } catch (err) {
            dispose();
            reject(
              new VideoExportException(
                'OUTPUT_INVALID',
                err instanceof Error
                  ? err.message
                  : 'Exported video result failed validation.'
              )
            );
          }
        }
      };

      worker.postMessage({
        type: 'render',
        file: input.file,
        config: options.config,
        subtitleFile,
        outputFileName,
      });
    });
  }
}
