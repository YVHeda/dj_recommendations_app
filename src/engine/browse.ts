// Browsing by key (SPEC 5.8).
//
// When the DJ taps a key in the compatible-keys list, the app does not rank
// or filter for them. It lists every unplayed track in that key, closest
// tempo first, and shows the BPM gap and energy change so the DJ decides.

import { effectiveBpmDistance } from './bpm';
import { parseCamelot } from './camelot';
import type { TempoMode, Track } from './types';

export interface KeyTrack {
  track: Track;
  /** BPM gap after half/double-time matching (only when the track is marked for it). */
  bpmGap: number;
  tempoMode: TempoMode;
  /** Candidate energy minus current energy. */
  energyChange: number;
}

/**
 * Every track in `key` except the one playing and anything already played,
 * sorted by BPM gap, then by the smallest energy change, then by id so the
 * order never changes between runs.
 */
export function tracksInKey(current: Track, catalog: Track[], key: string, history: Track[] = []): KeyTrack[] {
  const wanted = parseCamelot(key);
  if (!wanted) return [];
  const code = `${wanted.number}${wanted.letter}`;
  const excluded = new Set([current.id, ...history.map((t) => t.id)]);
  return catalog
    .filter((t) => !excluded.has(t.id) && t.key_camelot.trim().toUpperCase() === code)
    .map((t) => {
      const bpm = effectiveBpmDistance(current.bpm, t.bpm, t.bpm_half_double_ok);
      return { track: t, bpmGap: bpm.distance, tempoMode: bpm.mode, energyChange: t.energy - current.energy };
    })
    .sort(
      (a, b) =>
        a.bpmGap - b.bpmGap ||
        Math.abs(a.energyChange) - Math.abs(b.energyChange) ||
        a.track.id.localeCompare(b.track.id),
    );
}
