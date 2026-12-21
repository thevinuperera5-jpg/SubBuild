import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileVideo,
  Film,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  type CodecSupportStatus,
  type VideoMetadata,
  formatDuration,
  formatFileSize,
} from '@subly/core';
import { VIDEO_FILE_INPUT_ACCEPT, type VideoImportAdapter } from '@subly/media';
import { useVideoImport } from '../../hooks/useVideoImport.js';
import { cn } from '../../lib/utils.js';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert.js';
import { Badge } from '../ui/badge.js';
import { Button } from '../ui/button.js';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/card.js';

export interface VideoImportProps {
  adapter?: VideoImportAdapter;
  onVideoImported?: (metadata: VideoMetadata) => void;
  onVideoCleared?: () => void;
  onPickDesktopFile?: () => Promise<string | null>;
  className?: string;
}

function getCodecBadge(status: CodecSupportStatus): {
  label: string;
  variant: 'success' | 'warning' | 'secondary';
} {
  switch (status) {
    case 'supported':
      return { label: 'Playback Supported', variant: 'success' };
    case 'unsupported_codec':
      return { label: 'Unsupported Browser Codec', variant: 'warning' };
    case 'unverified':
      return { label: 'Codec Unverified', variant: 'secondary' };
  }
}

export function VideoImport({
  adapter,
  onVideoImported,
  onVideoCleared,
  onPickDesktopFile,
  className,
}: VideoImportProps): React.ReactElement {
  const {
    status,
    video,
    error,
    isLoading,
    importFiles,
    importInput,
    cancelImport,
    clearVideo,
    dismissError,
  } = useVideoImport({
    ...(adapter ? { adapter } : {}),
    ...(onVideoImported ? { onVideoImported } : {}),
    ...(onVideoCleared ? { onVideoCleared } : {}),
  });

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const dragDepthRef = React.useRef(0);
  const [isDragActive, setIsDragActive] = React.useState(false);

  const handleOpenPicker = async (): Promise<void> => {
    if (onPickDesktopFile) {
      const path = await onPickDesktopFile();
      if (path) {
        await importInput({ kind: 'desktop-path', path });
      }
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFileInputChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ): Promise<void> => {
    const files = event.target.files;
    if (files && files.length > 0) {
      await importFiles(files);
    }
    // Reset input value so selecting the same file again still triggers onChange.
    event.target.value = '';
  };

  const handleDragEnter = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current += 1;
    if (!isLoading) {
      setIsDragActive(true);
    }
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    event.stopPropagation();
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragActive(false);
    }
  };

  const handleDrop = async (
    event: React.DragEvent<HTMLDivElement>
  ): Promise<void> => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragActive(false);

    if (isLoading) {
      return;
    }

    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      await importFiles(files);
    }
  };

  const codecBadge = video ? getCodecBadge(video.codecSupport) : null;

  return (
    <Card className={cn('w-full border-zinc-800/90 bg-zinc-900/80', className)}>
      <CardHeader className="border-b border-zinc-800/80 pb-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-xl text-zinc-50">
              <Film className="h-5 w-5 text-indigo-400" aria-hidden="true" />
              Import Video
            </CardTitle>
            <CardDescription>
              Select or drop a local video file. Videos stay on your device and are
              never uploaded.
            </CardDescription>
          </div>
          <Badge variant="default" className="w-fit gap-1.5 py-1">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            100% Local-First
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 pt-6">
        <input
          ref={fileInputRef}
          type="file"
          accept={VIDEO_FILE_INPUT_ACCEPT}
          onChange={handleFileInputChange}
          className="sr-only"
          aria-label="Choose video file"
          data-testid="video-file-input"
        />

        {/* Drag-and-drop zone */}
        <div
          role="region"
          aria-label="Video drop zone"
          data-testid="video-dropzone"
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            'relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-all',
            isDragActive
              ? 'border-indigo-400 bg-indigo-500/10'
              : 'border-zinc-700/80 bg-zinc-950/50 hover:border-zinc-600',
            isLoading && 'opacity-80'
          )}
        >
          {isLoading ? (
            <div
              className="flex flex-col items-center gap-4"
              role="status"
              aria-live="polite"
            >
              <Loader2
                className="h-10 w-10 animate-spin text-indigo-400"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="text-sm font-medium text-zinc-100">
                  {status === 'validating'
                    ? 'Validating video file...'
                    : 'Inspecting video format and codec...'}
                </p>
                <p className="text-xs text-zinc-400">
                  Reading metadata locally without loading the full video into memory.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={cancelImport}
                aria-label="Cancel video import"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Cancel Import
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-zinc-800 bg-zinc-900 text-indigo-400 shadow-inner">
                <Upload className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <p className="text-base font-medium text-zinc-100">
                  {isDragActive
                    ? 'Drop video file to import'
                    : 'Drag and drop your video here'}
                </p>
                <p className="text-xs text-zinc-400 sm:text-sm">
                  Common containers: MP4, WebM, MOV, MKV, AVI, OGV
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Button onClick={handleOpenPicker} size="default">
                  <FileVideo className="h-4 w-4" aria-hidden="true" />
                  {video ? 'Replace Video' : 'Import Video'}
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Validation / Adapter Error */}
        {error && (
          <Alert variant="destructive" data-testid="video-import-error">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
                  aria-hidden="true"
                />
                <div>
                  <AlertTitle>
                    {error.code === 'CANCELLED'
                      ? 'Import Cancelled'
                      : 'Unable to Import Video'}
                  </AlertTitle>
                  <AlertDescription>{error.message}</AlertDescription>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={dismissError}
                aria-label="Dismiss error"
                className="h-7 w-7 shrink-0 text-red-300 hover:bg-red-900/40 hover:text-red-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </Alert>
        )}

        {/* Selected Video Metadata Summary */}
        {video && (
          <div
            data-testid="video-metadata-card"
            className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-5"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-emerald-400"
                    aria-hidden="true"
                  />
                  <h3 className="truncate text-base font-semibold text-zinc-100">
                    {video.name}
                  </h3>
                  {codecBadge && (
                    <Badge variant={codecBadge.variant}>{codecBadge.label}</Badge>
                  )}
                </div>

                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 pt-2 text-xs sm:grid-cols-4 sm:text-sm">
                  <div>
                    <dt className="text-zinc-500">File Size</dt>
                    <dd className="mt-0.5 font-medium text-zinc-200">
                      {formatFileSize(video.sizeBytes)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Format</dt>
                    <dd className="mt-0.5 font-medium uppercase text-zinc-200">
                      {video.containerFormat}
                      {video.mimeType ? (
                        <span className="ml-1.5 text-xs font-normal lowercase text-zinc-400">
                          ({video.mimeType})
                        </span>
                      ) : null}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Duration</dt>
                    <dd className="mt-0.5 font-medium text-zinc-200">
                      {formatDuration(video.durationSeconds)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Resolution</dt>
                    <dd className="mt-0.5 font-medium text-zinc-200">
                      {video.width && video.height
                        ? `${video.width} × ${video.height}`
                        : 'Unavailable'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleOpenPicker}
                  disabled={isLoading}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Replace
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearVideo}
                  disabled={isLoading}
                  className="text-zinc-400 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </Button>
              </div>
            </div>

            {video.codecWarning && (
              <Alert variant="warning" className="mt-4" data-testid="codec-warning">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                    aria-hidden="true"
                  />
                  <div>
                    <AlertTitle>Codec Compatibility Notice</AlertTitle>
                    <AlertDescription>{video.codecWarning}</AlertDescription>
                  </div>
                </div>
              </Alert>
            )}

            <div className="mt-4 flex items-center gap-2 border-t border-zinc-800/80 pt-3 text-xs text-zinc-500">
              <HardDrive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Stored locally (
                {video.sourceType === 'browser-file'
                  ? 'browser file handle'
                  : 'native filesystem'}
                ) — zero bytes uploaded.
              </span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
