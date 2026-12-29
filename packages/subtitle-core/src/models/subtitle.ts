import { z } from 'zod';
import { VideoMetadataSchema } from '@subly/shared';

export const SubtitleFormatSchema = z.enum(['srt', 'vtt', 'ass', 'ssa']);
export type SubtitleFormat = z.infer<typeof SubtitleFormatSchema>;

export const SubtitleTrackTypeSchema = z.enum([
  'original',
  'translation',
  'sdh',
  'custom',
]);
export type SubtitleTrackType = z.infer<typeof SubtitleTrackTypeSchema>;

export const SubtitleCueFormattingSchema = z.object({
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  color: z.string().min(1).optional(),
  alignment: z.enum(['left', 'center', 'right']).optional(),
});
export type SubtitleCueFormatting = z.infer<typeof SubtitleCueFormattingSchema>;

export const SubtitleTranslationRefSchema = z.object({
  sourceTrackId: z.string().min(1),
  sourceCueId: z.string().min(1),
});
export type SubtitleTranslationRef = z.infer<
  typeof SubtitleTranslationRefSchema
>;

export const SubtitleCueSchema = z
  .object({
    id: z.string().min(1),
    startMs: z.number().int().nonnegative(),
    endMs: z.number().int().positive(),
    text: z.string(),
    speaker: z.string().min(1).optional(),
    formatting: SubtitleCueFormattingSchema.optional(),
    confidence: z.number().min(0).max(1).optional(),
    translationRef: SubtitleTranslationRefSchema.optional(),
  })
  .refine((cue) => cue.startMs < cue.endMs, {
    message: 'Subtitle cue startMs must be strictly less than endMs.',
    path: ['endMs'],
  });

export type SubtitleCue = z.infer<typeof SubtitleCueSchema>;

export const SubtitleStylingSchema = z.object({
  fontFamily: z
    .string()
    .min(1)
    .default(
      'Inter, "Noto Sans Sinhala", "Noto Sans Tamil", "Noto Sans JP", "Noto Sans KR", "Noto Sans SC", system-ui, sans-serif'
    ),
  fontSizePx: z.number().int().min(12).max(72).default(22),
  fontWeight: z
    .enum(['normal', 'medium', 'semibold', 'bold', 'extrabold'])
    .default('medium'),
  italic: z.boolean().default(false),
  underline: z.boolean().default(false),
  textAlign: z.enum(['left', 'center', 'right']).default('center'),
  letterSpacingPx: z.number().min(-2).max(12).default(0),
  lineHeight: z.number().min(1).max(2.5).default(1.35),
  textColor: z.string().min(1).default('#ffffff'),
  outlineColor: z.string().min(1).default('#000000'),
  outlineThicknessPx: z.number().min(0).max(8).default(2),
  shadowColor: z.string().min(1).default('#000000'),
  shadowIntensity: z.number().min(0).max(1).default(0.65),
  backgroundColor: z.string().min(1).default('#000000'),
  backgroundOpacity: z.number().min(0).max(1).default(0.72),
  position: z.enum(['bottom', 'top', 'middle', 'custom']).default('bottom'),
  horizontalAlign: z.enum(['left', 'center', 'right']).default('center'),
  verticalAlign: z.enum(['top', 'middle', 'bottom']).default('bottom'),
  customXPercent: z.number().min(0).max(100).default(50),
  customYPercent: z.number().min(0).max(100).default(88),
  safeMarginXPercent: z.number().min(0).max(25).default(5),
  safeMarginYPercent: z.number().min(0).max(25).default(6),
});
export type SubtitleStyling = z.infer<typeof SubtitleStylingSchema>;

export const DEFAULT_SUBTITLE_STYLING: SubtitleStyling =
  SubtitleStylingSchema.parse({});

export const SubtitleTrackSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    language: z.string().min(1).default('en'),
    type: SubtitleTrackTypeSchema.default('original'),
    format: SubtitleFormatSchema.default('srt'),
    visible: z.boolean().default(true),
    locked: z.boolean().default(false),
    cues: z.array(SubtitleCueSchema).default([]),
    styling: SubtitleStylingSchema.default(DEFAULT_SUBTITLE_STYLING),
  })
  .refine(
    (track) => {
      const ids = new Set<string>();
      for (const cue of track.cues) {
        if (ids.has(cue.id)) return false;
        ids.add(cue.id);
      }
      return true;
    },
    {
      message: 'Cue IDs must be unique within a subtitle track.',
      path: ['cues'],
    }
  );

export type SubtitleTrack = z.infer<typeof SubtitleTrackSchema>;

export const SubtitleProjectMetadataSchema = z.object({
  createdAt: z.number().int().nonnegative(),
  appVersion: z.string().default('0.1.0'),
  notes: z.string().optional(),
  thumbnailDataUrl: z.string().nullable().default(null),
});
export type SubtitleProjectMetadata = z.infer<
  typeof SubtitleProjectMetadataSchema
>;

export const ProjectExportPreferencesSchema = z.object({
  format: SubtitleFormatSchema.default('ass'),
  includeStyling: z.boolean().default(true),
});
export type ProjectExportPreferences = z.infer<
  typeof ProjectExportPreferencesSchema
>;

export const SubtitleProjectSchema = z.object({
  id: z.string().min(1),
  schemaVersion: z.number().int().positive().default(1),
  name: z.string().min(1),
  videoRef: VideoMetadataSchema.nullable().default(null),
  videoDurationMs: z.number().int().nonnegative().nullable().default(null),
  tracks: z.array(SubtitleTrackSchema).min(1),
  activeTrackId: z.string().min(1),
  exportPreferences: ProjectExportPreferencesSchema.default({
    format: 'ass',
    includeStyling: true,
  }),
  metadata: SubtitleProjectMetadataSchema,
  updatedAt: z.number().int().nonnegative(),
});
export type SubtitleProject = z.infer<typeof SubtitleProjectSchema>;
