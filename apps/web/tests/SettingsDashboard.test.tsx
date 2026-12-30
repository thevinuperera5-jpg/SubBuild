import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsDashboard } from '../src/features/settings/SettingsDashboard';
import { useSettingsStore } from '../src/stores/settings-store';

describe('SettingsDashboard', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    useSettingsStore.getState().resetStoreForTests();
    await useSettingsStore.getState().loadSettings();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders all 13 settings categories and switches between them', () => {
    render(<SettingsDashboard />);

    expect(screen.getByTestId('settings-dashboard')).toBeTruthy();

    const expectedCategories = [
      'general',
      'appearance',
      'language',
      'ai-providers',
      'transcription',
      'translation',
      'subtitle-defaults',
      'video-processing',
      'export',
      'storage',
      'privacy',
      'shortcuts',
      'about',
    ] as const;

    for (const category of expectedCategories) {
      expect(screen.getByTestId(`settings-nav-${category}`)).toBeTruthy();
    }

    fireEvent.click(screen.getByTestId('settings-nav-about'));
    expect(useSettingsStore.getState().activeCategory).toBe('about');
  });

  it('persists theme switching and updates document root class', async () => {
    render(<SettingsDashboard />);

    fireEvent.click(screen.getByTestId('settings-nav-appearance'));
    const themeSelect = screen.getByTestId('settings-theme-select') as HTMLSelectElement;

    fireEvent.change(themeSelect, { target: { value: 'light' } });

    await waitFor(() => {
      expect(useSettingsStore.getState().settings.appearance.theme).toBe('light');
    });
    expect(document.documentElement.classList.contains('light')).toBe(true);

    fireEvent.change(themeSelect, { target: { value: 'dark' } });

    await waitFor(() => {
      expect(useSettingsStore.getState().settings.appearance.theme).toBe('dark');
    });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('updates language preferences', async () => {
    render(<SettingsDashboard />);

    fireEvent.click(screen.getByTestId('settings-nav-language'));
    const sourceSelect = screen.getByTestId('settings-source-lang-select') as HTMLSelectElement;
    const targetSelect = screen.getByTestId('settings-target-lang-select') as HTMLSelectElement;

    fireEvent.change(sourceSelect, { target: { value: 'si' } });
    fireEvent.change(targetSelect, { target: { value: 'ja' } });

    await waitFor(() => {
      const { language } = useSettingsStore.getState().settings;
      expect(language.preferredSourceLanguage).toBe('si');
      expect(language.preferredTargetLanguage).toBe('ja');
    });
  });

  it('stores masked API key, tests mocked connection, and removes credentials', async () => {
    render(<SettingsDashboard />);

    fireEvent.click(screen.getByTestId('settings-nav-ai-providers'));
    const input = screen.getByTestId('api-key-input-openai-whisper') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'sk-test-fake-key-123456789988' } });
    fireEvent.click(screen.getByTestId('save-key-openai-whisper'));

    await waitFor(() => {
      const masked = screen.getByTestId('masked-key-openai-whisper');
      expect(masked.textContent).toContain('9988');
      expect(masked.textContent).not.toContain('12345678');
    });

    const probeResult = await useSettingsStore.getState().testProvider('openai-whisper', async () => ({
      ok: true,
      message: 'Mocked provider connection ok',
      latencyMs: 12,
    }));
    expect(probeResult.ok).toBe(true);
    expect(probeResult.message).toBe('Mocked provider connection ok');

    fireEvent.click(screen.getByTestId('remove-key-openai-whisper'));

    await waitFor(() => {
      expect(screen.queryByTestId('masked-key-openai-whisper')).toBeNull();
    });

    fireEvent.change(screen.getByTestId('api-key-input-openai-whisper'), {
      target: { value: 'sk-test-another-fake-key-4321' },
    });
    fireEvent.click(screen.getByTestId('save-key-openai-whisper'));

    await waitFor(() => {
      expect(screen.getByTestId('masked-key-openai-whisper')).toBeTruthy();
    });

    fireEvent.click(screen.getByTestId('clear-all-keys-button'));
    await waitFor(() => {
      expect(screen.queryByTestId('masked-key-openai-whisper')).toBeNull();
    });
  });

  it('detects keyboard shortcut conflicts and resets to defaults', async () => {
    render(<SettingsDashboard />);

    fireEvent.click(screen.getByTestId('settings-nav-shortcuts'));
    const muteInput = screen.getByTestId('shortcut-input-mute') as HTMLInputElement;

    fireEvent.change(muteInput, { target: { value: 'Space' } });

    await waitFor(() => {
      expect(screen.getByTestId('shortcut-conflict-alert')).toBeTruthy();
    });

    fireEvent.click(screen.getByTestId('reset-shortcuts-button'));

    await waitFor(() => {
      expect(screen.queryByTestId('shortcut-conflict-alert')).toBeNull();
    });
  });

  it('requires confirmation before clearing temporary files and supports resetting all settings', async () => {
    render(<SettingsDashboard />);

    fireEvent.click(screen.getByTestId('settings-nav-storage'));
    fireEvent.click(screen.getByTestId('request-clear-temp-button'));

    const confirmBtn = screen.getByTestId('confirm-clear-temp-button');
    expect(confirmBtn).toBeTruthy();
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByTestId('settings-notice')).toBeTruthy();
    });

    fireEvent.click(screen.getByTestId('settings-nav-general'));
    fireEvent.click(screen.getByTestId('reset-all-settings-button'));

    await waitFor(() => {
      expect(useSettingsStore.getState().settings.appearance.theme).toBe('dark');
    });
  });
});
