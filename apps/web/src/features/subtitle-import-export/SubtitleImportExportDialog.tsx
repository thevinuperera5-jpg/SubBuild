import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  FolderPlus,
  Plus,
  Upload,
} from 'lucide-react';
import {
  type SubtitleExportSettings,
  exportMultipleSubtitleTracks,
  exportSubtitleTrack,
} from '@subly/export-engine';
import {
  type SubtitleFormat,
  type UnifiedSubtitleParseResult,
  detectSubtitleFormat,
  formatEditorTimestamp,
  parseSubtitleContent,
  validateTrackForExport,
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
import {
  selectActiveTrack,
  useSubtitleStore,
} from '../../stores/subtitle-store.js';

export interface SubtitleImportExportDialogProps {
  onSaveSubtitleFile?: (fileName: string, content: string) => Promise<void>;
}

const LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English (en)' },
  { code: 'si', label: 'Sinhala (si)' },
  { code: 'ta', label: 'Tamil (ta)' },
  { code: 'ja', label: 'Japanese (ja)' },
  { code: 'ko', label: 'Korean (ko)' },
  { code: 'zh', label: 'Chinese (zh)' },
  { code: 'es', label: 'Spanish (es)' },
  { code: 'fr', label: 'French (fr)' },
  { code: 'de', label: 'German (de)' },
] as const;

export function SubtitleImportExportDialog({
  onSaveSubtitleFile,
}: SubtitleImportExportDialogProps): React.ReactElement {
  const tracks = useSubtitleStore((s) => s.project.tracks);
  const activeTrack = useSubtitleStore(selectActiveTrack);
  const importSubtitleTrack = useSubtitleStore((s) => s.importSubtitleTrack);
  const importSubtitleAsNewProject = useSubtitleStore(
    (s) => s.importSubtitleAsNewProject
  );

  // Import state
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [isDragActive, setIsDragActive] = React.useState(false);
  const [importFileName, setImportFileName] = React.useState('');
  const [importTrackName, setImportTrackName] = React.useState('');
  const [importLanguage, setImportLanguage] = React.useState('en');
  const [importPreview, setImportPreview] =
    React.useState<UnifiedSubtitleParseResult | null>(null);
  const [importError, setImportError] = React.useState<string | null>(null);
  const [importSuccess, setImportSuccess] = React.useState<string | null>(null);

  // Export state
  const [exportScope, setExportScope] = React.useState<'single' | 'all'>(
    'single'
  );
  const [exportTrackId, setExportTrackId] = React.useState(activeTrack.id);
  const [exportFormat, setExportFormat] = React.useState<SubtitleFormat>('srt');
  const [exportFileName, setExportFileName] = React.useState(
    `${activeTrack.name.replace(/\s+/g, '_')}.srt`
  );
  const [exportLanguage, setExportLanguage] = React.useState(
    activeTrack.language
  );
  const [srtNumbering, setSrtNumbering] = React.useState(true);
  const [srtLineBreak, setSrtLineBreak] = React.useState<'lf' | 'crlf'>('lf');
  const [srtPrecision, setSrtPrecision] = React.useState<'ms' | 'cs'>('ms');
  const [vttCueIds, setVttCueIds] = React.useState(true);
  const [vttCueSettings, setVttCueSettings] = React.useState(true);
  const [assIncludeStyles, setAssIncludeStyles] = React.useState(true);
  const [exportNotice, setExportNotice] = React.useState<string | null>(null);
  const [exportError, setExportError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setExportTrackId(activeTrack.id);
    setExportLanguage(activeTrack.language);
    setExportFileName(
      `${activeTrack.name.replace(/\s+/g, '_')}.${exportFormat}`
    );
  }, [activeTrack.id, activeTrack.name, activeTrack.language, exportFormat]);

  const selectedExportTrack =
    tracks.find((t) => t.id === exportTrackId) ?? activeTrack;

  const exportValidation = React.useMemo(
    () => validateTrackForExport(selectedExportTrack),
    [selectedExportTrack]
  );

  const processImportedFile = async (file: File): Promise<void> => {
    setImportError(null);
    setImportSuccess(null);

    if (file.size === 0) {
      setImportPreview(null);
      setImportError(`File "${file.name}" is empty (0 bytes).`);
      return;
    }

    const content =
      typeof file.text === 'function'
        ? await file.text()
        : await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () =>
              resolve(typeof reader.result === 'string' ? reader.result : '');
            reader.onerror = () =>
              reject(reader.error ?? new Error('Failed to read file.'));
            reader.readAsText(file);
          });
    const detected = detectSubtitleFormat(file.name, content);
    if (!detected) {
      setImportPreview(null);
      setImportError(
        `Unsupported subtitle format for "${file.name}". Supported: .srt, .vtt, .ass, .ssa.`
      );
      return;
    }

    const parsed = parseSubtitleContent(content, detected);
    if (parsed.cues.length === 0 && parsed.errors.length > 0) {
      setImportPreview(null);
      setImportError(
        `Failed to parse "${file.name}": ${parsed.errors[0]?.message ?? 'Invalid subtitle file.'}`
      );
      return;
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'Imported Track';
    setImportFileName(file.name);
    setImportTrackName(baseName);
    setImportPreview(parsed);
  };

  const handleImportIntoProject = (): void => {
    if (!importPreview) return;
    const styling = importPreview.styleGroups?.[0]?.styling;
    importSubtitleTrack({
      name: importTrackName.trim() || 'Imported Track',
      language: importLanguage,
      format: importPreview.detectedFormat,
      cues: importPreview.cues,
      ...(styling ? { styling } : {}),
    });
    setImportSuccess(
      `Imported ${importPreview.cues.length} cue(s) as "${importTrackName || 'Imported Track'}".`
    );
    setImportPreview(null);
  };

  const handleImportAsNewProject = async (): Promise<void> => {
    if (!importPreview) return;
    const styling = importPreview.styleGroups?.[0]?.styling;
    await importSubtitleAsNewProject({
      projectName: importTrackName.trim() || 'Imported Project',
      trackName: importTrackName.trim() || 'Subtitle Track 1',
      language: importLanguage,
      format: importPreview.detectedFormat,
      cues: importPreview.cues,
      ...(styling ? { styling } : {}),
    });
    setImportSuccess(
      `Created new project with ${importPreview.cues.length} imported cue(s).`
    );
    setImportPreview(null);
  };

  const triggerDownload = (
    fileName: string,
    content: string,
    mimeType: string
  ): void => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExport = async (): Promise<void> => {
    setExportError(null);
    setExportNotice(null);

    const settings: SubtitleExportSettings = {
      srt: {
        includeNumbering: srtNumbering,
        lineBreak: srtLineBreak,
        timestampPrecision: srtPrecision,
      },
      vtt: {
        includeCueIdentifiers: vttCueIds,
        includeCueSettings: vttCueSettings,
      },
      ass: {
        includeStyleDefinitions: assIncludeStyles,
      },
    };

    try {
      if (exportScope === 'all') {
        const results = exportMultipleSubtitleTracks(
          tracks,
          exportFormat,
          settings
        );
        for (const item of results) {
          const name = `${item.trackName.replace(/\s+/g, '_')}.${item.language}.${exportFormat}`;
          if (onSaveSubtitleFile) {
            await onSaveSubtitleFile(name, item.result.content);
          } else {
            triggerDownload(name, item.result.content, item.result.mimeType);
          }
        }
        setExportNotice(
          `Exported ${results.length} track(s) as .${exportFormat} locally.`
        );
        return;
      }

      const targetTrack = {
        ...selectedExportTrack,
        language: exportLanguage,
      };
      const result = exportSubtitleTrack(targetTrack, exportFormat, settings);
      if (result.validationErrors.length > 0) {
        setExportError(result.validationErrors.join(' '));
        return;
      }

      const fileName = exportFileName.trim() || `subtitles.${exportFormat}`;
      if (onSaveSubtitleFile) {
        await onSaveSubtitleFile(fileName, result.content);
      } else {
        triggerDownload(fileName, result.content, result.mimeType);
      }
      setExportNotice(`Exported "${fileName}" locally.`);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Subtitle export failed.'
      );
    }
  };

  return (
    <Card
      data-testid="subtitle-import-export-dialog"
      className="w-full border-zinc-800/90 bg-zinc-900/80"
    >
      <CardHeader className="border-b border-zinc-800/80 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-lg text-zinc-50">
              <FileText
                className="h-5 w-5 text-indigo-400"
                aria-hidden="true"
              />
              Subtitle Import &amp; Export Engine
            </CardTitle>
            <CardDescription>
              Import or export SRT, WebVTT, ASS, and SSA subtitle files locally
              with Unicode and formatting diagnostics.
            </CardDescription>
          </div>
          <Badge variant="secondary">SRT · VTT · ASS · SSA</Badge>
        </div>
      </CardHeader>

      <CardContent className="grid grid-cols-1 gap-6 pt-5 lg:grid-cols-2">
        {/* IMPORT PANEL */}
        <section className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Import Subtitle File
          </h3>

          <input
            ref={fileInputRef}
            type="file"
            accept=".srt,.vtt,.ass,.ssa,text/plain,text/vtt"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void processImportedFile(file);
              e.target.value = '';
            }}
            className="sr-only"
            data-testid="subtitle-engine-import-input"
          />

          <div
            data-testid="subtitle-import-dropzone"
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragActive(true);
            }}
            onDragLeave={() => setIsDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragActive(false);
              const file = e.dataTransfer?.files?.[0];
              if (file) void processImportedFile(file);
            }}
            className={cn(
              'flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-5 text-center transition-colors',
              isDragActive
                ? 'border-indigo-400 bg-indigo-500/10'
                : 'border-zinc-700/80 bg-zinc-900/40'
            )}
          >
            <Upload className="h-6 w-6 text-indigo-400" aria-hidden="true" />
            <p className="text-xs text-zinc-300">
              Drop a <code>.srt</code>, <code>.vtt</code>, <code>.ass</code>, or{' '}
              <code>.ssa</code> file here
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              data-testid="subtitle-engine-browse-button"
            >
              Choose Subtitle File
            </Button>
          </div>

          {importError && (
            <Alert variant="destructive" data-testid="subtitle-import-error">
              <AlertTriangle className="h-4 w-4 text-red-400" />
              <AlertDescription>{importError}</AlertDescription>
            </Alert>
          )}

          {importSuccess && (
            <Alert data-testid="subtitle-import-success">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <AlertDescription>{importSuccess}</AlertDescription>
            </Alert>
          )}

          {importPreview && (
            <div
              data-testid="subtitle-import-preview"
              className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-900/80 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-200">
                  {importFileName}
                </span>
                <div className="flex items-center gap-1.5">
                  <Badge variant="default" className="uppercase">
                    {importPreview.detectedFormat}
                  </Badge>
                  <Badge variant="secondary">
                    {importPreview.cues.length} cues
                  </Badge>
                </div>
              </div>

              {importPreview.warnings.map((warn) => (
                <Alert
                  key={warn}
                  variant="warning"
                  data-testid="subtitle-import-warning"
                >
                  <AlertTriangle className="h-4 w-4 text-amber-400" />
                  <AlertDescription className="text-xs">{warn}</AlertDescription>
                </Alert>
              ))}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={importTrackName}
                  onChange={(e) => setImportTrackName(e.target.value)}
                  placeholder="Track name"
                  aria-label="Import track name"
                  data-testid="import-track-name-input"
                  className="h-8 rounded-md border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100"
                />
                <select
                  value={importLanguage}
                  onChange={(e) => setImportLanguage(e.target.value)}
                  aria-label="Import track language"
                  data-testid="import-track-language-select"
                  className="h-8 rounded-md border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-100"
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="max-h-28 space-y-1 overflow-y-auto rounded border border-zinc-800 bg-zinc-950 p-2 text-xs">
                {importPreview.cues.slice(0, 4).map((cue, idx) => (
                  <div key={cue.id} className="truncate text-zinc-300">
                    <span className="mr-2 font-mono text-zinc-500">
                      #{idx + 1} {formatEditorTimestamp(cue.startMs)}
                    </span>
                    {cue.text}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={handleImportIntoProject}
                  data-testid="confirm-import-track-button"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Import into Project
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleImportAsNewProject()}
                  data-testid="confirm-import-new-project-button"
                >
                  <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Import as New Project
                </Button>
              </div>
            </div>
          )}
        </section>

        {/* EXPORT PANEL */}
        <section className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Export Subtitles
          </h3>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="sub-export-format"
                className="text-xs text-zinc-400"
              >
                Format
              </label>
              <select
                id="sub-export-format"
                data-testid="sub-export-format-select"
                value={exportFormat}
                onChange={(e) =>
                  setExportFormat(e.target.value as SubtitleFormat)
                }
                className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-xs uppercase text-zinc-100"
              >
                <option value="srt">SRT (.srt)</option>
                <option value="vtt">WebVTT (.vtt)</option>
                <option value="ass">ASS (.ass)</option>
                <option value="ssa">SSA (.ssa)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="sub-export-scope"
                className="text-xs text-zinc-400"
              >
                Tracks
              </label>
              <select
                id="sub-export-scope"
                data-testid="sub-export-scope-select"
                value={exportScope === 'all' ? '__all__' : selectedExportTrack.id}
                onChange={(e) => {
                  if (e.target.value === '__all__') {
                    setExportScope('all');
                  } else {
                    setExportScope('single');
                    setExportTrackId(e.target.value);
                  }
                }}
                className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-xs text-zinc-100"
              >
                {tracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.language})
                  </option>
                ))}
                {tracks.length > 1 && (
                  <option value="__all__">
                    Export All Tracks Separately ({tracks.length})
                  </option>
                )}
              </select>
            </div>
          </div>

          {exportScope === 'single' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="sub-export-filename"
                  className="text-xs text-zinc-400"
                >
                  Filename
                </label>
                <input
                  id="sub-export-filename"
                  data-testid="sub-export-filename-input"
                  type="text"
                  value={exportFileName}
                  onChange={(e) => setExportFileName(e.target.value)}
                  className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-xs text-zinc-100"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="sub-export-language"
                  className="text-xs text-zinc-400"
                >
                  Export Language
                </label>
                <select
                  id="sub-export-language"
                  value={exportLanguage}
                  onChange={(e) => setExportLanguage(e.target.value)}
                  className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 text-xs text-zinc-100"
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Format-Specific Export Settings */}
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3 text-xs text-zinc-300">
            {exportFormat === 'srt' && (
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={srtNumbering}
                    onChange={(e) => setSrtNumbering(e.target.checked)}
                  />
                  Cue numbering
                </label>
                <select
                  aria-label="SRT line endings"
                  value={srtLineBreak}
                  onChange={(e) =>
                    setSrtLineBreak(e.target.value as 'lf' | 'crlf')
                  }
                  className="h-7 rounded border border-zinc-700 bg-zinc-950 px-2"
                >
                  <option value="lf">LF (\n)</option>
                  <option value="crlf">CRLF (\r\n)</option>
                </select>
                <select
                  aria-label="SRT timestamp precision"
                  value={srtPrecision}
                  onChange={(e) =>
                    setSrtPrecision(e.target.value as 'ms' | 'cs')
                  }
                  className="h-7 rounded border border-zinc-700 bg-zinc-950 px-2"
                >
                  <option value="ms">Millisecond precision</option>
                  <option value="cs">Centisecond precision</option>
                </select>
              </div>
            )}

            {exportFormat === 'vtt' && (
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={vttCueIds}
                    onChange={(e) => setVttCueIds(e.target.checked)}
                  />
                  Include cue identifiers
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={vttCueSettings}
                    onChange={(e) => setVttCueSettings(e.target.checked)}
                  />
                  Include cue settings
                </label>
              </div>
            )}

            {(exportFormat === 'ass' || exportFormat === 'ssa') && (
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={assIncludeStyles}
                  onChange={(e) => setAssIncludeStyles(e.target.checked)}
                />
                Include [V4{exportFormat === 'ass' ? '+' : ''} Styles]
                definitions
              </label>
            )}
          </div>

          {exportValidation.warnings.length > 0 && (
            <Alert variant="warning" data-testid="sub-export-warnings">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              <AlertTitle>Validation Warnings</AlertTitle>
              <AlertDescription className="text-xs">
                {exportValidation.warnings.join(' ')}
              </AlertDescription>
            </Alert>
          )}

          {exportError && (
            <Alert variant="destructive" data-testid="sub-export-error">
              <AlertTriangle className="h-4 w-4 text-red-400" />
              <AlertDescription>{exportError}</AlertDescription>
            </Alert>
          )}

          {exportNotice && (
            <Alert data-testid="sub-export-success">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <AlertDescription>{exportNotice}</AlertDescription>
            </Alert>
          )}

          <Button
            onClick={() => void handleExport()}
            disabled={!exportValidation.valid}
            data-testid="sub-export-button"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {exportScope === 'all'
              ? `Export ${tracks.length} Tracks (.${exportFormat})`
              : `Export .${exportFormat.toUpperCase()}`}
          </Button>
        </section>
      </CardContent>
    </Card>
  );
}
