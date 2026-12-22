export const PLAYBACK_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

export type PlaybackAudioStatus = 'available' | 'unavailable' | 'unknown';

export type VideoPlaybackErrorCode =
  | 'MEDIA_ABORTED'
  | 'MEDIA_NETWORK'
  | 'MEDIA_DECODE'
  | 'MEDIA_SRC_NOT_SUPPORTED'
  | 'PLAYBACK_FAILED'
  | 'FULLSCREEN_UNAVAILABLE';

export interface VideoPlaybackError {
  code: VideoPlaybackErrorCode;
  message: string;
}

export interface VideoPlaybackState {
  isReady: boolean;
  isLoading: boolean;
  isPlaying: boolean;
  isEnded: boolean;
  isMuted: boolean;
  isFullscreen: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  playbackRate: PlaybackSpeed;
  audioStatus: PlaybackAudioStatus;
  error: VideoPlaybackError | null;
}

export function formatPlaybackTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return '00:00';
  }
  const totalSeconds = Math.floor(seconds);
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
