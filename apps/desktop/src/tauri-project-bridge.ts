import {
  type DesktopProjectFsBridge,
  DesktopProjectStorage,
} from '@subly/project-manager';
import type { TauriInvokeFn } from './tauri-media-bridge.js';

export function createTauriProjectFsBridge(
  invoke: TauriInvokeFn
): DesktopProjectFsBridge {
  return {
    saveProjectFile: (id, jsonContent) =>
      invoke<void>('save_project_file', { id, jsonContent }),
    loadProjectFile: (id) =>
      invoke<string | null>('load_project_file', { id }),
    listProjectFiles: () =>
      invoke<Array<{ id: string; jsonContent: string; hasRecovery: boolean }>>(
        'list_project_files'
      ),
    deleteProjectFile: (id) => invoke<void>('delete_project_file', { id }),
    saveRecoveryFile: (id, jsonContent) =>
      invoke<void>('save_recovery_file', { id, jsonContent }),
    loadRecoveryFile: (id) =>
      invoke<string | null>('load_recovery_file', { id }),
    clearRecoveryFile: (id) => invoke<void>('clear_recovery_file', { id }),
    loadBackupFile: (id) => invoke<string | null>('load_backup_file', { id }),
  };
}

export function createTauriProjectStorage(
  invoke: TauriInvokeFn
): DesktopProjectStorage {
  return new DesktopProjectStorage(createTauriProjectFsBridge(invoke));
}
