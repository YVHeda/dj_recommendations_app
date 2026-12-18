// BPM distance with half/double time (SPEC 5.2).
//
// A 64 BPM track can be mixed against a 128 BPM track by treating it as
// double time (every beat lands on every other beat of the other track).
// When that is allowed, we measure the gap three ways and keep the smallest.

import type { TempoMode } from './types';

export interface BpmMatch {
  /** Gap in BPM after picking the best way to line the tracks up. Never negative. */
  distance: number;
  mode: TempoMode;
}

/**
 * @param current BPM of the track playing now
 * @param candidate BPM of the track being considered
 * @param allowHalfDouble true if the candidate may be played at half or double time
 */
export function effectiveBpmDistance(
  current: number,
  candidate: number,
  allowHalfDouble: boolean,
): BpmMatch {
  const normal: BpmMatch = { distance: Math.abs(current - candidate), mode: 'normal' };
  if (!allowHalfDouble) return normal;

  // 'double': candidate counted at twice its tempo (64 heard as 128).
  // 'half': candidate counted at half its tempo (170 heard as 85).
  const options: BpmMatch[] = [
    normal,
    { distance: Math.abs(current - candidate * 2), mode: 'double' },
    { distance: Math.abs(current - candidate / 2), mode: 'half' },
  ];
  // Keep the smallest gap. On a tie, the earlier option (normal first) wins.
  return options.reduce((best, o) => (o.distance < best.distance ? o : best));
}

/** 1.0 for a perfect tempo match, falling in a straight line to 0 at the tolerance. */
export function bpmScore(distance: number, tolerance: number): number {
  if (tolerance <= 0) return distance === 0 ? 1 : 0;
  return Math.max(0, 1 - distance / tolerance);
}
