import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type PlaybackAudioStatus,
  type PlaybackSpeed,
  type VideoMetadata,
  type VideoPlaybackError,
  type VideoPlaybackState,
} from '@subly/shared';
import {
  clampSeekTime,
  clampVolume,
  isValidPlaybackSpeed,
  mapMediaErrorToPlaybackError,
  resolvePlaybackSource,
  stepFrameTime,
} from '@subly/video-engine';

export interface UseVideoPlaybackOptions {
  video: VideoMetadata | null;
  convertDesktopFileSrc?: (filePath: string) => string;
  frameRate?: number;
  onTimeUpdateMs?: (timeMs: number) => void;
  seekRequest?: { timeMs: number; nonce: number } | null;
}

export interface UseVideoPlaybackResult {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  source: ReturnType<typeof resolvePlaybackSource>;
  state: VideoPlaybackState;
  play: () => Promise<void>;
  pause: () => void;
  togglePlay: () => Promise<void>;
  seek: (timeSeconds: number) => void;
  beginScrub: () => void;
  endScrub: (timeSeconds: number) => void;
  stepFrame: (direction: -1 | 1) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  setPlaybackRate: (rate: PlaybackSpeed) => void;
  toggleFullscreen: () => Promise<void>;
  retry: () => void;
  dismissError: () => void;
}

interface ExtendedHTMLVideoElement extends HTMLVideoElement {
  mozHasAudio?: boolean;
  webkitAudioDecodedByteCount?: number;
  audioTracks?: { length: number };
}

function detectAudioStatus(el: ExtendedHTMLVideoElement): PlaybackAudioStatus {
  if (el.audioTracks && typeof el.audioTracks.length === 'number') {
    return el.audioTracks.length > 0 ? 'available' : 'unavailable';
  }
  if (typeof el.mozHasAudio === 'boolean') {
    return el.mozHasAudio ? 'available' : 'unavailable';
  }
  if (typeof el.webkitAudioDecodedByteCount === 'number') {
    return el.webkitAudioDecodedByteCount > 0 ? 'available' : 'unknown';
  }
  return 'unknown';
}

const INITIAL_STATE: VideoPlaybackState = {
  isReady: false,
  isLoading: false,
  isPlaying: false,
  isEnded: false,
  isMuted: false,
  isFullscreen: false,
  currentTime: 0,
  duration: 0,
  volume: 1,
  playbackRate: 1,
  audioStatus: 'unknown',
  error: null,
};

export function useVideoPlayback(
  options: UseVideoPlaybackOptions
): UseVideoPlaybackResult {
  const {
    video,
    convertDesktopFileSrc,
    frameRate = 30,
    onTimeUpdateMs,
    seekRequest,
  } = options;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isScrubbingRef = useRef(false);
  const lastNonZeroVolumeRef = useRef(1);
  const onTimeUpdateMsRef = useRef(onTimeUpdateMs);
  onTimeUpdateMsRef.current = onTimeUpdateMs;

  const source = useMemo(
    () =>
      resolvePlaybackSource(video, {
        ...(convertDesktopFileSrc ? { convertDesktopFileSrc } : {}),
      }),
    [video, convertDesktopFileSrc]
  );

  const [state, setState] = useState<VideoPlaybackState>(INITIAL_STATE);

  // Reset state and release previous media buffer whenever the source changes or unmounts.
  useEffect(() => {
    const el = videoRef.current;

    if (source.kind !== 'ready') {
      if (el) {
        el.pause();
        el.removeAttribute('src');
        el.load();
      }
      setState((prev) => ({
        ...INITIAL_STATE,
        volume: prev.volume,
        isMuted: prev.isMuted,
        playbackRate: prev.playbackRate,
      }));
      return;
    }

    setState((prev) => ({
      ...INITIAL_STATE,
      isLoading: true,
      duration: video?.durationSeconds ?? 0,
      volume: prev.volume,
      isMuted: prev.isMuted,
      playbackRate: prev.playbackRate,
    }));

    if (el) {
      el.src = source.src;
      el.volume = lastNonZeroVolumeRef.current;
      el.load();
    }

    return () => {
      if (el) {
        el.pause();
        el.removeAttribute('src');
        el.load();
      }
    };
  }, [source, video?.durationSeconds]);

  // Attach HTML5 video event listeners and clean them up on unmount/source change.
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    const onLoadStart = (): void => {
      setState((prev) => ({
        ...prev,
        isLoading: true,
        error: null,
      }));
    };

    const onLoadedMetadata = (): void => {
      const duration =
        Number.isFinite(el.duration) && el.duration > 0
          ? el.duration
          : video?.durationSeconds ?? 0;

      el.playbackRate = state.playbackRate;

      setState((prev) => ({
        ...prev,
        isReady: true,
        isLoading: false,
        duration,
        audioStatus: detectAudioStatus(el as ExtendedHTMLVideoElement),
      }));
    };

    const onCanPlay = (): void => {
      setState((prev) => ({
        ...prev,
        isReady: true,
        isLoading: false,
        audioStatus: detectAudioStatus(el as ExtendedHTMLVideoElement),
      }));
    };

    const onWaiting = (): void => {
      setState((prev) => ({ ...prev, isLoading: true }));
    };

    const onPlaying = (): void => {
      setState((prev) => ({
        ...prev,
        isPlaying: true,
        isLoading: false,
        isEnded: false,
        error: null,
        audioStatus: detectAudioStatus(el as ExtendedHTMLVideoElement),
      }));
    };

    const onPause = (): void => {
      setState((prev) => ({ ...prev, isPlaying: false }));
    };

    const onEnded = (): void => {
      setState((prev) => ({
        ...prev,
        isPlaying: false,
        isEnded: true,
        currentTime: prev.duration || el.currentTime,
      }));
    };

    const onTimeUpdate = (): void => {
      if (isScrubbingRef.current) return;
      const currentTime = Number.isFinite(el.currentTime) ? el.currentTime : 0;
      onTimeUpdateMsRef.current?.(Math.round(currentTime * 1000));
      setState((prev) => ({
        ...prev,
        currentTime,
        isEnded: prev.duration > 0 ? currentTime >= prev.duration : false,
      }));
    };

    const onDurationChange = (): void => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setState((prev) => ({ ...prev, duration: el.duration }));
      }
    };

    const onVolumeChange = (): void => {
      const vol = clampVolume(el.volume);
      if (vol > 0) {
        lastNonZeroVolumeRef.current = vol;
      }
      setState((prev) => ({
        ...prev,
        volume: vol,
        isMuted: el.muted || vol === 0,
      }));
    };

    const onRateChange = (): void => {
      if (isValidPlaybackSpeed(el.playbackRate)) {
        const rate = el.playbackRate;
        setState((prev) => ({ ...prev, playbackRate: rate }));
      }
    };

    const onError = (): void => {
      const playbackError = mapMediaErrorToPlaybackError(el.error?.code);
      setState((prev) => ({
        ...prev,
        isPlaying: false,
        isLoading: false,
        isReady: false,
        error: playbackError,
      }));
    };

    el.addEventListener('loadstart', onLoadStart);
    el.addEventListener('loadedmetadata', onLoadedMetadata);
    el.addEventListener('canplay', onCanPlay);
    el.addEventListener('waiting', onWaiting);
    el.addEventListener('playing', onPlaying);
    el.addEventListener('pause', onPause);
    el.addEventListener('ended', onEnded);
    el.addEventListener('timeupdate', onTimeUpdate);
    el.addEventListener('durationchange', onDurationChange);
    el.addEventListener('volumechange', onVolumeChange);
    el.addEventListener('ratechange', onRateChange);
    el.addEventListener('error', onError);

    return () => {
      el.removeEventListener('loadstart', onLoadStart);
      el.removeEventListener('loadedmetadata', onLoadedMetadata);
      el.removeEventListener('canplay', onCanPlay);
      el.removeEventListener('waiting', onWaiting);
      el.removeEventListener('playing', onPlaying);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('timeupdate', onTimeUpdate);
      el.removeEventListener('durationchange', onDurationChange);
      el.removeEventListener('volumechange', onVolumeChange);
      el.removeEventListener('ratechange', onRateChange);
      el.removeEventListener('error', onError);
    };
  }, [source, video?.durationSeconds, state.playbackRate]);

  // Track document fullscreen changes cleanly.
  useEffect(() => {
    const onFullscreenChange = (): void => {
      const active =
        typeof document !== 'undefined' &&
        document.fullscreenElement === containerRef.current;
      setState((prev) => ({ ...prev, isFullscreen: active }));
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('fullscreenchange', onFullscreenChange);
      return () => {
        document.removeEventListener('fullscreenchange', onFullscreenChange);
      };
    }
    return undefined;
  }, []);

  const play = useCallback(async (): Promise<void> => {
    const el = videoRef.current;
    if (!el || source.kind !== 'ready') return;

    try {
      if (state.isEnded || (state.duration > 0 && el.currentTime >= state.duration)) {
        el.currentTime = 0;
      }
      await el.play();
    } catch (err) {
      const playbackError: VideoPlaybackError = {
        code: 'PLAYBACK_FAILED',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to start video playback.',
      };
      setState((prev) => ({
        ...prev,
        isPlaying: false,
        isLoading: false,
        error: playbackError,
      }));
    }
  }, [source.kind, state.duration, state.isEnded]);

  const pause = useCallback((): void => {
    videoRef.current?.pause();
  }, []);

  const togglePlay = useCallback(async (): Promise<void> => {
    const el = videoRef.current;
    if (!el || source.kind !== 'ready') return;
    if (el.paused || el.ended) {
      await play();
    } else {
      pause();
    }
  }, [pause, play, source.kind]);

  const seek = useCallback(
    (timeSeconds: number): void => {
      const el = videoRef.current;
      if (!el || source.kind !== 'ready') return;
      const duration =
        Number.isFinite(el.duration) && el.duration > 0
          ? el.duration
          : state.duration;
      const clamped = clampSeekTime(timeSeconds, duration);
      el.currentTime = clamped;
      onTimeUpdateMsRef.current?.(Math.round(clamped * 1000));
      setState((prev) => ({
        ...prev,
        currentTime: clamped,
        isEnded: duration > 0 ? clamped >= duration : false,
      }));
    },
    [source.kind, state.duration]
  );

  const beginScrub = useCallback((): void => {
    isScrubbingRef.current = true;
  }, []);

  const endScrub = useCallback(
    (timeSeconds: number): void => {
      isScrubbingRef.current = false;
      seek(timeSeconds);
    },
    [seek]
  );

  const stepFrame = useCallback(
    (direction: -1 | 1): void => {
      const el = videoRef.current;
      if (!el || source.kind !== 'ready') return;
      if (!el.paused) {
        el.pause();
      }
      const duration =
        Number.isFinite(el.duration) && el.duration > 0
          ? el.duration
          : state.duration;
      const target = stepFrameTime(el.currentTime, direction, duration, frameRate);
      seek(target);
    },
    [frameRate, seek, source.kind, state.duration]
  );

  const setVolume = useCallback((volume: number): void => {
    const el = videoRef.current;
    const clamped = clampVolume(volume);
    if (clamped > 0) {
      lastNonZeroVolumeRef.current = clamped;
    }
    if (el) {
      el.volume = clamped;
      el.muted = clamped === 0;
    }
    setState((prev) => ({
      ...prev,
      volume: clamped,
      isMuted: clamped === 0,
    }));
  }, []);

  const toggleMute = useCallback((): void => {
    const el = videoRef.current;
    const nextMuted = !state.isMuted;
    const restoredVolume =
      nextMuted ? 0 : lastNonZeroVolumeRef.current > 0 ? lastNonZeroVolumeRef.current : 1;

    if (el) {
      el.muted = nextMuted;
      if (!nextMuted && el.volume === 0) {
        el.volume = restoredVolume;
      }
    }

    setState((prev) => ({
      ...prev,
      isMuted: nextMuted,
      volume: nextMuted ? prev.volume : restoredVolume,
    }));
  }, [state.isMuted]);

  const setPlaybackRate = useCallback((rate: PlaybackSpeed): void => {
    if (!isValidPlaybackSpeed(rate)) return;
    const el = videoRef.current;
    if (el) {
      el.playbackRate = rate;
    }
    setState((prev) => ({ ...prev, playbackRate: rate }));
  }, []);

  const toggleFullscreen = useCallback(async (): Promise<void> => {
    const container = containerRef.current;
    if (!container || typeof document === 'undefined') return;

    try {
      if (document.fullscreenElement === container) {
        await document.exitFullscreen?.();
        setState((prev) => ({ ...prev, isFullscreen: false }));
      } else if (typeof container.requestFullscreen === 'function') {
        await container.requestFullscreen();
        setState((prev) => ({ ...prev, isFullscreen: true }));
      } else {
        setState((prev) => ({
          ...prev,
          error: {
            code: 'FULLSCREEN_UNAVAILABLE',
            message: 'Fullscreen mode is not supported in this environment.',
          },
        }));
      }
    } catch {
      setState((prev) => ({
        ...prev,
        error: {
          code: 'FULLSCREEN_UNAVAILABLE',
          message: 'Unable to enter fullscreen mode.',
        },
      }));
    }
  }, []);

  const retry = useCallback((): void => {
    const el = videoRef.current;
    if (!el || source.kind !== 'ready') return;
    setState((prev) => ({ ...prev, error: null, isLoading: true }));
    el.src = source.src;
    el.load();
  }, [source]);

  const dismissError = useCallback((): void => {
    setState((prev) => ({ ...prev, error: null }));
  }, []);

  useEffect(() => {
    if (seekRequest) {
      seek(seekRequest.timeMs / 1000);
    }
  }, [seekRequest, seek]);

  return {
    videoRef,
    containerRef,
    source,
    state,
    play,
    pause,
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
  };
}
