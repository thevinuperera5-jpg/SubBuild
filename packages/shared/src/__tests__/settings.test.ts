import { describe, expect, it } from 'vitest';
import {
  CURRENT_SETTINGS_SCHEMA_VERSION,
  DEFAULT_KEYBOARD_SHORTCUTS,
  DEFAULT_SUBLY_SETTINGS,
  SUPPORTED_LANGUAGES,
  SettingsMigrationError,
  detectShortcutConflicts,
  exportSettingsJson,
  importSettingsJson,
  migrateAndValidateSettings,
} from '../schemas/settings.js';

describe('@subly/shared settings schema and migration', () => {
  it('provides valid default settings and language capability metadata', () => {
    expect(DEFAULT_SUBLY_SETTINGS.schemaVersion).toBe(
      CURRENT_SETTINGS_SCHEMA_VERSION
    );
    expect(DEFAULT_SUBLY_SETTINGS.appearance.theme).toBe('dark');
    expect(SUPPORTED_LANGUAGES.map((l) => l.code)).toContain('si');
    expect(SUPPORTED_LANGUAGES.map((l) => l.code)).toContain('ta');
  });

  it('migrates partial legacy settings and rejects future versions', () => {
    const migrated = migrateAndValidateSettings({
      appearance: { theme: 'light' },
    });
    expect(migrated.appearance.theme).toBe('light');
    expect(migrated.general.autosaveIntervalMs).toBe(2000);

    expect(() =>
      migrateAndValidateSettings({
        schemaVersion: CURRENT_SETTINGS_SCHEMA_VERSION + 5,
      })
    ).toThrow(SettingsMigrationError);
  });

  it('exports and re-imports settings JSON without secrets', () => {
    const json = exportSettingsJson(DEFAULT_SUBLY_SETTINGS);
    const parsed = importSettingsJson(json);
    expect(parsed).toEqual(DEFAULT_SUBLY_SETTINGS);
  });

  it('detects keyboard shortcut conflicts', () => {
    expect(detectShortcutConflicts(DEFAULT_KEYBOARD_SHORTCUTS)).toEqual([]);
    const conflicts = detectShortcutConflicts({
      ...DEFAULT_KEYBOARD_SHORTCUTS,
      mute: 'space',
    });
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.actions).toContain('playPause');
    expect(conflicts[0]?.actions).toContain('mute');
  });
});
