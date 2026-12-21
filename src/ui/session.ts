// Session and settings logic for the UI (milestone M3).
//
// Pure functions only: no DOM, no storage. The app keeps one AppState, and
// every action returns a new one, so it is easy to test and to undo.

import type { EngineSettings, KeyStrictness, PathwayId, Track, Weights } from '../engine/types';

export interface UiSettings {
  keyStrictness: KeyStrictness;
  /** BPM tolerance for energy up, maintain pace, pull back and singalong. */
  bpmToleranceSameGenre: number;
  /** BPM tolerance for genre switch. */
  bpmToleranceSwitch: number;
  weights: Weights;
  catalogSource: 'mine' | 'demo';
}

export const DEFAULT_SETTINGS: UiSettings = {
  keyStrictness: 'strict',
  bpmToleranceSameGenre: 4,
  bpmToleranceSwitch: 6,
  weights: { key: 0.35, bpm: 0.25, energy: 0.25, path: 0.15 },
  catalogSource: 'mine',
};

export interface AppState {
  current: Track | null;
  /** Tracks played this set, oldest first. Never recommended again. */
  history: Track[];
  /** Chosen after the current track. Until one is chosen, the Best next list shows. */
  pathway: PathwayId | null;
  /** A key the DJ tapped in the compatible-keys list, to see the tracks in it. */
  keyFilter: string | null;
  /** Show 10 results instead of 3. */
  expanded: boolean;
}

export const EMPTY_STATE: AppState = { current: null, history: [], pathway: null, keyFilter: null, expanded: false };

/**
 * Makes `track` the one playing now. The track that was playing goes into
 * history, so it will not be suggested again. The pathway and key are
 * cleared, so the Best next list shows until the DJ picks again.
 */
export function play(state: AppState, track: Track): AppState {
  if (state.current?.id === track.id) return state;
  const history = state.current ? [...state.history, state.current] : state.history;
  return {
    current: track,
    history: history.filter((t) => t.id !== track.id),
    pathway: null,
    keyFilter: null,
    expanded: false,
  };
}

/** Steps back one track: the last played track becomes current again. */
export function undo(state: AppState): AppState {
  if (state.history.length === 0) return { ...state, current: null, pathway: null, keyFilter: null, expanded: false };
  const previous = state.history[state.history.length - 1];
  return { current: previous, history: state.history.slice(0, -1), pathway: null, keyFilter: null, expanded: false };
}

/** Picks a direction. Tapping the chosen one again goes back to Best next. A tapped key is cleared. */
export function choosePathway(state: AppState, pathway: PathwayId): AppState {
  return { ...state, pathway: state.pathway === pathway ? null : pathway, keyFilter: null, expanded: false };
}

/** Shows the tracks in a key. Tapping the same key again goes back to Best next. A chosen direction is cleared. */
export function chooseKey(state: AppState, key: string): AppState {
  return { ...state, keyFilter: state.keyFilter === key ? null : key, pathway: null, expanded: false };
}

/** Turns what the DJ set in settings into what the engine reads. */
export function engineSettings(s: UiSettings): EngineSettings {
  return {
    keyStrictness: s.keyStrictness,
    weights: s.weights,
    bpmToleranceOverrides: {
      energy_up: s.bpmToleranceSameGenre,
      maintain_pace: s.bpmToleranceSameGenre,
      pull_back: s.bpmToleranceSameGenre,
      singalong: s.bpmToleranceSameGenre,
      genre_switch: s.bpmToleranceSwitch,
    },
  };
}

/** Reads stored settings, keeping only valid values and filling the rest with defaults. */
export function sanitizeSettings(raw: unknown): UiSettings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : fallback;
  const w = (typeof r.weights === 'object' && r.weights !== null ? r.weights : {}) as Record<string, unknown>;
  return {
    keyStrictness: r.keyStrictness === 'relaxed' ? 'relaxed' : 'strict',
    bpmToleranceSameGenre: num(r.bpmToleranceSameGenre, 1, 20, DEFAULT_SETTINGS.bpmToleranceSameGenre),
    bpmToleranceSwitch: num(r.bpmToleranceSwitch, 1, 20, DEFAULT_SETTINGS.bpmToleranceSwitch),
    weights: {
      key: num(w.key, 0, 1, DEFAULT_SETTINGS.weights.key),
      bpm: num(w.bpm, 0, 1, DEFAULT_SETTINGS.weights.bpm),
      energy: num(w.energy, 0, 1, DEFAULT_SETTINGS.weights.energy),
      path: num(w.path, 0, 1, DEFAULT_SETTINGS.weights.path),
    },
    catalogSource: r.catalogSource === 'demo' ? 'demo' : 'mine',
  };
}

function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Finds tracks whose title, artist or version contain every word typed.
 * Titles that start with the query come first, then artists that do, then
 * the rest alphabetically.
 */
export function searchTracks(tracks: Track[], query: string, limit = 20): Track[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const q = words.join(' ');
  const scored: { t: Track; rank: number; title: string }[] = [];
  for (const t of tracks) {
    const title = normalize(t.title);
    const artist = normalize(t.artist);
    const hay = `${title} ${artist} ${normalize(t.version)}`;
    if (!words.every((w) => hay.includes(w))) continue;
    const rank = title.startsWith(q) ? 0 : artist.startsWith(q) ? 1 : 2;
    scored.push({ t, rank, title });
  }
  scored.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title));
  return scored.slice(0, limit).map((s) => s.t);
}

/** Puts a played-list back together against the loaded catalog (ids that no longer exist are dropped). */
export function restoreState(raw: unknown, byId: Map<string, Track>): AppState {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const current = typeof r.current === 'string' ? (byId.get(r.current) ?? null) : null;
  const history = Array.isArray(r.history)
    ? r.history.map((id) => (typeof id === 'string' ? byId.get(id) : undefined)).filter((t): t is Track => !!t)
    : [];
  return { current, history, pathway: null, keyFilter: null, expanded: false };
}

/**
 * Played ids from storage that the loaded catalog does not have (for example
 * after importing a CSV with different ids). They are kept so the next save
 * does not forget them; the current track counts as played. Oldest first.
 */
export function unresolvedIds(raw: unknown, byId: Map<string, Track>): string[] {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const ids = [...(Array.isArray(r.history) ? r.history : []), r.current];
  return ids.filter((id): id is string => typeof id === 'string' && !byId.has(id));
}

/** What gets stored between visits: track ids only, plus played ids the catalog no longer has. */
export function serializeState(state: AppState, unresolved: string[] = []): { current: string | null; history: string[] } {
  const ids = state.history.map((t) => t.id);
  const kept = unresolved.filter((id) => id !== state.current?.id && !ids.includes(id));
  return { current: state.current?.id ?? null, history: [...kept, ...ids] };
}
