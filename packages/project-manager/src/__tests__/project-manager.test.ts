import { describe, expect, it, vi } from 'vitest';
import { createCue } from '@subly/subtitle-core';
import {
  AutosaveController,
  type KeyValueStorage,
  LocalProjectStorage,
  createInitialProject,
} from '../index.js';

function createMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
}

describe('@subly/project-manager', () => {
  it('saves and loads projects locally with Zod validation', async () => {
    const storage = new LocalProjectStorage(createMemoryStorage());
    const project = createInitialProject({ id: 'proj-1', name: 'Demo' });
    project.tracks[0]!.cues = createCue([], {
      id: 'c1',
      startMs: 500,
      endMs: 2500,
      text: 'Saved locally',
    });

    await storage.saveProject(project);
    const loaded = await storage.loadProject('proj-1');

    expect(loaded).not.toBeNull();
    expect(loaded?.tracks[0]?.cues[0]?.text).toBe('Saved locally');
  });

  it('writes recovery snapshots immediately and clears them after flush', async () => {
    const storage = new LocalProjectStorage(createMemoryStorage());
    const onSaved = vi.fn();
    const autosave = new AutosaveController({
      storage,
      debounceMs: 5000,
      onSaved,
    });

    const project = createInitialProject({ id: 'proj-rec', name: 'Recovery' });
    project.tracks[0]!.cues = createCue([], {
      id: 'c1',
      startMs: 0,
      endMs: 1000,
      text: 'Unsaved edit',
    });

    autosave.schedule(project);

    // Recovery snapshot exists immediately before debounced save fires.
    const snapshot = await storage.loadRecoverySnapshot('proj-rec');
    expect(snapshot?.tracks[0]?.cues[0]?.text).toBe('Unsaved edit');

    await autosave.flush();
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(await storage.loadRecoverySnapshot('proj-rec')).toBeNull();
    expect(
      (await storage.loadProject('proj-rec'))?.tracks[0]?.cues[0]?.text
    ).toBe('Unsaved edit');

    autosave.dispose();
  });
});
