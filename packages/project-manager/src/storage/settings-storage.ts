import {
  DEFAULT_SUBLY_SETTINGS,
  type SublySettings,
  SublySettingsSchema,
  migrateAndValidateSettings,
} from '@subly/shared';
import type { KeyValueStorage } from './local-project-storage.js';

export interface StorageUsageInfo {
  platform: 'browser' | 'desktop';
  locationLabel: string;
  projectCount: number;
  tempFileCount: number;
  tempBytes: number;
}

export interface SettingsStorageAdapter {
  loadSettings(): Promise<SublySettings>;
  saveSettings(settings: SublySettings): Promise<void>;
  resetSettings(): Promise<SublySettings>;
  getStorageUsage(): Promise<StorageUsageInfo>;
  clearTemporaryFiles(): Promise<{ removedFiles: number }>;
}

const SETTINGS_KEY = 'subly:app-settings';

function getDefaultLocalStorage(): KeyValueStorage | null {
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    try {
      const ls = globalThis.localStorage as unknown as
        | Partial<KeyValueStorage>
        | undefined;
      if (
        ls &&
        typeof ls.getItem === 'function' &&
        typeof ls.setItem === 'function' &&
        typeof ls.removeItem === 'function'
      ) {
        return ls as KeyValueStorage;
      }
      return null;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Browser local settings storage.
 * Stores non-secret preferences locally (never stores API keys).
 */
export class BrowserSettingsStorage implements SettingsStorageAdapter {
  private readonly kv: KeyValueStorage | null;

  constructor(kv?: KeyValueStorage | null) {
    this.kv = kv === undefined ? getDefaultLocalStorage() : kv;
  }

  async loadSettings(): Promise<SublySettings> {
    if (!this.kv) return DEFAULT_SUBLY_SETTINGS;
    const raw = this.kv.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SUBLY_SETTINGS;
    try {
      return migrateAndValidateSettings(JSON.parse(raw));
    } catch {
      return DEFAULT_SUBLY_SETTINGS;
    }
  }

  async saveSettings(settings: SublySettings): Promise<void> {
    if (!this.kv) return;
    const validated = SublySettingsSchema.parse(settings);
    this.kv.setItem(SETTINGS_KEY, JSON.stringify(validated));
  }

  async resetSettings(): Promise<SublySettings> {
    if (this.kv) {
      this.kv.removeItem(SETTINGS_KEY);
    }
    return DEFAULT_SUBLY_SETTINGS;
  }

  async getStorageUsage(): Promise<StorageUsageInfo> {
    let projectCount = 0;
    let tempFileCount = 0;
    let tempBytes = 0;

    if (this.kv && typeof this.kv.length === 'number' && typeof this.kv.key === 'function') {
      for (let i = 0; i < this.kv.length; i += 1) {
        const k = this.kv.key(i);
        if (!k) continue;
        if (k.startsWith('subly:project:')) projectCount += 1;
        if (k.startsWith('subly:recovery:')) {
          tempFileCount += 1;
          tempBytes += (this.kv.getItem(k) ?? '').length * 2;
        }
      }
    }

    return {
      platform: 'browser',
      locationLabel: 'Browser IndexedDB & LocalStorage (Device Only)',
      projectCount,
      tempFileCount,
      tempBytes,
    };
  }

  async clearTemporaryFiles(): Promise<{ removedFiles: number }> {
    let removedFiles = 0;
    if (this.kv && typeof this.kv.length === 'number' && typeof this.kv.key === 'function') {
      const keysToRemove: string[] = [];
      for (let i = 0; i < this.kv.length; i += 1) {
        const k = this.kv.key(i);
        if (k && k.startsWith('subly:recovery:')) {
          keysToRemove.push(k);
        }
      }
      for (const k of keysToRemove) {
        this.kv.removeItem(k);
        removedFiles += 1;
      }
    }
    return { removedFiles };
  }
}

export interface DesktopSettingsBridge {
  loadAppSettings: () => Promise<string | null>;
  saveAppSettings: (jsonContent: string) => Promise<void>;
  getStorageUsage: () => Promise<StorageUsageInfo>;
  clearTempFiles: () => Promise<{ removedFiles: number }>;
}

export class DesktopSettingsStorage implements SettingsStorageAdapter {
  private readonly bridge: DesktopSettingsBridge;

  constructor(bridge: DesktopSettingsBridge) {
    this.bridge = bridge;
  }

  async loadSettings(): Promise<SublySettings> {
    const raw = await this.bridge.loadAppSettings();
    if (!raw) return DEFAULT_SUBLY_SETTINGS;
    try {
      return migrateAndValidateSettings(JSON.parse(raw));
    } catch {
      return DEFAULT_SUBLY_SETTINGS;
    }
  }

  async saveSettings(settings: SublySettings): Promise<void> {
    const validated = SublySettingsSchema.parse(settings);
    await this.bridge.saveAppSettings(JSON.stringify(validated, null, 2));
  }

  async resetSettings(): Promise<SublySettings> {
    await this.saveSettings(DEFAULT_SUBLY_SETTINGS);
    return DEFAULT_SUBLY_SETTINGS;
  }

  async getStorageUsage(): Promise<StorageUsageInfo> {
    return this.bridge.getStorageUsage();
  }

  async clearTemporaryFiles(): Promise<{ removedFiles: number }> {
    return this.bridge.clearTempFiles();
  }
}
