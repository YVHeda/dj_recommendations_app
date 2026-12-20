// Familiarity suggestions from Last.fm listener counts.
//
// Familiarity (1 to 5) is how recognizable a track is to a general crowd.
// Last.fm reports how many distinct people have played a track, which is a
// reasonable stand-in: the more listeners, the more likely a room knows it.
//
// This module only turns numbers into suggestions and merges confirmed ones
// into the catalog. It does no network calls; scripts/familiarity.mjs does.
//
// How a suggestion is made:
//   1. Clean the title so Last.fm can find it: drop DJ-version tags like
//      "(Extended Mix)", "(Radio Edit)" or "(Explicit)", and "feat." credits.
//      Remixes are kept, because a remix is a different track on Last.fm.
//   2. Look the track up with the full artist, then with only the first artist
//      if the full one is not found ("Jauz, DJ Snake" becomes "Jauz").
//   3. Map listeners to 1 to 5 with the thresholds in config/familiarity.json.
//   4. Say how well Last.fm's match agrees with our artist and title, so the
//      owner can check the doubtful ones first.
// Nothing reaches the catalog until the owner accepts it.

import { parseCsv } from './csv.ts';

export interface FamiliarityLevel {
  familiarity: number;
  minListeners: number;
}

export interface FamiliarityConfig {
  /** Highest level first. A track gets the first level whose minimum it reaches. */
  levels: FamiliarityLevel[];
  /** Familiarity for tracks below every threshold. */
  below: number;
}

export function parseFamiliarityConfig(raw: unknown): FamiliarityConfig {
  const c = raw as Partial<FamiliarityConfig>;
  if (!c || !Array.isArray(c.levels) || typeof c.below !== 'number') {
    throw new Error('config/familiarity.json needs "levels" (a list) and "below" (a number).');
  }
  const levels = [...c.levels].sort((a, b) => b.minListeners - a.minListeners);
  for (const l of [...levels.map((x) => x.familiarity), c.below]) {
    if (!Number.isInteger(l) || l < 1 || l > 5) throw new Error(`Familiarity levels must be whole numbers 1 to 5, got ${l}.`);
  }
  return { levels, below: c.below };
}

export function listenersToFamiliarity(listeners: number, config: FamiliarityConfig): number {
  for (const level of config.levels) if (listeners >= level.minListeners) return level.familiarity;
  return config.below;
}

// Words that mark a DJ or radio version of the same recording, not a new track.
const VERSION_WORDS =
  /\b(extended|original|radio|club|clean|dirty|explicit|acapella|a cappella|intro|outro|edit|mix|version|instrumental|short|long|vip)\b/i;

/** Drops version tags and feat. credits from a title, so Last.fm can match it. */
export function cleanTitle(title: string): string {
  let t = title.replace(/[([]\s*(feat\.?|ft\.?|featuring)\s[^)\]]*[)\]]/gi, ' ');
  t = t.replace(/\s(feat\.?|ft\.?|featuring)\s.*$/i, ' ');
  t = t.replace(/[([]([^)\]]*)[)\]]/g, (whole, inner: string) =>
    /remix|bootleg|flip|rework|mashup/i.test(inner) || !VERSION_WORDS.test(inner) ? whole : ' ',
  );
  t = t.replace(/\s+-\s+(extended|original|radio|club)\s(mix|edit)\s*$/i, ' ');
  return t.replace(/\s+/g, ' ').trim();
}

/** Artist names to try, in order: the full credit, then the first artist alone. */
export function artistCandidates(artist: string): string[] {
  const full = artist
    .replace(/[([](clean|dirty|explicit)[)\]]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const first = full.split(/\s*(?:,|&|\/|\bfeat\.?|\bft\.?|\bfeaturing\b|\bx\b|\band\b|\bvs\.?)\s*/i)[0].trim();
  return first && first.toLowerCase() !== full.toLowerCase() ? [full, first] : [full];
}

export interface LastfmTrack {
  artist: string;
  title: string;
  listeners: number;
}

/**
 * Reads a Last.fm track.getInfo JSON reply.
 * Returns the track, null for "not found", or throws for any other error.
 */
export function parseTrackInfo(reply: unknown): LastfmTrack | null {
  const r = reply as { error?: number; message?: string; track?: { name?: string; listeners?: string; artist?: { name?: string } } };
  if (r && typeof r.error === 'number') {
    if (r.error === 6) return null;
    throw new LastfmError(r.error, r.message ?? 'unknown error');
  }
  const listeners = Number(r?.track?.listeners);
  if (!r?.track?.name || !Number.isFinite(listeners)) return null;
  return { artist: r.track.artist?.name ?? '', title: r.track.name, listeners };
}

export class LastfmError extends Error {
  code: number;
  constructor(code: number, message: string) {
    super(`Last.fm error ${code}: ${message}`);
    this.code = code;
  }
}

// Letters and digits in any script are kept, so Hindi or Korean names are
// compared on their own characters instead of all becoming "".
function norm(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/** "lookup failed": Last.fm could not be reached; the next run asks again. */
export type MatchQuality = 'same' | 'close' | 'check' | 'not found' | 'lookup failed';

/**
 * How well Last.fm's answer agrees with our track.
 *   same:  artist and title match after ignoring case and punctuation.
 *   close: one contains the other on both, for example an extra "feat." credit.
 *   check: Last.fm corrected the name to something different. Look before accepting.
 */
// A match found with only the first artist ("Chapter" for "Chapter & Verse")
// is always graded check: the shorter name can belong to someone else.
export function matchQuality(
  ours: { artist: string; title: string },
  theirs: LastfmTrack | null,
  options: { usedFallbackArtist?: boolean } = {},
): MatchQuality {
  if (!theirs) return 'not found';
  if (options.usedFallbackArtist) return 'check';
  const [oa, ot, ta, tt] = [norm(ours.artist), norm(cleanTitle(ours.title)), norm(theirs.artist), norm(cleanTitle(theirs.title))];
  if ([oa, ot, ta, tt].some((x) => x === '')) return 'check';
  if (oa === ta && ot === tt) return 'same';
  const contains = (a: string, b: string) => a !== '' && b !== '' && (a.includes(b) || b.includes(a));
  return contains(oa, ta) && contains(ot, tt) ? 'close' : 'check';
}

export const SUGGESTION_COLUMNS = [
  'id',
  'artist',
  'title',
  'lastfm_artist',
  'lastfm_title',
  'listeners',
  'match',
  'suggested',
  'accept',
] as const;

export type SuggestionRow = Record<(typeof SUGGESTION_COLUMNS)[number], string>;

/**
 * Keeps the owner's review when the suggestions file is written again.
 * For every id already in the old file, its accept mark is carried over, and
 * so is its suggested value if the owner changed it (it no longer matches
 * what the thresholds give for the listeners in that row).
 */
export function carryOverReview(rows: SuggestionRow[], previousCsv: string, config: FamiliarityConfig): number {
  const records = previousCsv.trim() === '' ? [] : parseCsv(previousCsv);
  const header = records[0]?.fields.map((h) => h.trim().toLowerCase()) ?? [];
  const old = new Map<string, Record<string, string>>();
  for (const r of records.slice(1)) {
    const row = Object.fromEntries(header.map((h, i) => [h, (r.fields[i] ?? '').trim()]));
    if (row.id) old.set(row.id, row);
  }
  let kept = 0;
  for (const row of rows) {
    const prev = old.get(row.id);
    if (!prev) continue;
    const listeners = Number(prev.listeners);
    const generated = prev.listeners !== '' && Number.isFinite(listeners) ? String(listenersToFamiliarity(listeners, config)) : '';
    const edited = (prev.suggested ?? '') !== generated;
    if (edited) row.suggested = prev.suggested ?? '';
    if (prev.accept) row.accept = prev.accept;
    if (edited || prev.accept) kept++;
  }
  return kept;
}

const YES = new Set(['y', 'yes', 'true', '1']);
const NO = new Set(['n', 'no', 'false', '0']);

export interface ApplyReport {
  applied: { id: string; familiarity: number }[];
  /** The catalog already has a familiarity for this id; it is kept. */
  keptExisting: { id: string; catalog: string; suggested: string }[];
  unknownIds: string[];
  invalid: { id: string; value: string }[];
}

/**
 * Copies accepted suggestions into catalog rows (in place).
 *   Default: only rows whose accept column says y or yes.
 *   all = true: every row with a suggestion, except those marked n or no.
 * A familiarity already in the catalog is never replaced.
 */
export function applySuggestions(
  catalogRows: Record<string, string>[],
  suggestionsCsv: string,
  options: { all: boolean },
): ApplyReport {
  const records = parseCsv(suggestionsCsv);
  const header = records[0]?.fields.map((h) => h.trim().toLowerCase()) ?? [];
  const rows = records.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, (r.fields[i] ?? '').trim()])));
  const byId = new Map(catalogRows.map((r) => [r.id, r]));
  const report: ApplyReport = { applied: [], keptExisting: [], unknownIds: [], invalid: [] };

  for (const s of rows) {
    const accept = (s.accept ?? '').toLowerCase();
    const take = options.all ? !NO.has(accept) : YES.has(accept);
    if (!take || s.suggested === '') continue;
    const value = Number(s.suggested);
    if (!Number.isInteger(value) || value < 1 || value > 5) {
      report.invalid.push({ id: s.id, value: s.suggested });
      continue;
    }
    const row = byId.get(s.id);
    if (!row) {
      report.unknownIds.push(s.id);
      continue;
    }
    if ((row.familiarity ?? '').trim() !== '') {
      if (row.familiarity.trim() !== String(value)) {
        report.keptExisting.push({ id: s.id, catalog: row.familiarity, suggested: s.suggested });
      }
      continue;
    }
    row.familiarity = String(value);
    report.applied.push({ id: s.id, familiarity: value });
  }
  return report;
}
