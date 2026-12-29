import { create } from 'zustand';
import type { VideoMetadata } from '@subly/shared';
import {
  AutosaveController,
  IndexedDbProjectStorage,
  type ProjectSummary,
  type SublyProject,
  createInitialProject,
  duplicateProjectData,
  exportProjectJson,
  importProjectJson,
  renameProjectData,
  validateRelinkCandidate,
} from '@subly/project-manager';
import {
  type HistoryState,
  type SubtitleCue,
  type SubtitleFormat,
  type SubtitleStylePreset,
  SubtitleStylePresetSchema,
  type SubtitleStyling,
  type SubtitleTrack,
  canRedo,
  canUndo,
  changeCueEndTime,
  changeCueStartTime,
  createCue,
  createCustomStylePreset,
  createHistory,
  createTrack,
  deleteCue,
  duplicateCue,
  duplicateTrack,
  mergeCues,
  parseSrt,
  pushHistory,
  redoHistory,
  renameTrack,
  replaceCueText,
  searchCues,
  serializeSrt,
  setTrackLanguage,
  setTrackVisibility,
  shiftCuesTiming,
  splitCue,
  undoHistory,
  updateCue,
  updateTrackStyling,
} from '@subly/subtitle-core';

const DEFAULT_PROJECT_ID = 'subly-default-project';
const CUSTOM_PRESETS_KEY = 'subly:custom-presets';
const storage = new IndexedDbProjectStorage();

function loadCustomPresetsFromStorage(): SubtitleStylePreset[] {
  if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
    return [];
  }
  try {
    const ls = globalThis.localStorage as unknown as {
      getItem?: (k: string) => string | null;
    };
    if (typeof ls?.getItem !== 'function') return [];
    const raw = ls.getItem(CUSTOM_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => SubtitleStylePresetSchema.safeParse(item))
      .filter((r): r is { success: true; data: SubtitleStylePreset } => r.success)
      .map((r) => r.data);
  } catch {
    return [];
  }
}

function saveCustomPresetsToStorage(presets: readonly SubtitleStylePreset[]): void {
  if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
    return;
  }
  try {
    const ls = globalThis.localStorage as unknown as {
      setItem?: (k: string, v: string) => void;
    };
    if (typeof ls?.setItem === 'function') {
      ls.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(presets));
    }
  } catch {
    // ignore storage quota errors
  }
}

export interface SubtitleStoreState {
  project: SublyProject;
  history: HistoryState<SubtitleTrack[]>;
  selectedCueId: string | null;
  subtitlesVisible: boolean;
  playbackTimeMs: number;
  seekRequest: { timeMs: number; nonce: number } | null;
  searchQuery: string;
  searchMatchIndex: number;
  autosaveStatus: 'idle' | 'saving' | 'saved' | 'error';
  autosaveIntervalMs: number;
  hasUnsavedChanges: boolean;
  lastSavedAt: number | null;
  recoveryCandidate: SublyProject | null;
  recentProjects: ProjectSummary[];
  mediaRelinkWarning: string | null;
  customPresets: SubtitleStylePreset[];
  error: string | null;

  refreshProjectList: () => Promise<void>;
  createNewProject: (name?: string) => Promise<void>;
  openProject: (id: string) => Promise<SublyProject | null>;
  saveProjectNow: () => Promise<void>;
  saveProjectAs: (name: string) => Promise<void>;
  renameCurrentProject: (name: string) => Promise<void>;
  duplicateCurrentProject: () => Promise<void>;
  deleteProjectById: (id: string) => Promise<void>;
  restoreProjectBackup: (id: string) => Promise<void>;
  importProjectFromJson: (rawJson: string) => Promise<void>;
  exportCurrentProjectJson: () => string;
  setAutosaveIntervalMs: (ms: number) => void;
  relinkMedia: (
    candidate: VideoMetadata
  ) => { compatible: boolean; warnings: string[] };
  dismissMediaRelinkWarning: () => void;

  checkForRecovery: (projectId?: string) => Promise<void>;
  recoverProject: () => Promise<void>;
  dismissRecovery: () => Promise<void>;
  attachVideo: (video: VideoMetadata | null) => void;
  setPlaybackTimeMs: (timeMs: number) => void;
  requestSeekMs: (timeMs: number) => void;
  toggleSubtitlesVisible: () => void;
  selectCue: (cueId: string | null, seekToCue?: boolean) => void;

  addCue: (options?: { startMs?: number; endMs?: number; text?: string }) => void;
  updateCueText: (cueId: string, text: string) => void;
  updateCueStartMs: (cueId: string, startMs: number) => void;
  updateCueEndMs: (cueId: string, endMs: number) => void;
  removeCue: (cueId: string) => void;
  duplicateSelectedCue: (cueId: string) => void;
  splitSelectedCue: (cueId: string, splitMs?: number) => void;
  mergeCueWithNext: (cueId: string) => void;
  shiftAllCues: (deltaMs: number) => void;

  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  setSearchQuery: (query: string) => void;
  nextSearchResult: () => void;
  prevSearchResult: () => void;
  replaceAllMatches: (replacement: string) => void;

  addTrack: (name?: string, language?: string) => void;
  selectTrack: (trackId: string) => void;
  renameActiveTrack: (name: string) => void;
  setActiveTrackLanguage: (language: string) => void;
  toggleActiveTrackVisibility: () => void;
  duplicateActiveTrack: () => void;
  updateActiveTrackStyling: (patch: Partial<SubtitleStyling>) => void;
  applyPresetToActiveTrack: (preset: SubtitleStylePreset) => void;
  saveCustomPreset: (name: string) => SubtitleStylePreset;
  deleteCustomPreset: (presetId: string) => void;

  importSrtText: (srtText: string) => { imported: number; errors: number };
  importSubtitleTrack: (options: {
    name: string;
    language: string;
    format: SubtitleFormat;
    cues: SubtitleCue[];
    styling?: Partial<SubtitleStyling>;
  }) => void;
  importSubtitleAsNewProject: (options: {
    projectName: string;
    trackName: string;
    language: string;
    format: SubtitleFormat;
    cues: SubtitleCue[];
    styling?: Partial<SubtitleStyling>;
  }) => Promise<void>;
  exportActiveTrackSrt: () => string;
  clearError: () => void;
  resetStoreForTests: () => void;
}

function makeDefaultProject(): SublyProject {
  return createInitialProject({
    id: DEFAULT_PROJECT_ID,
    name: 'Untitled Subly Project',
  });
}

let seekNonce = 0;

export const useSubtitleStore = create<SubtitleStoreState>((set, get) => {
  const autosave = new AutosaveController({
    storage,
    debounceMs: 600,
    onSaved: (savedAt) => {
      set({
        autosaveStatus: 'saved',
        hasUnsavedChanges: false,
        lastSavedAt: savedAt,
      });
    },
    onError: () => {
      set({ autosaveStatus: 'error' });
    },
  });

  const commitTracks = (
    nextTracks: SubtitleTrack[],
    extra?: Partial<SubtitleStoreState>
  ): void => {
    const state = get();
    const nextProject: SublyProject = {
      ...state.project,
      tracks: nextTracks,
      updatedAt: Date.now(),
    };
    const nextHistory = pushHistory(state.history, nextTracks);
    set({
      project: nextProject,
      history: nextHistory,
      autosaveStatus: 'saving',
      hasUnsavedChanges: true,
      error: null,
      ...extra,
    });
    autosave.schedule(nextProject);
  };

  const getActiveTrack = (): SubtitleTrack | undefined => {
    const { project } = get();
    return (
      project.tracks.find((t) => t.id === project.activeTrackId) ??
      project.tracks[0]
    );
  };

  const initialProject = makeDefaultProject();

  return {
    project: initialProject,
    history: createHistory(initialProject.tracks),
    selectedCueId: null,
    subtitlesVisible: true,
    playbackTimeMs: 0,
    seekRequest: null,
    searchQuery: '',
    searchMatchIndex: 0,
    autosaveStatus: 'idle',
    autosaveIntervalMs: 600,
    hasUnsavedChanges: false,
    lastSavedAt: null,
    recoveryCandidate: null,
    recentProjects: [],
    mediaRelinkWarning: null,
    customPresets: loadCustomPresetsFromStorage(),
    error: null,

    refreshProjectList: async () => {
      try {
        const list = await storage.listProjects();
        set({ recentProjects: list });
      } catch (err) {
        set({
          error:
            err instanceof Error ? err.message : 'Failed to list local projects.',
        });
      }
    },

    createNewProject: async (name) => {
      await autosave.flush();
      const fresh = createInitialProject({
        name: name?.trim() || 'Untitled Subly Project',
      });
      await storage.saveProject(fresh);
      set({
        project: fresh,
        history: createHistory(fresh.tracks),
        selectedCueId: null,
        playbackTimeMs: 0,
        mediaRelinkWarning: null,
        hasUnsavedChanges: false,
        autosaveStatus: 'saved',
        lastSavedAt: Date.now(),
        error: null,
      });
      await get().refreshProjectList();
    },

    openProject: async (id) => {
      try {
        await autosave.flush();
        const loaded = await storage.loadProject(id);
        if (!loaded) {
          set({ error: `Project "${id}" was not found locally.` });
          return null;
        }
        const needsRelink =
          loaded.videoRef !== null &&
          (loaded.videoRef.sourceType === 'browser-file'
            ? !loaded.videoRef.previewUrl
            : false);

        set({
          project: loaded,
          history: createHistory(loaded.tracks),
          selectedCueId: loaded.tracks[0]?.cues[0]?.id ?? null,
          playbackTimeMs: 0,
          hasUnsavedChanges: false,
          autosaveStatus: 'saved',
          mediaRelinkWarning: needsRelink
            ? `Original video "${loaded.videoRef?.name}" needs to be relinked from your device. All subtitle tracks and cues are preserved.`
            : null,
          error: null,
        });
        await get().checkForRecovery(loaded.id);
        return loaded;
      } catch (err) {
        set({
          error:
            err instanceof Error
              ? err.message
              : 'Failed to open local project.',
        });
        return null;
      }
    },

    saveProjectNow: async () => {
      const { project } = get();
      set({ autosaveStatus: 'saving' });
      try {
        const toSave: SublyProject = {
          ...project,
          updatedAt: Date.now(),
        };
        await storage.saveProject(toSave);
        await storage.clearRecoverySnapshot(toSave.id);
        set({
          project: toSave,
          hasUnsavedChanges: false,
          autosaveStatus: 'saved',
          lastSavedAt: Date.now(),
          error: null,
        });
        await get().refreshProjectList();
      } catch (err) {
        set({
          autosaveStatus: 'error',
          error:
            err instanceof Error ? err.message : 'Failed to save project.',
        });
      }
    },

    saveProjectAs: async (name) => {
      const copy = duplicateProjectData(get().project, name);
      try {
        await storage.saveProject(copy);
        set({
          project: copy,
          history: createHistory(copy.tracks),
          hasUnsavedChanges: false,
          autosaveStatus: 'saved',
          lastSavedAt: Date.now(),
          error: null,
        });
        await get().refreshProjectList();
      } catch (err) {
        set({
          autosaveStatus: 'error',
          error:
            err instanceof Error ? err.message : 'Failed to save project copy.',
        });
      }
    },

    renameCurrentProject: async (name) => {
      try {
        const renamed = renameProjectData(get().project, name);
        set({ project: renamed, hasUnsavedChanges: true, autosaveStatus: 'saving' });
        autosave.schedule(renamed);
        await get().refreshProjectList();
      } catch (err) {
        set({
          error:
            err instanceof Error ? err.message : 'Failed to rename project.',
        });
      }
    },

    duplicateCurrentProject: async () => {
      const copy = duplicateProjectData(get().project);
      await storage.saveProject(copy);
      set({
        project: copy,
        history: createHistory(copy.tracks),
        hasUnsavedChanges: false,
        autosaveStatus: 'saved',
        lastSavedAt: Date.now(),
      });
      await get().refreshProjectList();
    },

    deleteProjectById: async (id) => {
      await storage.deleteProject(id);
      if (get().project.id === id) {
        const remaining = await storage.listProjects();
        if (remaining.length > 0 && remaining[0]) {
          await get().openProject(remaining[0].id);
        } else {
          await get().createNewProject('Untitled Subly Project');
        }
      }
      await get().refreshProjectList();
    },

    restoreProjectBackup: async (id) => {
      const restored = await storage.restoreFromBackup(id);
      if (!restored) {
        set({ error: 'No backup found for this project.' });
        return;
      }
      set({
        project: restored,
        history: createHistory(restored.tracks),
        selectedCueId: restored.tracks[0]?.cues[0]?.id ?? null,
        autosaveStatus: 'saved',
        hasUnsavedChanges: false,
        error: null,
      });
      await get().refreshProjectList();
    },

    importProjectFromJson: async (rawJson) => {
      try {
        const imported = importProjectJson(rawJson);
        await storage.saveProject(imported);
        const needsRelink =
          imported.videoRef !== null && !imported.videoRef.previewUrl;
        set({
          project: imported,
          history: createHistory(imported.tracks),
          selectedCueId: imported.tracks[0]?.cues[0]?.id ?? null,
          hasUnsavedChanges: false,
          autosaveStatus: 'saved',
          mediaRelinkWarning: needsRelink
            ? `Original video "${imported.videoRef?.name}" needs to be relinked from your device.`
            : null,
          error: null,
        });
        await get().refreshProjectList();
      } catch (err) {
        set({
          error:
            err instanceof Error
              ? err.message
              : 'Failed to import project file.',
        });
      }
    },

    exportCurrentProjectJson: () => exportProjectJson(get().project),

    setAutosaveIntervalMs: (ms) => {
      autosave.setDebounceMs(ms);
      set({ autosaveIntervalMs: autosave.getDebounceMs() });
    },

    relinkMedia: (candidate) => {
      const { project } = get();
      const validation = validateRelinkCandidate(project.videoRef, candidate);
      const nextProject: SublyProject = {
        ...project,
        videoRef: candidate,
        videoDurationMs:
          candidate.durationSeconds != null
            ? Math.round(candidate.durationSeconds * 1000)
            : project.videoDurationMs,
        updatedAt: Date.now(),
      };
      set({
        project: nextProject,
        mediaRelinkWarning:
          validation.warnings.length > 0
            ? validation.warnings.join(' ')
            : null,
        hasUnsavedChanges: true,
        autosaveStatus: 'saving',
      });
      autosave.schedule(nextProject);
      return validation;
    },

    dismissMediaRelinkWarning: () => set({ mediaRelinkWarning: null }),

    checkForRecovery: async (projectId = DEFAULT_PROJECT_ID) => {
      const snapshot = await storage.loadRecoverySnapshot(projectId);
      if (snapshot) {
        set({ recoveryCandidate: snapshot });
      }
    },

    recoverProject: async () => {
      const { recoveryCandidate } = get();
      if (!recoveryCandidate) return;
      set({
        project: recoveryCandidate,
        history: createHistory(recoveryCandidate.tracks),
        selectedCueId: recoveryCandidate.tracks[0]?.cues[0]?.id ?? null,
        recoveryCandidate: null,
        autosaveStatus: 'saving',
      });
      await storage.saveProject(recoveryCandidate);
      await storage.clearRecoverySnapshot(recoveryCandidate.id);
      set({ autosaveStatus: 'saved', lastSavedAt: Date.now() });
    },

    dismissRecovery: async () => {
      const { recoveryCandidate } = get();
      if (recoveryCandidate) {
        await storage.clearRecoverySnapshot(recoveryCandidate.id);
      }
      set({ recoveryCandidate: null });
    },

    attachVideo: (video) => {
      const { project } = get();
      const nextProject: SublyProject = {
        ...project,
        videoRef: video,
        videoDurationMs:
          video?.durationSeconds != null
            ? Math.round(video.durationSeconds * 1000)
            : null,
        updatedAt: Date.now(),
      };
      set({ project: nextProject });
      autosave.schedule(nextProject);
    },

    setPlaybackTimeMs: (timeMs) => {
      set({ playbackTimeMs: timeMs });
    },

    requestSeekMs: (timeMs) => {
      seekNonce += 1;
      set({
        playbackTimeMs: timeMs,
        seekRequest: { timeMs, nonce: seekNonce },
      });
    },

    toggleSubtitlesVisible: () => {
      set((state) => ({ subtitlesVisible: !state.subtitlesVisible }));
    },

    selectCue: (cueId, seekToCue = false) => {
      set({ selectedCueId: cueId });
      if (seekToCue && cueId) {
        const track = getActiveTrack();
        const cue = track?.cues.find((c) => c.id === cueId);
        if (cue) {
          get().requestSeekMs(cue.startMs);
        }
      }
    },

    addCue: (options) => {
      const track = getActiveTrack();
      if (!track || track.locked) return;
      const lastCue = track.cues[track.cues.length - 1];
      const defaultStart =
        options?.startMs ??
        (get().playbackTimeMs > 0
          ? get().playbackTimeMs
          : lastCue
            ? lastCue.endMs + 200
            : 0);
      const defaultEnd = options?.endMs ?? defaultStart + 2500;
      const text = options?.text ?? 'New subtitle';

      try {
        const nextCues = createCue(track.cues, {
          startMs: defaultStart,
          endMs: defaultEnd,
          text,
        });
        const created =
          nextCues.find(
            (c) => !track.cues.some((existing) => existing.id === c.id)
          ) ?? null;
        const nextTracks = get().project.tracks.map((t) =>
          t.id === track.id ? { ...t, cues: nextCues } : t
        );
        commitTracks(nextTracks, {
          selectedCueId: created?.id ?? get().selectedCueId,
        });
      } catch (err) {
        set({
          error:
            err instanceof Error ? err.message : 'Unable to create subtitle cue.',
        });
      }
    },

    updateCueText: (cueId, text) => {
      const track = getActiveTrack();
      if (!track || track.locked) return;
      try {
        const nextCues = updateCue(track.cues, cueId, { text });
        const nextTracks = get().project.tracks.map((t) =>
          t.id === track.id ? { ...t, cues: nextCues } : t
        );
        commitTracks(nextTracks);
      } catch (err) {
        set({
          error:
            err instanceof Error ? err.message : 'Unable to update subtitle text.',
        });
      }
    },

    updateCueStartMs: (cueId, startMs) => {
      const track = getActiveTrack();
      if (!track || track.locked) return;
      try {
        const nextCues = changeCueStartTime(track.cues, cueId, startMs);
        const nextTracks = get().project.tracks.map((t) =>
          t.id === track.id ? { ...t, cues: nextCues } : t
        );
        commitTracks(nextTracks);
      } catch (err) {
        set({
          error:
            err instanceof Error ? err.message : 'Invalid start timestamp.',
        });
      }
    },

    updateCueEndMs: (cueId, endMs) => {
      const track = getActiveTrack();
      if (!track || track.locked) return;
      try {
        const nextCues = changeCueEndTime(track.cues, cueId, endMs);
        const nextTracks = get().project.tracks.map((t) =>
          t.id === track.id ? { ...t, cues: nextCues } : t
        );
        commitTracks(nextTracks);
      } catch (err) {
        set({
          error: err instanceof Error ? err.message : 'Invalid end timestamp.',
        });
      }
    },

    removeCue: (cueId) => {
      const track = getActiveTrack();
      if (!track || track.locked) return;
      const nextCues = deleteCue(track.cues, cueId);
      const nextTracks = get().project.tracks.map((t) =>
        t.id === track.id ? { ...t, cues: nextCues } : t
      );
      commitTracks(nextTracks, {
        selectedCueId:
          get().selectedCueId === cueId
            ? nextCues[0]?.id ?? null
            : get().selectedCueId,
      });
    },

    duplicateSelectedCue: (cueId) => {
      const track = getActiveTrack();
      if (!track || track.locked) return;
      const nextCues = duplicateCue(track.cues, cueId);
      const nextTracks = get().project.tracks.map((t) =>
        t.id === track.id ? { ...t, cues: nextCues } : t
      );
      commitTracks(nextTracks);
    },

    splitSelectedCue: (cueId, splitMs) => {
      const track = getActiveTrack();
      if (!track || track.locked) return;
      try {
        const nextCues = splitCue(track.cues, cueId, splitMs);
        const nextTracks = get().project.tracks.map((t) =>
          t.id === track.id ? { ...t, cues: nextCues } : t
        );
        commitTracks(nextTracks);
      } catch (err) {
        set({
          error: err instanceof Error ? err.message : 'Unable to split cue.',
        });
      }
    },

    mergeCueWithNext: (cueId) => {
      const track = getActiveTrack();
      if (!track || track.locked) return;
      const idx = track.cues.findIndex((c) => c.id === cueId);
      const nextCue = idx >= 0 ? track.cues[idx + 1] : undefined;
      if (!nextCue) return;
      const nextCues = mergeCues(track.cues, cueId, nextCue.id);
      const nextTracks = get().project.tracks.map((t) =>
        t.id === track.id ? { ...t, cues: nextCues } : t
      );
      commitTracks(nextTracks, { selectedCueId: cueId });
    },

    shiftAllCues: (deltaMs) => {
      const track = getActiveTrack();
      if (!track || track.locked) return;
      const nextCues = shiftCuesTiming(track.cues, deltaMs);
      const nextTracks = get().project.tracks.map((t) =>
        t.id === track.id ? { ...t, cues: nextCues } : t
      );
      commitTracks(nextTracks);
    },

    undo: () => {
      const { history, project } = get();
      if (!canUndo(history)) return;
      const prevHistory = undoHistory(history);
      const nextProject: SublyProject = {
        ...project,
        tracks: prevHistory.present,
        updatedAt: Date.now(),
      };
      set({
        project: nextProject,
        history: prevHistory,
        autosaveStatus: 'saving',
      });
      autosave.schedule(nextProject);
    },

    redo: () => {
      const { history, project } = get();
      if (!canRedo(history)) return;
      const nextHistory = redoHistory(history);
      const nextProject: SublyProject = {
        ...project,
        tracks: nextHistory.present,
        updatedAt: Date.now(),
      };
      set({
        project: nextProject,
        history: nextHistory,
        autosaveStatus: 'saving',
      });
      autosave.schedule(nextProject);
    },

    canUndo: () => canUndo(get().history),
    canRedo: () => canRedo(get().history),

    setSearchQuery: (query) => {
      set({ searchQuery: query, searchMatchIndex: 0 });
    },

    nextSearchResult: () => {
      const track = getActiveTrack();
      if (!track) return;
      const matches = searchCues(track.cues, get().searchQuery);
      if (matches.length === 0) return;
      const nextIdx = (get().searchMatchIndex + 1) % matches.length;
      const match = matches[nextIdx];
      set({ searchMatchIndex: nextIdx });
      if (match) {
        get().selectCue(match.cueId, true);
      }
    },

    prevSearchResult: () => {
      const track = getActiveTrack();
      if (!track) return;
      const matches = searchCues(track.cues, get().searchQuery);
      if (matches.length === 0) return;
      const prevIdx =
        (get().searchMatchIndex - 1 + matches.length) % matches.length;
      const match = matches[prevIdx];
      set({ searchMatchIndex: prevIdx });
      if (match) {
        get().selectCue(match.cueId, true);
      }
    },

    replaceAllMatches: (replacement) => {
      const track = getActiveTrack();
      const { searchQuery } = get();
      if (!track || track.locked || !searchQuery.trim()) return;
      const nextCues = replaceCueText(track.cues, searchQuery, replacement);
      const nextTracks = get().project.tracks.map((t) =>
        t.id === track.id ? { ...t, cues: nextCues } : t
      );
      commitTracks(nextTracks);
    },

    addTrack: (name, language = 'en') => {
      const { project } = get();
      const newTrack = createTrack({
        name: name?.trim() || `Subtitle Track ${project.tracks.length + 1}`,
        language,
        type: 'custom',
      });
      commitTracks([...project.tracks, newTrack], {
        project: {
          ...project,
          tracks: [...project.tracks, newTrack],
          activeTrackId: newTrack.id,
          updatedAt: Date.now(),
        },
        selectedCueId: null,
      });
    },

    selectTrack: (trackId) => {
      const { project } = get();
      const target = project.tracks.find((t) => t.id === trackId);
      if (!target) return;
      set({
        project: { ...project, activeTrackId: trackId },
        selectedCueId: target.cues[0]?.id ?? null,
      });
    },

    renameActiveTrack: (name) => {
      const track = getActiveTrack();
      if (!track) return;
      commitTracks(renameTrack(get().project.tracks, track.id, name));
    },

    setActiveTrackLanguage: (language) => {
      const track = getActiveTrack();
      if (!track) return;
      commitTracks(setTrackLanguage(get().project.tracks, track.id, language));
    },

    toggleActiveTrackVisibility: () => {
      const track = getActiveTrack();
      if (!track) return;
      commitTracks(
        setTrackVisibility(get().project.tracks, track.id, !track.visible)
      );
    },

    duplicateActiveTrack: () => {
      const track = getActiveTrack();
      if (!track) return;
      const res = duplicateTrack(get().project.tracks, track.id);
      if (res.duplicatedTrackId) {
        commitTracks(res.tracks, {
          project: {
            ...get().project,
            tracks: res.tracks,
            activeTrackId: res.duplicatedTrackId,
            updatedAt: Date.now(),
          },
        });
      }
    },

    updateActiveTrackStyling: (patch) => {
      const track = getActiveTrack();
      if (!track || track.locked) return;
      commitTracks(updateTrackStyling(get().project.tracks, track.id, patch));
    },

    applyPresetToActiveTrack: (preset) => {
      const track = getActiveTrack();
      if (!track || track.locked) return;
      commitTracks(
        updateTrackStyling(get().project.tracks, track.id, preset.styling)
      );
    },

    saveCustomPreset: (name) => {
      const track = getActiveTrack();
      const styling = track?.styling ?? initialProject.tracks[0]!.styling;
      const created = createCustomStylePreset(name, styling);
      const nextPresets = [...get().customPresets, created];
      saveCustomPresetsToStorage(nextPresets);
      set({ customPresets: nextPresets });
      return created;
    },

    deleteCustomPreset: (presetId) => {
      const nextPresets = get().customPresets.filter((p) => p.id !== presetId);
      saveCustomPresetsToStorage(nextPresets);
      set({ customPresets: nextPresets });
    },

    importSrtText: (srtText) => {
      const track = getActiveTrack();
      if (!track) return { imported: 0, errors: 0 };
      const parsed = parseSrt(srtText);
      const nextTracks = get().project.tracks.map((t) =>
        t.id === track.id ? { ...t, cues: parsed.cues } : t
      );
      commitTracks(nextTracks, {
        selectedCueId: parsed.cues[0]?.id ?? null,
      });
      return { imported: parsed.cues.length, errors: parsed.errors.length };
    },

    importSubtitleTrack: (options) => {
      const { project } = get();
      const created = createTrack({
        name: options.name,
        language: options.language,
        format: options.format,
        cues: options.cues,
      });
      const trackWithStyle: SubtitleTrack = options.styling
        ? {
            ...created,
            styling: { ...created.styling, ...options.styling },
          }
        : created;

      const nextTracks = [...project.tracks, trackWithStyle];
      commitTracks(nextTracks, {
        project: {
          ...project,
          tracks: nextTracks,
          activeTrackId: trackWithStyle.id,
          updatedAt: Date.now(),
        },
        selectedCueId: trackWithStyle.cues[0]?.id ?? null,
      });
    },

    importSubtitleAsNewProject: async (options) => {
      await autosave.flush();
      const fresh = createInitialProject({
        name: options.projectName.trim() || 'Imported Subtitle Project',
      });
      const firstTrack = fresh.tracks[0]!;
      const updatedTrack: SubtitleTrack = {
        ...firstTrack,
        name: options.trackName.trim() || firstTrack.name,
        language: options.language.trim() || 'en',
        format: options.format,
        cues: options.cues,
        ...(options.styling
          ? { styling: { ...firstTrack.styling, ...options.styling } }
          : {}),
      };
      const nextProject: SublyProject = {
        ...fresh,
        tracks: [updatedTrack],
        updatedAt: Date.now(),
      };
      await storage.saveProject(nextProject);
      set({
        project: nextProject,
        history: createHistory(nextProject.tracks),
        selectedCueId: updatedTrack.cues[0]?.id ?? null,
        playbackTimeMs: 0,
        hasUnsavedChanges: false,
        autosaveStatus: 'saved',
        lastSavedAt: Date.now(),
        mediaRelinkWarning: null,
        error: null,
      });
      await get().refreshProjectList();
    },

    exportActiveTrackSrt: () => {
      const track = getActiveTrack();
      if (!track) return '';
      return serializeSrt(track.cues);
    },

    clearError: () => set({ error: null }),

    resetStoreForTests: () => {
      autosave.dispose();
      const fresh = makeDefaultProject();
      set({
        project: fresh,
        history: createHistory(fresh.tracks),
        selectedCueId: null,
        subtitlesVisible: true,
        playbackTimeMs: 0,
        seekRequest: null,
        searchQuery: '',
        searchMatchIndex: 0,
        autosaveStatus: 'idle',
        autosaveIntervalMs: 600,
        hasUnsavedChanges: false,
        lastSavedAt: null,
        recoveryCandidate: null,
        recentProjects: [],
        mediaRelinkWarning: null,
        customPresets: loadCustomPresetsFromStorage(),
        error: null,
      });
    },
  };
});

export function selectActiveTrack(state: SubtitleStoreState): SubtitleTrack {
  return (
    state.project.tracks.find((t) => t.id === state.project.activeTrackId) ??
    state.project.tracks[0]!
  );
}

export function selectActiveCuesAtPlayback(
  cues: readonly SubtitleCue[],
  playbackTimeMs: number
): SubtitleCue[] {
  return cues.filter(
    (cue) => playbackTimeMs >= cue.startMs && playbackTimeMs < cue.endMs
  );
}
