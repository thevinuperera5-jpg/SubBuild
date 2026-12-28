import { FFmpeg } from '@ffmpeg/ffmpeg';
import {
  type VideoExportConfig,
  buildFfmpegVideoExportArgs,
} from '../video-export/export-config.js';
import {
  type VideoExportErrorCode,
  getContainerMimeType,
} from '../video-export/video-exporter.js';

export type VideoExportWorkerRequest =
  | {
      type: 'render';
      file: File;
      config: VideoExportConfig;
      subtitleFile: { fileName: string; content: string; softCodec: string | null } | null;
      outputFileName: string;
    }
  | {
      type: 'cancel';
    };

export type VideoExportWorkerResponse =
  | {
      type: 'progress';
      stage: 'preparing' | 'rendering' | 'finalizing';
      progress: number;
      message: string;
    }
  | {
      type: 'complete';
      buffer: ArrayBuffer;
      mimeType: string;
      sizeBytes: number;
    }
  | {
      type: 'error';
      code: VideoExportErrorCode;
      message: string;
    };

let ffmpegInstance: FFmpeg | null = null;
let cancelled = false;

async function ensureFfmpeg(): Promise<FFmpeg> {
  if (!ffmpegInstance) {
    ffmpegInstance = new FFmpeg();
  }
  if (!ffmpegInstance.loaded) {
    await ffmpegInstance.load();
  }
  return ffmpegInstance;
}

function classifyRenderError(
  logTail: string,
  err: unknown
): { code: VideoExportErrorCode; message: string } {
  const lower = `${logTail} ${err instanceof Error ? err.message : String(err)}`.toLowerCase();
  if (lower.includes('out of memory') || lower.includes('oom')) {
    return {
      code: 'MEMORY_LIMIT_EXCEEDED',
      message:
        'Browser memory limit exceeded while rendering video. Try a lower resolution (720p/480p) or use the Subly desktop app.',
    };
  }
  if (lower.includes('no space left') || lower.includes('enospc')) {
    return {
      code: 'INSUFFICIENT_DISK_SPACE',
      message: 'Insufficient temporary storage to complete video rendering.',
    };
  }
  return {
    code: 'RENDER_FAILED',
    message:
      err instanceof Error ? err.message : 'FFmpeg.wasm video rendering failed.',
  };
}

self.onmessage = async (event: MessageEvent<VideoExportWorkerRequest>) => {
  const msg = event.data;
  if (msg.type === 'cancel') {
    cancelled = true;
    try {
      ffmpegInstance?.terminate();
    } catch {
      // ignore
    }
    ffmpegInstance = null;
    self.postMessage({
      type: 'error',
      code: 'CANCELLED',
      message: 'Video export was cancelled.',
    } satisfies VideoExportWorkerResponse);
    return;
  }

  if (msg.type !== 'render') return;

  cancelled = false;
  const mountDir = '/subly-export-in';
  const inputPath = `${mountDir}/${msg.file.name}`;
  const subPath = msg.subtitleFile ? `/${msg.subtitleFile.fileName}` : null;
  const outputPath = `/${msg.outputFileName}`;
  const logLines: string[] = [];
  let mounted = false;

  try {
    self.postMessage({
      type: 'progress',
      stage: 'preparing',
      progress: 5,
      message: 'Loading local FFmpeg.wasm renderer...',
    } satisfies VideoExportWorkerResponse);

    const ffmpeg = await ensureFfmpeg();
    if (cancelled) return;

    ffmpeg.on('progress', ({ progress }) => {
      if (cancelled) return;
      const pct = Math.min(95, Math.max(10, Math.round(progress * 85) + 10));
      self.postMessage({
        type: 'progress',
        stage: 'rendering',
        progress: pct,
        message: `Rendering video locally (${pct}%)...`,
      } satisfies VideoExportWorkerResponse);
    });

    ffmpeg.on('log', ({ message }) => {
      if (logLines.length > 30) logLines.shift();
      logLines.push(message);
    });

    try {
      await ffmpeg.createDir(mountDir);
    } catch {
      // ignore if exists
    }

    await ffmpeg.mount(
      'WORKERFS' as Parameters<FFmpeg['mount']>[0],
      { files: [msg.file] },
      mountDir
    );
    mounted = true;

    if (msg.subtitleFile && subPath) {
      const encoded = new TextEncoder().encode(msg.subtitleFile.content);
      await ffmpeg.writeFile(subPath, encoded);
    }

    const args = buildFfmpegVideoExportArgs({
      videoInputPath: inputPath,
      subtitleInputPath: subPath,
      softSubtitleCodec: msg.subtitleFile?.softCodec ?? null,
      outputPath,
      config: msg.config,
    });

    const exitCode = await ffmpeg.exec(args);
    if (cancelled) return;

    if (exitCode !== 0) {
      const classified = classifyRenderError(
        logLines.join('\n'),
        new Error(`FFmpeg exited with code ${exitCode}`)
      );
      self.postMessage({
        type: 'error',
        ...classified,
      } satisfies VideoExportWorkerResponse);
      return;
    }

    self.postMessage({
      type: 'progress',
      stage: 'finalizing',
      progress: 98,
      message: 'Finalizing exported video...',
    } satisfies VideoExportWorkerResponse);

    const data = await ffmpeg.readFile(outputPath);
    if (typeof data === 'string' || data.byteLength === 0) {
      self.postMessage({
        type: 'error',
        code: 'OUTPUT_INVALID',
        message: 'Exported video output is empty or invalid.',
      } satisfies VideoExportWorkerResponse);
      return;
    }

    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    const mimeType = getContainerMimeType(msg.config.container);

    const workerSelf = self as unknown as {
      postMessage: (
        message: VideoExportWorkerResponse,
        transfer?: Transferable[]
      ) => void;
    };
    workerSelf.postMessage(
      {
        type: 'complete',
        buffer: copy.buffer,
        mimeType,
        sizeBytes: copy.byteLength,
      },
      [copy.buffer]
    );
  } catch (err) {
    if (cancelled) return;
    const classified = classifyRenderError(logLines.join('\n'), err);
    self.postMessage({
      type: 'error',
      ...classified,
    } satisfies VideoExportWorkerResponse);
  } finally {
    if (ffmpegInstance) {
      try {
        await ffmpegInstance.deleteFile(outputPath);
      } catch {
        // ignore
      }
      if (subPath) {
        try {
          await ffmpegInstance.deleteFile(subPath);
        } catch {
          // ignore
        }
      }
      if (mounted) {
        try {
          await ffmpegInstance.unmount(mountDir);
        } catch {
          // ignore
        }
      }
    }
  }
};
