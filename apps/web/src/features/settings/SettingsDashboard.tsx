import * as React from 'react';
import {
  AlertTriangle,
  Bot,
  Captions,
  CheckCircle2,
  Download,
  FileOutput,
  Film,
  Globe,
  HardDrive,
  Info,
  KeyRound,
  Keyboard,
  Languages,
  Mic,
  Palette,
  RotateCcw,
  Settings,
  Shield,
  Trash2,
} from 'lucide-react';
import {
  AUDIO_OUTPUT_FORMATS,
  AUDIO_SAMPLE_RATES,
  type AppLanguageCode,
  type AudioChannelMode,
  type AudioOutputFormat,
  type AudioSampleRate,
  SUPPORTED_LANGUAGES,
  type ShortcutActionId,
  type StartupBehavior,
  type ThemeMode,
  formatFileSize,
} from '@subly/shared';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  cn,
} from '@subly/ui';
import {
  type SettingsCategoryId,
  useSettingsStore,
} from '../../stores/settings-store.js';

const CATEGORIES: ReadonlyArray<{
  id: SettingsCategoryId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'general', label: 'General', icon: Settings },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'language', label: 'Language', icon: Globe },
  { id: 'ai-providers', label: 'AI Providers', icon: Bot },
  { id: 'transcription', label: 'Transcription', icon: Mic },
  { id: 'translation', label: 'Translation', icon: Languages },
  { id: 'subtitle-defaults', label: 'Subtitle Defaults', icon: Captions },
  { id: 'video-processing', label: 'Video Processing', icon: Film },
  { id: 'export', label: 'Export', icon: FileOutput },
  { id: 'storage', label: 'Storage', icon: HardDrive },
  { id: 'privacy', label: 'Privacy & Security', icon: Shield },
  { id: 'shortcuts', label: 'Keyboard Shortcuts', icon: Keyboard },
  { id: 'about', label: 'About Subly', icon: Info },
];

const SHORTCUT_LABELS: Record<ShortcutActionId, string> = {
  playPause: 'Play / Pause Video',
  mute: 'Mute / Unmute Audio',
  fullscreen: 'Toggle Fullscreen',
  seekBack: 'Seek Backward (5s)',
  seekForward: 'Seek Forward (5s)',
  prevFrame: 'Previous Frame',
  nextFrame: 'Next Frame',
  undo: 'Undo Subtitle Edit',
  redo: 'Redo Subtitle Edit',
};

export function SettingsDashboard(): React.ReactElement {
  const settings = useSettingsStore((s) => s.settings);
  const activeCategory = useSettingsStore((s) => s.activeCategory);
  const credentialStatus = useSettingsStore((s) => s.credentialStatus);
  const connectionResults = useSettingsStore((s) => s.connectionResults);
  const storageUsage = useSettingsStore((s) => s.storageUsage);
  const shortcutConflicts = useSettingsStore((s) => s.shortcutConflicts);
  const isLoaded = useSettingsStore((s) => s.isLoaded);
  const notice = useSettingsStore((s) => s.notice);
  const error = useSettingsStore((s) => s.error);

  const setActiveCategory = useSettingsStore((s) => s.setActiveCategory);
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const updateSection = useSettingsStore((s) => s.updateSection);
  const updateProviderConfig = useSettingsStore((s) => s.updateProviderConfig);
  const setProviderApiKey = useSettingsStore((s) => s.setProviderApiKey);
  const removeProviderApiKey = useSettingsStore((s) => s.removeProviderApiKey);
  const clearAllApiKeys = useSettingsStore((s) => s.clearAllApiKeys);
  const testProvider = useSettingsStore((s) => s.testProvider);
  const updateShortcut = useSettingsStore((s) => s.updateShortcut);
  const resetShortcuts = useSettingsStore((s) => s.resetShortcuts);
  const clearTemporaryFiles = useSettingsStore((s) => s.clearTemporaryFiles);
  const resetAllSettings = useSettingsStore((s) => s.resetAllSettings);
  const exportSettings = useSettingsStore((s) => s.exportSettings);

  const [keyInputs, setKeyInputs] = React.useState<Record<string, string>>({});
  const [confirmClearTemp, setConfirmClearTemp] = React.useState(false);

  React.useEffect(() => {
    if (!isLoaded) {
      void loadSettings();
    }
  }, [isLoaded, loadSettings]);

  const providers = Object.values(settings.aiProviders.providers);

  const handleExportSettingsFile = (): void => {
    const json = exportSettings();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'subly-settings.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card
      data-testid="settings-dashboard"
      className="w-full border-zinc-800/90 bg-zinc-900/80"
    >
      <CardHeader className="border-b border-zinc-800/80 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-lg text-zinc-50">
              <Settings className="h-5 w-5 text-indigo-400" aria-hidden="true" />
              Application Settings &amp; Preferences
            </CardTitle>
            <CardDescription>
              Configure local storage, appearance, AI providers, credentials,
              subtitle defaults, and privacy controls.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleExportSettingsFile}
              data-testid="export-settings-button"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Settings
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void resetAllSettings()}
              data-testid="reset-all-settings-button"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset All
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-5">
        {notice && (
          <Alert className="mb-4" data-testid="settings-notice">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
        )}

        {error && (
          <Alert variant="destructive" className="mb-4" data-testid="settings-error">
            <AlertTriangle className="h-4 w-4 text-red-400" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
          {/* Sidebar Navigation */}
          <nav
            aria-label="Settings categories"
            className="flex flex-row gap-1 overflow-x-auto pb-2 md:col-span-3 md:flex-col md:overflow-visible md:pb-0"
          >
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  data-testid={`settings-nav-${cat.id}`}
                  className={cn(
                    'flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer sm:text-sm',
                    isActive
                      ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40'
                      : 'text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-100 border border-transparent'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Category Content */}
          <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-950/60 p-5 md:col-span-9">
            {activeCategory === 'general' && (
              <section className="space-y-4" data-testid="settings-panel-general">
                <h3 className="text-sm font-semibold text-zinc-100">
                  General Preferences
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Default Project Name Format</span>
                    <input
                      type="text"
                      value={settings.general.defaultProjectNameFormat}
                      onChange={(e) =>
                        void updateSection('general', {
                          defaultProjectNameFormat: e.target.value,
                        })
                      }
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 text-sm text-zinc-100"
                    />
                  </label>
                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Startup Behavior</span>
                    <select
                      value={settings.general.startupBehavior}
                      onChange={(e) =>
                        void updateSection('general', {
                          startupBehavior: e.target.value as StartupBehavior,
                        })
                      }
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-100"
                    >
                      <option value="restore_last">Restore Last Project</option>
                      <option value="dashboard">Open Project Dashboard</option>
                      <option value="new_project">Start New Project</option>
                    </select>
                  </label>
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-zinc-300">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={settings.general.autosaveEnabled}
                      onChange={(e) =>
                        void updateSection('general', {
                          autosaveEnabled: e.target.checked,
                        })
                      }
                    />
                    Enable Auto-Save
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={settings.general.confirmBeforeDelete}
                      onChange={(e) =>
                        void updateSection('general', {
                          confirmBeforeDelete: e.target.checked,
                        })
                      }
                    />
                    Confirm before deleting projects or cues
                  </label>
                </div>
              </section>
            )}

            {activeCategory === 'appearance' && (
              <section
                className="space-y-4"
                data-testid="settings-panel-appearance"
              >
                <h3 className="text-sm font-semibold text-zinc-100">
                  Appearance &amp; Layout
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Theme</span>
                    <select
                      data-testid="settings-theme-select"
                      value={settings.appearance.theme}
                      onChange={(e) =>
                        void updateSection('appearance', {
                          theme: e.target.value as ThemeMode,
                        })
                      }
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-100"
                    >
                      <option value="dark">Dark</option>
                      <option value="light">Light</option>
                      <option value="system">System</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Interface Scale ({Math.round(settings.appearance.interfaceScale * 100)}%)</span>
                    <input
                      type="range"
                      min={0.85}
                      max={1.25}
                      step={0.05}
                      value={settings.appearance.interfaceScale}
                      onChange={(e) =>
                        void updateSection('appearance', {
                          interfaceScale: Number(e.target.value),
                        })
                      }
                      className="w-full accent-indigo-500"
                    />
                  </label>

                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Density</span>
                    <select
                      value={settings.appearance.density}
                      onChange={(e) =>
                        void updateSection('appearance', {
                          density: e.target.value as 'comfortable' | 'compact',
                        })
                      }
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-100"
                    >
                      <option value="comfortable">Comfortable</option>
                      <option value="compact">Compact</option>
                    </select>
                  </label>
                </div>
              </section>
            )}

            {activeCategory === 'language' && (
              <section
                className="space-y-4"
                data-testid="settings-panel-language"
              >
                <h3 className="text-sm font-semibold text-zinc-100">
                  Language Preferences
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Interface Language</span>
                    <select
                      value={settings.language.interfaceLanguage}
                      disabled
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-300"
                    >
                      <option value="en">English (Available)</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Default Transcription Language</span>
                    <select
                      data-testid="settings-source-lang-select"
                      value={settings.language.preferredSourceLanguage}
                      onChange={(e) =>
                        void updateSection('language', {
                          preferredSourceLanguage: e.target
                            .value as AppLanguageCode,
                        })
                      }
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-100"
                    >
                      {SUPPORTED_LANGUAGES.filter(
                        (l) => l.transcriptionSupported
                      ).map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.label} ({lang.nativeLabel})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Default Translation Language</span>
                    <select
                      data-testid="settings-target-lang-select"
                      value={settings.language.preferredTargetLanguage}
                      onChange={(e) =>
                        void updateSection('language', {
                          preferredTargetLanguage: e.target
                            .value as AppLanguageCode,
                        })
                      }
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-100"
                    >
                      {SUPPORTED_LANGUAGES.filter(
                        (l) => l.translationSupported
                      ).map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.label} ({lang.nativeLabel})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </section>
            )}

            {activeCategory === 'ai-providers' && (
              <section
                className="space-y-4"
                data-testid="settings-panel-ai-providers"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-100">
                      AI Providers &amp; Credential Security
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Web stores API keys in session-only memory (cleared on tab
                      close; never in localStorage or bundles). Desktop uses OS
                      credential storage.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => void clearAllApiKeys()}
                    data-testid="clear-all-keys-button"
                  >
                    Clear All Keys
                  </Button>
                </div>

                <div className="space-y-3">
                  {providers.map((provider) => {
                    const cred = credentialStatus[provider.providerId];
                    const conn = connectionResults[provider.providerId];
                    return (
                      <div
                        key={provider.providerId}
                        data-testid={`provider-card-${provider.providerId}`}
                        className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={provider.enabled}
                              aria-label={`Enable ${provider.displayName}`}
                              onChange={(e) =>
                                void updateProviderConfig(provider.providerId, {
                                  enabled: e.target.checked,
                                })
                              }
                            />
                            <span className="text-sm font-medium text-zinc-100">
                              {provider.displayName}
                            </span>
                            {cred?.configured && (
                              <Badge
                                variant="success"
                                data-testid={`masked-key-${provider.providerId}`}
                              >
                                <KeyRound className="mr-1 h-3 w-3" />
                                {cred.masked}
                              </Badge>
                            )}
                          </div>

                          <div className="flex gap-1.5">
                            {provider.supportsTranscription && (
                              <Badge variant="secondary">STT</Badge>
                            )}
                            {provider.supportsTranslation && (
                              <Badge variant="secondary">Translate</Badge>
                            )}
                          </div>
                        </div>

                        <p className="text-xs text-zinc-400">{provider.notes}</p>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            type="url"
                            aria-label={`${provider.displayName} endpoint`}
                            value={provider.endpointUrl}
                            onChange={(e) =>
                              void updateProviderConfig(provider.providerId, {
                                endpointUrl: e.target.value,
                              })
                            }
                            placeholder="https://api.example.com/v1"
                            className="h-8 rounded border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100"
                          />
                          <div className="flex gap-1.5">
                            <input
                              type="password"
                              aria-label={`${provider.displayName} API key`}
                              data-testid={`api-key-input-${provider.providerId}`}
                              value={keyInputs[provider.providerId] ?? ''}
                              onChange={(e) =>
                                setKeyInputs((prev) => ({
                                  ...prev,
                                  [provider.providerId]: e.target.value,
                                }))
                              }
                              placeholder={
                                cred?.configured
                                  ? 'Update API key...'
                                  : 'Enter API key...'
                              }
                              className="h-8 flex-1 rounded border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100"
                            />
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                const val = keyInputs[provider.providerId] ?? '';
                                if (val.trim()) {
                                  void setProviderApiKey(
                                    provider.providerId,
                                    val
                                  );
                                  setKeyInputs((prev) => ({
                                    ...prev,
                                    [provider.providerId]: '',
                                  }));
                                }
                              }}
                              data-testid={`save-key-${provider.providerId}`}
                            >
                              Save
                            </Button>
                            {cred?.configured && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  void removeProviderApiKey(provider.providerId)
                                }
                                data-testid={`remove-key-${provider.providerId}`}
                              >
                                Remove
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                void testProvider(provider.providerId)
                              }
                              data-testid={`test-provider-${provider.providerId}`}
                            >
                              Test
                            </Button>
                          </div>
                        </div>

                        {conn && (
                          <p
                            className={`text-xs ${
                              conn.ok ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                          >
                            {conn.message}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {activeCategory === 'transcription' && (
              <section
                className="space-y-4"
                data-testid="settings-panel-transcription"
              >
                <h3 className="text-sm font-semibold text-zinc-100">
                  Transcription Defaults
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Audio Format</span>
                    <select
                      value={settings.transcription.audioFormat}
                      onChange={(e) =>
                        void updateSection('transcription', {
                          audioFormat: e.target.value as AudioOutputFormat,
                        })
                      }
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-sm uppercase text-zinc-100"
                    >
                      {AUDIO_OUTPUT_FORMATS.map((f) => (
                        <option key={f} value={f}>
                          {f.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Sample Rate</span>
                    <select
                      value={settings.transcription.sampleRateHz}
                      onChange={(e) =>
                        void updateSection('transcription', {
                          sampleRateHz: Number(
                            e.target.value
                          ) as AudioSampleRate,
                        })
                      }
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-100"
                    >
                      {AUDIO_SAMPLE_RATES.map((r) => (
                        <option key={r} value={r}>
                          {r / 1000} kHz
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Channels</span>
                    <select
                      value={settings.transcription.channels}
                      onChange={(e) =>
                        void updateSection('transcription', {
                          channels: e.target.value as AudioChannelMode,
                        })
                      }
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-100"
                    >
                      <option value="mono">Mono</option>
                      <option value="stereo">Stereo</option>
                    </select>
                  </label>
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-zinc-300">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={settings.transcription.autoDetectLanguage}
                      onChange={(e) =>
                        void updateSection('transcription', {
                          autoDetectLanguage: e.target.checked,
                        })
                      }
                    />
                    Auto-detect language
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={settings.transcription.wordTimestamps}
                      onChange={(e) =>
                        void updateSection('transcription', {
                          wordTimestamps: e.target.checked,
                        })
                      }
                    />
                    Word-level timestamps (where supported)
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={settings.transcription.speakerDetection}
                      onChange={(e) =>
                        void updateSection('transcription', {
                          speakerDetection: e.target.checked,
                        })
                      }
                    />
                    Speaker detection (where supported)
                  </label>
                </div>
              </section>
            )}

            {activeCategory === 'translation' && (
              <section
                className="space-y-4"
                data-testid="settings-panel-translation"
              >
                <h3 className="text-sm font-semibold text-zinc-100">
                  Translation Defaults
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Translation Style</span>
                    <select
                      value={settings.translation.style}
                      onChange={(e) =>
                        void updateSection('translation', {
                          style: e.target.value as
                            | 'natural'
                            | 'literal'
                            | 'concise',
                        })
                      }
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-100"
                    >
                      <option value="natural">Natural</option>
                      <option value="literal">Literal</option>
                      <option value="concise">Concise (Subtitle Fit)</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Tone</span>
                    <select
                      value={settings.translation.tone}
                      onChange={(e) =>
                        void updateSection('translation', {
                          tone: e.target.value as 'conversational' | 'formal',
                        })
                      }
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-100"
                    >
                      <option value="conversational">Conversational</option>
                      <option value="formal">Formal</option>
                    </select>
                  </label>
                </div>
              </section>
            )}

            {activeCategory === 'subtitle-defaults' && (
              <section
                className="space-y-4"
                data-testid="settings-panel-subtitle-defaults"
              >
                <h3 className="text-sm font-semibold text-zinc-100">
                  New Track Subtitle Defaults
                </h3>
                <p className="text-xs text-zinc-400">
                  Applies to newly created subtitle tracks without overwriting
                  existing project styling.
                </p>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Default Font Size ({settings.subtitleDefaults.fontSizePx}px)</span>
                    <input
                      type="range"
                      min={12}
                      max={72}
                      value={settings.subtitleDefaults.fontSizePx}
                      onChange={(e) =>
                        void updateSection('subtitleDefaults', {
                          fontSizePx: Number(e.target.value),
                        })
                      }
                      className="w-full accent-indigo-500"
                    />
                  </label>
                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Max Chars / Line</span>
                    <input
                      type="number"
                      min={20}
                      max={80}
                      value={settings.subtitleDefaults.maxCharsPerLine}
                      onChange={(e) =>
                        void updateSection('subtitleDefaults', {
                          maxCharsPerLine: Number(e.target.value),
                        })
                      }
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-100"
                    />
                  </label>
                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Default Duration (ms)</span>
                    <input
                      type="number"
                      min={500}
                      max={15000}
                      step={100}
                      value={settings.subtitleDefaults.defaultDurationMs}
                      onChange={(e) =>
                        void updateSection('subtitleDefaults', {
                          defaultDurationMs: Number(e.target.value),
                        })
                      }
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-100"
                    />
                  </label>
                </div>
              </section>
            )}

            {activeCategory === 'video-processing' && (
              <section
                className="space-y-4"
                data-testid="settings-panel-video-processing"
              >
                <h3 className="text-sm font-semibold text-zinc-100">
                  Video Processing Preferences
                </h3>
                <div className="flex flex-wrap gap-4 text-xs text-zinc-300">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={settings.videoProcessing.useHardwareAcceleration}
                      onChange={(e) =>
                        void updateSection('videoProcessing', {
                          useHardwareAcceleration: e.target.checked,
                        })
                      }
                    />
                    Prefer hardware acceleration when available (desktop)
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={settings.videoProcessing.cpuFallback}
                      onChange={(e) =>
                        void updateSection('videoProcessing', {
                          cpuFallback: e.target.checked,
                        })
                      }
                    />
                    Automatic CPU fallback
                  </label>
                </div>
              </section>
            )}

            {activeCategory === 'export' && (
              <section
                className="space-y-4"
                data-testid="settings-panel-export"
              >
                <h3 className="text-sm font-semibold text-zinc-100">
                  Export Defaults
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>Default Subtitle Format</span>
                    <select
                      data-testid="settings-export-format-select"
                      value={settings.exportDefaults.defaultSubtitleFormat}
                      onChange={(e) =>
                        void updateSection('exportDefaults', {
                          defaultSubtitleFormat: e.target.value as
                            | 'srt'
                            | 'vtt'
                            | 'ass'
                            | 'ssa',
                        })
                      }
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-sm uppercase text-zinc-100"
                    >
                      <option value="ass">ASS</option>
                      <option value="srt">SRT</option>
                      <option value="vtt">VTT</option>
                      <option value="ssa">SSA</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-xs text-zinc-400">
                    <span>SRT Line Endings</span>
                    <select
                      value={settings.exportDefaults.srtLineBreak}
                      onChange={(e) =>
                        void updateSection('exportDefaults', {
                          srtLineBreak: e.target.value as 'lf' | 'crlf',
                        })
                      }
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-sm text-zinc-100"
                    >
                      <option value="lf">LF (\n)</option>
                      <option value="crlf">CRLF (\r\n)</option>
                    </select>
                  </label>
                </div>
              </section>
            )}

            {activeCategory === 'storage' && (
              <section
                className="space-y-4"
                data-testid="settings-panel-storage"
              >
                <h3 className="text-sm font-semibold text-zinc-100">
                  Local Storage &amp; Temporary Files
                </h3>
                {storageUsage && (
                  <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 text-xs text-zinc-300 space-y-1">
                    <p>Location: {storageUsage.locationLabel}</p>
                    <p>Saved Projects: {storageUsage.projectCount}</p>
                    <p>
                      Temporary / Recovery Files: {storageUsage.tempFileCount} (
                      {formatFileSize(storageUsage.tempBytes)})
                    </p>
                  </div>
                )}

                {!confirmClearTemp ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmClearTemp(true)}
                    data-testid="request-clear-temp-button"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear Temporary Files
                  </Button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-950/20 p-3 text-xs text-amber-200">
                    <span>
                      Clear temporary/recovery files? Saved projects and
                      original videos will not be deleted.
                    </span>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={async () => {
                        await clearTemporaryFiles();
                        setConfirmClearTemp(false);
                      }}
                      data-testid="confirm-clear-temp-button"
                    >
                      Confirm Clear
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setConfirmClearTemp(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                )}
              </section>
            )}

            {activeCategory === 'privacy' && (
              <section
                className="space-y-3 text-xs text-zinc-300"
                data-testid="settings-panel-privacy"
              >
                <h3 className="text-sm font-semibold text-zinc-100">
                  Privacy &amp; Data Handling
                </h3>
                <Alert>
                  <Shield className="h-4 w-4 text-indigo-400" />
                  <AlertTitle>Local-First Architecture</AlertTitle>
                  <AlertDescription className="space-y-1.5 text-xs">
                    <p>
                      • Original video files remain strictly on your device and
                      are never uploaded.
                    </p>
                    <p>
                      • Extracted audio is only sent to an AI transcription
                      provider when you explicitly trigger transcription.
                    </p>
                    <p>
                      • Cloud AI providers process extracted audio or subtitle
                      text on their servers according to your selected provider
                      terms.
                    </p>
                  </AlertDescription>
                </Alert>
              </section>
            )}

            {activeCategory === 'shortcuts' && (
              <section
                className="space-y-4"
                data-testid="settings-panel-shortcuts"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-zinc-100">
                    Keyboard Shortcuts
                  </h3>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void resetShortcuts()}
                    data-testid="reset-shortcuts-button"
                  >
                    Reset to Defaults
                  </Button>
                </div>

                {shortcutConflicts.length > 0 && (
                  <Alert variant="warning" data-testid="shortcut-conflict-alert">
                    <AlertTriangle className="h-4 w-4 text-amber-400" />
                    <AlertDescription className="text-xs">
                      Conflict detected for shortcut{' '}
                      <strong>{shortcutConflicts[0]?.combo}</strong>.
                    </AlertDescription>
                  </Alert>
                )}

                <div className="space-y-2">
                  {(
                    Object.keys(SHORTCUT_LABELS) as Array<ShortcutActionId>
                  ).map((action) => (
                    <div
                      key={action}
                      className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-900/50 px-3 py-2 text-xs"
                    >
                      <span className="text-zinc-200">
                        {SHORTCUT_LABELS[action]}
                      </span>
                      <input
                        type="text"
                        aria-label={SHORTCUT_LABELS[action]}
                        data-testid={`shortcut-input-${action}`}
                        value={settings.shortcuts[action]}
                        onChange={(e) =>
                          void updateShortcut(action, e.target.value)
                        }
                        className="h-7 w-32 rounded border border-zinc-700 bg-zinc-950 px-2 text-center font-mono text-xs text-zinc-100"
                      />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {activeCategory === 'about' && (
              <section
                className="space-y-2 text-xs text-zinc-300"
                data-testid="settings-panel-about"
              >
                <h3 className="text-sm font-semibold text-zinc-100">
                  About Subly
                </h3>
                <p>
                  Subly v0.1.0 — Privacy-focused, local-first AI subtitle
                  creator &amp; translator.
                </p>
                <p className="text-zinc-400">
                  No centralized user database. Projects, media files, and
                  subtitles stay on your device.
                </p>
              </section>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
