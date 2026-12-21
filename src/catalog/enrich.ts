// BPM and key cross-check against GetSongBPM (milestone M5).
//
// rekordbox analyses BPM and key from the audio, and it is usually right, but
// it can land on half or double time, or confuse a key with its relative
// major/minor. A second opinion from GetSongBPM, which lists tempo and key by
// song name, shows where the two disagree, so the owner can check those
// tracks by ear and mark the rest as verified.
//
// How each track is judged:
//   BPM:  "agree" if the two are within 1 BPM, "half/double" if they only
//         agree once one is halved or doubled, otherwise "differs".
//   Key:  "agree" if the Camelot codes match, "relative" if only the letter
//         differs (8A against 8B, the most common detection mix-up),
//         otherwise "differs".
//   A blank BPM or key in the catalog is "missing", and GetSongBPM's value is
//   offered to fill it.
// Nothing changes in the catalog until the owner accepts a row, and a row
// that is already verified is never touched.
//
// This module does no network calls; scripts/enrich.mjs does.

import { effectiveBpmDistance } from '../engine/bpm.ts';
import { parseCsv } from './csv.ts';
import { toCamelot } from './rekordbox.ts';
import { roundBpm } from './validate.ts';

/** BPM gap still counted as agreement: track BPMs are often rounded differently. */
export const BPM_AGREE_WITHIN = 1;

export interface GetSongBpmTrack {
  artist: string;
  title: string;
  /** Tempo as listed, or null if GetSongBPM has none. */
  bpm: number | null;
  /** Key in Camelot, or null if GetSongBPM has none or it is not recognised. */
  key: string | null;
}

export class GetSongBpmError extends Error {}

/**
 * Reads a GetSongBPM search reply and returns its first result, or null for
 * "no result". The reply shape is kept to this one function so it can be
 * matched to GetSongBPM's documentation in one place.
 */
export function parseGetSongBpmReply(reply: unknown): GetSongBpmTrack | null {
  const r = reply as { search?: unknown; error?: unknown };
  if (r && typeof r.error === 'string') {
    if (/no result/i.test(r.error)) return null;
    throw new GetSongBpmError(r.error);
  }
  const search = r?.search;
  if (!Array.isArray(search)) {
    const err = (search as { error?: unknown } | undefined)?.error;
    if (typeof err === 'string' && /no result/i.test(err)) return null;
    if (typeof err === 'string') throw new GetSongBpmError(err);
    return null;
  }
  const first = search[0] as
    | { title?: string; tempo?: string | number; key_of?: string; open_key?: string; artist?: { name?: string } }
    | undefined;
  if (!first?.title) return null;
  const tempo = Number(first.tempo);
  return {
    artist: first.artist?.name ?? '',
    title: first.title,
    bpm: Number.isFinite(tempo) && tempo > 0 ? tempo : null,
    // key_of is the published key ("Am", "E♭"); open_key ("1m") is the fallback.
    key: (first.key_of ? toCamelot(first.key_of) : null) ?? (first.open_key ? openKeyToCamelot(first.open_key) : null),
  };
}

/**
 * Open Key notation (Traktor) to Camelot. Both number the circle of fifths,
 * offset by 7: Open Key 1m (A minor) is Camelot 8A, 1d (C major) is 8B.
 */
export function openKeyToCamelot(code: string): string | null {
  const m = /^(1[0-2]|[1-9])([md])$/i.exec(code.trim());
  if (!m) return null;
  return `${((Number(m[1]) + 6) % 12) + 1}${m[2].toLowerCase() === 'm' ? 'A' : 'B'}`;
}

export type BpmStatus = 'agree' | 'half/double' | 'differs' | 'missing' | 'unknown';
export type KeyStatus = 'agree' | 'relative' | 'differs' | 'missing' | 'unknown';

export function compareBpm(ours: number | null, theirs: number | null): BpmStatus {
  if (theirs === null) return 'unknown';
  if (ours === null) return 'missing';
  if (Math.abs(ours - theirs) <= BPM_AGREE_WITHIN) return 'agree';
  return effectiveBpmDistance(ours, theirs, true).distance <= BPM_AGREE_WITHIN ? 'half/double' : 'differs';
}

export function compareKey(ours: string | null, theirs: string | null): KeyStatus {
  if (theirs === null) return 'unknown';
  if (ours === null) return 'missing';
  const a = ours.toUpperCase();
  const b = theirs.toUpperCase();
  if (a === b) return 'agree';
  return a.slice(0, -1) === b.slice(0, -1) ? 'relative' : 'differs';
}

export const ENRICH_COLUMNS = [
  'id',
  'artist',
  'title',
  'rekordbox_bpm',
  'rekordbox_key',
  'getsongbpm_artist',
  'getsongbpm_title',
  'getsongbpm_bpm',
  'getsongbpm_key',
  'match',
  'bpm_status',
  'key_status',
  'bpm',
  'key',
  'accept',
] as const;

export type EnrichRow = Record<(typeof ENRICH_COLUMNS)[number], string>;

/**
 * The values to keep if the owner accepts the row: the catalog's own value,
 * or GetSongBPM's where the catalog has none. A disagreement is never
 * resolved for the owner; they type the value they trust in "bpm" or "key".
 */
export function proposedValues(
  ours: { bpm: string; key: string },
  theirs: GetSongBpmTrack | null,
): { bpm: string; key: string } {
  return {
    bpm: ours.bpm !== '' ? ours.bpm : theirs?.bpm != null ? String(roundBpm(theirs.bpm)) : '',
    key: ours.key !== '' ? ours.key : (theirs?.key ?? ''),
  };
}

function readRows(csv: string): Record<string, string>[] {
  const records = csv.trim() === '' ? [] : parseCsv(csv);
  const header = records[0]?.fields.map((h) => h.trim().toLowerCase()) ?? [];
  return records.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, (r.fields[i] ?? '').trim()])));
}

/**
 * Keeps the owner's review when the file is written again: for every id
 * already in the old file, its accept mark and any bpm or key the owner
 * typed (different from what was proposed) are carried over.
 */
export function carryOverEnrichReview(rows: EnrichRow[], previousCsv: string): number {
  const old = new Map(readRows(previousCsv).filter((r) => r.id).map((r) => [r.id, r]));
  let kept = 0;
  for (const row of rows) {
    const prev = old.get(row.id);
    if (!prev) continue;
    const proposed = proposedValues(
      { bpm: prev.rekordbox_bpm ?? '', key: prev.rekordbox_key ?? '' },
      {
        artist: '',
        title: '',
        bpm: prev.getsongbpm_bpm ? Number(prev.getsongbpm_bpm) : null,
        key: prev.getsongbpm_key || null,
      },
    );
    let touched = false;
    for (const field of ['bpm', 'key'] as const) {
      if ((prev[field] ?? '') !== proposed[field]) {
        row[field] = prev[field] ?? '';
        touched = true;
      }
    }
    if (prev.accept) {
      row.accept = prev.accept;
      touched = true;
    }
    if (touched) kept++;
  }
  return kept;
}

const YES = new Set(['y', 'yes', 'true', '1']);
const NO = new Set(['n', 'no', 'false', '0']);
const CAMELOT = /^(1[0-2]|[1-9])[AB]$/;

export interface EnrichApplyReport {
  verified: string[];
  /** Rows whose bpm or key was changed to the value in the review file. */
  changed: { id: string; field: 'bpm' | 'key_camelot'; from: string; to: string }[];
  alreadyVerified: string[];
  /** With --all, rows where the sources do not both agree are skipped unless marked y. */
  needsDecision: string[];
  unknownIds: string[];
  invalid: { id: string; problem: string }[];
}

/**
 * Applies accepted rows to the catalog (in place): writes the bpm and key
 * from the review file if they differ, then sets verified = true.
 *   Default: only rows marked y.
 *   all = true: also rows with no mark, but only where BPM and key agree.
 * Rows already verified in the catalog are never touched.
 */
export function applyEnrichment(
  catalogRows: Record<string, string>[],
  reviewCsv: string,
  options: { all: boolean },
): EnrichApplyReport {
  const byId = new Map(catalogRows.map((r) => [r.id, r]));
  const report: EnrichApplyReport = { verified: [], changed: [], alreadyVerified: [], needsDecision: [], unknownIds: [], invalid: [] };

  for (const s of readRows(reviewCsv)) {
    const mark = (s.accept ?? '').toLowerCase();
    if (NO.has(mark)) continue;
    const explicit = YES.has(mark);
    if (!explicit && !options.all) continue;
    const agrees = s.bpm_status === 'agree' && s.key_status === 'agree';
    if (!explicit && !agrees) {
      report.needsDecision.push(s.id);
      continue;
    }
    const row = byId.get(s.id);
    if (!row) {
      report.unknownIds.push(s.id);
      continue;
    }
    if (YES.has((row.verified ?? '').trim().toLowerCase())) {
      report.alreadyVerified.push(s.id);
      continue;
    }
    const bpm = Number(s.bpm);
    const key = (s.key ?? '').toUpperCase();
    if (s.bpm === '' || !Number.isFinite(bpm) || bpm < 30 || bpm > 300) {
      report.invalid.push({ id: s.id, problem: `bpm "${s.bpm}" must be a number from 30 to 300` });
      continue;
    }
    if (!CAMELOT.test(key)) {
      report.invalid.push({ id: s.id, problem: `key "${s.key}" must be a Camelot code from 1A to 12B` });
      continue;
    }
    // BPM is stored as a whole number, rounded to the nearest (see roundBpm).
    for (const [field, value] of [['bpm', String(roundBpm(bpm))], ['key_camelot', key]] as const) {
      if ((row[field] ?? '') !== value) {
        report.changed.push({ id: s.id, field, from: row[field] ?? '', to: value });
        row[field] = value;
      }
    }
    row.verified = 'true';
    report.verified.push(s.id);
  }
  return report;
}
