import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type AudioExtractionError,
  type AudioExtractionOptions,
  type AudioExtractionStage,
  DEFAULT_TRANSCRIPTION_AUDIO_OPTIONS,
  type ExtractedAudioResult,
  type VideoMetadata,
  createAudioExtractionError,
} from '@subly/shared';
import {
  type AudioExtractionInput,
  AudioExtractionException,
  type AudioExtractorAdapter,
  BrowserAudioExtractor,
  type ExtractedAudioHandle,
  type VideoImportInput,
} from '@subly/video-engine';

export interface UseAudioExtractionOptions {
  video: VideoMetadata | null;
  videoInput: VideoImportInput | null;
  extractor?: AudioExtractorAdapter;
}

export interface UseAudioExtractionResult {
  stage: AudioExtractionStage;
  progress: number;
  statusMessage: string;
  options: AudioExtractionOptions;
  extractedAudio: ExtractedAudioResult | null;
  error: AudioExtractionError | null;
  isExtracting: boolean;
  updateOptions: (patch: Partial<AudioExtractionOptions>) => void;
  extractAudio: () => Promise<void>;
  cancelExtraction: () => void;
  clearExtractedAudio: () => void;
  dismissError: () => void;
}

export function useAudioExtraction({
  video,
  videoInput,
  extractor,
}: UseAudioExtractionOptions): UseAudioExtractionResult {
  const defaultExtractorRef = useRef<AudioExtractorAdapter | null>(null);
  if (!extractor && !defaultExtractorRef.current) {
    defaultExtractorRef.current = new BrowserAudioExtractor();
  }
  const activeExtractor = extractor ?? defaultExtractorRef.current!;

  const activeHandleRef = useRef<ExtractedAudioHandle | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const [stage, setStage] = useState<AudioExtractionStage>('idle');
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [options, setOptions] = useState<AudioExtractionOptions>(
    DEFAULT_TRANSCRIPTION_AUDIO_OPTIONS
  );
  const [extractedAudio, setExtractedAudio] =
    useState<ExtractedAudioResult | null>(null);
  const [error, setError] = useState<AudioExtractionError | null>(null);

  const disposeActiveHandle = useCallback(() => {
    const handle = activeHandleRef.current;
    if (handle) {
      activeHandleRef.current = null;
      void Promise.resolve(handle.dispose()).catch(() => {
        // ignore cleanup errors
      });
    }
  }, []);

  // Clean up extracted audio and abort in-flight work when video changes or unmounts.
  useEffect(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    disposeActiveHandle();
    setExtractedAudio(null);
    setError(null);
    setStage('idle');
    setProgress(0);
    setStatusMessage('');
    setOptions((prev) => ({
      ...prev,
      trackIndex: 0,
    }));
  }, [video?.id, disposeActiveHandle]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      disposeActiveHandle();
    };
  }, [disposeActiveHandle]);

  const updateOptions = useCallback(
    (patch: Partial<AudioExtractionOptions>) => {
      setOptions((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const extractAudio = useCallback(async (): Promise<void> => {
    if (!video || !videoInput) {
      setStage('error');
      setError(
        createAudioExtractionError(
          'EXTRACTION_FAILED',
          'Import a local video file before extracting audio.'
        )
      );
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setError(null);
    setStage('preparing');
    setProgress(2);
    setStatusMessage('Preparing local audio extraction...');

    const extractionInput: AudioExtractionInput =
      videoInput.kind === 'browser-file'
        ? { kind: 'browser-file', file: videoInput.file, video }
        : { kind: 'desktop-path', path: videoInput.path, video };

    try {
      const handle = await activeExtractor.extractAudio(extractionInput, {
        extraction: options,
        signal: controller.signal,
        onProgress: (info) => {
          if (mountedRef.current && abortControllerRef.current === controller) {
            setStage(info.stage);
            setProgress(info.progress);
            setStatusMessage(info.message);
          }
        },
      });

      if (!mountedRef.current || controller.signal.aborted) {
        await handle.dispose();
        return;
      }

      disposeActiveHandle();
      activeHandleRef.current = handle;
      setExtractedAudio(handle.result);
      setStage('ready');
      setProgress(100);
      setStatusMessage('Audio extracted locally.');
    } catch (err) {
      if (!mountedRef.current || abortControllerRef.current !== controller) {
        return;
      }

      if (err instanceof AudioExtractionException) {
        if (err.extractionError.code === 'CANCELLED') {
          setStage(activeHandleRef.current ? 'ready' : 'cancelled');
          setError(err.extractionError);
          setProgress(0);
          setStatusMessage('');
          return;
        }
        setStage('error');
        setError(err.extractionError);
        setProgress(0);
        setStatusMessage('');
        return;
      }

      setStage('error');
      setError(
        createAudioExtractionError(
          'EXTRACTION_FAILED',
          err instanceof Error
            ? err.message
            : 'Unexpected error during local audio extraction.'
        )
      );
      setProgress(0);
      setStatusMessage('');
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, [activeExtractor, disposeActiveHandle, options, video, videoInput]);

  const cancelExtraction = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const clearExtractedAudio = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    disposeActiveHandle();
    setExtractedAudio(null);
    setError(null);
    setStage('idle');
    setProgress(0);
    setStatusMessage('');
  }, [disposeActiveHandle]);

  const dismissError = useCallback(() => {
    setError(null);
    setStage(extractedAudio ? 'ready' : 'idle');
  }, [extractedAudio]);

  return {
    stage,
    progress,
    statusMessage,
    options,
    extractedAudio,
    error,
    isExtracting:
      stage === 'preparing' ||
      stage === 'probing' ||
      stage === 'extracting' ||
      stage === 'finalizing',
    updateOptions,
    extractAudio,
    cancelExtraction,
    clearExtractedAudio,
    dismissError,
  };
}
