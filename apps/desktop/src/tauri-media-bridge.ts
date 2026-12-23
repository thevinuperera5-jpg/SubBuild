import {
  DesktopAudioExtractor,
  type DesktopAudioBridge,
  type DesktopAudioExtractionResponse,
  DesktopVideoAdapter,
  type DesktopMediaBridge,
  type DesktopProbeResult,
} from '@subly/video-engine';

export interface TauriInvokeFn {
  <T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
}

/**
 * Creates a DesktopMediaBridge backed by Tauri 2 IPC commands.
 * Video files remain on the native filesystem; only metadata is returned.
 */
export function createTauriMediaBridge(
  invoke: TauriInvokeFn
): DesktopMediaBridge {
  return {
    async probeVideoMetadata(
      filePath: string,
      signal?: AbortSignal
    ): Promise<DesktopProbeResult> {
      if (signal?.aborted) {
        throw new Error('Aborted');
      }
      return invoke<DesktopProbeResult>('probe_video_metadata', { filePath });
    },
  };
}

export function createTauriAudioBridge(
  invoke: TauriInvokeFn
): DesktopAudioBridge {
  return {
    async extractAudioFromVideo(params) {
      return invoke<DesktopAudioExtractionResponse>(
        'extract_audio_from_video',
        {
          jobId: params.jobId,
          filePath: params.filePath,
          options: params.options,
          outputFileName: params.outputFileName,
        }
      );
    },
    async cancelAudioExtraction(jobId) {
      await invoke<void>('cancel_audio_extraction', { jobId });
    },
    async cleanupTempAudio(filePath) {
      await invoke<void>('cleanup_temp_audio', { filePath });
    },
  };
}

export function createDesktopVideoAdapter(
  invoke: TauriInvokeFn
): DesktopVideoAdapter {
  return new DesktopVideoAdapter({
    bridge: createTauriMediaBridge(invoke),
  });
}

export function createDesktopAudioExtractor(
  invoke: TauriInvokeFn
): DesktopAudioExtractor {
  return new DesktopAudioExtractor({
    bridge: createTauriAudioBridge(invoke),
  });
}
