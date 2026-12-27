import { describe, expect, it, vi } from 'vitest';
import type { VideoMetadata } from '@subly/shared';
import { createCue } from '@subly/subtitle-core';
import {
  AutosaveController,
  CURRENT_PROJECT_SCHEMA_VERSION,
  DesktopProjectStorage,
  type KeyValueStorage,
  LocalProjectStorage,
  ProjectStorageException,
  checkMediaLinkStatus,
  createInitialProject,
  duplicateProjectData,
  exportProjectJson,
  importProjectJson,
  renameProjectData,
  validateRelinkCandidate,
} from '../index.js';

function createMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
}

const sampleVideo: VideoMetadata = {
  id: 'vid-1',
  name: 'documentary.mp4',
  sizeBytes: 50_000_000,
  mimeType: 'video/mp4',
  extension: 'mp4',
  containerFormat: 'mp4',
  durationSeconds: 120,
  width: 1920,
  height: 1080,
  frameRate: 30,
  videoCodec: 'h264',
  bitrateBps: 2_000_000,
  hasAudio: true,
  audioTrackCount: 1,
  audioTracks: [],
  codecSupport: 'supported',
  codecWarning: null,
  sourceType: 'browser-file',
  previewUrl: 'blob:subly/doc',
  filePath: null,
};

describe('@subly/project-manager', () => {
  it('creates, saves, lists, renames, duplicates, and deletes projects locally', async () => {
    const storage = new LocalProjectStorage(createMemoryStorage());
    const p1 = createInitialProject({
      id: 'proj-1',
      name: 'First Project',
      video: sampleVideo,
    });
    p1.tracks[0]!.cues = createCue([], {
      id: 'c1',
      startMs: 500,
      endMs: 2500,
      text: 'Saved locally',
    });

    await storage.saveProject(p1);
    const loaded = await storage.loadProject('proj-1');
    expect(loaded?.tracks[0]?.cues[0]?.text).toBe('Saved locally');

    const renamed = renameProjectData(loaded!, 'Renamed Project');
    await storage.saveProject(renamed);

    const dup = duplicateProjectData(renamed, 'Duplicated Project');
    await storage.saveProject(dup);

    const list = await storage.listProjects();
    expect(list).toHaveLength(2);
    expect(list.map((x) => x.name)).toContain('Renamed Project');
    expect(list.map((x) => x.name)).toContain('Duplicated Project');

    await storage.deleteProject(dup.id);
    expect(await storage.loadProject(dup.id)).toBeNull();
  });

  it('writes recovery snapshots, supports configurable autosave, and restores backups', async () => {
    const storage = new LocalProjectStorage(createMemoryStorage());
    const onSaved = vi.fn();
    const autosave = new AutosaveController({
      storage,
      debounceMs: 5000,
      onSaved,
    });
    autosave.setDebounceMs(2000);
    expect(autosave.getDebounceMs()).toBe(2000);

    const project = createInitialProject({ id: 'proj-rec', name: 'Recovery' });
    await storage.saveProject(project);

    const modified = {
      ...project,
      tracks: [
        {
          ...project.tracks[0]!,
          cues: createCue([], {
            id: 'c1',
            startMs: 0,
            endMs: 1000,
            text: 'Unsaved edit',
          }),
        },
      ],
    };

    autosave.schedule(modified);
    expect(autosave.hasUnsavedChanges()).toBe(true);

    const snapshot = await storage.loadRecoverySnapshot('proj-rec');
    expect(snapshot?.tracks[0]?.cues[0]?.text).toBe('Unsaved edit');

    await autosave.flush();
    expect(autosave.hasUnsavedChanges()).toBe(false);
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(await storage.loadRecoverySnapshot('proj-rec')).toBeNull();

    // Backup from previous save should still be restorable
    const restored = await storage.restoreFromBackup('proj-rec');
    expect(restored?.tracks[0]?.cues).toHaveLength(0);

    autosave.dispose();
  });

  it('detects corrupted projects, incompatible schema versions, and quota errors', async () => {
    const mem = createMemoryStorage();
    const storage = new LocalProjectStorage(mem);

    mem.setItem('subly:project:corrupt', '{not-valid-json');
    await expect(storage.loadProject('corrupt')).rejects.toMatchObject({
      code: 'CORRUPTED_PROJECT',
    });

    mem.setItem(
      'subly:project:future',
      JSON.stringify({ schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION + 10 })
    );
    await expect(storage.loadProject('future')).rejects.toMatchObject({
      code: 'INCOMPATIBLE_VERSION',
    });

    const quotaStorage = new LocalProjectStorage({
      getItem: () => null,
      setItem: () => {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      },
      removeItem: () => undefined,
    });
    await expect(
      quotaStorage.saveProject(createInitialProject({ name: 'Big' }))
    ).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
  });

  it('supports DesktopProjectStorage and surfaces filesystem errors', async () => {
    const files = new Map<string, string>();
    const desktop = new DesktopProjectStorage({
      saveProjectFile: async (id, json) => {
        files.set(id, json);
      },
      loadProjectFile: async (id) => files.get(id) ?? null,
      listProjectFiles: async () =>
        Array.from(files.entries()).map(([id, jsonContent]) => ({
          id,
          jsonContent,
          hasRecovery: false,
        })),
      deleteProjectFile: async (id) => {
        files.delete(id);
      },
      saveRecoveryFile: async () => undefined,
      loadRecoveryFile: async () => null,
      clearRecoveryFile: async () => undefined,
      loadBackupFile: async () => null,
    });

    const p = createInitialProject({ id: 'desk-1', name: 'Desktop Proj' });
    await desktop.saveProject(p);
    expect((await desktop.loadProject('desk-1'))?.name).toBe('Desktop Proj');
    expect(await desktop.listProjects()).toHaveLength(1);

    const failingDesktop = new DesktopProjectStorage({
      saveProjectFile: async () => {
        throw new Error('EACCES: permission denied');
      },
      loadProjectFile: async () => null,
      listProjectFiles: async () => [],
      deleteProjectFile: async () => undefined,
      saveRecoveryFile: async () => undefined,
      loadRecoveryFile: async () => null,
      clearRecoveryFile: async () => undefined,
      loadBackupFile: async () => null,
    });

    await expect(failingDesktop.saveProject(p)).rejects.toBeInstanceOf(
      ProjectStorageException
    );
    await expect(failingDesktop.saveProject(p)).rejects.toMatchObject({
      code: 'FILESYSTEM_ERROR',
    });
  });

  it('detects missing browser media handles, validates relinking, and strips blob URLs on export', () => {
    const project = createInitialProject({
      id: 'proj-media',
      name: 'Media Project',
      video: sampleVideo,
    });
    const exportedJson = exportProjectJson(project);
    const reimported = importProjectJson(exportedJson);

    expect(reimported.videoRef?.previewUrl).toBeNull();
    expect(
      checkMediaLinkStatus(reimported, { hasActiveHandle: false })
    ).toBe('missing_browser_handle');

    const mismatch = validateRelinkCandidate(reimported.videoRef, {
      ...sampleVideo,
      name: 'other.mp4',
      durationSeconds: 180,
    });
    expect(mismatch.compatible).toBe(false);
    expect(mismatch.warnings).toHaveLength(2);
  });
});
