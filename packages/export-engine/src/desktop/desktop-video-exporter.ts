import { z } from 'zod';
import {
  type VideoExportConfig,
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
  getContainerMimeType,
  throwIfExportAborted,
} from '../video-export/video-exporter.js';

export const DesktopEncoderCapabilitiesSchema = z.object({
  availableHardwareEncoders: z.array(z.string()).default([]),
  ffmpegAvailable: z.boolean().default(true),
});

export type DesktopEncoderCapabilities = z.infer<
  typeof DesktopEncoderCapabilitiesSchema
>;

export const DesktopRenderResponseSchema = z.object({
  outputPath: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  encoderUsed: z.string().min(1),
  durationSeconds: z.number().nonnegative().nullable().default(null),
});

export type DesktopRenderResponse = z.infer<typeof DesktopRenderResponseSchema>;

export interface DesktopVideoExportBridge {
  detectVideoEncoders: () => Promise<DesktopEncoderCapabilities>;
  checkDiskSpace: (targetDir: string) => Promise<{ availableBytes: number }>;
  renderVideoWithSubtitles: (params: {
    jobId: string;
    inputPath: string;
    outputFileName: string;
    outputDir: string | null;
    config: VideoExportConfig;
    subtitleFile: {
      fileName: string;
      content: string;
      softCodec: string | null;
    } | null;
    preferredEncoder: string | null;
  }) => Promise<DesktopRenderResponse>;
  cancelVideoExport: (jobId: string) => Promise<void>;
}

export interface DesktopVideoExporterDeps {
  bridge: DesktopVideoExportBridge;
  generateId?: () => string;
}

function defaultGenerateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `desk-export-${crypto.randomUUID()}`;
  }
  return `desk-export-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function selectPreferredEncoder(
  codec: VideoExportConfig['videoCodec'],
  availableHw: readonly string[],
  useHw: boolean
): string | null {
  if (!useHw) return null;
  if (codec === 'h264') {
    return (
      availableHw.find((e) =>
        ['h264_nvenc', 'h264_videotoolbox', 'h264_qsv', 'h264_amf'].includes(e)
      ) ?? null
    );
  }
  if (codec === 'h265') {
    return (
      availableHw.find((e) =>
        ['hevc_nvenc', 'hevc_videotoolbox', 'hevc_qsv', 'hevc_amf'].includes(e)
      ) ?? null
    );
  }
  return null;
}

export class DesktopVideoExporter implements VideoExportAdapter {
  readonly platform = 'desktop' as const;
  private readonly bridge: DesktopVideoExportBridge;
  private readonly generateId: () => string;

  constructor(deps: DesktopVideoExporterDeps) {
    this.bridge = deps.bridge;
    this.generateId = deps.generateId ?? defaultGenerateId;
  }

  async exportVideo(
    input: VideoExportInput,
    options: VideoExportRunOptions
  ): Promise<ExportedVideoHandle> {
    if (input.kind !== 'desktop-path') {
      throw new VideoExportException(
        'INVALID_CONFIG',
        'DesktopVideoExporter requires a native filesystem path input.'
      );
    }

    throwIfExportAborted(options.signal);

    const validation = validateVideoExportConfig(
      options.config,
      input.video,
      'desktop'
    );
    if (!validation.valid) {
      throw new VideoExportException(
        'INVALID_CONFIG',
        validation.errors.join(' ')
      );
    }

    const jobId = this.generateId();

    options.onProgress?.({
      stage: 'preparing',
      progress: 8,
      message: 'Detecting local encoders and checking disk space...',
    });

    const caps = await this.bridge.detectVideoEncoders();
    if (!caps.ffmpegAvailable) {
      throw new VideoExportException(
        'FFMPEG_UNAVAILABLE',
        'Native FFmpeg was not found on this system.'
      );
    }

    if (options.config.outputDir) {
      const space = await this.bridge.checkDiskSpace(options.config.outputDir);
      if (space.availableBytes < input.video.sizeBytes * 0.25) {
        throw new VideoExportException(
          'INSUFFICIENT_DISK_SPACE',
          'Insufficient disk space in the selected output folder.'
        );
      }
    }

    throwIfExportAborted(options.signal);

    const subtitleFile =
      input.track && options.config.embedMode !== 'none'
        ? prepareSubtitleForExport(input.track, options.config, input.video)
        : null;

    const preferredEncoder = selectPreferredEncoder(
      options.config.videoCodec,
      caps.availableHardwareEncoders,
      options.config.useHardwareAcceleration
    );

    options.onProgress?.({
      stage: 'rendering',
      progress: 25,
      message: preferredEncoder
        ? `Rendering locally with ${preferredEncoder}...`
        : `Rendering locally with CPU (${options.config.videoCodec})...`,
    });

    const onAbort = (): void => {
      void this.bridge.cancelVideoExport(jobId).catch(() => undefined);
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const raw = await this.bridge.renderVideoWithSubtitles({
        jobId,
        inputPath: input.path,
        outputFileName: options.config.outputFileName,
        outputDir: options.config.outputDir,
        config: options.config,
        subtitleFile,
        preferredEncoder,
      });

      throwIfExportAborted(options.signal);

      const parsed = DesktopRenderResponseSchema.safeParse(raw);
      if (!parsed.success || parsed.data.sizeBytes === 0) {
        throw new VideoExportException(
          'OUTPUT_INVALID',
          'Exported video file failed output validation.'
        );
      }

      options.onProgress?.({
        stage: 'finalizing',
        progress: 100,
        message: 'Video export complete.',
      });

      const result = VideoExportResultSchema.parse({
        id: jobId,
        fileName: options.config.outputFileName,
        container: options.config.container,
        mimeType: getContainerMimeType(options.config.container),
        sizeBytes: parsed.data.sizeBytes,
        durationSeconds:
          parsed.data.durationSeconds ?? input.video.durationSeconds,
        encoderUsed: parsed.data.encoderUsed,
        objectUrl: null,
        filePath: parsed.data.outputPath,
        warnings: validation.warnings,
      });

      return {
        result,
        dispose: () => {
          // Exported user video files on disk are retained for the user.
        },
      };
    } catch (err) {
      if (err instanceof VideoExportException) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      const lower = msg.toLowerCase();
      if (lower.includes('cancel')) {
        throw new VideoExportException('CANCELLED', 'Video export was cancelled.');
      }
      if (lower.includes('no space') || lower.includes('enospc')) {
        throw new VideoExportException(
          'INSUFFICIENT_DISK_SPACE',
          'Insufficient disk space during video rendering.'
        );
      }
      throw new VideoExportException('RENDER_FAILED', msg);
    } finally {
      options.signal?.removeEventListener('abort', onAbort);
    }
  }
}
