import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type VideoImportError,
  type VideoImportStatus,
  type VideoMetadata,
  createVideoImportError,
} from '@subly/core';
import {
  BrowserVideoAdapter,
  type ImportedVideoHandle,
  type VideoImportAdapter,
  VideoImportException,
  type VideoImportInput,
} from '@subly/media';

export interface UseVideoImportOptions {
  adapter?: VideoImportAdapter;
  onVideoImported?: (metadata: VideoMetadata) => void;
  onVideoCleared?: () => void;
}

export interface UseVideoImportResult {
  status: VideoImportStatus;
  video: VideoMetadata | null;
  error: VideoImportError | null;
  isLoading: boolean;
  importFiles: (files: FileList | File[]) => Promise<void>;
  importInput: (input: VideoImportInput) => Promise<void>;
  cancelImport: () => void;
  clearVideo: () => void;
  dismissError: () => void;
}

export function useVideoImport(
  options: UseVideoImportOptions = {}
): UseVideoImportResult {
  const defaultAdapterRef = useRef<VideoImportAdapter | null>(null);
  if (!options.adapter && !defaultAdapterRef.current) {
    defaultAdapterRef.current = new BrowserVideoAdapter();
  }
  const adapter = options.adapter ?? defaultAdapterRef.current!;

  const activeHandleRef = useRef<ImportedVideoHandle | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const [status, setStatus] = useState<VideoImportStatus>('idle');
  const [video, setVideo] = useState<VideoMetadata | null>(null);
  const [error, setError] = useState<VideoImportError | null>(null);

  const disposeActiveHandle = useCallback(() => {
    if (activeHandleRef.current) {
      activeHandleRef.current.dispose();
      activeHandleRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      disposeActiveHandle();
    };
  }, [disposeActiveHandle]);

  const importInput = useCallback(
    async (input: VideoImportInput) => {
      // Cancel any in-flight import before starting a new one.
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setError(null);
      setStatus('validating');

      try {
        const handle = await adapter.importVideo(input, {
          signal: controller.signal,
          onStageChange: (stage) => {
            if (mountedRef.current && abortControllerRef.current === controller) {
              setStatus(stage);
            }
          },
        });

        if (!mountedRef.current || controller.signal.aborted) {
          handle.dispose();
          return;
        }

        // Dispose previous video handle only after the replacement succeeds,
        // or if we already had one, ensure zero leaked object URLs.
        disposeActiveHandle();
        activeHandleRef.current = handle;

        setVideo(handle.metadata);
        setStatus('ready');
        options.onVideoImported?.(handle.metadata);
      } catch (err) {
        if (!mountedRef.current || abortControllerRef.current !== controller) {
          return;
        }

        if (err instanceof VideoImportException) {
          if (err.importError.code === 'CANCELLED') {
            setStatus(activeHandleRef.current ? 'ready' : 'cancelled');
            setError(err.importError);
            return;
          }
          setStatus('error');
          setError(err.importError);
          return;
        }

        setStatus('error');
        setError(
          createVideoImportError(
            'ADAPTER_ERROR',
            err instanceof Error
              ? err.message
              : 'An unexpected error occurred while importing the video.'
          )
        );
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [adapter, disposeActiveHandle, options]
  );

  const importFiles = useCallback(
    async (files: FileList | File[]) => {
      const fileArray = Array.from(files);
      if (fileArray.length === 0) {
        return;
      }
      if (fileArray.length > 1) {
        setStatus('error');
        setError(
          createVideoImportError(
            'MULTIPLE_FILES',
            'Please drop or select a single video file at a time.'
          )
        );
        return;
      }
      const selectedFile = fileArray[0];
      if (!selectedFile) {
        return;
      }
      await importInput({ kind: 'browser-file', file: selectedFile });
    },
    [importInput]
  );

  const cancelImport = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  }, []);

  const clearVideo = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    disposeActiveHandle();
    setVideo(null);
    setError(null);
    setStatus('idle');
    options.onVideoCleared?.();
  }, [disposeActiveHandle, options]);

  const dismissError = useCallback(() => {
    setError(null);
    setStatus(video ? 'ready' : 'idle');
  }, [video]);

  return {
    status,
    video,
    error,
    isLoading: status === 'validating' || status === 'probing',
    importFiles,
    importInput,
    cancelImport,
    clearVideo,
    dismissError,
  };
}
