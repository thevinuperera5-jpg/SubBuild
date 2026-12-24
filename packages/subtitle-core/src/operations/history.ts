export interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
  maxEntries: number;
}

export function createHistory<T>(
  initial: T,
  maxEntries: number = 100
): HistoryState<T> {
  return {
    past: [],
    present: initial,
    future: [],
    maxEntries: Math.max(1, maxEntries),
  };
}

export function pushHistory<T>(
  state: HistoryState<T>,
  nextPresent: T
): HistoryState<T> {
  const nextPast = [...state.past, state.present];
  if (nextPast.length > state.maxEntries) {
    nextPast.shift();
  }
  return {
    ...state,
    past: nextPast,
    present: nextPresent,
    future: [],
  };
}

export function canUndo<T>(state: HistoryState<T>): boolean {
  return state.past.length > 0;
}

export function canRedo<T>(state: HistoryState<T>): boolean {
  return state.future.length > 0;
}

export function undoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1];
  if (previous === undefined) return state;
  return {
    ...state,
    past: state.past.slice(0, -1),
    present: previous,
    future: [state.present, ...state.future],
  };
}

export function redoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.future.length === 0) return state;
  const next = state.future[0];
  if (next === undefined) return state;
  return {
    ...state,
    past: [...state.past, state.present],
    present: next,
    future: state.future.slice(1),
  };
}
