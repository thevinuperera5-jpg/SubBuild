export * from './providers/credential-storage.js';

import type { SubtitleCue } from '@subly/subtitle-core';

export interface TranscriptionRequest {
  audioFormat: string;
  language?: string;
}

export interface TranscriptionProvider {
  readonly id: string;
  transcribeAudio(
    audio: Blob | Uint8Array,
    request: TranscriptionRequest,
    signal?: AbortSignal
  ): Promise<SubtitleCue[]>;
}

export interface TranslationProvider {
  readonly id: string;
  translateCues(
    cues: SubtitleCue[],
    targetLanguage: string,
    signal?: AbortSignal
  ): Promise<SubtitleCue[]>;
}
