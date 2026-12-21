import * as React from 'react';
import { VideoImport } from './components/video-import/VideoImport.js';

export function App(): React.ReactElement {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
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

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <VideoImport />
      </main>
    </div>
  );
}
