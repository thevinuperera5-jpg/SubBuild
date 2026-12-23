import * as React from 'react';
import {
  AlertTriangle,
  AudioLines,
  CheckCircle2,
  Download,
  Loader2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  AUDIO_OUTPUT_FORMATS,
  AUDIO_SAMPLE_RATES,
  type AudioChannelMode,
  type AudioOutputFormat,
  type AudioSampleRate,
  type VideoMetadata,
  formatDuration,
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
import type {
  AudioExtractorAdapter,
  VideoImportInput,
} from '@subly/video-engine';
import { useAudioExtraction } from '../../hooks/useAudioExtraction.js';

export interface AudioExtractionPanelProps {
  video: VideoMetadata | null;
  videoInput: VideoImportInput | null;
  extractor?: AudioExtractorAdapter;
  className?: string;
}

export function AudioExtractionPanel({
  video,
  videoInput,
  extractor,
  className,
}: AudioExtractionPanelProps): React.ReactElement {
  const {
    stage,
    progress,
    statusMessage,
    options,
    extractedAudio,
    error,
    isExtracting,
    updateOptions,
    extractAudio,
    cancelExtraction,
    clearExtractedAudio,
    dismissError,
  } = useAudioExtraction({
    video,
    videoInput,
    ...(extractor ? { extractor } : {}),
  });

  const hasNoAudio = video?.hasAudio === false;
  const canExtract = Boolean(video && videoInput) && !hasNoAudio && !isExtracting;

  return (
    <Card className={cn('w-full border-zinc-800/90 bg-zinc-900/80', className)}>
      <CardHeader className="border-b border-zinc-800/80 pb-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-lg text-zinc-50">
              <AudioLines
                className="h-5 w-5 text-indigo-400"
                aria-hidden="true"
              />
              Media &amp; Local Audio Extraction
            </CardTitle>
            <CardDescription>
              Inspect media streams and extract audio locally before any AI
              transcription. Original video files never leave your device.
            </CardDescription>
          </div>
          <Badge variant="default" className="w-fit gap-1.5 py-1">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Local Processing Only
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 pt-6">
        {!video ? (
          <div
            data-testid="audio-panel-empty"
            className="rounded-lg border border-dashed border-zinc-800 bg-zinc-950/50 px-6 py-8 text-center text-sm text-zinc-400"
          >
            Import a video above to inspect detailed stream metadata and extract
            audio locally.
          </div>
        ) : (
          <>
            {/* Detailed Video & Stream Information */}
            <div
              data-testid="media-details-grid"
              className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4"
            >
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Video Stream Metadata
              </h3>
              <dl className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4 sm:text-sm">
                <div>
                  <dt className="text-zinc-500">Container / Codec</dt>
                  <dd className="mt-0.5 font-medium uppercase text-zinc-200">
                    {video.containerFormat}
                    {video.videoCodec ? ` / ${video.videoCodec}` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Resolution &amp; FPS</dt>
                  <dd className="mt-0.5 font-medium text-zinc-200">
                    {video.width && video.height
                      ? `${video.width} × ${video.height}`
                      : 'Unknown'}
                    {video.frameRate ? ` (${video.frameRate} fps)` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Bitrate</dt>
                  <dd className="mt-0.5 font-medium text-zinc-200">
                    {video.bitrateBps
                      ? `${Math.round(video.bitrateBps / 1000)} kbps`
                      : 'Unknown'}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Audio Availability</dt>
                  <dd className="mt-0.5 font-medium text-zinc-200">
                    {video.hasAudio === false
                      ? 'No Audio'
                      : video.audioTracks.length > 0
                        ? `${video.audioTracks.length} Track(s)`
                        : 'Detected on Extract'}
                  </dd>
                </div>
              </dl>
            </div>

            {hasNoAudio && (
              <Alert variant="destructive" data-testid="no-audio-error">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
                    aria-hidden="true"
                  />
                  <div>
                    <AlertTitle>No Audio Track Detected</AlertTitle>
                    <AlertDescription>
                      This video has no audio stream, so audio cannot be
                      extracted for transcription.
                    </AlertDescription>
                  </div>
                </div>
              </Alert>
            )}

            {/* Audio Track Selection */}
            {video.audioTracks.length > 0 && (
              <div className="space-y-2">
                <label
                  htmlFor="audio-track-select"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Audio Track ({video.audioTracks.length} available)
                </label>
                <select
                  id="audio-track-select"
                  data-testid="audio-track-select"
                  value={options.trackIndex}
                  disabled={isExtracting}
                  onChange={(e) =>
                    updateOptions({ trackIndex: Number(e.target.value) })
                  }
                  className="h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
                >
                  {video.audioTracks.map((track) => (
                    <option key={track.index} value={track.index}>
                      Track {track.index + 1}
                      {track.language ? ` [${track.language.toUpperCase()}]` : ''}
                      {track.title ? ` — ${track.title}` : ''}
                      {track.codec ? ` (${track.codec}` : ' ('}
                      {track.sampleRateHz ? ` ${track.sampleRateHz} Hz` : ''}
                      {track.channels ? ` · ${track.channels}ch` : ''})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Extraction Settings */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="audio-format-select"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Output Format
                </label>
                <select
                  id="audio-format-select"
                  data-testid="audio-format-select"
                  value={options.format}
                  disabled={isExtracting}
                  onChange={(e) =>
                    updateOptions({
                      format: e.target.value as AudioOutputFormat,
                    })
                  }
                  className="h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm uppercase text-zinc-100 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
                >
                  {AUDIO_OUTPUT_FORMATS.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {fmt.toUpperCase()}
                      {fmt === 'wav' ? ' (Recommended)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="audio-samplerate-select"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Sample Rate
                </label>
                <select
                  id="audio-samplerate-select"
                  data-testid="audio-samplerate-select"
                  value={options.sampleRateHz}
                  disabled={isExtracting}
                  onChange={(e) =>
                    updateOptions({
                      sampleRateHz: Number(e.target.value) as AudioSampleRate,
                    })
                  }
                  className="h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
                >
                  {AUDIO_SAMPLE_RATES.map((rate) => (
                    <option key={rate} value={rate}>
                      {(rate / 1000).toFixed(rate === 22050 ? 2 : 0)} kHz
                      {rate === 16000 ? ' (Speech Optimal)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="audio-channels-select"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Channels
                </label>
                <select
                  id="audio-channels-select"
                  data-testid="audio-channels-select"
                  value={options.channels}
                  disabled={isExtracting}
                  onChange={(e) =>
                    updateOptions({
                      channels: e.target.value as AudioChannelMode,
                    })
                  }
                  className="h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
                >
                  <option value="mono">Mono (1 ch · Recommended)</option>
                  <option value="stereo">Stereo (2 ch)</option>
                </select>
              </div>
            </div>

            {/* Action & Progress Row */}
            <div className="flex flex-wrap items-center gap-3">
              <Button
                onClick={() => void extractAudio()}
                disabled={!canExtract}
                data-testid="extract-audio-button"
              >
                {isExtracting ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    Extracting...
                  </>
                ) : (
                  <>
                    <AudioLines className="h-4 w-4" aria-hidden="true" />
                    Extract Audio Locally
                  </>
                )}
              </Button>

              {isExtracting && (
                <Button
                  variant="outline"
                  onClick={cancelExtraction}
                  data-testid="cancel-extraction-button"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  Cancel
                </Button>
              )}
            </div>

            {isExtracting && (
              <div
                role="status"
                aria-live="polite"
                data-testid="extraction-progress"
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

            {/* Extraction Errors */}
            {error && (
              <Alert variant="destructive" data-testid="extraction-error">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
                      aria-hidden="true"
                    />
                    <div>
                      <AlertTitle>
                        {error.code === 'CANCELLED'
                          ? 'Extraction Cancelled'
                          : 'Audio Extraction Failed'}
                      </AlertTitle>
                      <AlertDescription>{error.message}</AlertDescription>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={dismissError}
                    aria-label="Dismiss extraction error"
                    className="h-7 w-7 shrink-0 text-red-300 hover:bg-red-900/40"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </Alert>
            )}

            {/* Extracted Audio Output Preview */}
            {extractedAudio && (
              <div
                data-testid="extracted-audio-card"
                className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className="h-4 w-4 text-emerald-400"
                      aria-hidden="true"
                    />
                    <span className="text-sm font-semibold text-zinc-100">
                      {extractedAudio.fileName}
                    </span>
                    <Badge variant="success" className="uppercase">
                      {extractedAudio.format}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-2">
                    {extractedAudio.objectUrl && (
                      <a
                        href={extractedAudio.objectUrl}
                        download={extractedAudio.fileName}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Save Audio
                      </a>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={clearExtractedAudio}
                      className="text-zinc-400 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Clear
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-zinc-400">
                  <span>Size: {formatFileSize(extractedAudio.sizeBytes)}</span>
                  <span>
                    Sample Rate: {(extractedAudio.sampleRateHz / 1000).toFixed(1)}{' '}
                    kHz
                  </span>
                  <span>
                    Channels: {extractedAudio.channels === 1 ? 'Mono' : 'Stereo'}
                  </span>
                  <span>
                    Duration: {formatDuration(extractedAudio.durationSeconds)}
                  </span>
                  {extractedAudio.language && (
                    <span>Language: {extractedAudio.language.toUpperCase()}</span>
                  )}
                </div>

                {extractedAudio.objectUrl && (
                  <audio
                    controls
                    src={extractedAudio.objectUrl}
                    data-testid="extracted-audio-player"
                    className="w-full"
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
