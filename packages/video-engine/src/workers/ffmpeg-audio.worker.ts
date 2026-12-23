import { FFmpeg } from '@ffmpeg/ffmpeg';
import type { AudioExtractionOptions } from '@subly/shared';
import {
  buildFfmpegAudioArgs,
  getAudioOutputMimeType,
} from '../audio/audio-extractor.js';

export type WorkerRequestMessage =
  | {
      type: 'extract';
      file: File;
      options: AudioExtractionOptions;
      outputFileName: string;
    }
  | {
      type: 'cancel';
    };

export type WorkerResponseMessage =
  | {
      type: 'progress';
      stage: 'preparing' | 'extracting' | 'finalizing';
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
      code:
        | 'NO_AUDIO_TRACK'
        | 'UNSUPPORTED_CODEC'
        | 'INSUFFICIENT_DISK_SPACE'
        | 'CANCELLED'
        | 'EXTRACTION_FAILED'
        | 'FFMPEG_UNAVAILABLE';
      message: string;
    };

let ffmpegInstance: FFmpeg | null = null;
let cancelled = false;

async function ensureFfmpegLoaded(): Promise<FFmpeg> {
  if (!ffmpegInstance) {
    ffmpegInstance = new FFmpeg();
  }
  if (!ffmpegInstance.loaded) {
    await ffmpegInstance.load();
  }
  return ffmpegInstance;
}

function classifyFfmpegFailure(logTail: string, err: unknown): {
  code: Extract<WorkerResponseMessage, { type: 'error' }>['code'];
  message: string;
} {
  const lower = `${logTail} ${err instanceof Error ? err.message : String(err)}`.toLowerCase();

  if (
    lower.includes('matches no streams') ||
    lower.includes('does not contain any stream') ||
    lower.includes('stream map')
  ) {
    return {
      code: 'NO_AUDIO_TRACK',
      message: 'Selected audio track was not found in this video file.',
    };
  }
  if (lower.includes('no space left') || lower.includes('enospc')) {
    return {
      code: 'INSUFFICIENT_DISK_SPACE',
      message: 'Insufficient memory or temporary storage to extract audio.',
    };
  }
  if (
    lower.includes('decoder') ||
    lower.includes('unsupported codec') ||
    lower.includes('could not find codec')
  ) {
    return {
      code: 'UNSUPPORTED_CODEC',
      message: 'This audio codec is not supported by FFmpeg.wasm in the browser.',
    };
  }
  return {
    code: 'EXTRACTION_FAILED',
    message:
      err instanceof Error ? err.message : 'FFmpeg.wasm audio extraction failed.',
  };
}

self.onmessage = async (event: MessageEvent<WorkerRequestMessage>) => {
  const msg = event.data;
  if (msg.type === 'cancel') {
    cancelled = true;
    try {
      ffmpegInstance?.terminate();
    } catch {
      // ignore termination errors
    }
    ffmpegInstance = null;
    self.postMessage({
      type: 'error',
      code: 'CANCELLED',
      message: 'Audio extraction was cancelled.',
    } satisfies WorkerResponseMessage);
    return;
  }

  if (msg.type !== 'extract') return;

  cancelled = false;
  const mountDir = '/subly-input';
  const inputPath = `${mountDir}/${msg.file.name}`;
  const outputPath = `/${msg.outputFileName}`;
  const logLines: string[] = [];
  let mounted = false;

  try {
    self.postMessage({
      type: 'progress',
      stage: 'preparing',
      progress: 5,
      message: 'Loading local FFmpeg.wasm engine...',
    } satisfies WorkerResponseMessage);

    const ffmpeg = await ensureFfmpegLoaded();
    if (cancelled) return;

    const onProgress = ({ progress }: { progress: number }): void => {
      if (cancelled) return;
      const pct = Math.min(95, Math.max(10, Math.round(progress * 85) + 10));
      self.postMessage({
        type: 'progress',
        stage: 'extracting',
        progress: pct,
        message: `Extracting audio locally (${pct}%)...`,
      } satisfies WorkerResponseMessage);
    };

    const onLog = ({ message }: { message: string }): void => {
      if (logLines.length > 30) {
        logLines.shift();
      }
      logLines.push(message);
    };

    ffmpeg.on('progress', onProgress);
    ffmpeg.on('log', onLog);

    try {
      await ffmpeg.createDir(mountDir);
    } catch {
      // directory may already exist
    }

    // Mount File via WORKERFS so large videos are streamed without loading into JS heap.
    await ffmpeg.mount('WORKERFS' as Parameters<FFmpeg['mount']>[0], { files: [msg.file] }, mountDir);
    mounted = true;

    const args = buildFfmpegAudioArgs(inputPath, outputPath, msg.options);
    const exitCode = await ffmpeg.exec(args);
    if (cancelled) return;

    if (exitCode !== 0) {
      const failure = classifyFfmpegFailure(logLines.join('\n'), new Error(`FFmpeg exited with code ${exitCode}`));
      self.postMessage({
        type: 'error',
        ...failure,
      } satisfies WorkerResponseMessage);
      return;
    }

    self.postMessage({
      type: 'progress',
      stage: 'finalizing',
      progress: 98,
      message: 'Finalizing local audio file...',
    } satisfies WorkerResponseMessage);

    const fileData = await ffmpeg.readFile(outputPath);
    if (typeof fileData === 'string') {
      throw new Error('Unexpected string output from FFmpeg.wasm');
    }

    const copy = new Uint8Array(fileData.byteLength);
    copy.set(fileData);
    const mimeType = getAudioOutputMimeType(msg.options.format);

    const workerSelf = self as unknown as {
      postMessage: (message: WorkerResponseMessage, transfer?: Transferable[]) => void;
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
    const failure = classifyFfmpegFailure(logLines.join('\n'), err);
    self.postMessage({
      type: 'error',
      ...failure,
    } satisfies WorkerResponseMessage);
  } finally {
    if (ffmpegInstance) {
      try {
        await ffmpegInstance.deleteFile(outputPath);
      } catch {
        // ignore cleanup error
      }
      if (mounted) {
        try {
          await ffmpegInstance.unmount(mountDir);
        } catch {
          // ignore unmount error
        }
      }
    }
  }
};
