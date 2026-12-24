import * as React from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Film,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  Subtitles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  PLAYBACK_SPEEDS,
  type PlaybackSpeed,
  type VideoMetadata,
  formatPlaybackTime,
} from '@subly/shared';
import type { SubtitleCue, SubtitleStyling } from '@subly/subtitle-core';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  cn,
} from '@subly/ui';
import { useVideoPlayback } from '../../hooks/useVideoPlayback.js';

export interface VideoPlayerProps {
  video: VideoMetadata | null;
  convertDesktopFileSrc?: (filePath: string) => string;
  activeCues?: readonly SubtitleCue[];
  subtitleStyling?: SubtitleStyling;
  subtitlesVisible?: boolean;
  onToggleSubtitles?: () => void;
  onTimeUpdateMs?: (timeMs: number) => void;
  seekRequest?: { timeMs: number; nonce: number } | null;
  className?: string;
}

export function VideoPlayer({
  video,
  convertDesktopFileSrc,
  activeCues,
  subtitleStyling,
  subtitlesVisible = true,
  onToggleSubtitles,
  onTimeUpdateMs,
  seekRequest,
  className,
}: VideoPlayerProps): React.ReactElement {
  const {
    videoRef,
    containerRef,
    source,
    state,
    togglePlay,
    seek,
    beginScrub,
    endScrub,
    stepFrame,
    setVolume,
    toggleMute,
    setPlaybackRate,
    toggleFullscreen,
    retry,
    dismissError,
  } = useVideoPlayback({
    video,
    ...(convertDesktopFileSrc ? { convertDesktopFileSrc } : {}),
    ...(onTimeUpdateMs ? { onTimeUpdateMs } : {}),
    ...(seekRequest !== undefined ? { seekRequest } : {}),
  });

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'SELECT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }

    if (source.kind !== 'ready') return;

    switch (event.key) {
      case ' ':
      case 'k':
      case 'K':
        event.preventDefault();
        void togglePlay();
        break;
      case 'm':
      case 'M':
        event.preventDefault();
        toggleMute();
        break;
      case 'f':
      case 'F':
        event.preventDefault();
        void toggleFullscreen();
        break;
      case 'ArrowLeft':
        event.preventDefault();
        seek(state.currentTime - 5);
        break;
      case 'ArrowRight':
        event.preventDefault();
        seek(state.currentTime + 5);
        break;
      case ',':
        event.preventDefault();
        stepFrame(-1);
        break;
      case '.':
        event.preventDefault();
        stepFrame(1);
        break;
    }
  };

  const handleSeekChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ): void => {
    const nextTime = Number(event.target.value);
    seek(nextTime);
  };

  const handleVolumeChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ): void => {
    setVolume(Number(event.target.value));
  };

  const handleSpeedChange = (
    event: React.ChangeEvent<HTMLSelectElement>
  ): void => {
    setPlaybackRate(Number(event.target.value) as PlaybackSpeed);
  };

  const controlsDisabled = source.kind !== 'ready' || Boolean(state.error);
  const maxDuration = state.duration > 0 ? state.duration : 0;

  return (
    <Card
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      data-testid="video-player-card"
      aria-label="Video player workspace"
      className={cn(
        'w-full overflow-hidden border-zinc-800/90 bg-zinc-900/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500',
        className
      )}
    >
      <CardHeader className="border-b border-zinc-800/80 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <Film className="h-4 w-4 text-indigo-400" aria-hidden="true" />
            <span className="truncate">
              {video ? video.name : 'Video Preview'}
            </span>
          </CardTitle>

          <div className="flex items-center gap-2">
            {state.audioStatus === 'unavailable' && (
              <Badge variant="warning" data-testid="no-audio-badge">
                No Audio Track
              </Badge>
            )}
            {video && (
              <Badge variant="secondary" className="uppercase">
                {video.containerFormat}
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 p-4 sm:p-6">
        {/* Central 16:9 preview viewport */}
        <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-zinc-800 bg-black">
          <video
            ref={videoRef}
            playsInline
            preload="metadata"
            onClick={() => {
              if (!controlsDisabled) {
                void togglePlay();
              }
            }}
            data-testid="video-player-element"
            className={cn(
              'h-full w-full object-contain',
              source.kind !== 'ready' && 'hidden'
            )}
          />

          {source.kind === 'none' && (
            <div
              data-testid="video-player-empty"
              className="flex h-full w-full flex-col items-center justify-center gap-2 px-6 text-center text-zinc-400"
            >
              <Film className="h-10 w-10 text-zinc-600" aria-hidden="true" />
              <p className="text-sm font-medium text-zinc-300">
                No video loaded
              </p>
              <p className="text-xs text-zinc-500">
                Import a local video file to preview and inspect playback.
              </p>
            </div>
          )}

          {source.kind === 'unavailable' && (
            <div
              data-testid="video-player-unavailable"
              className="flex h-full w-full flex-col items-center justify-center gap-2 px-6 text-center"
            >
              <AlertTriangle
                className="h-9 w-9 text-amber-400"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-zinc-200">
                Preview Unavailable
              </p>
              <p className="max-w-md text-xs text-zinc-400">{source.reason}</p>
            </div>
          )}

          {source.kind === 'ready' && state.isLoading && !state.error && (
            <div
              role="status"
              aria-label="Loading video"
              data-testid="video-player-loading"
              className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50 backdrop-blur-[1px]"
            >
              <Loader2
                className="h-9 w-9 animate-spin text-indigo-400"
                aria-hidden="true"
              />
            </div>
          )}

          {subtitlesVisible && activeCues && activeCues.length > 0 && (
            <div
              data-testid="video-subtitle-overlay"
              className={cn(
                'pointer-events-none absolute inset-x-4 flex flex-col items-center gap-1 text-center',
                subtitleStyling?.position === 'top'
                  ? 'top-5'
                  : subtitleStyling?.position === 'middle'
                    ? 'top-1/2 -translate-y-1/2'
                    : 'bottom-6'
              )}
            >
              {activeCues.map((cue) => (
                <p
                  key={cue.id}
                  style={{
                    color: subtitleStyling?.textColor ?? '#ffffff',
                    fontSize: subtitleStyling?.fontSizePx
                      ? `${subtitleStyling.fontSizePx}px`
                      : undefined,
                    backgroundColor: 'rgba(0, 0, 0, 0.72)',
                  }}
                  className="max-w-3xl whitespace-pre-line rounded-md px-3 py-1.5 text-base font-medium leading-snug text-white shadow-lg sm:text-lg"
                >
                  {cue.text}
                </p>
              ))}
            </div>
          )}

          {state.error && (
            <div
              data-testid="video-player-error"
              className="absolute inset-0 flex items-center justify-center bg-black/80 p-4"
            >
              <Alert variant="destructive" className="max-w-md">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
                      aria-hidden="true"
                    />
                    <div className="space-y-2">
                      <AlertTitle>Playback Error</AlertTitle>
                      <AlertDescription>{state.error.message}</AlertDescription>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={retry}
                        className="mt-1"
                      >
                        Retry
                      </Button>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={dismissError}
                    aria-label="Dismiss playback error"
                    className="h-7 w-7 shrink-0 text-red-300 hover:bg-red-900/40"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </Alert>
            </div>
          )}
        </div>

        {/* Timeline progress / seek bar */}
        <div className="space-y-1.5">
          <input
            type="range"
            min={0}
            max={maxDuration}
            step={0.05}
            value={Math.min(state.currentTime, maxDuration)}
            disabled={controlsDisabled || maxDuration === 0}
            onMouseDown={beginScrub}
            onTouchStart={beginScrub}
            onChange={handleSeekChange}
            onMouseUp={(e) =>
              endScrub(Number((e.target as HTMLInputElement).value))
            }
            onTouchEnd={(e) =>
              endScrub(Number((e.target as HTMLInputElement).value))
            }
            aria-label="Seek video position"
            data-testid="video-seek-bar"
            className="h-2 w-full cursor-pointer accent-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
          />

          <div className="flex items-center justify-between text-xs font-mono text-zinc-400">
            <span data-testid="video-current-time">
              {formatPlaybackTime(state.currentTime)}
            </span>
            <span data-testid="video-duration">
              {formatPlaybackTime(state.duration)}
            </span>
          </div>
        </div>

        {/* Playback toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3 py-2.5">
          {/* Transport controls */}
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              disabled={controlsDisabled}
              onClick={() => stepFrame(-1)}
              aria-label="Previous frame"
              title="Previous frame (,)"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>

            <Button
              variant="default"
              size="sm"
              disabled={controlsDisabled}
              onClick={() => void togglePlay()}
              aria-label={
                state.isEnded
                  ? 'Replay video'
                  : state.isPlaying
                    ? 'Pause video'
                    : 'Play video'
              }
              data-testid="video-play-toggle"
            >
              {state.isEnded ? (
                <>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Replay</span>
                </>
              ) : state.isPlaying ? (
                <>
                  <Pause className="h-4 w-4" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>Play</span>
                </>
              )}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              disabled={controlsDisabled}
              onClick={() => stepFrame(1)}
              aria-label="Next frame"
              title="Next frame (.)"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          {/* Volume, speed, fullscreen */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                disabled={controlsDisabled}
                onClick={toggleMute}
                aria-label={state.isMuted ? 'Unmute audio' : 'Mute audio'}
                data-testid="video-mute-toggle"
              >
                {state.isMuted || state.volume === 0 ? (
                  <VolumeX className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={state.isMuted ? 0 : state.volume}
                disabled={controlsDisabled}
                onChange={handleVolumeChange}
                aria-label="Audio volume"
                data-testid="video-volume-slider"
                className="h-1.5 w-20 cursor-pointer accent-indigo-500 disabled:cursor-not-allowed disabled:opacity-40 sm:w-24"
              />
            </div>

            <label className="flex items-center gap-1.5 text-xs text-zinc-400">
              <span className="sr-only">Playback speed</span>
              <select
                value={state.playbackRate}
                disabled={controlsDisabled}
                onChange={handleSpeedChange}
                aria-label="Playback speed"
                data-testid="video-speed-select"
                className="h-8 rounded-md border border-zinc-700 bg-zinc-900 px-2 text-xs font-medium text-zinc-200 focus:border-indigo-500 focus:outline-none disabled:opacity-40"
              >
                {PLAYBACK_SPEEDS.map((speed) => (
                  <option key={speed} value={speed}>
                    {speed}x
                  </option>
                ))}
              </select>
            </label>

            {onToggleSubtitles && (
              <Button
                variant={subtitlesVisible ? 'secondary' : 'ghost'}
                size="icon"
                onClick={onToggleSubtitles}
                aria-label={
                  subtitlesVisible ? 'Hide subtitles' : 'Show subtitles'
                }
                title={subtitlesVisible ? 'Hide subtitles' : 'Show subtitles'}
                data-testid="video-subtitles-toggle"
              >
                <Subtitles className="h-4 w-4" aria-hidden="true" />
              </Button>
            )}

            <Button
              variant="ghost"
              size="icon"
              disabled={controlsDisabled}
              onClick={() => void toggleFullscreen()}
              aria-label={
                state.isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'
              }
              data-testid="video-fullscreen-toggle"
            >
              {state.isFullscreen ? (
                <Minimize className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Maximize className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
