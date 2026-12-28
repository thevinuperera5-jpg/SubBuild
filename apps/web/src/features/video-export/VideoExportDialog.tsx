import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Film,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AudioExportCodec,
  SubtitleEmbedMode,
  VideoExportAdapter,
  VideoExportCodec,
  VideoExportContainer,
  VideoExportFrameRate,
  VideoExportResolution,
} from '@subly/export-engine';
import { type VideoMetadata, formatFileSize } from '@subly/shared';
import type { SubtitleTrack } from '@subly/subtitle-core';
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
import type { VideoImportInput } from '@subly/video-engine';
import { useVideoExport } from '../../hooks/useVideoExport.js';

export interface VideoExportDialogProps {
  video: VideoMetadata | null;
  videoInput: VideoImportInput | null;
  tracks: readonly SubtitleTrack[];
  activeTrackId: string;
  exporter?: VideoExportAdapter;
}

export function VideoExportDialog({
  video,
  videoInput,
  tracks,
  activeTrackId,
  exporter,
}: VideoExportDialogProps): React.ReactElement {
  const {
    capabilities,
    config,
    validation,
    estimatedSizeBytes,
    stage,
    progress,
    statusMessage,
    exportedVideo,
    error,
    isRendering,
    updateConfig,
    startExport,
    cancelExport,
    clearExportedVideo,
  } = useVideoExport({
    video,
    videoInput,
    tracks,
    activeTrackId,
    ...(exporter ? { exporter } : {}),
  });

  const allowedCodecs = capabilities.codecsByContainer[config.container] ?? [];

  return (
    <Card
      data-testid="video-export-dialog"
      className="w-full border-zinc-800/90 bg-zinc-900/80"
    >
      <CardHeader className="border-b border-zinc-800/80 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-lg text-zinc-50">
              <Film className="h-5 w-5 text-indigo-400" aria-hidden="true" />
              Export Video with Subtitles
            </CardTitle>
            <CardDescription>
              Render hard-subtitles or embed selectable soft-subtitles locally.
              Your video never leaves this device.
            </CardDescription>
          </div>

          <Badge variant="default" className="gap-1.5 py-1">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Local Rendering ({capabilities.platform})
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        {!video || !videoInput ? (
          <div
            data-testid="video-export-empty"
            className="rounded-lg border border-dashed border-zinc-800 bg-zinc-950/50 px-6 py-8 text-center text-sm text-zinc-400"
          >
            Import a local video file above to configure and render your
            subtitled export.
          </div>
        ) : (
          <>
            {/* Output filename & folder */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="export-filename"
                  className="text-xs font-medium text-zinc-300"
                >
                  Output Filename
                </label>
                <input
                  id="export-filename"
                  data-testid="export-filename-input"
                  type="text"
                  value={config.outputFileName}
                  disabled={isRendering}
                  onChange={(e) =>
                    updateConfig({ outputFileName: e.target.value })
                  }
                  className="h-9 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="export-output-dir"
                  className="text-xs font-medium text-zinc-300"
                >
                  Output Destination
                </label>
                <input
                  id="export-output-dir"
                  data-testid="export-output-dir-input"
                  type="text"
                  value={
                    capabilities.platform === 'browser'
                      ? 'Browser Download (Local Memory/Blob)'
                      : config.outputDir ?? 'Default Downloads Folder'
                  }
                  disabled={capabilities.platform === 'browser' || isRendering}
                  onChange={(e) =>
                    updateConfig({ outputDir: e.target.value || null })
                  }
                  className="h-9 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-300 disabled:opacity-70"
                />
              </div>
            </div>

            {/* Video & Container Settings */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="space-y-1">
                <label
                  htmlFor="export-container"
                  className="text-xs font-medium text-zinc-300"
                >
                  Container
                </label>
                <select
                  id="export-container"
                  data-testid="export-container-select"
                  value={config.container}
                  disabled={isRendering}
                  onChange={(e) =>
                    updateConfig({
                      container: e.target.value as VideoExportContainer,
                    })
                  }
                  className="h-9 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm uppercase text-zinc-100"
                >
                  {capabilities.containers.map((c) => (
                    <option key={c} value={c}>
                      {c.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="export-resolution"
                  className="text-xs font-medium text-zinc-300"
                >
                  Resolution
                </label>
                <select
                  id="export-resolution"
                  data-testid="export-resolution-select"
                  value={config.resolution}
                  disabled={isRendering}
                  onChange={(e) =>
                    updateConfig({
                      resolution: e.target.value as VideoExportResolution,
                    })
                  }
                  className="h-9 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm text-zinc-100"
                >
                  {capabilities.resolutions.map((res) => (
                    <option key={res} value={res}>
                      {res === 'original' ? 'Original' : res.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="export-fps"
                  className="text-xs font-medium text-zinc-300"
                >
                  Frame Rate
                </label>
                <select
                  id="export-fps"
                  data-testid="export-fps-select"
                  value={String(config.frameRate)}
                  disabled={isRendering}
                  onChange={(e) =>
                    updateConfig({
                      frameRate: (e.target.value === 'original'
                        ? 'original'
                        : Number(e.target.value)) as VideoExportFrameRate,
                    })
                  }
                  className="h-9 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm text-zinc-100"
                >
                  {capabilities.frameRates.map((fps) => (
                    <option key={String(fps)} value={String(fps)}>
                      {fps === 'original' ? 'Original' : `${fps} FPS`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="export-codec"
                  className="text-xs font-medium text-zinc-300"
                >
                  Video Codec
                </label>
                <select
                  id="export-codec"
                  data-testid="export-codec-select"
                  value={config.videoCodec}
                  disabled={isRendering}
                  onChange={(e) =>
                    updateConfig({
                      videoCodec: e.target.value as VideoExportCodec,
                    })
                  }
                  className="h-9 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm uppercase text-zinc-100"
                >
                  {allowedCodecs.map((codec) => (
                    <option key={codec} value={codec}>
                      {codec.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Audio & Subtitle Settings */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1">
                <label
                  htmlFor="export-audio-codec"
                  className="text-xs font-medium text-zinc-300"
                >
                  Audio Handling
                </label>
                <select
                  id="export-audio-codec"
                  data-testid="export-audio-select"
                  value={config.audioCodec}
                  disabled={isRendering}
                  onChange={(e) =>
                    updateConfig({
                      audioCodec: e.target.value as AudioExportCodec,
                    })
                  }
                  className="h-9 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm text-zinc-100"
                >
                  <option value="preserve">Preserve Original Audio</option>
                  <option value="aac">AAC ({config.audioBitrateKbps} kbps)</option>
                  <option value="opus">Opus ({config.audioBitrateKbps} kbps)</option>
                  <option value="mp3">MP3 ({config.audioBitrateKbps} kbps)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="export-embed-mode"
                  className="text-xs font-medium text-zinc-300"
                >
                  Subtitle Embedding
                </label>
                <select
                  id="export-embed-mode"
                  data-testid="export-embed-mode-select"
                  value={config.embedMode}
                  disabled={isRendering}
                  onChange={(e) =>
                    updateConfig({
                      embedMode: e.target.value as SubtitleEmbedMode,
                    })
                  }
                  className="h-9 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm text-zinc-100"
                >
                  <option value="hard">Hard-subtitles (Burned In)</option>
                  <option value="soft">Soft-subtitles (Selectable Track)</option>
                  <option value="none">No Subtitles</option>
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="export-track"
                  className="text-xs font-medium text-zinc-300"
                >
                  Subtitle Track
                </label>
                <select
                  id="export-track"
                  data-testid="export-track-select"
                  value={config.trackId ?? ''}
                  disabled={isRendering || config.embedMode === 'none'}
                  onChange={(e) => updateConfig({ trackId: e.target.value })}
                  className="h-9 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm text-zinc-100"
                >
                  {tracks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.language}) · {t.cues.length} cues
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Compatibility Warnings & Validation Errors */}
            {validation.warnings.map((warn) => (
              <Alert
                key={warn}
                variant="warning"
                data-testid="export-compatibility-warning"
              >
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                <AlertTitle>Compatibility Notice</AlertTitle>
                <AlertDescription>{warn}</AlertDescription>
              </Alert>
            ))}

            {!validation.valid && (
              <Alert variant="destructive" data-testid="export-validation-error">
                <AlertTriangle className="h-4 w-4 text-red-400" />
                <AlertTitle>Invalid Export Settings</AlertTitle>
                <AlertDescription>{validation.errors.join(' ')}</AlertDescription>
              </Alert>
            )}

            {/* Action & Estimate Row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-zinc-400">
                {estimatedSizeBytes !== null && (
                  <span data-testid="estimated-export-size">
                    Estimated output size: ~{formatFileSize(estimatedSizeBytes)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {isRendering && (
                  <Button
                    variant="outline"
                    onClick={cancelExport}
                    data-testid="cancel-video-export-button"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    Cancel Export
                  </Button>
                )}
                <Button
                  onClick={() => void startExport()}
                  disabled={!validation.valid || isRendering}
                  data-testid="start-video-export-button"
                >
                  {isRendering ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      Rendering ({progress}%)...
                    </>
                  ) : (
                    <>
                      <Film className="h-4 w-4" aria-hidden="true" />
                      Export Video
                    </>
                  )}
                </Button>
              </div>
            </div>

            {isRendering && (
              <div
                role="status"
                data-testid="video-export-progress"
                className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-950/60 p-4"
              >
                <div className="flex items-center justify-between text-xs text-zinc-300">
                  <span>{statusMessage || `Stage: ${stage}`}</span>
                  <span className="font-mono">{progress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full bg-indigo-500 transition-all duration-200"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            {error && (
              <Alert variant="destructive" data-testid="video-export-error">
                <AlertTriangle className="h-4 w-4 text-red-400" />
                <AlertTitle>
                  {stage === 'cancelled' ? 'Export Cancelled' : 'Export Failed'}
                </AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {exportedVideo && (
              <div
                data-testid="video-export-complete"
                className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <span className="text-sm font-semibold text-zinc-100">
                      {exportedVideo.fileName}
                    </span>
                    <Badge variant="success">
                      {formatFileSize(exportedVideo.sizeBytes)}
                    </Badge>
                    <Badge variant="secondary">{exportedVideo.encoderUsed}</Badge>
                  </div>

                  <div className="flex items-center gap-2">
                    {exportedVideo.objectUrl && (
                      <a
                        href={exportedVideo.objectUrl}
                        download={exportedVideo.fileName}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download Video
                      </a>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={clearExportedVideo}
                    >
                      Clear
                    </Button>
                  </div>
                </div>

                {exportedVideo.objectUrl && (
                  <video
                    controls
                    src={exportedVideo.objectUrl}
                    data-testid="exported-video-preview"
                    className="aspect-video w-full rounded-lg bg-black"
                  />
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
