// Catalog validation (milestone M2).
//
// Reads the owner's catalog CSV and turns each row into a Track the engine
// can use. Every problem is reported with its spreadsheet row number and
// column, so it can be fixed directly in the sheet. Nothing is guessed: a
// missing BPM, key, energy or vocal flag is an error, not a default.
//
// Pure module (no file or network access), so the build script and, later,
// the in-app CSV import can share it.

import type { Track } from '../engine/types.ts';
import { parseCsv } from './csv.ts';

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
}

export interface CatalogResult {
  tracks: Track[];
  errors: CatalogIssue[];
  /** Not fatal, but worth a look (for example "House" and "house" both used). */
  warnings: CatalogIssue[];
}

// Sanity limits. A BPM outside this range is almost certainly a typo.
export const BPM_MIN = 30;
export const BPM_MAX = 300;

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CAMELOT_PATTERN = /^(1[0-2]|[1-9])([AB])$/;
const TRUE_WORDS = new Set(['true', 'yes', 'y', '1']);
const FALSE_WORDS = new Set(['false', 'no', 'n', '0']);

export function validateCatalog(csvText: string): CatalogResult {
  const errors: CatalogIssue[] = [];
  const warnings: CatalogIssue[] = [];
  const tracks: Track[] = [];

  let records;
  try {
    records = parseCsv(csvText);
  } catch (e) {
    return { tracks, warnings, errors: [{ row: 0, message: (e as Error).message }] };
  }
  if (records.length === 0) {
    return { tracks, warnings, errors: [{ row: 1, message: 'File is empty: expected a header row.' }] };
  }

  // Header: every column must be present. Order does not matter.
  const header = records[0].fields.map((h) => h.trim().toLowerCase());
  const missing = COLUMNS.filter((c) => !header.includes(c));
  if (missing.length > 0) {
    errors.push({ row: 1, message: `Header is missing column(s): ${missing.join(', ')}` });
    return { tracks, errors, warnings };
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

    const number = (c: Column, min: number, max: number, integer: boolean): number | null => {
      const raw = required(c);
      if (raw === null) return null;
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

    // `fallback` is used only for flags where "not filled in" safely means false.
    const bool = (c: Column, fallback?: boolean): boolean | null => {
      const raw = get(c).toLowerCase();
      if (raw === '') {
        if (fallback !== undefined) return fallback;
        fail(c, `${c} is required (true or false)`);
        return null;
      }
      if (TRUE_WORDS.has(raw)) return true;
      if (FALSE_WORDS.has(raw)) return false;
      fail(c, `${c} must be true or false, got "${get(c)}"`);
      return null;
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

    const genre = required('genre');
    const family = required('genre_family');
    const energy = number('energy', 1, 10, false);
    const familiarity = number('familiarity', 1, 5, true);
    const vocal = bool('vocal');
    // Empty means "not confirmed", which is the safe reading for these two.
    const halfDouble = bool('bpm_half_double_ok', false);
    const verified = bool('verified', false);
    const source = required('source');

    if (rowErrors.length > 0) {
      errors.push(...rowErrors);
      continue;
    }

    for (const c of ['genre', 'genre_family'] as const) {
      const spelling = get(c);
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

    tracks.push({
      id: id!,
      title: title!,
      artist: artist!,
      version: get('version'),
      bpm: bpm!,
      bpm_half_double_ok: halfDouble!,
      key_camelot: key!,
      duration_sec: duration,
      genre: genre!,
      genre_family: family!,
      energy: energy!,
      vocal: vocal!,
      familiarity: familiarity!,
      verified: verified!,
      source: source!,
      notes: get('notes') || undefined,
    });
  }

  if (records.length === 1) {
    warnings.push({ row: 1, message: 'Catalog has a header but no tracks.' });
  }
  return { tracks, errors, warnings };
}

export function formatIssue(issue: CatalogIssue): string {
  const where = issue.row > 0 ? `Row ${issue.row}` : 'File';
  return issue.column ? `${where}, ${issue.column}: ${issue.message}` : `${where}: ${issue.message}`;
}
