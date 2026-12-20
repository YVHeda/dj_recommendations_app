// Merging a rekordbox import into the owner's catalog CSV.
//
// Rules, per track (matched by id):
//   - New track: added at the end with the rekordbox fields filled in and the
//     owner's fields (familiarity, vocal, half/double, notes...) left blank,
//     verified = false, source = rekordbox.
//   - Existing track: each rekordbox field is updated only if the CSV still
//     holds what the last import wrote (or is blank). If the owner changed it
//     in the CSV, the owner's value is kept.
//   - Verified tracks: BPM and key are never changed, whatever rekordbox says.
//   - Rows not from rekordbox, and every owner-only column, are never touched.
//   - Tracks that disappeared from rekordbox are reported, not deleted.
//
// "What the last import wrote" is kept in a small state file next to the CSV
// (data/rekordbox-import-state.json), one entry per track id.

import { parseCsv } from './csv.ts';
import { COLUMNS } from './validate.ts';
import { REKORDBOX_FIELDS, type ImportedTrack, type RekordboxField } from './rekordbox.ts';

/** Per catalog id: what the last import wrote, and the rekordbox TrackID it came from. */
export type ImportState = Record<string, Partial<Record<RekordboxField, string>> & { trackId?: string }>;

/** rekordbox TrackID -> catalog id, for convertTracks to keep ids stable. */
export function knownTrackIds(state: ImportState): Map<string, string> {
  const out = new Map<string, string>();
  for (const [id, entry] of Object.entries(state)) if (entry.trackId) out.set(entry.trackId, id);
  return out;
}

export interface KeptEdit {
  id: string;
  field: RekordboxField;
  csvValue: string;
  rekordboxValue: string;
  why: 'owner edit' | 'verified';
}

export interface MergeReport {
  added: string[];
  updated: string[];
  unchanged: number;
  keptEdits: KeptEdit[];
  /** Rows with source rekordbox that are no longer in the export. */
  missingFromExport: string[];
}

export interface MergeResult {
  csv: string;
  state: ImportState;
  report: MergeReport;
}

const TRUE_WORDS = new Set(['true', 'yes', 'y', '1']);
const PROTECTED_WHEN_VERIFIED: ReadonlySet<RekordboxField> = new Set(['bpm', 'key_camelot']);

/** Quotes a CSV field only when it has to (commas, quotes or line breaks). */
function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function toCsv(rows: Record<string, string>[]): string {
  const lines = [COLUMNS.join(',')];
  for (const r of rows) lines.push(COLUMNS.map((c) => csvField(r[c] ?? '')).join(','));
  return lines.join('\n') + '\n';
}

/** Reads the existing CSV into rows keyed by column name. An empty or missing file gives no rows. */
export function readCatalogRows(csvText: string): Record<string, string>[] {
  const records = csvText.trim() === '' ? [] : parseCsv(csvText);
  if (records.length === 0) return [];
  const header = records[0].fields.map((h) => h.trim().toLowerCase());
  const unknown = header.filter((h) => h !== '' && !(COLUMNS as readonly string[]).includes(h));
  if (unknown.length > 0) {
    throw new Error(
      `catalog.csv has column(s) the importer would drop: ${unknown.join(', ')}. Move that data into "notes" or remove the column first.`,
    );
  }
  return records.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, r.fields[i] ?? ''])));
}

export function mergeImport(existingCsv: string, imported: ImportedTrack[], previous: ImportState): MergeResult {
  const rows = readCatalogRows(existingCsv);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const state: ImportState = { ...previous };
  const report: MergeReport = { added: [], updated: [], unchanged: 0, keptEdits: [], missingFromExport: [] };
  const seen = new Set<string>();

  for (const track of imported) {
    seen.add(track.id);
    const row = byId.get(track.id);

    if (!row) {
      const fresh: Record<string, string> = Object.fromEntries(COLUMNS.map((c) => [c, '']));
      fresh.id = track.id;
      Object.assign(fresh, track.fields);
      fresh.verified = 'false';
      fresh.source = 'rekordbox';
      rows.push(fresh);
      byId.set(track.id, fresh);
      state[track.id] = { ...track.fields, trackId: track.trackId };
      report.added.push(track.id);
      continue;
    }

    const last = previous[track.id] ?? {};
    const verified = TRUE_WORDS.has((row.verified ?? '').trim().toLowerCase());
    const written: ImportState[string] = { ...last, trackId: track.trackId };
    let changed = false;

    for (const field of REKORDBOX_FIELDS) {
      const incoming = track.fields[field];
      const current = row[field] ?? '';
      if (current === incoming) {
        written[field] = incoming;
        continue;
      }
      if (verified && PROTECTED_WHEN_VERIFIED.has(field) && current !== '') {
        report.keptEdits.push({ id: track.id, field, csvValue: current, rekordboxValue: incoming, why: 'verified' });
        continue;
      }
      // Safe to update only if the CSV still holds what we wrote last time, or nothing.
      const ownerEdited = current !== '' && current !== (last[field] ?? '');
      if (ownerEdited) {
        report.keptEdits.push({ id: track.id, field, csvValue: current, rekordboxValue: incoming, why: 'owner edit' });
        continue;
      }
      row[field] = incoming;
      written[field] = incoming;
      changed = true;
    }
    state[track.id] = written;
    if (changed) report.updated.push(track.id);
    else report.unchanged++;
  }

  for (const r of rows) {
    if (r.source === 'rekordbox' && !seen.has(r.id)) report.missingFromExport.push(r.id);
  }

  return { csv: toCsv(rows), state, report };
}
