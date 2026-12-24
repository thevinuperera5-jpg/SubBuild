import * as React from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Captions,
  Copy,
  Download,
  Eye,
  EyeOff,
  Merge,
  Plus,
  Redo2,
  RotateCcw,
  Scissors,
  Search,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  detectOverlappingCues,
  findActiveCuesAtTime,
  formatEditorTimestamp,
  parseEditorTimestamp,
  searchCues,
} from '@subly/subtitle-core';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  cn,
} from '@subly/ui';
import { selectActiveTrack, useSubtitleStore } from '../../stores/subtitle-store.js';

export function SubtitleEditor(): React.ReactElement {
  const project = useSubtitleStore((s) => s.project);
  const activeTrack = useSubtitleStore(selectActiveTrack);
  const selectedCueId = useSubtitleStore((s) => s.selectedCueId);
  const playbackTimeMs = useSubtitleStore((s) => s.playbackTimeMs);
  const searchQuery = useSubtitleStore((s) => s.searchQuery);
  const searchMatchIndex = useSubtitleStore((s) => s.searchMatchIndex);
  const autosaveStatus = useSubtitleStore((s) => s.autosaveStatus);
  const recoveryCandidate = useSubtitleStore((s) => s.recoveryCandidate);
  const error = useSubtitleStore((s) => s.error);
  const canUndoFlag = useSubtitleStore((s) => s.history.past.length > 0);
  const canRedoFlag = useSubtitleStore((s) => s.history.future.length > 0);

  const selectCue = useSubtitleStore((s) => s.selectCue);
  const addCue = useSubtitleStore((s) => s.addCue);
  const updateCueText = useSubtitleStore((s) => s.updateCueText);
  const updateCueStartMs = useSubtitleStore((s) => s.updateCueStartMs);
  const updateCueEndMs = useSubtitleStore((s) => s.updateCueEndMs);
  const removeCue = useSubtitleStore((s) => s.removeCue);
  const duplicateSelectedCue = useSubtitleStore((s) => s.duplicateSelectedCue);
  const splitSelectedCue = useSubtitleStore((s) => s.splitSelectedCue);
  const mergeCueWithNext = useSubtitleStore((s) => s.mergeCueWithNext);
  const undo = useSubtitleStore((s) => s.undo);
  const redo = useSubtitleStore((s) => s.redo);
  const setSearchQuery = useSubtitleStore((s) => s.setSearchQuery);
  const nextSearchResult = useSubtitleStore((s) => s.nextSearchResult);
  const prevSearchResult = useSubtitleStore((s) => s.prevSearchResult);
  const replaceAllMatches = useSubtitleStore((s) => s.replaceAllMatches);
  const addTrack = useSubtitleStore((s) => s.addTrack);
  const selectTrack = useSubtitleStore((s) => s.selectTrack);
  const toggleActiveTrackVisibility = useSubtitleStore(
    (s) => s.toggleActiveTrackVisibility
  );
  const duplicateActiveTrack = useSubtitleStore((s) => s.duplicateActiveTrack);
  const importSrtText = useSubtitleStore((s) => s.importSrtText);
  const exportActiveTrackSrt = useSubtitleStore((s) => s.exportActiveTrackSrt);
  const recoverProject = useSubtitleStore((s) => s.recoverProject);
  const dismissRecovery = useSubtitleStore((s) => s.dismissRecovery);
  const clearError = useSubtitleStore((s) => s.clearError);

  const srtInputRef = React.useRef<HTMLInputElement | null>(null);
  const cueRowRefs = React.useRef<Map<string, HTMLButtonElement>>(new Map());
  const [replaceText, setReplaceText] = React.useState('');

  const activeCues = React.useMemo(
    () => findActiveCuesAtTime(activeTrack.cues, playbackTimeMs),
    [activeTrack.cues, playbackTimeMs]
  );
  const activeCueId = activeCues[0]?.id ?? null;

  const overlaps = React.useMemo(
    () => detectOverlappingCues(activeTrack.cues),
    [activeTrack.cues]
  );
  const overlappingCueIds = React.useMemo(() => {
    const ids = new Set<string>();
    for (const o of overlaps) {
      ids.add(o.firstCueId);
      ids.add(o.secondCueId);
    }
    return ids;
  }, [overlaps]);

  const searchMatches = React.useMemo(
    () => searchCues(activeTrack.cues, searchQuery),
    [activeTrack.cues, searchQuery]
  );
  const searchMatchIds = React.useMemo(
    () => new Set(searchMatches.map((m) => m.cueId)),
    [searchMatches]
  );

  const selectedCue = React.useMemo(
    () =>
      activeTrack.cues.find((c) => c.id === selectedCueId) ??
      activeTrack.cues[0] ??
      null,
    [activeTrack.cues, selectedCueId]
  );

  const [startDraft, setStartDraft] = React.useState('');
  const [endDraft, setEndDraft] = React.useState('');

  React.useEffect(() => {
    if (selectedCue) {
      setStartDraft(formatEditorTimestamp(selectedCue.startMs));
      setEndDraft(formatEditorTimestamp(selectedCue.endMs));
    } else {
      setStartDraft('');
      setEndDraft('');
    }
  }, [selectedCue?.id, selectedCue?.startMs, selectedCue?.endMs]);

  // Auto-scroll active cue into view during playback.
  React.useEffect(() => {
    if (!activeCueId) return;
    const el = cueRowRefs.current.get(activeCueId);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeCueId]);

  const handleEditorKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>
  ): void => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) {
        redo();
      } else {
        undo();
      }
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      redo();
      return;
    }
    if (event.altKey && selectedCue) {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        updateCueStartMs(selectedCue.id, Math.max(0, selectedCue.startMs - 100));
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        updateCueEndMs(selectedCue.id, selectedCue.endMs + 100);
      }
    }
  };

  const handleImportSrtFile = async (
    event: React.ChangeEvent<HTMLInputElement>
  ): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    importSrtText(text);
    event.target.value = '';
  };

  const handleExportSrt = (): void => {
    const srt = exportActiveTrackSrt();
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTrack.name.replace(/\s+/g, '_')}.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const commitStartDraft = (): void => {
    if (!selectedCue) return;
    const parsed = parseEditorTimestamp(startDraft);
    if (parsed !== null) {
      updateCueStartMs(selectedCue.id, parsed);
    } else {
      setStartDraft(formatEditorTimestamp(selectedCue.startMs));
    }
  };

  const commitEndDraft = (): void => {
    if (!selectedCue) return;
    const parsed = parseEditorTimestamp(endDraft);
    if (parsed !== null) {
      updateCueEndMs(selectedCue.id, parsed);
    } else {
      setEndDraft(formatEditorTimestamp(selectedCue.endMs));
    }
  };

  const selectedIndex = selectedCue
    ? activeTrack.cues.findIndex((c) => c.id === selectedCue.id)
    : -1;
  const canMergeWithNext =
    selectedIndex >= 0 && selectedIndex < activeTrack.cues.length - 1;

  return (
    <Card
      onKeyDown={handleEditorKeyDown}
      data-testid="subtitle-editor-card"
      className="w-full border-zinc-800/90 bg-zinc-900/80"
    >
      <CardHeader className="border-b border-zinc-800/80 pb-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-lg text-zinc-50">
              <Captions className="h-5 w-5 text-indigo-400" aria-hidden="true" />
              Subtitle Editor
            </CardTitle>
            <CardDescription>
              Edit cues, synchronize timestamps with video playback, and manage
              local subtitle tracks.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={autosaveStatus === 'error' ? 'destructive' : 'secondary'}
              data-testid="autosave-status-badge"
            >
              {autosaveStatus === 'saving'
                ? 'Saving locally...'
                : autosaveStatus === 'saved'
                  ? 'Saved locally'
                  : autosaveStatus === 'error'
                    ? 'Autosave error'
                    : 'Local project'}
            </Badge>

            {overlaps.length > 0 && (
              <Badge variant="warning" data-testid="overlap-count-badge">
                {overlaps.length} overlap(s)
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-5">
        <input
          ref={srtInputRef}
          type="file"
          accept=".srt,text/plain"
          onChange={handleImportSrtFile}
          className="sr-only"
          aria-label="Import SRT file"
          data-testid="srt-file-input"
        />

        {recoveryCandidate && (
          <Alert variant="warning" data-testid="recovery-banner">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <AlertTitle>Unsaved Session Recovered</AlertTitle>
                <AlertDescription>
                  A local recovery snapshot from an unexpected closure is
                  available.
                </AlertDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={() => void recoverProject()}>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Restore
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void dismissRecovery()}
                >
                  Discard
                </Button>
              </div>
            </div>
          </Alert>
        )}

        {error && (
          <Alert variant="destructive" data-testid="subtitle-editor-error">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
                  aria-hidden="true"
                />
                <AlertDescription>{error}</AlertDescription>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={clearError}
                aria-label="Dismiss subtitle error"
                className="h-7 w-7"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </Alert>
        )}

        {/* Track & File Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Active subtitle track"
              data-testid="track-select"
              value={project.activeTrackId}
              onChange={(e) => selectTrack(e.target.value)}
              className="h-9 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-xs font-medium text-zinc-100 focus:border-indigo-500 focus:outline-none"
            >
              {project.tracks.map((track) => (
                <option key={track.id} value={track.id}>
                  {track.name} ({track.language}) · {track.cues.length} cues
                </option>
              ))}
            </select>

            <Button
              variant="outline"
              size="sm"
              onClick={() => addTrack()}
              data-testid="add-track-button"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New Track
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={toggleActiveTrackVisibility}
              aria-label={activeTrack.visible ? 'Hide track' : 'Show track'}
              title={activeTrack.visible ? 'Hide track' : 'Show track'}
            >
              {activeTrack.visible ? (
                <Eye className="h-4 w-4" aria-hidden="true" />
              ) : (
                <EyeOff className="h-4 w-4 text-zinc-500" aria-hidden="true" />
              )}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={duplicateActiveTrack}
              aria-label="Duplicate track"
              title="Duplicate track"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={!canUndoFlag}
              onClick={undo}
              aria-label="Undo"
              data-testid="undo-button"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              Undo
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={!canRedoFlag}
              onClick={redo}
              aria-label="Redo"
              data-testid="redo-button"
            >
              <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
              Redo
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => srtInputRef.current?.click()}
              data-testid="import-srt-button"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Import SRT
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={activeTrack.cues.length === 0}
              onClick={handleExportSrt}
              data-testid="export-srt-button"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export SRT
            </Button>
          </div>
        </div>

        {/* Search & Replace Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search subtitles..."
              aria-label="Search subtitles"
              data-testid="subtitle-search-input"
              className="h-9 w-full rounded-lg border border-zinc-700 bg-zinc-950 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {searchQuery.trim() && (
            <div className="flex items-center gap-1.5">
              <span
                data-testid="search-match-count"
                className="px-2 text-xs text-zinc-400"
              >
                {searchMatches.length === 0
                  ? '0 matches'
                  : `${searchMatchIndex + 1} / ${searchMatches.length}`}
              </span>
              <Button
                variant="ghost"
                size="icon"
                disabled={searchMatches.length === 0}
                onClick={prevSearchResult}
                aria-label="Previous search match"
              >
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                disabled={searchMatches.length === 0}
                onClick={nextSearchResult}
                aria-label="Next search match"
              >
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </Button>
              <input
                type="text"
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
                placeholder="Replace with..."
                aria-label="Replace subtitle text"
                className="h-9 w-36 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
              />
              <Button
                variant="secondary"
                size="sm"
                disabled={searchMatches.length === 0}
                onClick={() => replaceAllMatches(replaceText)}
              >
                Replace All
              </Button>
            </div>
          )}

          <Button
            onClick={() => addCue()}
            size="sm"
            data-testid="add-cue-button"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Subtitle
          </Button>
        </div>

        {/* Main Two-Column Editor Workspace */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Subtitle List */}
          <div className="lg:col-span-7">
            <div
              data-testid="subtitle-cue-list"
              className="max-h-96 space-y-1.5 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950/60 p-2"
            >
              {activeTrack.cues.length === 0 ? (
                <div
                  data-testid="subtitle-list-empty"
                  className="px-4 py-12 text-center text-sm text-zinc-400"
                >
                  No subtitles yet. Click <strong>Add Subtitle</strong> or
                  import an <code>.srt</code> file.
                </div>
              ) : (
                activeTrack.cues.map((cue, index) => {
                  const isActive = cue.id === activeCueId;
                  const isSelected = cue.id === selectedCue?.id;
                  const isOverlapping = overlappingCueIds.has(cue.id);
                  const isSearchMatch = searchMatchIds.has(cue.id);

                  return (
                    <button
                      key={cue.id}
                      ref={(el) => {
                        if (el) {
                          cueRowRefs.current.set(cue.id, el);
                        } else {
                          cueRowRefs.current.delete(cue.id);
                        }
                      }}
                      type="button"
                      onClick={() => selectCue(cue.id, true)}
                      data-testid={`subtitle-cue-row-${index}`}
                      data-active={isActive ? 'true' : 'false'}
                      className={cn(
                        'flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer',
                        isActive
                          ? 'border-indigo-500/70 bg-indigo-500/15'
                          : isSelected
                            ? 'border-zinc-700 bg-zinc-900'
                            : 'border-transparent bg-zinc-900/40 hover:border-zinc-800 hover:bg-zinc-900/80',
                        isSearchMatch && 'ring-1 ring-amber-400/50'
                      )}
                    >
                      <span className="mt-0.5 w-7 shrink-0 font-mono text-xs text-zinc-500">
                        #{index + 1}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-zinc-400">
                          <span>{formatEditorTimestamp(cue.startMs)}</span>
                          <span>→</span>
                          <span>{formatEditorTimestamp(cue.endMs)}</span>
                          {isOverlapping && (
                            <Badge variant="warning" className="py-0 text-[10px]">
                              Overlap
                            </Badge>
                          )}
                        </div>
                        <p className="whitespace-pre-line text-sm text-zinc-100">
                          {cue.text}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Selected Cue Text & Timing Editor */}
          <div className="lg:col-span-5">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
              {!selectedCue ? (
                <div className="py-12 text-center text-sm text-zinc-500">
                  Select a subtitle cue to edit its text and timing.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Editing Cue #{selectedIndex + 1}
                    </span>
                    <span className="font-mono text-xs text-zinc-500">
                      {Math.round(selectedCue.endMs - selectedCue.startMs)} ms
                    </span>
                  </div>

                  {/* Timing Inputs */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="cue-start-input"
                          className="text-xs text-zinc-400"
                        >
                          Start Time
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            updateCueStartMs(selectedCue.id, playbackTimeMs)
                          }
                          className="text-[11px] text-indigo-400 hover:text-indigo-300 cursor-pointer"
                        >
                          Sync to video
                        </button>
                      </div>
                      <input
                        id="cue-start-input"
                        data-testid="cue-start-input"
                        type="text"
                        value={startDraft}
                        onChange={(e) => setStartDraft(e.target.value)}
                        onBlur={commitStartDraft}
                        className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 font-mono text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="cue-end-input"
                          className="text-xs text-zinc-400"
                        >
                          End Time
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            updateCueEndMs(selectedCue.id, playbackTimeMs)
                          }
                          className="text-[11px] text-indigo-400 hover:text-indigo-300 cursor-pointer"
                        >
                          Sync to video
                        </button>
                      </div>
                      <input
                        id="cue-end-input"
                        data-testid="cue-end-input"
                        type="text"
                        value={endDraft}
                        onChange={(e) => setEndDraft(e.target.value)}
                        onBlur={commitEndDraft}
                        className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 font-mono text-xs text-zinc-100 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Multiline Text Editor */}
                  <div className="space-y-1">
                    <label
                      htmlFor="cue-text-editor"
                      className="text-xs text-zinc-400"
                    >
                      Subtitle Text (multiline supported)
                    </label>
                    <textarea
                      id="cue-text-editor"
                      data-testid="cue-text-editor"
                      rows={4}
                      value={selectedCue.text}
                      onChange={(e) =>
                        updateCueText(selectedCue.id, e.target.value)
                      }
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  {/* Cue Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => duplicateSelectedCue(selectedCue.id)}
                      data-testid="duplicate-cue-button"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Duplicate
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => splitSelectedCue(selectedCue.id)}
                      data-testid="split-cue-button"
                    >
                      <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
                      Split
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!canMergeWithNext}
                      onClick={() => mergeCueWithNext(selectedCue.id)}
                      data-testid="merge-cue-button"
                    >
                      <Merge className="h-3.5 w-3.5" aria-hidden="true" />
                      Merge Next
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeCue(selectedCue.id)}
                      data-testid="delete-cue-button"
                      className="text-red-400 hover:bg-red-950/40 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
