import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BrowserVideoExporter,
  type ExportedVideoHandle,
  type VideoExportAdapter,
  type VideoExportConfig,
  VideoExportException,
  type VideoExportInput,
  type VideoExportResult,
  type VideoExportStage,
  estimateOutputSizeBytes,
  getExportCapabilities,
  validateVideoExportConfig,
} from '@subly/export-engine';
import type { VideoMetadata } from '@subly/shared';
import type { SubtitleTrack } from '@subly/subtitle-core';
import type { VideoImportInput } from '@subly/video-engine';

export interface UseVideoExportOptions {
  video: VideoMetadata | null;
  videoInput: VideoImportInput | null;
  tracks: readonly SubtitleTrack[];
  activeTrackId: string;
  exporter?: VideoExportAdapter;
}

function defaultOutputName(videoName: string | undefined): string {
  if (!videoName) return 'subly-export.mp4';
  const dot = videoName.lastIndexOf('.');
  const base = dot > 0 ? videoName.slice(0, dot) : videoName;
  return `${base}-subtitled.mp4`;
}

export function useVideoExport({
  video,
  videoInput,
  tracks,
  activeTrackId,
  exporter,
}: UseVideoExportOptions) {
  const defaultExporterRef = useRef<VideoExportAdapter | null>(null);
  if (!exporter && !defaultExporterRef.current) {
    defaultExporterRef.current = new BrowserVideoExporter();
  }
  const activeExporter = exporter ?? defaultExporterRef.current!;
  const capabilities = useMemo(
    () => getExportCapabilities(activeExporter.platform),
    [activeExporter.platform]
  );

  const activeHandleRef = useRef<ExportedVideoHandle | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const [config, setConfig] = useState<VideoExportConfig>({
    outputFileName: defaultOutputName(video?.name),
    outputDir: null,
    container: capabilities.containers[0] ?? 'mp4',
    resolution: 'original',
    frameRate: 'original',
    videoCodec: 'h264',
    audioCodec: 'preserve',
    audioBitrateKbps: 192,
    embedMode: 'hard',
    trackId: activeTrackId,
    useHardwareAcceleration: capabilities.supportsHardwareAcceleration,
  });

  const [stage, setStage] = useState<VideoExportStage>('idle');
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [exportedVideo, setExportedVideo] = useState<VideoExportResult | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  const disposeHandle = useCallback(() => {
    const h = activeHandleRef.current;
    if (h) {
      activeHandleRef.current = null;
      void Promise.resolve(h.dispose()).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    setConfig((prev) => ({
      ...prev,
      outputFileName: defaultOutputName(video?.name),
      trackId: activeTrackId,
    }));
  }, [video?.id, video?.name, activeTrackId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      disposeHandle();
    };
  }, [disposeHandle]);

  const validation = useMemo(
    () => validateVideoExportConfig(config, video, activeExporter.platform),
    [config, video, activeExporter.platform]
  );

  const estimatedSizeBytes = useMemo(
    () => estimateOutputSizeBytes(config, video),
    [config, video]
  );

  const updateConfig = useCallback((patch: Partial<VideoExportConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      if (patch.container) {
        const allowedCodecs = capabilities.codecsByContainer[patch.container];
        if (allowedCodecs && !allowedCodecs.includes(next.videoCodec)) {
          next.videoCodec = allowedCodecs[0] ?? 'h264';
        }
        const dot = next.outputFileName.lastIndexOf('.');
        const base =
          dot > 0 ? next.outputFileName.slice(0, dot) : next.outputFileName;
        next.outputFileName = `${base}.${patch.container}`;
      }
      return next;
    });
  }, [capabilities.codecsByContainer]);

  const startExport = useCallback(async () => {
    if (!video || !videoInput) {
      setStage('error');
      setError('Import a local video before exporting.');
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setError(null);
    setStage('preparing');
    setProgress(2);
    setStatusMessage('Preparing local video export...');

    const selectedTrack =
      tracks.find((t) => t.id === config.trackId) ?? tracks[0] ?? null;

    const exportInput: VideoExportInput =
      videoInput.kind === 'browser-file'
        ? {
            kind: 'browser-file',
            file: videoInput.file,
            video,
            track: selectedTrack,
          }
        : {
            kind: 'desktop-path',
            path: videoInput.path,
            video,
            track: selectedTrack,
          };

    try {
      const handle = await activeExporter.exportVideo(exportInput, {
        config,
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

      disposeHandle();
      activeHandleRef.current = handle;
      setExportedVideo(handle.result);
      setStage('ready');
      setProgress(100);
      setStatusMessage('Video exported locally.');
    } catch (err) {
      if (!mountedRef.current || abortControllerRef.current !== controller) {
        return;
      }
      if (err instanceof VideoExportException) {
        if (err.exportError.code === 'CANCELLED') {
          setStage('cancelled');
          setError(err.exportError.message);
          setProgress(0);
          return;
        }
        setStage('error');
        setError(err.exportError.message);
        setProgress(0);
        return;
      }
      setStage('error');
      setError(
        err instanceof Error ? err.message : 'Unexpected video export error.'
      );
      setProgress(0);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, [activeExporter, config, disposeHandle, tracks, video, videoInput]);

  const cancelExport = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const clearExportedVideo = useCallback(() => {
    disposeHandle();
    setExportedVideo(null);
    setStage('idle');
    setProgress(0);
    setError(null);
  }, [disposeHandle]);

  return {
    capabilities,
    config,
    validation,
    estimatedSizeBytes,
    stage,
    progress,
    statusMessage,
    exportedVideo,
    error,
    isRendering:
      stage === 'validating' ||
      stage === 'preparing' ||
      stage === 'rendering' ||
      stage === 'finalizing',
    updateConfig,
    startExport,
    cancelExport,
    clearExportedVideo,
  };
}
