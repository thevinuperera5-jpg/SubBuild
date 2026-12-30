import {
  type DesktopKeychainBridge,
  DesktopKeychainCredentialStorage,
} from '@subly/ai-engine';
import {
  type DesktopSettingsBridge,
  DesktopSettingsStorage,
  type StorageUsageInfo,
} from '@subly/project-manager';
import type { TauriInvokeFn } from './tauri-media-bridge.js';

export function createTauriSettingsBridge(
  invoke: TauriInvokeFn
): DesktopSettingsBridge {
  return {
    loadAppSettings: () => invoke<string | null>('load_app_settings'),
    saveAppSettings: (jsonContent) =>
      invoke<void>('save_app_settings', { jsonContent }),
    getStorageUsage: () => invoke<StorageUsageInfo>('get_storage_usage'),
    clearTempFiles: () => invoke<{ removedFiles: number }>('clear_temp_files'),
  };
}

export function createTauriSettingsStorage(
  invoke: TauriInvokeFn
): DesktopSettingsStorage {
  return new DesktopSettingsStorage(createTauriSettingsBridge(invoke));
}

export function createTauriKeychainBridge(
  invoke: TauriInvokeFn
): DesktopKeychainBridge {
  return {
    storeApiCredential: (providerId, apiKey) =>
      invoke<void>('store_api_credential', { providerId, apiKey }),
    getApiCredential: (providerId) =>
      invoke<string | null>('get_api_credential', { providerId }),
    deleteApiCredential: (providerId) =>
      invoke<void>('delete_api_credential', { providerId }),
    clearAllApiCredentials: () => invoke<void>('clear_all_api_credentials'),
    listApiCredentialIds: () => invoke<string[]>('list_api_credential_ids'),
  };
}

export function createTauriCredentialStorage(
  invoke: TauriInvokeFn
): DesktopKeychainCredentialStorage {
  return new DesktopKeychainCredentialStorage(
    createTauriKeychainBridge(invoke)
  );
}
