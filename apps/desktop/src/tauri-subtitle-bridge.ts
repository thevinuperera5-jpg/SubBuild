import type { TauriInvokeFn } from './tauri-media-bridge.js';

export interface DesktopSubtitleFileBridge {
  saveSubtitleFile: (filePath: string, content: string) => Promise<void>;
  readSubtitleFile: (filePath: string) => Promise<string>;
}

export function createTauriSubtitleFileBridge(
  invoke: TauriInvokeFn
): DesktopSubtitleFileBridge {
  return {
    saveSubtitleFile: (filePath, content) =>
      invoke<void>('save_subtitle_file', { filePath, content }),
    readSubtitleFile: (filePath) =>
      invoke<string>('read_subtitle_file', { filePath }),
  };
}
