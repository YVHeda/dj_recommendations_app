// Camelot wheel logic (SPEC 5.1).
//
// The Camelot wheel numbers the 24 musical keys 1 to 12, with A for minor
// and B for major. Keys that sit next to each other on the wheel mix cleanly.

import type { KeyRelationship, KeyStrictness } from './types';

export interface CamelotKey {
  number: number; // 1 to 12
  letter: 'A' | 'B';
}

const CAMELOT_PATTERN = /^(1[0-2]|[1-9])([AB])$/;

/** Turns "8A" into { number: 8, letter: 'A' }. Returns null for anything that is not a valid code. */
export function parseCamelot(code: string): CamelotKey | null {
  const match = CAMELOT_PATTERN.exec(code.trim().toUpperCase());
  if (!match) return null;
  return { number: Number(match[1]), letter: match[2] as 'A' | 'B' };
}

/**
 * Steps around the wheel from `from` to `to`, going clockwise.
 * The wheel wraps, so 12 to 1 is one step, not eleven.
 */
function clockwiseSteps(from: number, to: number): number {
  return (((to - from) % 12) + 12) % 12;
}

/**
 * Names how two keys relate on the wheel. Order matters only for the
 * energy-boost step, which is +2 from the current key (going up).
 */
export function keyRelationship(current: string, candidate: string): KeyRelationship {
  const a = parseCamelot(current);
  const b = parseCamelot(candidate);
  if (!a || !b) return 'other';

  const up = clockwiseSteps(a.number, b.number); // 0 to 11
  const oneStep = up === 1 || up === 11; // +1 or -1 with wrap
  const sameLetter = a.letter === b.letter;

  if (sameLetter && up === 0) return 'same';
  if (sameLetter && oneStep) return 'adjacent';
  if (!sameLetter && up === 0) return 'relative';
  if (sameLetter && up === 2) return 'energy_boost';
  if (!sameLetter && oneStep) return 'diagonal';
  return 'other';
}

const STRICT_ALLOWED: ReadonlySet<KeyRelationship> = new Set(['same', 'adjacent', 'relative']);
const RELAXED_ALLOWED: ReadonlySet<KeyRelationship> = new Set([
  'same',
  'adjacent',
  'relative',
  'energy_boost',
  'diagonal',
]);

/** Strict mode allows only the safest key moves. Relaxed mode adds the energy-boost step and diagonals. */
export function isKeyAllowed(rel: KeyRelationship, strictness: KeyStrictness): boolean {
  return (strictness === 'strict' ? STRICT_ALLOWED : RELAXED_ALLOWED).has(rel);
}

const RELATIONSHIP_LABELS: Record<KeyRelationship, string> = {
  same: 'same key',
  adjacent: 'adjacent',
  relative: 'relative major/minor',
  energy_boost: 'energy-boost step',
  diagonal: 'diagonal',
  other: 'not compatible',
};

export function relationshipLabel(rel: KeyRelationship): string {
  return RELATIONSHIP_LABELS[rel];
}

/** Moves `steps` numbers clockwise round the wheel (negative goes back). 12 + 1 wraps to 1. */
function addSteps(n: number, steps: number): number {
  return ((((n - 1 + steps) % 12) + 12) % 12) + 1;
}

/**
 * A key the DJ could move to from the track playing now.
 * - group 'classic': the moves the app scores (SPEC 5.1).
 * - group 'owner': the owner's own moves (+3, +5, +7 on the wheel). Listed
 *   for the DJ to choose, never used to rank tracks (SPEC 5.8).
 */
export interface KeyMove {
  code: string;
  /** Short name for the move, such as "+1", "relative" or "+7". */
  move: string;
  /** Plain description, such as "adjacent" or "+3 on the wheel". */
  label: string;
  group: 'classic' | 'owner';
}

/**
 * Every key worth considering after `code`, in the order a DJ would scan them:
 * same key, one step either way, relative major/minor, the +2 energy boost,
 * the two diagonals, then the owner's +3, +5 and +7 (same letter, clockwise).
 * Returns an empty list for an invalid code.
 */
export function compatibleKeys(code: string): KeyMove[] {
  const k = parseCamelot(code);
  if (!k) return [];
  const other = k.letter === 'A' ? 'B' : 'A';
  const at = (steps: number, letter: 'A' | 'B') => `${addSteps(k.number, steps)}${letter}`;
  return [
    { code: at(0, k.letter), move: 'same', label: RELATIONSHIP_LABELS.same, group: 'classic' },
    { code: at(1, k.letter), move: '+1', label: RELATIONSHIP_LABELS.adjacent, group: 'classic' },
    { code: at(-1, k.letter), move: '-1', label: RELATIONSHIP_LABELS.adjacent, group: 'classic' },
    { code: at(0, other), move: 'relative', label: RELATIONSHIP_LABELS.relative, group: 'classic' },
    { code: at(2, k.letter), move: '+2', label: RELATIONSHIP_LABELS.energy_boost, group: 'classic' },
    { code: at(1, other), move: '+1 diag', label: RELATIONSHIP_LABELS.diagonal, group: 'classic' },
    { code: at(-1, other), move: '-1 diag', label: RELATIONSHIP_LABELS.diagonal, group: 'classic' },
    { code: at(3, k.letter), move: '+3', label: '+3 on the wheel', group: 'owner' },
    { code: at(5, k.letter), move: '+5', label: '+5 on the wheel', group: 'owner' },
    { code: at(7, k.letter), move: '+7', label: '+7 on the wheel', group: 'owner' },
  ];
}
