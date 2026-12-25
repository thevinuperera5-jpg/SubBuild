import * as React from 'react';
import {
  Download,
  Info,
  Palette,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  exportSubtitleTrack,
  getStylingLimitations,
} from '@subly/export-engine';
import {
  BUILT_IN_STYLE_PRESETS,
  type SubtitleFormat,
  type SubtitleStyling,
} from '@subly/subtitle-core';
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
} from '@subly/ui';
import { selectActiveTrack, useSubtitleStore } from '../../stores/subtitle-store.js';

const FONT_FAMILY_OPTIONS = [
  {
    label: 'Inter + Multilingual (Sinhala/Tamil/CJK)',
    value:
      'Inter, "Noto Sans Sinhala", "Noto Sans Tamil", "Noto Sans JP", "Noto Sans KR", "Noto Sans SC", system-ui, sans-serif',
  },
  {
    label: 'Noto Sans Multilingual',
    value:
      '"Noto Sans", "Noto Sans Sinhala", "Noto Sans Tamil", "Noto Sans JP", "Noto Sans KR", "Noto Sans SC", sans-serif',
  },
  {
    label: 'Georgia / Serif',
    value:
      'Georgia, "Noto Serif Sinhala", "Noto Serif Tamil", "Noto Serif JP", serif',
  },
  {
    label: 'Arial / Clean Sans',
    value: 'Arial, Helvetica, sans-serif',
  },
  {
    label: 'Monospace',
    value: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
  },
] as const;

export function SubtitleStylingPanel(): React.ReactElement {
  const activeTrack = useSubtitleStore(selectActiveTrack);
  const customPresets = useSubtitleStore((s) => s.customPresets);
  const updateActiveTrackStyling = useSubtitleStore(
    (s) => s.updateActiveTrackStyling
  );
  const applyPresetToActiveTrack = useSubtitleStore(
    (s) => s.applyPresetToActiveTrack
  );
  const saveCustomPreset = useSubtitleStore((s) => s.saveCustomPreset);
  const deleteCustomPreset = useSubtitleStore((s) => s.deleteCustomPreset);

  const [presetName, setPresetName] = React.useState('');
  const [exportFormat, setExportFormat] = React.useState<SubtitleFormat>('ass');

  const s = activeTrack.styling;
  const formatWarnings = getStylingLimitations(exportFormat);

  const handleSavePreset = (event: React.FormEvent): void => {
    event.preventDefault();
    if (!presetName.trim()) return;
    saveCustomPreset(presetName);
    setPresetName('');
  };

  const handleExportStyledTrack = (): void => {
    const exported = exportSubtitleTrack(activeTrack, exportFormat);
    const blob = new Blob([exported.content], { type: exported.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTrack.name.replace(/\s+/g, '_')}.${exported.fileExtension}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card
      data-testid="subtitle-styling-panel"
      className="w-full border-zinc-800/90 bg-zinc-900/80"
    >
      <CardHeader className="border-b border-zinc-800/80 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-lg text-zinc-50">
              <Palette className="h-5 w-5 text-indigo-400" aria-hidden="true" />
              Subtitle Styling &amp; Presets
            </CardTitle>
            <CardDescription>
              Customize typography, colors, effects, and positioning for{' '}
              <span className="font-medium text-zinc-200">
                {activeTrack.name}
              </span>{' '}
              with instant live preview.
            </CardDescription>
          </div>
          <Badge variant="secondary">Track: {activeTrack.language}</Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-6 pt-5">
        {/* Presets */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              <Sparkles className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
              Style Presets
            </h3>
          </div>

          <div className="flex flex-wrap gap-2">
            {BUILT_IN_STYLE_PRESETS.map((preset) => (
              <Button
                key={preset.id}
                variant="outline"
                size="sm"
                onClick={() => applyPresetToActiveTrack(preset)}
                data-testid={`preset-${preset.id}`}
              >
                {preset.name}
              </Button>
            ))}

            {customPresets.map((preset) => (
              <div
                key={preset.id}
                className="inline-flex items-center rounded-lg border border-indigo-500/40 bg-indigo-500/10"
              >
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => applyPresetToActiveTrack(preset)}
                  data-testid={`custom-preset-${preset.name}`}
                  className="h-8 rounded-r-none text-indigo-200"
                >
                  {preset.name}
                </Button>
                <button
                  type="button"
                  onClick={() => deleteCustomPreset(preset.id)}
                  aria-label={`Delete preset ${preset.name}`}
                  className="px-2 text-indigo-300 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleSavePreset}
            className="flex flex-wrap items-center gap-2 pt-1"
          >
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="New custom preset name..."
              aria-label="Custom preset name"
              data-testid="custom-preset-name-input"
              className="h-9 w-56 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
            <Button
              type="submit"
              size="sm"
              variant="secondary"
              disabled={!presetName.trim()}
              data-testid="save-custom-preset-button"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Save Preset
            </Button>
          </form>
        </section>

        {/* Typography, Colors/Effects, Positioning Grid */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* 1. Typography */}
          <section className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Typography
            </h3>

            <div className="space-y-1">
              <label
                htmlFor="style-font-family"
                className="text-xs text-zinc-400"
              >
                Font Family
              </label>
              <select
                id="style-font-family"
                data-testid="style-font-family"
                value={s.fontFamily}
                onChange={(e) =>
                  updateActiveTrackStyling({ fontFamily: e.target.value })
                }
                className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-xs text-zinc-100"
              >
                {FONT_FAMILY_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="style-font-size"
                  className="text-xs text-zinc-400"
                >
                  Size ({s.fontSizePx}px)
                </label>
                <input
                  id="style-font-size"
                  data-testid="style-font-size"
                  type="range"
                  min={12}
                  max={72}
                  value={s.fontSizePx}
                  onChange={(e) =>
                    updateActiveTrackStyling({
                      fontSizePx: Number(e.target.value),
                    })
                  }
                  className="w-full accent-indigo-500"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="style-font-weight"
                  className="text-xs text-zinc-400"
                >
                  Weight
                </label>
                <select
                  id="style-font-weight"
                  data-testid="style-font-weight"
                  value={s.fontWeight}
                  onChange={(e) =>
                    updateActiveTrackStyling({
                      fontWeight: e.target.value as SubtitleStyling['fontWeight'],
                    })
                  }
                  className="h-8 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 text-xs text-zinc-100"
                >
                  <option value="normal">Normal</option>
                  <option value="medium">Medium</option>
                  <option value="semibold">Semibold</option>
                  <option value="bold">Bold</option>
                  <option value="extrabold">Extra Bold</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={s.italic ? 'default' : 'outline'}
                onClick={() => updateActiveTrackStyling({ italic: !s.italic })}
                data-testid="style-italic-toggle"
              >
                Italic
              </Button>
              <Button
                size="sm"
                variant={s.underline ? 'default' : 'outline'}
                onClick={() =>
                  updateActiveTrackStyling({ underline: !s.underline })
                }
                data-testid="style-underline-toggle"
              >
                Underline
              </Button>
              <select
                aria-label="Text alignment"
                data-testid="style-text-align"
                value={s.textAlign}
                onChange={(e) =>
                  updateActiveTrackStyling({
                    textAlign: e.target.value as SubtitleStyling['textAlign'],
                  })
                }
                className="h-8 rounded-md border border-zinc-700 bg-zinc-900 px-2 text-xs text-zinc-100"
              >
                <option value="left">Align Left</option>
                <option value="center">Align Center</option>
                <option value="right">Align Right</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="style-letter-spacing"
                  className="text-xs text-zinc-400"
                >
                  Letter Spacing ({s.letterSpacingPx}px)
                </label>
                <input
                  id="style-letter-spacing"
                  type="range"
                  min={-2}
                  max={12}
                  step={0.5}
                  value={s.letterSpacingPx}
                  onChange={(e) =>
                    updateActiveTrackStyling({
                      letterSpacingPx: Number(e.target.value),
                    })
                  }
                  className="w-full accent-indigo-500"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="style-line-height"
                  className="text-xs text-zinc-400"
                >
                  Line Spacing ({s.lineHeight.toFixed(2)})
                </label>
                <input
                  id="style-line-height"
                  type="range"
                  min={1}
                  max={2.5}
                  step={0.05}
                  value={s.lineHeight}
                  onChange={(e) =>
                    updateActiveTrackStyling({
                      lineHeight: Number(e.target.value),
                    })
                  }
                  className="w-full accent-indigo-500"
                />
              </div>
            </div>
          </section>

          {/* 2. Colors & Effects */}
          <section className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Colors &amp; Effects
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex items-center justify-between rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300">
                <span>Text</span>
                <input
                  type="color"
                  aria-label="Text color"
                  data-testid="style-text-color"
                  value={s.textColor}
                  onChange={(e) =>
                    updateActiveTrackStyling({ textColor: e.target.value })
                  }
                  className="h-6 w-8 cursor-pointer bg-transparent"
                />
              </label>

              <label className="flex items-center justify-between rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300">
                <span>Outline</span>
                <input
                  type="color"
                  aria-label="Outline color"
                  value={s.outlineColor}
                  onChange={(e) =>
                    updateActiveTrackStyling({ outlineColor: e.target.value })
                  }
                  className="h-6 w-8 cursor-pointer bg-transparent"
                />
              </label>

              <label className="flex items-center justify-between rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300">
                <span>Shadow</span>
                <input
                  type="color"
                  aria-label="Shadow color"
                  value={s.shadowColor}
                  onChange={(e) =>
                    updateActiveTrackStyling({ shadowColor: e.target.value })
                  }
                  className="h-6 w-8 cursor-pointer bg-transparent"
                />
              </label>

              <label className="flex items-center justify-between rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300">
                <span>Background</span>
                <input
                  type="color"
                  aria-label="Background color"
                  value={s.backgroundColor}
                  onChange={(e) =>
                    updateActiveTrackStyling({
                      backgroundColor: e.target.value,
                    })
                  }
                  className="h-6 w-8 cursor-pointer bg-transparent"
                />
              </label>
            </div>

            <div className="space-y-2">
              <div className="space-y-1">
                <label
                  htmlFor="style-outline-thickness"
                  className="text-xs text-zinc-400"
                >
                  Outline Thickness ({s.outlineThicknessPx}px)
                </label>
                <input
                  id="style-outline-thickness"
                  type="range"
                  min={0}
                  max={8}
                  step={0.5}
                  value={s.outlineThicknessPx}
                  onChange={(e) =>
                    updateActiveTrackStyling({
                      outlineThicknessPx: Number(e.target.value),
                    })
                  }
                  className="w-full accent-indigo-500"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="style-shadow-intensity"
                  className="text-xs text-zinc-400"
                >
                  Shadow Intensity ({Math.round(s.shadowIntensity * 100)}%)
                </label>
                <input
                  id="style-shadow-intensity"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={s.shadowIntensity}
                  onChange={(e) =>
                    updateActiveTrackStyling({
                      shadowIntensity: Number(e.target.value),
                    })
                  }
                  className="w-full accent-indigo-500"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="style-bg-opacity"
                  className="text-xs text-zinc-400"
                >
                  Background Opacity ({Math.round(s.backgroundOpacity * 100)}%)
                </label>
                <input
                  id="style-bg-opacity"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={s.backgroundOpacity}
                  onChange={(e) =>
                    updateActiveTrackStyling({
                      backgroundOpacity: Number(e.target.value),
                    })
                  }
                  className="w-full accent-indigo-500"
                />
              </div>
            </div>
          </section>

          {/* 3. Positioning */}
          <section className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Positioning &amp; Safe Area
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="style-position"
                  className="text-xs text-zinc-400"
                >
                  Position
                </label>
                <select
                  id="style-position"
                  data-testid="style-position"
                  value={s.position}
                  onChange={(e) =>
                    updateActiveTrackStyling({
                      position: e.target.value as SubtitleStyling['position'],
                    })
                  }
                  className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 text-xs text-zinc-100"
                >
                  <option value="bottom">Bottom</option>
                  <option value="top">Top</option>
                  <option value="middle">Center</option>
                  <option value="custom">Custom</option>
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="style-horizontal-align"
                  className="text-xs text-zinc-400"
                >
                  Horizontal Align
                </label>
                <select
                  id="style-horizontal-align"
                  value={s.horizontalAlign}
                  onChange={(e) =>
                    updateActiveTrackStyling({
                      horizontalAlign: e.target
                        .value as SubtitleStyling['horizontalAlign'],
                    })
                  }
                  className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 text-xs text-zinc-100"
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </div>
            </div>

            {s.position === 'custom' && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="style-custom-x"
                    className="text-xs text-zinc-400"
                  >
                    Custom X ({s.customXPercent}%)
                  </label>
                  <input
                    id="style-custom-x"
                    type="range"
                    min={0}
                    max={100}
                    value={s.customXPercent}
                    onChange={(e) =>
                      updateActiveTrackStyling({
                        customXPercent: Number(e.target.value),
                      })
                    }
                    className="w-full accent-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="style-custom-y"
                    className="text-xs text-zinc-400"
                  >
                    Custom Y ({s.customYPercent}%)
                  </label>
                  <input
                    id="style-custom-y"
                    type="range"
                    min={0}
                    max={100}
                    value={s.customYPercent}
                    onChange={(e) =>
                      updateActiveTrackStyling({
                        customYPercent: Number(e.target.value),
                      })
                    }
                    className="w-full accent-indigo-500"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="style-margin-x"
                  className="text-xs text-zinc-400"
                >
                  Safe Margin X ({s.safeMarginXPercent}%)
                </label>
                <input
                  id="style-margin-x"
                  type="range"
                  min={0}
                  max={25}
                  value={s.safeMarginXPercent}
                  onChange={(e) =>
                    updateActiveTrackStyling({
                      safeMarginXPercent: Number(e.target.value),
                    })
                  }
                  className="w-full accent-indigo-500"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="style-margin-y"
                  className="text-xs text-zinc-400"
                >
                  Safe Margin Y ({s.safeMarginYPercent}%)
                </label>
                <input
                  id="style-margin-y"
                  type="range"
                  min={0}
                  max={25}
                  value={s.safeMarginYPercent}
                  onChange={(e) =>
                    updateActiveTrackStyling({
                      safeMarginYPercent: Number(e.target.value),
                    })
                  }
                  className="w-full accent-indigo-500"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Export Compatibility */}
        <section className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Styled Export Compatibility
              </h3>
              <p className="text-xs text-zinc-500">
                ASS preserves full typography, colors, outlines, shadows, and
                positioning.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Styled export format"
                data-testid="styled-export-format"
                value={exportFormat}
                onChange={(e) =>
                  setExportFormat(e.target.value as SubtitleFormat)
                }
                className="h-9 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-xs font-medium uppercase text-zinc-100"
              >
                <option value="ass">ASS (Full Styling)</option>
                <option value="vtt">WebVTT (Limited)</option>
                <option value="srt">SRT (Plain Text)</option>
              </select>

              <Button
                size="sm"
                variant="outline"
                disabled={activeTrack.cues.length === 0}
                onClick={handleExportStyledTrack}
                data-testid="styled-export-button"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export .{exportFormat}
              </Button>
            </div>
          </div>

          {formatWarnings.length > 0 && (
            <Alert variant="warning" data-testid="export-styling-limitation">
              <div className="flex items-start gap-2">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                  aria-hidden="true"
                />
                <div>
                  <AlertTitle>Format Styling Limitation</AlertTitle>
                  <AlertDescription>{formatWarnings[0]}</AlertDescription>
                </div>
              </div>
            </Alert>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
