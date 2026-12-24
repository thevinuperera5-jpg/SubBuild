import { describe, expect, it } from 'vitest';
import {
  SubtitleCueSchema,
  canRedo,
  canUndo,
  changeCueEndTime,
  changeCueStartTime,
  createCue,
  createHistory,
  createTrack,
  deleteCue,
  deleteTrack,
  detectOverlappingCues,
  duplicateCue,
  duplicateTrack,
  findActiveCuesAtTime,
  mergeCues,
  pushHistory,
  redoHistory,
  renameTrack,
  replaceCueText,
  searchCues,
  setTrackLanguage,
  setTrackVisibility,
  shiftCuesTiming,
  splitCue,
  undoHistory,
  updateCue,
} from '../index.js';

describe('subtitle-core models and cue operations', () => {
  it('rejects invalid timestamps where startMs >= endMs', () => {
    const res = SubtitleCueSchema.safeParse({
      id: 'c1',
      startMs: 2000,
      endMs: 1000,
      text: 'Invalid',
    });
    expect(res.success).toBe(false);

    expect(() =>
      createCue([], { startMs: 1000, endMs: 1000, text: 'Equal' })
    ).toThrow();
  });

  it('creates, updates, duplicates, splits, merges, and deletes cues', () => {
    let cues = createCue([], {
      id: 'c1',
      startMs: 1000,
      endMs: 4000,
      text: 'Hello world from Subly',
    });
    expect(cues).toHaveLength(1);

    cues = updateCue(cues, 'c1', { text: 'Hello world\nfrom Subly' });
    expect(cues[0]?.text).toBe('Hello world\nfrom Subly');

    cues = duplicateCue(cues, 'c1', 'c2');
    expect(cues).toHaveLength(2);
    expect(cues[1]?.id).toBe('c2');

    cues = deleteCue(cues, 'c2');
    expect(cues).toHaveLength(1);

    cues = splitCue(cues, 'c1', 2500);
    expect(cues).toHaveLength(2);
    expect(cues[0]?.endMs).toBe(2500);
    expect(cues[0]?.text).toBe('Hello world');
    expect(cues[1]?.startMs).toBe(2500);
    expect(cues[1]?.text).toBe('from Subly');

    cues = mergeCues(cues, cues[0]!.id, cues[1]!.id);
    expect(cues).toHaveLength(1);
    expect(cues[0]?.startMs).toBe(1000);
    expect(cues[0]?.endMs).toBe(4000);
    expect(cues[0]?.text).toBe('Hello world\nfrom Subly');
  });

  it('adjusts timing, shifts cues, and detects overlaps without deleting cues', () => {
    let cues = createCue([], { id: 'a', startMs: 1000, endMs: 3000, text: 'First' });
    cues = createCue(cues, { id: 'b', startMs: 2500, endMs: 5000, text: 'Second' });

    const overlaps = detectOverlappingCues(cues);
    expect(overlaps).toEqual([
      { firstCueId: 'a', secondCueId: 'b', overlapMs: 500 },
    ]);
    expect(cues).toHaveLength(2);

    cues = changeCueStartTime(cues, 'b', 3200);
    cues = changeCueEndTime(cues, 'a', 3100);
    expect(detectOverlappingCues(cues)).toEqual([]);

    const shifted = shiftCuesTiming(cues, -2000);
    expect(shifted[0]?.startMs).toBe(0);
    expect(shifted[1]?.startMs).toBe(1200);
  });

  it('searches, replaces text, and finds active cues at playback time', () => {
    let cues = createCue([], { id: 'c1', startMs: 0, endMs: 1000, text: 'Alpha one' });
    cues = createCue(cues, { id: 'c2', startMs: 1500, endMs: 3000, text: 'Beta two' });

    expect(searchCues(cues, 'beta')).toEqual([{ cueId: 'c2', cueIndex: 1 }]);

    const replaced = replaceCueText(cues, 'one', 'ONE');
    expect(replaced[0]?.text).toBe('Alpha ONE');

    expect(findActiveCuesAtTime(cues, 1500).map((c) => c.id)).toEqual(['c2']);
    expect(findActiveCuesAtTime(cues, 3000)).toEqual([]);
  });

  it('supports undo and redo history operations', () => {
    const initial = createCue([], { id: 'c1', startMs: 0, endMs: 1000, text: 'One' });
    let history = createHistory(initial);
    expect(canUndo(history)).toBe(false);

    const updated = updateCue(initial, 'c1', { text: 'Two' });
    history = pushHistory(history, updated);
    expect(canUndo(history)).toBe(true);
    expect(history.present[0]?.text).toBe('Two');

    history = undoHistory(history);
    expect(history.present[0]?.text).toBe('One');
    expect(canRedo(history)).toBe(true);

    history = redoHistory(history);
    expect(history.present[0]?.text).toBe('Two');
  });

  it('manages multiple subtitle tracks', () => {
    const track1 = createTrack({ id: 't1', name: 'English', language: 'en' });
    let tracks = [track1];
    tracks = renameTrack(tracks, 't1', 'English (CC)');
    tracks = setTrackVisibility(tracks, 't1', false);
    tracks = setTrackLanguage(tracks, 't1', 'en-US');

    expect(tracks[0]?.name).toBe('English (CC)');
    expect(tracks[0]?.visible).toBe(false);
    expect(tracks[0]?.language).toBe('en-US');

    const dup = duplicateTrack(tracks, 't1');
    expect(dup.tracks).toHaveLength(2);
    expect(dup.duplicatedTrackId).toBeTruthy();

    const afterDelete = deleteTrack(dup.tracks, dup.duplicatedTrackId!);
    expect(afterDelete).toHaveLength(1);
  });
});
