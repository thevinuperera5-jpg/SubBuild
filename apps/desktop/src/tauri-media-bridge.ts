import {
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

export function createDesktopVideoAdapter(
  invoke: TauriInvokeFn
): DesktopVideoAdapter {
  return new DesktopVideoAdapter({
    bridge: createTauriMediaBridge(invoke),
  });
}
