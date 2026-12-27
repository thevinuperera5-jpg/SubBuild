import * as React from 'react';
import {
  AlertTriangle,
  Copy,
  Download,
  FileVideo,
  FolderOpen,
  HardDrive,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { VideoMetadata } from '@subly/shared';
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
} from '@subly/ui';
import {
  BrowserVideoAdapter,
  VIDEO_FILE_INPUT_ACCEPT,
  type VideoImportAdapter,
  type VideoImportInput,
} from '@subly/video-engine';
import { useSubtitleStore } from '../../stores/subtitle-store.js';

export interface ProjectDashboardProps {
  videoAdapter?: VideoImportAdapter;
  onMediaRelinked?: (metadata: VideoMetadata, input: VideoImportInput) => void;
}

export function ProjectDashboard({
  videoAdapter,
  onMediaRelinked,
}: ProjectDashboardProps): React.ReactElement {
  const project = useSubtitleStore((s) => s.project);
  const recentProjects = useSubtitleStore((s) => s.recentProjects);
  const autosaveStatus = useSubtitleStore((s) => s.autosaveStatus);
  const autosaveIntervalMs = useSubtitleStore((s) => s.autosaveIntervalMs);
  const hasUnsavedChanges = useSubtitleStore((s) => s.hasUnsavedChanges);
  const mediaRelinkWarning = useSubtitleStore((s) => s.mediaRelinkWarning);

  const refreshProjectList = useSubtitleStore((s) => s.refreshProjectList);
  const createNewProject = useSubtitleStore((s) => s.createNewProject);
  const openProject = useSubtitleStore((s) => s.openProject);
  const saveProjectNow = useSubtitleStore((s) => s.saveProjectNow);
  const saveProjectAs = useSubtitleStore((s) => s.saveProjectAs);
  const renameCurrentProject = useSubtitleStore(
    (s) => s.renameCurrentProject
  );
  const duplicateCurrentProject = useSubtitleStore(
    (s) => s.duplicateCurrentProject
  );
  const deleteProjectById = useSubtitleStore((s) => s.deleteProjectById);
  const importProjectFromJson = useSubtitleStore(
    (s) => s.importProjectFromJson
  );
  const exportCurrentProjectJson = useSubtitleStore(
    (s) => s.exportCurrentProjectJson
  );
  const setAutosaveIntervalMs = useSubtitleStore(
    (s) => s.setAutosaveIntervalMs
  );
  const relinkMedia = useSubtitleStore((s) => s.relinkMedia);
  const dismissMediaRelinkWarning = useSubtitleStore(
    (s) => s.dismissMediaRelinkWarning
  );

  const [searchQuery, setSearchQuery] = React.useState('');
  const [nameDraft, setNameDraft] = React.useState(project.name);
  const [saveAsName, setSaveAsName] = React.useState('');
  const [showSaveAs, setShowSaveAs] = React.useState(false);

  const importJsonRef = React.useRef<HTMLInputElement | null>(null);
  const relinkInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    setNameDraft(project.name);
  }, [project.id, project.name]);

  React.useEffect(() => {
    void refreshProjectList();
  }, [refreshProjectList]);

  const filteredProjects = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return recentProjects;
    return recentProjects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.videoName?.toLowerCase().includes(q) ?? false)
    );
  }, [recentProjects, searchQuery]);

  const handleImportProjectFile = async (
    event: React.ChangeEvent<HTMLInputElement>
  ): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await importProjectFromJson(text);
    event.target.value = '';
  };

  const handleExportProjectFile = (): void => {
    const json = exportCurrentProjectJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/\s+/g, '_')}.subly.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRelinkVideoChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const adapter = videoAdapter ?? new BrowserVideoAdapter();
    const input: VideoImportInput = { kind: 'browser-file', file };
    const handle = await adapter.importVideo(input);
    relinkMedia(handle.metadata);
    onMediaRelinked?.(handle.metadata, input);
  };

  return (
    <Card
      data-testid="project-dashboard"
      className="w-full border-zinc-800/90 bg-zinc-900/80"
    >
      <CardHeader className="border-b border-zinc-800/80 pb-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-lg text-zinc-50">
              <HardDrive
                className="h-5 w-5 text-indigo-400"
                aria-hidden="true"
              />
              Local Projects &amp; Auto-Save
            </CardTitle>
            <CardDescription>
              All projects are stored locally on your device with automatic
              backups and crash recovery. Zero cloud databases.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                autosaveStatus === 'error'
                  ? 'destructive'
                  : hasUnsavedChanges
                    ? 'warning'
                    : 'success'
              }
              data-testid="project-save-status"
            >
              {hasUnsavedChanges
                ? 'Unsaved changes'
                : autosaveStatus === 'saved'
                  ? 'Saved locally'
                  : 'Local project'}
            </Badge>

            <select
              aria-label="Auto-save interval"
              data-testid="autosave-interval-select"
              value={autosaveIntervalMs}
              onChange={(e) => setAutosaveIntervalMs(Number(e.target.value))}
              className="h-8 rounded-md border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-200"
            >
              <option value={600}>Auto-save: 0.6s</option>
              <option value={2000}>Auto-save: 2s</option>
              <option value={5000}>Auto-save: 5s</option>
              <option value={15000}>Auto-save: 15s</option>
            </select>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        <input
          ref={importJsonRef}
          type="file"
          accept=".json,.subly.json,application/json"
          onChange={handleImportProjectFile}
          className="sr-only"
          data-testid="import-project-input"
        />
        <input
          ref={relinkInputRef}
          type="file"
          accept={VIDEO_FILE_INPUT_ACCEPT}
          onChange={handleRelinkVideoChange}
          className="sr-only"
          data-testid="relink-media-input"
        />

        {/* Missing Media Warning & Relink Banner */}
        {mediaRelinkWarning && (
          <Alert variant="warning" data-testid="media-relink-banner">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                  aria-hidden="true"
                />
                <div>
                  <AlertTitle>Source Video Needs Relinking</AlertTitle>
                  <AlertDescription>{mediaRelinkWarning}</AlertDescription>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => relinkInputRef.current?.click()}
                  data-testid="relink-media-button"
                >
                  <FileVideo className="h-3.5 w-3.5" aria-hidden="true" />
                  Relink Video
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={dismissMediaRelinkWarning}
                >
                  Dismiss
                </Button>
              </div>
            </div>
          </Alert>
        )}

        {/* Active Project Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              aria-label="Project name"
              data-testid="project-name-input"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => {
                if (nameDraft.trim() && nameDraft.trim() !== project.name) {
                  void renameCurrentProject(nameDraft);
                } else {
                  setNameDraft(project.name);
                }
              }}
              className="h-9 w-56 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-sm font-medium text-zinc-100 focus:border-indigo-500 focus:outline-none"
            />
            <Button
              size="sm"
              onClick={() => void saveProjectNow()}
              data-testid="save-project-button"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowSaveAs((v) => !v)}
              data-testid="save-as-toggle-button"
            >
              Save As
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void duplicateCurrentProject()}
              data-testid="duplicate-project-button"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Duplicate
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void createNewProject()}
              data-testid="new-project-button"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New Project
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => importJsonRef.current?.click()}
              data-testid="import-project-button"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Import
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={handleExportProjectFile}
              data-testid="export-project-button"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export .subly.json
            </Button>
          </div>
        </div>

        {showSaveAs && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!saveAsName.trim()) return;
              await saveProjectAs(saveAsName);
              setSaveAsName('');
              setShowSaveAs(false);
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              value={saveAsName}
              onChange={(e) => setSaveAsName(e.target.value)}
              placeholder="New project copy name..."
              aria-label="Save as project name"
              data-testid="save-as-name-input"
              className="h-9 w-60 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100"
            />
            <Button type="submit" size="sm" data-testid="confirm-save-as-button">
              Create Copy
            </Button>
          </form>
        )}

        {/* Recent Projects & Search */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Recent Local Projects ({filteredProjects.length})
            </h3>
            <div className="relative w-64">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search projects..."
                aria-label="Search projects"
                data-testid="project-search-input"
                className="h-8 w-full rounded-md border border-zinc-700 bg-zinc-950 pl-8 pr-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {filteredProjects.length === 0 ? (
            <div
              data-testid="recent-projects-empty"
              className="rounded-lg border border-dashed border-zinc-800 bg-zinc-950/40 px-4 py-6 text-center text-xs text-zinc-500"
            >
              No saved local projects match your search yet. Click{' '}
              <strong>Save</strong> to store the current project.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProjects.map((item) => {
                const isCurrent = item.id === project.id;
                return (
                  <div
                    key={item.id}
                    data-testid={`project-card-${item.id}`}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 ${
                      isCurrent
                        ? 'border-indigo-500/60 bg-indigo-500/10'
                        : 'border-zinc-800 bg-zinc-950/60'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-zinc-100">
                          {item.name}
                        </span>
                        {isCurrent && <Badge variant="default">Active</Badge>}
                      </div>
                      <p className="text-xs text-zinc-400">
                        {item.trackCount} track(s) · {item.cueCount} cue(s)
                      </p>
                      {item.videoName && (
                        <p className="truncate text-xs text-zinc-500">
                          Video: {item.videoName}
                        </p>
                      )}
                      <p className="text-[11px] text-zinc-500">
                        Modified:{' '}
                        {new Date(item.updatedAt).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex items-center justify-end gap-1.5">
                      {!isCurrent && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void openProject(item.id)}
                          data-testid={`open-project-${item.id}`}
                        >
                          <FolderOpen
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Open
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => void deleteProjectById(item.id)}
                        aria-label={`Delete project ${item.name}`}
                        data-testid={`delete-project-${item.id}`}
                        className="h-8 w-8 text-zinc-400 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
