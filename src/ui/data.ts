// Where the app's tracks come from, and what it remembers between visits.
//
// - "My catalog": a CSV imported on this device if there is one, otherwise
//   the catalog.json built from data/catalog.csv and shipped with the app.
// - "Demo catalog": the synthetic sample-catalog.json.
// - Tracks added by hand are kept on this device and added to either.
// Everything is stored in the browser's local storage on this device only.

import genreConfigJson from '../../config/genre-families.json';
import { parseGenreConfig } from '../catalog/genre-config';
import { validateCatalog, type CatalogResult } from '../catalog/validate';
import { slugify } from '../catalog/rekordbox';
import type { Track } from '../engine/types';
import { sanitizeSettings, type UiSettings } from './session';

const KEYS = {
  settings: 'nt.settings',
  session: 'nt.session',
  imported: 'nt.importedCatalog',
  custom: 'nt.customTracks',
} as const;

const genreConfig = parseGenreConfig(genreConfigJson);

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked (private mode): the app still works for this visit.
  }
}

export const store = {
  loadSettings: (): UiSettings => sanitizeSettings(read(KEYS.settings)),
  saveSettings: (s: UiSettings) => write(KEYS.settings, s),
  loadSession: (): unknown => read(KEYS.session),
  saveSession: (s: unknown) => write(KEYS.session, s),
  importedCatalog: (): Track[] | null => read<Track[]>(KEYS.imported),
  clearImported: () => localStorage.removeItem(KEYS.imported),
  customTracks: (): Track[] => read<Track[]>(KEYS.custom) ?? [],
  saveCustomTracks: (t: Track[]) => write(KEYS.custom, t),
};

async function fetchCatalog(file: string): Promise<Track[] | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}${file}`);
    if (!res.ok) return null;
    const body = (await res.json()) as { tracks?: Track[] };
    return Array.isArray(body.tracks) ? body.tracks : null;
  } catch {
    return null;
  }
}

export interface LoadedCatalog {
  tracks: Track[];
  /** What the DJ sees in settings, e.g. "Imported on this phone". */
  origin: string;
}

export async function loadCatalog(source: UiSettings['catalogSource']): Promise<LoadedCatalog> {
  const custom = store.customTracks();
  if (source === 'mine') {
    const imported = store.importedCatalog();
    if (imported) return { tracks: [...imported, ...custom], origin: 'Imported on this device' };
    const bundled = await fetchCatalog('catalog.json');
    if (bundled) return { tracks: [...bundled, ...custom], origin: 'Built from data/catalog.csv' };
  }
  const demo = (await fetchCatalog('sample-catalog.json')) ?? [];
  return { tracks: [...demo, ...custom], origin: source === 'mine' ? 'Demo (no catalog found)' : 'Demo tracks, not real songs' };
}

/** Checks a CSV picked on the device with the same rules as the build, and keeps it if it has no errors. */
export function importCsv(text: string): CatalogResult {
  const result = validateCatalog(text, {
    genreFamilies: genreConfig.families,
    umbrellaGenres: genreConfig.umbrellaGenres,
    excludedGenres: genreConfig.excludedGenres,
  });
  if (result.errors.length === 0 && result.tracks.length > 0) write(KEYS.imported, result.tracks);
  return result;
}

export interface ManualTrackInput {
  title: string;
  artist: string;
  bpm: number;
  key: string;
  energy: number;
  genres: string[];
  families: string[];
  familiarity: number | null;
}

/** Saves a track typed in by hand. It is marked verified (the DJ entered it) with source "owner". */
export function addManualTrack(input: ManualTrackInput): Track {
  const { specific, umbrella } = (() => {
    const set = new Set(genreConfig.umbrellaGenres.map((u) => u.toLowerCase()));
    return {
      specific: input.genres.filter((g) => !set.has(g.toLowerCase())),
      umbrella: input.genres.filter((g) => set.has(g.toLowerCase())),
    };
  })();
  const track: Track = {
    id: `manual-${slugify(`${input.artist} ${input.title}`) || 'track'}-${Date.now()}`,
    title: input.title,
    artist: input.artist,
    version: '',
    bpm: input.bpm,
    bpm_half_double_ok: false,
    key_camelot: input.key,
    duration_sec: null,
    genres: specific,
    umbrella_genres: umbrella,
    genre_families: input.families,
    energy: input.energy,
    vocal: null,
    familiarity: input.familiarity,
    verified: true,
    source: 'owner',
  };
  store.saveCustomTracks([...store.customTracks(), track]);
  return track;
}

/** Family names in the mapping, for the manual-entry form. */
export function knownFamilies(): string[] {
  return Object.keys(genreConfig.families);
}

/** Which family a typed genre belongs to, if the mapping knows it. */
export function familyFor(genre: string): string | undefined {
  const g = genre.trim().toLowerCase();
  return Object.entries(genreConfig.families).find(([, list]) => list.some((x) => x.toLowerCase() === g))?.[0];
}
