// Energy fit (SPEC 5.3).
//
// Each pathway says how much the energy should change (candidate minus
// current): a lowest value, a highest value, and a preferred value (target).
// Anything outside the range is filtered out. Inside the range, the target
// scores 1.0 and the score falls in a straight line to `edgeScore` at the
// edges of the range.
//
// Note on the spec formula: SPEC 5.3 divides by half the range width, which
// gives the range edges a score of 0. With whole-number energy ratings and a
// range like +1 to +2, that would score every valid candidate at or near 0.
// Scoring the edges at `edgeScore` (default 0.5, in config/scoring.json)
// keeps every allowed track above zero while still preferring the target.

import { matchGenres, sharedLabels } from './genres';
import type { EnergyRule, Track } from './types';

/**
 * Energy change (candidate minus current), or null when it means nothing.
 *
 * Stars are rated within each genre (SPEC 4): 5 stars on a hip-hop track means
 * high energy for hip-hop, not the same energy as a 5-star big room track. So
 * two tracks are only compared when they share at least one genre.
 */
export function energyChange(current: Track, candidate: Track): number | null {
  if (sharedLabels(matchGenres(current), matchGenres(candidate)).length === 0) return null;
  return candidate.energy - current.energy;
}

// Energy values can be decimals (7.5), so compare with a small allowance
// for rounding (7.5 - 7.0 can come out as 0.4999999).
const EPSILON = 1e-9;

export function isEnergyInRange(delta: number, rule: EnergyRule): boolean {
  return delta >= rule.min - EPSILON && delta <= rule.max + EPSILON;
}

export function energyScore(delta: number, rule: EnergyRule, edgeScore: number): number {
  if (!isEnergyInRange(delta, rule)) return 0;
  const offTarget = delta - rule.target;
  if (Math.abs(offTarget) < EPSILON) return 1;
  // Distance from the target to the edge on the side the candidate falls.
  const room = offTarget > 0 ? rule.max - rule.target : rule.target - rule.min;
  if (room <= EPSILON) return edgeScore;
  const share = Math.min(1, Math.abs(offTarget) / room); // 0 at target, 1 at edge
  return 1 - share * (1 - edgeScore);
}
