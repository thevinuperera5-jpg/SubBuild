import { z } from 'zod';
import {
  DEFAULT_SUBTITLE_STYLING,
  type SubtitleStyling,
  SubtitleStylingSchema,
} from './subtitle.js';

export const SubtitleStylePresetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(''),
  isBuiltIn: z.boolean().default(false),
  styling: SubtitleStylingSchema,
});

export type SubtitleStylePreset = z.infer<typeof SubtitleStylePresetSchema>;

export const BUILT_IN_STYLE_PRESETS: readonly SubtitleStylePreset[] = [
  {
    id: 'classic',
    name: 'Classic',
    description: 'Clean white text with subtle dark backdrop.',
    isBuiltIn: true,
    styling: {
      ...DEFAULT_SUBTITLE_STYLING,
    },
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Transparent background with crisp outline.',
    isBuiltIn: true,
    styling: {
      ...DEFAULT_SUBTITLE_STYLING,
      fontSizePx: 20,
      fontWeight: 'medium',
      backgroundOpacity: 0,
      outlineThicknessPx: 2.5,
      shadowIntensity: 0.75,
    },
  },
  {
    id: 'cinematic',
    name: 'Cinematic',
    description: 'Warm cinema-style serif/sans typography with soft shadow.',
    isBuiltIn: true,
    styling: {
      ...DEFAULT_SUBTITLE_STYLING,
      fontFamily:
        'Georgia, "Noto Serif Sinhala", "Noto Serif Tamil", "Noto Serif JP", serif',
      fontSizePx: 24,
      fontWeight: 'normal',
      letterSpacingPx: 0.5,
      textColor: '#f8fafc',
      backgroundOpacity: 0,
      outlineThicknessPx: 1.5,
      shadowIntensity: 0.85,
      safeMarginYPercent: 8,
    },
  },
  {
    id: 'documentary',
    name: 'Documentary',
    description: 'Readable semi-opaque slate bar with left-aligned option.',
    isBuiltIn: true,
    styling: {
      ...DEFAULT_SUBTITLE_STYLING,
      fontSizePx: 20,
      fontWeight: 'semibold',
      backgroundColor: '#09090b',
      backgroundOpacity: 0.82,
      outlineThicknessPx: 0,
      shadowIntensity: 0.3,
    },
  },
  {
    id: 'social-media',
    name: 'Social Media',
    description: 'Bold high-impact centered captions.',
    isBuiltIn: true,
    styling: {
      ...DEFAULT_SUBTITLE_STYLING,
      fontSizePx: 28,
      fontWeight: 'extrabold',
      textColor: '#fde047',
      outlineColor: '#000000',
      outlineThicknessPx: 4,
      shadowIntensity: 0.9,
      backgroundOpacity: 0,
      position: 'middle',
      verticalAlign: 'middle',
    },
  },
  {
    id: 'high-contrast',
    name: 'High Contrast',
    description: 'Accessible high-contrast yellow on solid black.',
    isBuiltIn: true,
    styling: {
      ...DEFAULT_SUBTITLE_STYLING,
      fontSizePx: 24,
      fontWeight: 'bold',
      textColor: '#ffff00',
      backgroundColor: '#000000',
      backgroundOpacity: 0.95,
      outlineThicknessPx: 2,
      shadowIntensity: 0,
    },
  },
];

export function createCustomStylePreset(
  name: string,
  styling: SubtitleStyling
): SubtitleStylePreset {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `preset-${crypto.randomUUID()}`
      : `preset-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  return SubtitleStylePresetSchema.parse({
    id,
    name: name.trim() || 'Custom Preset',
    description: 'User custom preset',
    isBuiltIn: false,
    styling: SubtitleStylingSchema.parse(styling),
  });
}
