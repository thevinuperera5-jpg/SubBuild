import { z } from 'zod';

export const CURRENT_SETTINGS_SCHEMA_VERSION = 1 as const;

export const AppLanguageCodeSchema = z.enum([
  'en',
  'si',
  'ta',
  'ja',
  'ko',
  'zh',
  'hi',
]);
export type AppLanguageCode = z.infer<typeof AppLanguageCodeSchema>;

export interface LanguageCapabilityInfo {
  code: AppLanguageCode;
  label: string;
  nativeLabel: string;
  interfaceSupported: boolean;
  transcriptionSupported: boolean;
  translationSupported: boolean;
}

export const SUPPORTED_LANGUAGES: readonly LanguageCapabilityInfo[] = [
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    interfaceSupported: true,
    transcriptionSupported: true,
    translationSupported: true,
  },
  {
    code: 'si',
    label: 'Sinhala',
    nativeLabel: 'සිංහල',
    interfaceSupported: false,
    transcriptionSupported: true,
    translationSupported: true,
  },
  {
    code: 'ta',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    interfaceSupported: false,
    transcriptionSupported: true,
    translationSupported: true,
  },
  {
    code: 'ja',
    label: 'Japanese',
    nativeLabel: '日本語',
    interfaceSupported: false,
    transcriptionSupported: true,
    translationSupported: true,
  },
  {
    code: 'ko',
    label: 'Korean',
    nativeLabel: '한국어',
    interfaceSupported: false,
    transcriptionSupported: true,
    translationSupported: true,
  },
  {
    code: 'zh',
    label: 'Chinese',
    nativeLabel: '中文',
    interfaceSupported: false,
    transcriptionSupported: true,
    translationSupported: true,
  },
  {
    code: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    interfaceSupported: false,
    transcriptionSupported: true,
    translationSupported: true,
  },
];

export const ThemeModeSchema = z.enum(['dark', 'light', 'system']);
export type ThemeMode = z.infer<typeof ThemeModeSchema>;

export const DensityModeSchema = z.enum(['comfortable', 'compact']);
export type DensityMode = z.infer<typeof DensityModeSchema>;

export const StartupBehaviorSchema = z.enum([
  'restore_last',
  'dashboard',
  'new_project',
]);
export type StartupBehavior = z.infer<typeof StartupBehaviorSchema>;

export const AiProviderConfigSchema = z.object({
  providerId: z.string().min(1),
  displayName: z.string().min(1),
  enabled: z.boolean().default(true),
  endpointUrl: z.string().url().or(z.literal('')).default(''),
  model: z.string().min(1),
  supportsTranscription: z.boolean().default(false),
  supportsTranslation: z.boolean().default(false),
  supportsWordTimestamps: z.boolean().default(false),
  supportsSpeakerDetection: z.boolean().default(false),
  maxAudioMb: z.number().int().positive().nullable().default(null),
  notes: z.string().default(''),
});
export type AiProviderConfig = z.infer<typeof AiProviderConfigSchema>;

export const ShortcutActionIdSchema = z.enum([
  'playPause',
  'mute',
  'fullscreen',
  'seekBack',
  'seekForward',
  'prevFrame',
  'nextFrame',
  'undo',
  'redo',
]);
export type ShortcutActionId = z.infer<typeof ShortcutActionIdSchema>;

export const DEFAULT_KEYBOARD_SHORTCUTS: Record<ShortcutActionId, string> = {
  playPause: 'Space',
  mute: 'M',
  fullscreen: 'F',
  seekBack: 'ArrowLeft',
  seekForward: 'ArrowRight',
  prevFrame: ',',
  nextFrame: '.',
  undo: 'Ctrl+Z',
  redo: 'Ctrl+Shift+Z',
};

export interface ShortcutConflict {
  combo: string;
  actions: ShortcutActionId[];
}

export function normalizeShortcutCombo(raw: string): string {
  return raw
    .trim()
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const lower = part.toLowerCase();
      if (lower === 'ctrl' || lower === 'control') return 'Ctrl';
      if (lower === 'cmd' || lower === 'meta') return 'Cmd';
      if (lower === 'shift') return 'Shift';
      if (lower === 'alt' || lower === 'option') return 'Alt';
      if (lower === 'space' || part === ' ') return 'Space';
      return part.length === 1 ? part.toUpperCase() : part;
    })
    .join('+');
}

export function detectShortcutConflicts(
  shortcuts: Record<ShortcutActionId, string>
): ShortcutConflict[] {
  const byCombo = new Map<string, ShortcutActionId[]>();
  for (const [action, combo] of Object.entries(shortcuts) as Array<
    [ShortcutActionId, string]
  >) {
    const normalized = normalizeShortcutCombo(combo);
    if (!normalized) continue;
    const list = byCombo.get(normalized) ?? [];
    list.push(action);
    byCombo.set(normalized, list);
  }
  const conflicts: ShortcutConflict[] = [];
  for (const [combo, actions] of byCombo.entries()) {
    if (actions.length > 1) {
      conflicts.push({ combo, actions });
    }
  }
  return conflicts;
}

export const SublySettingsSchema = z.object({
  schemaVersion: z.number().int().positive().default(1),
  general: z
    .object({
      appLanguage: z.literal('en').default('en'),
      defaultProjectNameFormat: z
        .string()
        .min(1)
        .default('{videoName} — Subtitles'),
      autosaveEnabled: z.boolean().default(true),
      autosaveIntervalMs: z.number().int().min(200).max(300_000).default(2000),
      defaultDesktopProjectDir: z.string().nullable().default(null),
      startupBehavior: StartupBehaviorSchema.default('restore_last'),
      recentProjectsLimit: z.number().int().min(1).max(50).default(12),
      confirmBeforeDelete: z.boolean().default(true),
      enableNotifications: z.boolean().default(true),
    })
    .default({}),
  appearance: z
    .object({
      theme: ThemeModeSchema.default('dark'),
      interfaceScale: z.number().min(0.8).max(1.3).default(1),
      density: DensityModeSchema.default('comfortable'),
      showSubtitleOverlayByDefault: z.boolean().default(true),
    })
    .default({}),
  language: z
    .object({
      interfaceLanguage: z.literal('en').default('en'),
      preferredSourceLanguage: AppLanguageCodeSchema.default('en'),
      preferredTargetLanguage: AppLanguageCodeSchema.default('si'),
    })
    .default({}),
  aiProviders: z
    .object({
      defaultTranscriptionProviderId: z.string().min(1).default('openai-whisper'),
      defaultTranslationProviderId: z.string().min(1).default('openai-gpt'),
      providers: z.record(AiProviderConfigSchema).default({
        'openai-whisper': {
          providerId: 'openai-whisper',
          displayName: 'OpenAI Audio (Whisper)',
          enabled: true,
          endpointUrl: 'https://api.openai.com/v1',
          model: 'whisper-1',
          supportsTranscription: true,
          supportsTranslation: false,
          supportsWordTimestamps: true,
          supportsSpeakerDetection: false,
          maxAudioMb: 25,
          notes: 'Requires user-provided API key. Max 25 MB per audio chunk.',
        },
        'openai-gpt': {
          providerId: 'openai-gpt',
          displayName: 'OpenAI Chat (Translation)',
          enabled: true,
          endpointUrl: 'https://api.openai.com/v1',
          model: 'gpt-4o-mini',
          supportsTranscription: false,
          supportsTranslation: true,
          supportsWordTimestamps: false,
          supportsSpeakerDetection: false,
          maxAudioMb: null,
          notes: 'Translates subtitle text cues only; never receives video.',
        },
        'deepgram-nova': {
          providerId: 'deepgram-nova',
          displayName: 'Deepgram Nova',
          enabled: false,
          endpointUrl: 'https://api.deepgram.com/v1',
          model: 'nova-2',
          supportsTranscription: true,
          supportsTranslation: false,
          supportsWordTimestamps: true,
          supportsSpeakerDetection: true,
          maxAudioMb: 100,
          notes: 'Supports speaker diarization and word timestamps.',
        },
        'custom-proxy': {
          providerId: 'custom-proxy',
          displayName: 'Self-Hosted / Subly API Proxy',
          enabled: false,
          endpointUrl: 'http://127.0.0.1:3001',
          model: 'default',
          supportsTranscription: true,
          supportsTranslation: true,
          supportsWordTimestamps: true,
          supportsSpeakerDetection: false,
          maxAudioMb: 50,
          notes: 'Routes extracted audio or subtitle text through your own server.',
        },
      }),
    })
    .default({}),
  transcription: z
    .object({
      defaultProviderId: z.string().min(1).default('openai-whisper'),
      sourceLanguage: AppLanguageCodeSchema.default('en'),
      autoDetectLanguage: z.boolean().default(true),
      wordTimestamps: z.boolean().default(true),
      speakerDetection: z.boolean().default(false),
      punctuation: z.boolean().default(true),
      audioFormat: z.enum(['wav', 'mp3', 'm4a', 'flac']).default('wav'),
      sampleRateHz: z
        .union([
          z.literal(16000),
          z.literal(22050),
          z.literal(44100),
          z.literal(48000),
        ])
        .default(16000),
      channels: z.enum(['mono', 'stereo']).default('mono'),
    })
    .default({}),
  translation: z
    .object({
      defaultProviderId: z.string().min(1).default('openai-gpt'),
      targetLanguage: AppLanguageCodeSchema.default('si'),
      style: z.enum(['natural', 'literal', 'concise']).default('natural'),
      tone: z.enum(['conversational', 'formal']).default('conversational'),
      contextAware: z.boolean().default(true),
      optimizeSubtitleLength: z.boolean().default(true),
      terminologyNotes: z.string().default(''),
    })
    .default({}),
  subtitleDefaults: z
    .object({
      fontFamily: z
        .string()
        .min(1)
        .default(
          'Inter, "Noto Sans Sinhala", "Noto Sans Tamil", "Noto Sans JP", "Noto Sans KR", "Noto Sans SC", system-ui, sans-serif'
        ),
      fontSizePx: z.number().int().min(12).max(72).default(22),
      textColor: z.string().min(1).default('#ffffff'),
      outlineColor: z.string().min(1).default('#000000'),
      outlineThicknessPx: z.number().min(0).max(8).default(2),
      shadowColor: z.string().min(1).default('#000000'),
      shadowIntensity: z.number().min(0).max(1).default(0.65),
      backgroundColor: z.string().min(1).default('#000000'),
      backgroundOpacity: z.number().min(0).max(1).default(0.72),
      horizontalAlign: z.enum(['left', 'center', 'right']).default('center'),
      position: z.enum(['bottom', 'top', 'middle']).default('bottom'),
      maxCharsPerLine: z.number().int().min(20).max(80).default(42),
      preferredLineCount: z.union([z.literal(1), z.literal(2)]).default(2),
      defaultDurationMs: z.number().int().min(500).max(15000).default(2500),
    })
    .default({}),
  videoProcessing: z
    .object({
      defaultResolution: z
        .enum(['original', '480p', '720p', '1080p', '1440p', '4k'])
        .default('original'),
      defaultFrameRate: z
        .union([
          z.literal('original'),
          z.literal(24),
          z.literal(25),
          z.literal(30),
          z.literal(50),
          z.literal(60),
        ])
        .default('original'),
      preferredVideoCodec: z.enum(['h264', 'h265', 'vp9']).default('h264'),
      preferredAudioCodec: z
        .enum(['preserve', 'aac', 'opus', 'mp3'])
        .default('preserve'),
      useHardwareAcceleration: z.boolean().default(true),
      cpuFallback: z.boolean().default(true),
      renderQuality: z.enum(['fast', 'balanced', 'high']).default('balanced'),
      tempDir: z.string().nullable().default(null),
      maxConcurrency: z.number().int().min(1).max(4).default(1),
    })
    .default({}),
  exportDefaults: z
    .object({
      defaultSubtitleFormat: z.enum(['srt', 'vtt', 'ass', 'ssa']).default('ass'),
      includeStylingInAss: z.boolean().default(true),
      srtLineBreak: z.enum(['lf', 'crlf']).default('lf'),
      defaultVideoContainer: z.enum(['mp4', 'mkv', 'webm']).default('mp4'),
    })
    .default({}),
  storage: z
    .object({
      enableBackups: z.boolean().default(true),
      maxBackupCount: z.number().int().min(1).max(20).default(5),
      enableCrashRecovery: z.boolean().default(true),
      autoCleanTempFiles: z.boolean().default(true),
    })
    .default({}),
  privacy: z
    .object({
      requireExplicitAudioConsent: z.boolean().default(true),
      requireExplicitTranslationConsent: z.boolean().default(true),
      redactFilenamesInErrors: z.boolean().default(true),
    })
    .default({}),
  shortcuts: z
    .object({
      playPause: z.string().default(DEFAULT_KEYBOARD_SHORTCUTS.playPause),
      mute: z.string().default(DEFAULT_KEYBOARD_SHORTCUTS.mute),
      fullscreen: z.string().default(DEFAULT_KEYBOARD_SHORTCUTS.fullscreen),
      seekBack: z.string().default(DEFAULT_KEYBOARD_SHORTCUTS.seekBack),
      seekForward: z.string().default(DEFAULT_KEYBOARD_SHORTCUTS.seekForward),
      prevFrame: z.string().default(DEFAULT_KEYBOARD_SHORTCUTS.prevFrame),
      nextFrame: z.string().default(DEFAULT_KEYBOARD_SHORTCUTS.nextFrame),
      undo: z.string().default(DEFAULT_KEYBOARD_SHORTCUTS.undo),
      redo: z.string().default(DEFAULT_KEYBOARD_SHORTCUTS.redo),
    })
    .default(DEFAULT_KEYBOARD_SHORTCUTS),
});

export type SublySettings = z.infer<typeof SublySettingsSchema>;

export const DEFAULT_SUBLY_SETTINGS: SublySettings =
  SublySettingsSchema.parse({});

export class SettingsMigrationError extends Error {
  readonly code: 'CORRUPTED_SETTINGS' | 'INCOMPATIBLE_VERSION';

  constructor(
    code: 'CORRUPTED_SETTINGS' | 'INCOMPATIBLE_VERSION',
    message: string
  ) {
    super(message);
    this.name = 'SettingsMigrationError';
    this.code = code;
  }
}

/**
 * Validates and migrates raw settings objects across versions.
 */
export function migrateAndValidateSettings(raw: unknown): SublySettings {
  if (typeof raw !== 'object' || raw === null) {
    throw new SettingsMigrationError(
      'CORRUPTED_SETTINGS',
      'Settings payload is corrupted or not an object.'
    );
  }
  const record = raw as Record<string, unknown>;
  if (
    typeof record.schemaVersion === 'number' &&
    record.schemaVersion > CURRENT_SETTINGS_SCHEMA_VERSION
  ) {
    throw new SettingsMigrationError(
      'INCOMPATIBLE_VERSION',
      `Settings schema version ${record.schemaVersion} is newer than supported version ${CURRENT_SETTINGS_SCHEMA_VERSION}.`
    );
  }

  const parsed = SublySettingsSchema.safeParse({
    ...record,
    schemaVersion: CURRENT_SETTINGS_SCHEMA_VERSION,
  });

  if (!parsed.success) {
    throw new SettingsMigrationError(
      'CORRUPTED_SETTINGS',
      `Invalid settings configuration: ${parsed.error.issues[0]?.message ?? 'Validation failed'}`
    );
  }

  return parsed.data;
}

export function exportSettingsJson(settings: SublySettings): string {
  const validated = SublySettingsSchema.parse(settings);
  return JSON.stringify(validated, null, 2);
}

export function importSettingsJson(rawJson: string): SublySettings {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new SettingsMigrationError(
      'CORRUPTED_SETTINGS',
      'Settings file contains invalid JSON.'
    );
  }
  return migrateAndValidateSettings(parsed);
}
