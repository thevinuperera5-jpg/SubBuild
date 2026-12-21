export type SubtitleFormat = 'srt' | 'vtt' | 'ass';

export interface SubtitleCue {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
}

export interface SubtitleTrack {
  id: string;
  label: string;
  language: string;
  format: SubtitleFormat;
  cues: SubtitleCue[];
}
