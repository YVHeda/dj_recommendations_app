// The recommendation engine (SPEC 5.4 to 5.7).
//
// How a recommendation is made, in plain terms:
//   1. Start with every track in the catalog.
//   2. Remove the track playing now and anything already played this set.
//   3. Apply the pathway's hard rules, in this order: genre, energy change,
//      singalong requirement (familiarity), BPM gap, key compatibility.
//      A track that breaks any rule is out. The energy rule only applies to
//      tracks that share a genre with the current one, because stars are
//      rated within each genre and mean nothing across genres. We count how many survive each
//      step so we can explain a short list.
//   4. Score each survivor from 0 to 1 on four things: key, BPM, energy, and a
//      pathway-specific extra. Combine them with weights (default: key 35%,
//      BPM 25%, energy 25%, pathway 15%). A track whose energy cannot be
//      compared gets a neutral energy score, midway between the best (1) and
//      worst (0.5) a comparable track can get, so it is neither helped nor hurt.
//      For Best next (the default list before a direction is picked), the
//      pathway part is genre closeness: same genre 1, shared family 0.5,
//      different family 0. Any genre may appear, closer ones rank higher.
//   5. Sort best first, and attach plain-English reasons to every pick.
//
// This file has no UI or network code so it can be tested on its own.

import defaultPathways from '../../config/pathways.json';
import defaultScoring from '../../config/scoring.json';
import { bpmScore, effectiveBpmDistance } from './bpm';
import { isKeyAllowed, keyRelationship, relationshipLabel } from './camelot';
import { energyChange, energyScore, isEnergyInRange } from './energy';
import { displayGenres, formatGenres, matchGenres, sharedLabels } from './genres';
import type {
  EngineSettings,
  FilterStage,
  PathwayConfig,
  PathwayConfigs,
  PathwayId,
  Recommendation,
  RecommendationResult,
  ScoringConfig,
  Track,
} from './types';

export const DEFAULT_PATHWAYS = defaultPathways as PathwayConfigs;
export const DEFAULT_SCORING = defaultScoring as ScoringConfig;

export interface RecommendOptions {
  /** Tracks already played this set. They are never recommended again. */
  history?: Track[];
  /** The DJ's settings. Anything missing falls back to the config files. */
  settings?: EngineSettings;
  /** Pathway rules. Defaults to config/pathways.json. */
  pathways?: PathwayConfigs;
  /** Scoring defaults. Defaults to config/scoring.json. */
  scoring?: ScoringConfig;
}

// A track can have several genres (and so several families). Labels compare
// ignoring capitals. Umbrella genres (EDM, Throwback) are left out of matching
// unless a track has nothing else, so Tech House and Dubstep are not "the same
// genre" just because both are EDM. "Same genre" means at least one genre in common; a genre
// switch means no family in common, so an "EDM, Tech House" track is never a
// switch away from a House track if Tech House belongs to the House family.
function passesGenreRule(current: Track, candidate: Track, rule: PathwayConfig['genreRule']): boolean {
  switch (rule) {
    case 'same_genre':
      return sharedLabels(matchGenres(current), matchGenres(candidate)).length > 0;
    case 'same_family':
      return sharedLabels(current.genre_families, candidate.genre_families).length > 0;
    case 'different_family':
      return sharedLabels(current.genre_families, candidate.genre_families).length === 0;
    case 'any':
      return true;
  }
}

/**
 * Best next's pathway score (SPEC 5.8): how close the candidate's genre is.
 * 1 if it shares a genre, 0.5 if it only shares a genre family, 0 otherwise.
 */
export function genreCloseness(current: Track, candidate: Track): number {
  if (sharedLabels(matchGenres(current), matchGenres(candidate)).length > 0) return 1;
  if (sharedLabels(current.genre_families, candidate.genre_families).length > 0) return 0.5;
  return 0;
}

/** Formats a change as "+2", "-1.5" or "0". */
function signed(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  if (rounded === 0) return '0';
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
}

function fmt(n: number): string {
  return `${Math.round(n * 10) / 10}`;
}

export function recommend(
  current: Track,
  catalog: Track[],
  pathwayId: PathwayId,
  options: RecommendOptions = {},
): RecommendationResult {
  const pathways = options.pathways ?? DEFAULT_PATHWAYS;
  const scoring = options.scoring ?? DEFAULT_SCORING;
  const settings = options.settings ?? {};
  const pathway = pathways[pathwayId];

  const keyStrictness = settings.keyStrictness ?? scoring.keyStrictness;
  const weights = { ...scoring.weights, ...settings.weights };
  const tolerance = settings.bpmToleranceOverrides?.[pathwayId] ?? pathway.bpmTolerance;
  const maxResults = settings.maxResults ?? scoring.maxResults;

  // Step 2: never suggest the current track or anything already played.
  const excluded = new Set([current.id, ...(options.history ?? []).map((t) => t.id)]);
  let pool = catalog.filter((t) => !excluded.has(t.id));

  // Step 3: hard rules, counting survivors after each one.
  const funnel: FilterStage[] = [];

  pool = pool.filter((t) => passesGenreRule(current, t, pathway.genreRule));
  funnel.push({ stage: 'genre', remaining: pool.length });

  const energyRule = pathway.energy;
  if (energyRule) {
    pool = pool.filter((t) => {
      const change = energyChange(current, t);
      return change === null || isEnergyInRange(change, energyRule);
    });
    funnel.push({ stage: 'energy', remaining: pool.length });
  }

  const minFamiliarity = pathway.minFamiliarity;
  if (minFamiliarity !== undefined) {
    pool = pool.filter((t) => t.familiarity !== null && t.familiarity >= minFamiliarity);
    funnel.push({ stage: 'singalong', remaining: pool.length });
  }

  // Half/double time is allowed if the pathway allows it (genre switch)
  // or the candidate track itself is marked as safe to mix that way.
  const withBpm = pool
    .map((t) => ({ t, bpm: effectiveBpmDistance(current.bpm, t.bpm, pathway.allowHalfDouble || t.bpm_half_double_ok) }))
    .filter((x) => x.bpm.distance <= tolerance);
  funnel.push({ stage: 'bpm', remaining: withBpm.length });

  const withKey = withBpm
    .map((x) => ({ ...x, rel: keyRelationship(current.key_camelot, x.t.key_camelot) }))
    .filter((x) => isKeyAllowed(x.rel, keyStrictness));
  funnel.push({ stage: 'key', remaining: withKey.length });

  // Step 4: score the survivors.
  const scored: Recommendation[] = withKey.map(({ t, bpm, rel }) => {
    const energyDelta = energyChange(current, t);
    const parts = {
      key: scoring.keyScores[rel],
      bpm: bpmScore(bpm.distance, tolerance),
      energy:
        energyDelta === null || !energyRule
          ? scoring.energyNotComparableScore
          : energyScore(energyDelta, energyRule, scoring.energyEdgeScore),
      // Singalong rewards crowd familiarity (5/5 scores 1.0). Best next rewards a
      // close genre (see genreCloseness). Other pathways have no extra term.
      path:
        minFamiliarity !== undefined
          ? (t.familiarity ?? 0) / 5
          : pathway.genreRule === 'any'
            ? genreCloseness(current, t)
            : 1,
    };
    const score =
      weights.key * parts.key +
      weights.bpm * parts.bpm +
      weights.energy * parts.energy +
      weights.path * parts.path;

    // Step 5: reasons a DJ can read at a glance.
    const reasons = [
      `Key: ${current.key_camelot} to ${t.key_camelot} (${relationshipLabel(rel)})`,
      bpm.mode === 'normal'
        ? `BPM: ${signed(t.bpm - current.bpm)} (${fmt(current.bpm)} to ${fmt(t.bpm)}, within ${fmt(tolerance)})`
        : `BPM: ${fmt(t.bpm)} played at ${bpm.mode} time against ${fmt(current.bpm)} (gap ${fmt(bpm.distance)}, within ${fmt(tolerance)})`,
      energyDelta === null
        ? 'Energy: not compared (stars are rated within each genre)'
        : `Energy: ${signed(energyDelta)} (${fmt(current.energy)} to ${fmt(t.energy)})`,
      pathwayReason(current, t, pathway),
    ];
    if (!t.verified) reasons.push('Note: BPM and key not yet verified');

    return {
      track: t,
      score,
      parts,
      reasons,
      deltas: {
        bpm: t.bpm - current.bpm,
        bpmEffective: bpm.distance,
        tempoMode: bpm.mode,
        energy: energyDelta,
        keyRelationship: rel,
      },
    };
  });

  // Best first. Ties go to the tighter BPM match, then to verified tracks,
  // then alphabetically by id so the order never changes between runs.
  scored.sort(
    (a, b) =>
      (Math.abs(b.score - a.score) > 1e-9 ? b.score - a.score : 0) ||
      a.deltas.bpmEffective - b.deltas.bpmEffective ||
      Number(b.track.verified) - Number(a.track.verified) ||
      a.track.id.localeCompare(b.track.id),
  );

  const recommendations = scored.slice(0, maxResults);
  const result: RecommendationResult = { pathway: pathwayId, recommendations, funnel };
  if (recommendations.length < maxResults) {
    result.hint = buildHint(current, pathway, funnel, excluded.size, catalog.length, tolerance, keyStrictness);
  }
  return result;
}

function pathwayReason(current: Track, t: Track, pathway: PathwayConfig): string {
  if (pathway.minFamiliarity !== undefined) {
    return `Singalong: familiarity ${t.familiarity}/5`;
  }
  switch (pathway.genreRule) {
    case 'any': {
      const closeness = genreCloseness(current, t);
      const how = closeness === 1 ? 'same' : closeness === 0.5 ? 'shared family' : 'different family';
      return `Genre: ${how} (${displayGenres(t)})`;
    }
    case 'different_family':
      return `Genre switch: ${formatGenres(current.genre_families)} to ${formatGenres(t.genre_families)} (${displayGenres(t)})`;
    case 'same_family':
      return `Genre family: shared (${formatGenres(sharedLabels(current.genre_families, t.genre_families))}), genres ${displayGenres(t)}`;
    case 'same_genre': {
      const mine = matchGenres(t);
      const shared = sharedLabels(matchGenres(current), mine);
      const all = displayGenres(t);
      return shared.length === mine.length ? `Genre: same (${all})` : `Genre: shares ${formatGenres(shared)} (${all})`;
    }
  }
}

/**
 * SPEC 5.7: when the list is short, name the rule that removed the most
 * tracks, and suggest what to loosen.
 */
function buildHint(
  current: Track,
  pathway: PathwayConfig,
  funnel: FilterStage[],
  excludedCount: number,
  catalogSize: number,
  tolerance: number,
  keyStrictness: string,
): string {
  const found = funnel[funnel.length - 1].remaining;
  const start = Math.max(0, catalogSize - excludedCount);
  const lead = found === 0 ? 'No options found.' : `Only ${found} option${found === 1 ? '' : 's'} found.`;
  if (start === 0) return `${lead} The catalog has no other unplayed tracks. Add tracks to the catalog.`;

  // Find the filter that removed the most candidates.
  let worst = funnel[0];
  let worstDrop = start - funnel[0].remaining;
  for (let i = 1; i < funnel.length; i++) {
    const drop = funnel[i - 1].remaining - funnel[i].remaining;
    if (drop > worstDrop) {
      worst = funnel[i];
      worstDrop = drop;
    }
  }

  const e = pathway.energy;
  const descriptions: Record<FilterStage['stage'], string> = {
    genre:
      pathway.genreRule === 'any'
        ? 'any genre'
        : pathway.genreRule === 'different_family'
        ? `a genre family other than ${formatGenres(current.genre_families)}`
        : pathway.genreRule === 'same_family'
          ? `a shared genre family (${formatGenres(current.genre_families)})`
          : `a shared genre (${formatGenres(matchGenres(current))})`,
    energy: e
      ? `an energy change of ${signed(e.min)} to ${signed(e.max)}${pathway.genreRule === 'any' ? ' within the same genre' : ''}`
      : 'energy',
    singalong: `a familiarity of ${pathway.minFamiliarity ?? 1} or more`,
    bpm: `a BPM within ${fmt(tolerance)}`,
    key: `a ${keyStrictness} key match with ${current.key_camelot}`,
  };
  const advice: Record<FilterStage['stage'], string> = {
    genre: 'Add tracks to the catalog or try another pathway.',
    energy: 'Add tracks to the catalog or try another pathway.',
    singalong: 'Add tracks to the catalog or try another pathway.',
    bpm: 'Try a wider BPM tolerance or add tracks to the catalog.',
    key:
      keyStrictness === 'strict'
        ? 'Try relaxed key mode or add tracks to the catalog.'
        : 'Add tracks to the catalog.',
  };
  return `${lead} The tightest rule is ${descriptions[worst.stage]}. ${advice[worst.stage]}`;
}
