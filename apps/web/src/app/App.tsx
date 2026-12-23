import * as React from 'react';
import type { VideoMetadata } from '@subly/shared';
import type { VideoImportInput } from '@subly/video-engine';
import { AudioExtractionPanel } from '../features/audio-extraction/AudioExtractionPanel.js';
import { VideoImport } from '../features/video-import/VideoImport.js';
import { VideoPlayer } from '../features/video-player/VideoPlayer.js';

export function App(): React.ReactElement {
  const [activeVideo, setActiveVideo] = React.useState<VideoMetadata | null>(
    null
  );
  const [activeInput, setActiveInput] = React.useState<VideoImportInput | null>(
    null
  );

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
        <VideoPlayer video={activeVideo} />
        <VideoImport
          onVideoImported={(metadata, input) => {
            setActiveVideo(metadata);
            setActiveInput(input);
          }}
          onVideoCleared={() => {
            setActiveVideo(null);
            setActiveInput(null);
          }}
        />
        <AudioExtractionPanel video={activeVideo} videoInput={activeInput} />
      </main>
    </div>
  );
}
