// Catalog validation (milestone M2).
//
// Reads the owner's catalog CSV and turns each row into a Track the engine
// can use. Every problem is reported with its spreadsheet row number and
// column, so it can be fixed directly in the sheet. Nothing is guessed:
//   - a missing title, artist, BPM or key is an error and stops the build;
//   - a missing energy (star rating), genre, or genre family holds the row
//     back: it stays in the CSV but is left out of the app until filled in.
//   - a genre cell can hold several genres ("EDM/Tech House", "EDM, Tech
//     House"). With a blank genre_family cell, each genre is looked up in the
//     genre-family mapping (config/genre-families.json); if any genre has no
//     family the row is held back, so a genre switch is never judged on half
//     the facts. Families typed in the CSV override the mapping;
//   - a missing familiarity keeps the track out of the singalong pathway only;
//   - vocal is optional and informational.
//
// Pure module (no file or network access), so the build script and, later,
// the in-app CSV import can share it.

import type { Track } from '../engine/types.ts';
import { parseCsv } from './csv.ts';
import { separateUmbrellas, splitGenres } from '../engine/genres.ts';

export const COLUMNS = [
  'id',
  'title',
  'artist',
  'version',
  'bpm',
  'bpm_half_double_ok',
  'key_camelot',
  'duration_sec',
  'genre',
  'genre_family',
  'energy',
  'vocal',
  'familiarity',
  'verified',
  'source',
  'notes',
] as const;

type Column = (typeof COLUMNS)[number];

export interface CatalogIssue {
  /** Spreadsheet row number (header is row 1). */
  row: number;
  column?: Column;
  message: string;
  /** For rows held back for want of a genre family: the genres that need one. */
  unmappedGenres?: string[];
}

export interface CatalogResult {
  tracks: Track[];
  errors: CatalogIssue[];
  /** Not fatal, but worth a look (for example "House" and "house" both used). */
  warnings: CatalogIssue[];
  /** Valid rows left out of the app because energy or genre family is not filled in yet. */
  heldBack: CatalogIssue[];
}

// Sanity limits. A BPM outside this range is almost certainly a typo.
/**
 * Owner decision (Dec 2026): BPM is kept as a whole number, rounded to the
 * nearest (127.5 and up becomes 128). Every way a track enters the catalog
 * (rekordbox import, GetSongBPM apply, CSV, manual entry) rounds the same way.
 */
export function roundBpm(n: number): number {
  return Math.round(n);
}

export const BPM_MIN = 30;
export const BPM_MAX = 300;

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CAMELOT_PATTERN = /^(1[0-2]|[1-9])([AB])$/;
const TRUE_WORDS = new Set(['true', 'yes', 'y', '1']);
const FALSE_WORDS = new Set(['false', 'no', 'n', '0']);

/** Family name -> the genre labels in it, e.g. { "House": ["Tech House", "Deep House"] }. */
export type GenreFamilies = Record<string, string[]>;

export interface ValidateOptions {
  genreFamilies?: GenreFamilies;
  /** Broad labels (such as "EDM", "Throwback"): shown after the specific genres and not used for matching. */
  umbrellaGenres?: string[];
  /** Genres that never belong in the app (such as "Sample" for sampler one-shots). Rows with them are held back. */
  excludedGenres?: string[];
}

/**
 * Turns the mapping into a lookup from lowercase genre to family. Returns
 * problems (a genre listed under two families) instead of guessing.
 */
export function genreFamilyLookup(families: GenreFamilies): { lookup: Map<string, string>; problems: string[] } {
  const lookup = new Map<string, string>();
  const problems: string[] = [];
  for (const [family, genres] of Object.entries(families)) {
    if (!Array.isArray(genres)) {
      problems.push(`"${family}" must list its genres in [ ] brackets`);
      continue;
    }
    for (const g of genres) {
      const k = String(g).trim().toLowerCase();
      const prior = lookup.get(k);
      if (prior !== undefined && prior !== family) problems.push(`genre "${g}" is listed under both "${prior}" and "${family}"`);
      else lookup.set(k, family);
    }
  }
  return { lookup, problems };
}

export function validateCatalog(csvText: string, options: ValidateOptions = {}): CatalogResult {
  const errors: CatalogIssue[] = [];
  const warnings: CatalogIssue[] = [];
  const tracks: Track[] = [];
  const heldBack: CatalogIssue[] = [];
  const { lookup: familyOf, problems } = genreFamilyLookup(options.genreFamilies ?? {});
  const excludedSet = new Set((options.excludedGenres ?? []).map((g) => g.trim().toLowerCase()));
  if (problems.length > 0) {
    return { tracks, warnings, heldBack, errors: problems.map((message) => ({ row: 0, message: `Genre-family mapping: ${message}` })) };
  }

  let records;
  try {
    records = parseCsv(csvText);
  } catch (e) {
    return { tracks, warnings, heldBack, errors: [{ row: 0, message: (e as Error).message }] };
  }
  if (records.length === 0) {
    return { tracks, warnings, heldBack, errors: [{ row: 1, message: 'File is empty: expected a header row.' }] };
  }

  // Header: every column must be present. Order does not matter.
  const header = records[0].fields.map((h) => h.trim().toLowerCase());
  const missing = COLUMNS.filter((c) => !header.includes(c));
  if (missing.length > 0) {
    errors.push({ row: 1, message: `Header is missing column(s): ${missing.join(', ')}` });
    return { tracks, errors, warnings, heldBack };
  }
  const extra = header.filter((h) => h !== '' && !(COLUMNS as readonly string[]).includes(h));
  if (extra.length > 0) {
    warnings.push({ row: 1, message: `Unknown column(s) ignored: ${extra.join(', ')}` });
  }
  const index = Object.fromEntries(COLUMNS.map((c) => [c, header.indexOf(c)])) as Record<Column, number>;

  const seenIds = new Map<string, number>();
  // For spotting "House" vs "house": lowercase label -> first spelling and row.
  const labelSpellings: Record<'genre' | 'genre_family', Map<string, { spelling: string; row: number }>> = {
    genre: new Map(),
    genre_family: new Map(),
  };

  for (const record of records.slice(1)) {
    const { row } = record;
    const rowErrors: CatalogIssue[] = [];
    const get = (c: Column) => (record.fields[index[c]] ?? '').trim();
    const fail = (column: Column, message: string) => rowErrors.push({ row, column, message });

    const required = (c: Column): string | null => {
      const v = get(c);
      if (v === '') {
        fail(c, `${c} is required`);
        return null;
      }
      return v;
    };

    // Returns undefined for an empty cell (the caller decides what that means),
    // null for an invalid value (already reported), or the number.
    const optionalNumber = (c: Column, min: number, max: number, integer: boolean): number | null | undefined => {
      const raw = get(c);
      if (raw === '') return undefined;
      const n = Number(raw);
      if (!Number.isFinite(n)) {
        fail(c, `${c} must be a number, got "${raw}"`);
        return null;
      }
      if (integer && !Number.isInteger(n)) {
        fail(c, `${c} must be a whole number, got "${raw}"`);
        return null;
      }
      if (n < min || n > max) {
        fail(c, `${c} must be between ${min} and ${max}, got ${raw}`);
        return null;
      }
      return n;
    };
    const number = (c: Column, min: number, max: number, integer: boolean): number | null => {
      const n = optionalNumber(c, min, max, integer);
      if (n === undefined) {
        fail(c, `${c} is required`);
        return null;
      }
      return n;
    };

    // An empty cell returns `empty`. An invalid value is reported and returns undefined.
    const bool = <E,>(c: Column, empty: E): boolean | E | undefined => {
      const raw = get(c).toLowerCase();
      if (raw === '') return empty;
      if (TRUE_WORDS.has(raw)) return true;
      if (FALSE_WORDS.has(raw)) return false;
      fail(c, `${c} must be true or false, got "${get(c)}"`);
      return undefined;
    };

    const id = required('id');
    if (id !== null) {
      if (!ID_PATTERN.test(id)) {
        fail('id', `id must be lowercase letters, numbers and single hyphens (like "artist-title-version"), got "${id}"`);
      } else if (seenIds.has(id)) {
        fail('id', `id "${id}" is already used on row ${seenIds.get(id)}`);
      } else {
        seenIds.set(id, row);
      }
    }

    const title = required('title');
    const artist = required('artist');
    const bpm = number('bpm', BPM_MIN, BPM_MAX, false);

    let key: string | null = required('key_camelot');
    if (key !== null) {
      key = key.toUpperCase();
      if (!CAMELOT_PATTERN.test(key)) {
        fail('key_camelot', `key_camelot must be a Camelot code from 1A to 12B, got "${get('key_camelot')}"`);
        key = null;
      }
    }

    // Duration is optional (the engine does not use it), but must be valid if given.
    let duration: number | null = null;
    if (get('duration_sec') !== '') duration = number('duration_sec', 1, 24 * 60 * 60, true);

    const allGenres = splitGenres(get('genre'));
    const { specific, umbrella } = separateUmbrellas(allGenres, options.umbrellaGenres ?? []);
    // Families come from the genres used for matching: the specific ones, or
    // the umbrella ones if there is nothing else. Umbrellas need no family.
    const forFamilies = specific.length > 0 ? specific : umbrella;
    const excluded = allGenres.filter((g) => excludedSet.has(g.toLowerCase()));
    const typedFamilies = splitGenres(get('genre_family'));
    const unmapped = typedFamilies.length > 0 ? [] : forFamilies.filter((g) => !familyOf.has(g.toLowerCase()));
    const families =
      typedFamilies.length > 0
        ? typedFamilies
        : unmapped.length > 0
          ? []
          : [...new Set(forFamilies.map((g) => familyOf.get(g.toLowerCase())!))];
    // Energy is the rekordbox star rating, 1 to 5. Empty or 0 means "not rated yet".
    const energy = get('energy') === '0' ? undefined : optionalNumber('energy', 1, 5, true);
    const familiarity = optionalNumber('familiarity', 1, 5, true);
    const vocal = bool('vocal', null);
    // Empty means "not confirmed", which is the safe reading for these two.
    const halfDouble = bool('bpm_half_double_ok', false);
    const verified = bool('verified', false);
    const source = required('source');

    if (rowErrors.length > 0) {
      errors.push(...rowErrors);
      continue;
    }

    if (excluded.length > 0) {
      heldBack.push({ row, message: `held back: excluded genre (${excluded.join(', ')})` });
      continue;
    }

    const missingForApp = [
      energy === undefined ? 'energy (star rating)' : null,
      allGenres.length === 0 ? 'genre' : families.length === 0 ? 'genre_family' : null,
    ].filter((x) => x !== null);
    if (missingForApp.length > 0) {
      heldBack.push({
        row,
        message: `held back: no ${missingForApp.join(' or ')}`,
        unmappedGenres: unmapped.length > 0 ? unmapped : undefined,
      });
      continue;
    }

    for (const [c, labels] of [['genre', allGenres], ['genre_family', families]] as const) {
      for (const spelling of labels) {
        const seen = labelSpellings[c].get(spelling.toLowerCase());
        if (!seen) {
          labelSpellings[c].set(spelling.toLowerCase(), { spelling, row });
        } else if (seen.spelling !== spelling) {
          warnings.push({
            row,
            column: c,
            message: `${c} "${spelling}" differs only in capitals from "${seen.spelling}" (row ${seen.row}). They are treated as the same.`,
          });
        }
      }
    }

    tracks.push({
      id: id!,
      title: title!,
      artist: artist!,
      version: get('version'),
      bpm: roundBpm(bpm!),
      bpm_half_double_ok: halfDouble!,
      key_camelot: key!,
      duration_sec: duration,
      genres: specific,
      umbrella_genres: umbrella,
      genre_families: families,
      energy: energy!,
      vocal: vocal ?? null,
      familiarity: familiarity ?? null,
      verified: verified!,
      source: source!,
      notes: get('notes') || undefined,
    });
  }

  if (records.length === 1) {
    warnings.push({ row: 1, message: 'Catalog has a header but no tracks.' });
  }
  return { tracks, errors, warnings, heldBack };
}

export function formatIssue(issue: CatalogIssue): string {
  const where = issue.row > 0 ? `Row ${issue.row}` : 'File';
  return issue.column ? `${where}, ${issue.column}: ${issue.message}` : `${where}: ${issue.message}`;
}
