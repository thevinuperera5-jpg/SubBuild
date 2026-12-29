import type { SubtitleStyling, SubtitleTrack } from '@subly/subtitle-core';

export interface AssExportOptions {
  playResX?: number;
  playResY?: number;
  variant?: 'ass' | 'ssa';
  includeStyleDefinitions?: boolean;
}

/**
 * Converts #RRGGBB + opacity (0..1) into ASS &HAABBGGRR color format.
 * Note: In ASS, alpha 00 is opaque and FF is fully transparent.
 */
export function hexToAssColor(hex: string, opacity: number = 1): string {
  const cleaned = hex.trim().replace(/^#/, '');
  const fullHex =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => `${c}${c}`)
          .join('')
      : cleaned.padEnd(6, '0').slice(0, 6);

  const r = fullHex.slice(0, 2).toUpperCase();
  const g = fullHex.slice(2, 4).toUpperCase();
  const b = fullHex.slice(4, 6).toUpperCase();

  const clampedOpacity = Math.min(1, Math.max(0, opacity));
  const assAlpha = Math.round((1 - clampedOpacity) * 255)
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();

  return `&H${assAlpha}${b}${g}${r}`;
}

export function formatAssTimestamp(ms: number): string {
  const safe = Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : 0;
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1_000);
  const centis = Math.floor((safe % 1_000) / 10);

  return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

/**
 * Maps horizontalAlign + verticalAlign/position to ASS numpad alignment (1-9).
 */
export function computeAssAlignment(styling: SubtitleStyling): number {
  const hOffset =
    styling.horizontalAlign === 'left'
      ? 1
      : styling.horizontalAlign === 'right'
        ? 3
        : 2;

  const effectiveVertical =
    styling.position === 'top'
      ? 'top'
      : styling.position === 'middle'
        ? 'middle'
        : styling.position === 'bottom'
          ? 'bottom'
          : styling.verticalAlign;

  switch (effectiveVertical) {
    case 'top':
      return hOffset + 6; // 7, 8, 9
    case 'middle':
      return hOffset + 3; // 4, 5, 6
    case 'bottom':
    default:
      return hOffset; // 1, 2, 3
  }
}

function extractPrimaryFontName(fontFamily: string): string {
  const first = fontFamily.split(',')[0] ?? 'Arial';
  return first.trim().replace(/^["']|["']$/g, '') || 'Arial';
}

export function serializeAss(
  track: SubtitleTrack,
  options: AssExportOptions = {}
): string {
  const playResX = options.playResX ?? 1920;
  const playResY = options.playResY ?? 1080;
  const variant = options.variant ?? 'ass';
  const includeStyleDefinitions = options.includeStyleDefinitions ?? true;
  const s = track.styling;

  const fontName = extractPrimaryFontName(s.fontFamily);
  const assFontSize = Math.round((s.fontSizePx * playResY) / 480);
  const primaryColour = hexToAssColor(s.textColor, 1);
  const secondaryColour = primaryColour;
  const outlineColour = hexToAssColor(s.outlineColor, 1);
  const backColour =
    s.backgroundOpacity > 0
      ? hexToAssColor(s.backgroundColor, s.backgroundOpacity)
      : hexToAssColor(s.shadowColor, s.shadowIntensity);

  const bold =
    s.fontWeight === 'semibold' ||
    s.fontWeight === 'bold' ||
    s.fontWeight === 'extrabold'
      ? -1
      : 0;
  const italic = s.italic ? -1 : 0;
  const underline = s.underline ? -1 : 0;
  const borderStyle = s.backgroundOpacity > 0 ? 3 : 1;
  const outline = Number(s.outlineThicknessPx.toFixed(1));
  const shadow = Number((s.shadowIntensity * 4).toFixed(1));
  const alignment = computeAssAlignment(s);
  const marginX = Math.round((s.safeMarginXPercent / 100) * playResX);
  const marginV = Math.round((s.safeMarginYPercent / 100) * playResY);

  const header: string[] = [
    '[Script Info]',
    `Title: ${track.name}`,
    `ScriptType: ${variant === 'ssa' ? 'v4.00' : 'v4.00+'}`,
    `PlayResX: ${playResX}`,
    `PlayResY: ${playResY}`,
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
  ];

  if (includeStyleDefinitions) {
    if (variant === 'ssa') {
      header.push(
        '[V4 Styles]',
        'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, TertiaryColour, BackColour, Bold, Italic, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, AlphaLevel, Encoding',
        `Style: Default,${fontName},${assFontSize},${primaryColour},${secondaryColour},${outlineColour},${backColour},${bold},${italic},${borderStyle},${outline},${shadow},${alignment},${marginX},${marginX},${marginV},0,1`,
        ''
      );
    } else {
      header.push(
        '[V4+ Styles]',
        'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
        `Style: Default,${fontName},${assFontSize},${primaryColour},${secondaryColour},${outlineColour},${backColour},${bold},${italic},${underline},0,100,100,${s.letterSpacingPx},0,${borderStyle},${outline},${shadow},${alignment},${marginX},${marginX},${marginV},1`,
        ''
      );
    }
  }

  header.push(
    '[Events]',
    variant === 'ssa'
      ? 'Format: Marked, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'
      : 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'
  );

  const posPrefix =
    s.position === 'custom'
      ? `{\\pos(${Math.round((s.customXPercent / 100) * playResX)},${Math.round((s.customYPercent / 100) * playResY)})}`
      : '';

  const events = track.cues.map((cue) => {
    const start = formatAssTimestamp(cue.startMs);
    const end = formatAssTimestamp(cue.endMs);
    const speaker = cue.speaker ?? '';
    const text = cue.text.replace(/\r?\n/g, '\\N');
    const prefix = variant === 'ssa' ? 'Marked=0' : '0';
    return `Dialogue: ${prefix},${start},${end},Default,${speaker},0,0,0,,${posPrefix}${text}`;
  });

  return `${[...header, ...events].join('\n')}\n`;
}
