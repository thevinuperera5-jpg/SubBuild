import { create } from 'zustand';
import {
  type CredentialStorageAdapter,
  type ProviderConnectionProbe,
  type ProviderConnectionResult,
  SessionCredentialStorage,
  testProviderConnection,
} from '@subly/ai-engine';
import {
  BrowserSettingsStorage,
  type SettingsStorageAdapter,
  type StorageUsageInfo,
} from '@subly/project-manager';
import {
  type AiProviderConfig,
  DEFAULT_KEYBOARD_SHORTCUTS,
  DEFAULT_SUBLY_SETTINGS,
  type ShortcutActionId,
  type ShortcutConflict,
  type SublySettings,
  SublySettingsSchema,
  detectShortcutConflicts,
  exportSettingsJson,
  importSettingsJson,
  normalizeShortcutCombo,
} from '@subly/shared';

export type SettingsCategoryId =
  | 'general'
  | 'appearance'
  | 'language'
  | 'ai-providers'
  | 'transcription'
  | 'translation'
  | 'subtitle-defaults'
  | 'video-processing'
  | 'export'
  | 'storage'
  | 'privacy'
  | 'shortcuts'
  | 'about';

export interface CredentialStatusMap {
  [providerId: string]: {
    configured: boolean;
    masked: string | null;
  };
}

export interface SettingsStoreState {
  settings: SublySettings;
  activeCategory: SettingsCategoryId;
  credentialStatus: CredentialStatusMap;
  connectionResults: Record<string, ProviderConnectionResult>;
  storageUsage: StorageUsageInfo | null;
  shortcutConflicts: ShortcutConflict[];
  isLoaded: boolean;
  notice: string | null;
  error: string | null;

  setActiveCategory: (category: SettingsCategoryId) => void;
  loadSettings: () => Promise<void>;
  updateSection: <K extends keyof Omit<SublySettings, 'schemaVersion'>>(
    section: K,
    patch: Partial<SublySettings[K]>
  ) => Promise<void>;
  updateProviderConfig: (
    providerId: string,
    patch: Partial<AiProviderConfig>
  ) => Promise<void>;
  setProviderApiKey: (providerId: string, apiKey: string) => Promise<void>;
  removeProviderApiKey: (providerId: string) => Promise<void>;
  clearAllApiKeys: () => Promise<void>;
  testProvider: (
    providerId: string,
    probe?: ProviderConnectionProbe
  ) => Promise<ProviderConnectionResult>;
  updateShortcut: (action: ShortcutActionId, combo: string) => Promise<void>;
  resetShortcuts: () => Promise<void>;
  refreshStorageUsage: () => Promise<void>;
  clearTemporaryFiles: () => Promise<{ removedFiles: number }>;
  resetAllSettings: () => Promise<void>;
  exportSettings: () => string;
  importSettings: (rawJson: string) => Promise<void>;
  clearNotice: () => void;
  clearError: () => void;
  configureAdaptersForTests: (adapters: {
    settingsStorage?: SettingsStorageAdapter;
    credentialStorage?: CredentialStorageAdapter;
  }) => void;
  resetStoreForTests: () => void;
}

let settingsStorage: SettingsStorageAdapter = new BrowserSettingsStorage();
let credentialStorage: CredentialStorageAdapter = new SessionCredentialStorage();

function applyAppearanceToDocument(settings: SublySettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const theme = settings.appearance.theme;
  const prefersDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;

  const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
  root.classList.toggle('dark', isDark);
  root.classList.toggle('light', !isDark);
  root.style.fontSize = `${Math.round(settings.appearance.interfaceScale * 100)}%`;
}

async function readCredentialStatus(
  settings: SublySettings
): Promise<CredentialStatusMap> {
  const map: CredentialStatusMap = {};
  for (const id of Object.keys(settings.aiProviders.providers)) {
    const masked = await credentialStorage.getMaskedApiKey(id);
    map[id] = { configured: masked !== null, masked };
  }
  return map;
}

export const useSettingsStore = create<SettingsStoreState>((set, get) => ({
  settings: DEFAULT_SUBLY_SETTINGS,
  activeCategory: 'general',
  credentialStatus: {},
  connectionResults: {},
  storageUsage: null,
  shortcutConflicts: [],
  isLoaded: false,
  notice: null,
  error: null,

  setActiveCategory: (category) => set({ activeCategory: category }),

  loadSettings: async () => {
    const loaded = await settingsStorage.loadSettings();
    const credentialStatus = await readCredentialStatus(loaded);
    const storageUsage = await settingsStorage.getStorageUsage();
    applyAppearanceToDocument(loaded);
    set({
      settings: loaded,
      credentialStatus,
      storageUsage,
      shortcutConflicts: detectShortcutConflicts(loaded.shortcuts),
      isLoaded: true,
    });
  },

  updateSection: async (section, patch) => {
    const prev = get().settings;
    const candidate = SublySettingsSchema.parse({
      ...prev,
      [section]: {
        ...prev[section],
        ...patch,
      },
    });
    set({ settings: candidate, error: null });
    if (section === 'appearance') {
      applyAppearanceToDocument(candidate);
    }
    await settingsStorage.saveSettings(candidate);
  },

  updateProviderConfig: async (providerId, patch) => {
    const prev = get().settings;
    const existing = prev.aiProviders.providers[providerId];
    if (!existing) return;

    const candidate = SublySettingsSchema.parse({
      ...prev,
      aiProviders: {
        ...prev.aiProviders,
        providers: {
          ...prev.aiProviders.providers,
          [providerId]: {
            ...existing,
            ...patch,
          },
        },
      },
    });
    set({ settings: candidate, error: null });
    await settingsStorage.saveSettings(candidate);
  },

  setProviderApiKey: async (providerId, apiKey) => {
    try {
      await credentialStorage.setApiKey(providerId, apiKey);
      const masked = await credentialStorage.getMaskedApiKey(providerId);
      set((state) => ({
        credentialStatus: {
          ...state.credentialStatus,
          [providerId]: { configured: masked !== null, masked },
        },
        notice: 'API key stored securely for this session.',
        error: null,
      }));
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to store API key.',
      });
    }
  },

  removeProviderApiKey: async (providerId) => {
    await credentialStorage.removeApiKey(providerId);
    set((state) => ({
      credentialStatus: {
        ...state.credentialStatus,
        [providerId]: { configured: false, masked: null },
      },
      notice: 'API key removed.',
    }));
  },

  clearAllApiKeys: async () => {
    await credentialStorage.clearAllKeys();
    const credentialStatus = await readCredentialStatus(get().settings);
    set({
      credentialStatus,
      connectionResults: {},
      notice: 'All API credentials cleared.',
    });
  },

  testProvider: async (providerId, probe) => {
    const config = get().settings.aiProviders.providers[providerId];
    if (!config) {
      return { ok: false, message: 'Unknown AI provider.' };
    }
    const apiKey = await credentialStorage.getApiKey(providerId);
    const result = await testProviderConnection(config, apiKey, probe);
    set((state) => ({
      connectionResults: {
        ...state.connectionResults,
        [providerId]: result,
      },
    }));
    return result;
  },

  updateShortcut: async (action, combo) => {
    const normalized = normalizeShortcutCombo(combo);
    if (!normalized) return;
    const prev = get().settings;
    const nextShortcuts = {
      ...prev.shortcuts,
      [action]: normalized,
    };
    const conflicts = detectShortcutConflicts(nextShortcuts);
    const candidate = SublySettingsSchema.parse({
      ...prev,
      shortcuts: nextShortcuts,
    });
    await settingsStorage.saveSettings(candidate);
    set({
      settings: candidate,
      shortcutConflicts: conflicts,
      error:
        conflicts.length > 0
          ? `Shortcut conflict detected for "${conflicts[0]?.combo}".`
          : null,
    });
  },

  resetShortcuts: async () => {
    const prev = get().settings;
    const candidate = SublySettingsSchema.parse({
      ...prev,
      shortcuts: DEFAULT_KEYBOARD_SHORTCUTS,
    });
    await settingsStorage.saveSettings(candidate);
    set({
      settings: candidate,
      shortcutConflicts: [],
      error: null,
      notice: 'Keyboard shortcuts reset to defaults.',
    });
  },

  refreshStorageUsage: async () => {
    const storageUsage = await settingsStorage.getStorageUsage();
    set({ storageUsage });
  },

  clearTemporaryFiles: async () => {
    const res = await settingsStorage.clearTemporaryFiles();
    const storageUsage = await settingsStorage.getStorageUsage();
    set({
      storageUsage,
      notice: `Cleared ${res.removedFiles} temporary file(s). Projects and videos were not affected.`,
    });
    return res;
  },

  resetAllSettings: async () => {
    const reset = await settingsStorage.resetSettings();
    applyAppearanceToDocument(reset);
    set({
      settings: reset,
      shortcutConflicts: [],
      error: null,
      notice: 'Settings restored to defaults.',
    });
  },

  exportSettings: () => exportSettingsJson(get().settings),

  importSettings: async (rawJson) => {
    try {
      const imported = importSettingsJson(rawJson);
      await settingsStorage.saveSettings(imported);
      applyAppearanceToDocument(imported);
      set({
        settings: imported,
        shortcutConflicts: detectShortcutConflicts(imported.shortcuts),
        error: null,
        notice: 'Settings imported locally.',
      });
    } catch (err) {
      set({
        error:
          err instanceof Error ? err.message : 'Failed to import settings.',
      });
    }
  },

  clearNotice: () => set({ notice: null }),
  clearError: () => set({ error: null }),

  configureAdaptersForTests: (adapters) => {
    if (adapters.settingsStorage) settingsStorage = adapters.settingsStorage;
    if (adapters.credentialStorage)
      credentialStorage = adapters.credentialStorage;
  },

  resetStoreForTests: () => {
    settingsStorage = new BrowserSettingsStorage();
    credentialStorage = new SessionCredentialStorage();
    set({
      settings: DEFAULT_SUBLY_SETTINGS,
      activeCategory: 'general',
      credentialStatus: {},
      connectionResults: {},
      storageUsage: null,
      shortcutConflicts: [],
      isLoaded: false,
      notice: null,
      error: null,
    });
  },
}));
