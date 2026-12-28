import {
  type DesktopEncoderCapabilities,
  type DesktopRenderResponse,
  type DesktopVideoExportBridge,
  DesktopVideoExporter,
} from '@subly/export-engine';
import type { TauriInvokeFn } from './tauri-media-bridge.js';

export function createTauriVideoExportBridge(
  invoke: TauriInvokeFn
): DesktopVideoExportBridge {
  return {
    detectVideoEncoders: () =>
      invoke<DesktopEncoderCapabilities>('detect_video_encoders'),
    checkDiskSpace: (targetDir) =>
      invoke<{ availableBytes: number }>('check_disk_space', { targetDir }),
    renderVideoWithSubtitles: (params) =>
      invoke<DesktopRenderResponse>('render_video_with_subtitles', {
        jobId: params.jobId,
        inputPath: params.inputPath,
        outputFileName: params.outputFileName,
        outputDir: params.outputDir,
        config: params.config,
        subtitleFile: params.subtitleFile,
        preferredEncoder: params.preferredEncoder,
      }),
    cancelVideoExport: (jobId) =>
      invoke<void>('cancel_video_export', { jobId }),
  };
}

export function createDesktopVideoExporter(
  invoke: TauriInvokeFn
): DesktopVideoExporter {
  return new DesktopVideoExporter({
    bridge: createTauriVideoExportBridge(invoke),
  });
}
