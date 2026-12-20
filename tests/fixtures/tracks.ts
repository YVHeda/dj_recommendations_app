// Synthetic test tracks. These are NOT real songs: titles, artists and all
// numbers are made up for testing the engine and must never ship as catalog data.
import type { Track } from '../../src/engine';

let counter = 0;

/** Builds a synthetic track. Defaults are a mid-energy (3 of 5), verified, vocal-less track. */
export function makeTrack(overrides: Partial<Track> = {}): Track {
  counter += 1;
  const id = overrides.id ?? `test-track-${counter}`;
  return {
    id,
    title: `Test Track ${id}`,
    artist: 'Test Artist',
    version: 'Test Mix',
    bpm: 120,
    bpm_half_double_ok: false,
    key_camelot: '8A',
    duration_sec: 300,
    genres: ['Test Genre One'],
    umbrella_genres: [],
    genre_families: ['Test Family X'],
    energy: 3,
    vocal: false,
    familiarity: 3,
    verified: true,
    source: 'synthetic',
    ...overrides,
  };
}

/**
 * A small synthetic catalog built around CURRENT (120 BPM, 8A, energy 3 of 5,
 * Test Genre One / Test Family X). Each track is shaped to land in or out of
 * specific pathways.
 */
export const CURRENT = makeTrack({ id: 'current' });

export const CATALOG: Track[] = [
  CURRENT,
  // Same genre, energy +1, adjacent key: energy up
  makeTrack({ id: 'a-up-1', energy: 4, key_camelot: '9A', bpm: 122 }),
  // Same genre, energy +2, relative key: too big a jump on the 1 to 5 scale
  makeTrack({ id: 'b-up-2', energy: 5, key_camelot: '8B', bpm: 121 }),
  // Same genre, energy +3: too big a jump for any pathway
  makeTrack({ id: 'c-up-3', energy: 6, key_camelot: '8A', bpm: 120 }),
  // Same genre, same energy, same key: maintain pace
  makeTrack({ id: 'd-same', energy: 3, key_camelot: '8A', bpm: 121 }),
  // Same genre, same energy, incompatible key (3A)
  makeTrack({ id: 'e-badkey', energy: 3, key_camelot: '3A', bpm: 120 }),
  // Same genre, same energy, energy-boost key (10A): only in relaxed mode
  makeTrack({ id: 'f-boost', energy: 3, key_camelot: '10A', bpm: 120 }),
  // Same genre, same energy, BPM too far (130)
  makeTrack({ id: 'g-fast', energy: 3, key_camelot: '8A', bpm: 130 }),
  // Same genre, energy -1: pull back
  makeTrack({ id: 'h-down-1', energy: 2, key_camelot: '7A', bpm: 119 }),
  // Same genre, energy -2: too big a drop for pull back
  makeTrack({ id: 'i-down-2', energy: 1, key_camelot: '8A', bpm: 118 }),
  // Same genre, vocal, familiar: singalong
  makeTrack({ id: 'j-sing', energy: 3, key_camelot: '8A', bpm: 120, vocal: true, familiarity: 5 }),
  // Same genre, vocal, but not familiar enough
  makeTrack({ id: 'k-obscure', energy: 3, key_camelot: '8A', bpm: 120, vocal: true, familiarity: 2 }),
  // Same genre, familiar, no vocal: still a singalong (vocal is not required)
  makeTrack({ id: 'l-instr', energy: 3, key_camelot: '8A', bpm: 120, vocal: false, familiarity: 5 }),
  // Other family, half-tempo (60 BPM plays at double time against 120): genre switch
  makeTrack({ id: 'm-switch-half', genres: ['Test Genre Two'], genre_families: ['Test Family Y'], energy: 3, key_camelot: '8A', bpm: 60 }),
  // Other family, 125 BPM (within the 6 BPM switch tolerance): genre switch
  makeTrack({ id: 'n-switch', genres: ['Test Genre Three'], genre_families: ['Test Family Z'], energy: 4, key_camelot: '9A', bpm: 125 }),
  // Different genre label but SAME family: not a genre switch, not same-genre either
  makeTrack({ id: 'o-cousin', genres: ['Test Genre Four'], genre_families: ['Test Family X'], energy: 3, key_camelot: '8A', bpm: 120 }),
];
