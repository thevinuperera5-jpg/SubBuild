import * as React from 'react';
import type { VideoMetadata } from '@subly/shared';
import { findActiveCuesAtTime } from '@subly/subtitle-core';
import type { VideoImportInput } from '@subly/video-engine';
import { AudioExtractionPanel } from '../features/audio-extraction/AudioExtractionPanel.js';
import { ProjectDashboard } from '../features/project-management/ProjectDashboard.js';
import { SubtitleEditor } from '../features/subtitle-editor/SubtitleEditor.js';
import { SubtitleImportExportDialog } from '../features/subtitle-import-export/SubtitleImportExportDialog.js';
import { SubtitleStylingPanel } from '../features/subtitle-styling/SubtitleStylingPanel.js';
import { VideoExportDialog } from '../features/video-export/VideoExportDialog.js';
import { VideoImport } from '../features/video-import/VideoImport.js';
import {
  type StyledSubtitleLayer,
  VideoPlayer,
} from '../features/video-player/VideoPlayer.js';
import { useSubtitleStore } from '../stores/subtitle-store.js';

export function App(): React.ReactElement {
  const [activeVideo, setActiveVideo] = React.useState<VideoMetadata | null>(
    null
  );
  const [activeInput, setActiveInput] = React.useState<VideoImportInput | null>(
    null
  );

  const tracks = useSubtitleStore((s) => s.project.tracks);
  const activeTrackId = useSubtitleStore((s) => s.project.activeTrackId);
  const playbackTimeMs = useSubtitleStore((s) => s.playbackTimeMs);
  const subtitlesVisible = useSubtitleStore((s) => s.subtitlesVisible);
  const seekRequest = useSubtitleStore((s) => s.seekRequest);
  const setPlaybackTimeMs = useSubtitleStore((s) => s.setPlaybackTimeMs);
  const toggleSubtitlesVisible = useSubtitleStore(
    (s) => s.toggleSubtitlesVisible
  );
  const attachVideo = useSubtitleStore((s) => s.attachVideo);
  const checkForRecovery = useSubtitleStore((s) => s.checkForRecovery);

  React.useEffect(() => {
    void checkForRecovery();
  }, [checkForRecovery]);

  const overlayTracks: StyledSubtitleLayer[] = React.useMemo(() => {
    if (!subtitlesVisible) return [];
    return tracks
      .filter((t) => t.visible)
      .map((t) => ({
        trackId: t.id,
        cues: findActiveCuesAtTime(t.cues, playbackTimeMs),
        styling: t.styling,
      }))
      .filter((layer) => layer.cues.length > 0);
  }, [tracks, subtitlesVisible, playbackTimeMs]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 font-bold text-white">
              S
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-zinc-50">
                Subly
              </h1>
              <p className="text-xs text-zinc-400">
                Privacy-first AI subtitle creator &amp; translator
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <ProjectDashboard
          onMediaRelinked={(metadata, input) => {
            setActiveVideo(metadata);
            setActiveInput(input);
          }}
        />
        <VideoPlayer
          video={activeVideo}
          overlayTracks={overlayTracks}
          subtitlesVisible={subtitlesVisible}
          onToggleSubtitles={toggleSubtitlesVisible}
          onTimeUpdateMs={setPlaybackTimeMs}
          seekRequest={seekRequest}
        />
        <SubtitleEditor />
        <SubtitleImportExportDialog />
        <SubtitleStylingPanel />
        <VideoImport
          onVideoImported={(metadata, input) => {
            setActiveVideo(metadata);
            setActiveInput(input);
            attachVideo(metadata);
          }}
          onVideoCleared={() => {
            setActiveVideo(null);
            setActiveInput(null);
            attachVideo(null);
          }}
        />
        <AudioExtractionPanel video={activeVideo} videoInput={activeInput} />
        <VideoExportDialog
          video={activeVideo}
          videoInput={activeInput}
          tracks={tracks}
          activeTrackId={activeTrackId}
        />
      </main>
    </div>
  );
}
