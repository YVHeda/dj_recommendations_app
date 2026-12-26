import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PATHWAYS,
  DEFAULT_SCORING,
  bpmScore,
  compatibleKeys,
  effectiveBpmDistance,
  energyScore,
  keyRelationship,
  isKeyAllowed,
  parseCamelot,
  recommend,
  tracksInKey,
  type PathwayId,
} from '../src/engine';
import { CATALOG, CURRENT, makeTrack } from './fixtures/tracks';

const ALL_PATHWAYS: PathwayId[] = ['energy_up', 'maintain_pace', 'pull_back', 'singalong', 'genre_switch'];
const ids = (r: ReturnType<typeof recommend>) => r.recommendations.map((x) => x.track.id);

describe('Camelot', () => {
  it('parses valid codes and rejects invalid ones', () => {
    expect(parseCamelot('8A')).toEqual({ number: 8, letter: 'A' });
    expect(parseCamelot(' 12b ')).toEqual({ number: 12, letter: 'B' });
    expect(parseCamelot('13A')).toBeNull();
    expect(parseCamelot('0B')).toBeNull();
    expect(parseCamelot('8C')).toBeNull();
  });

  it('treats 12A and 1A as adjacent (wheel wraps)', () => {
    expect(keyRelationship('12A', '1A')).toBe('adjacent');
    expect(keyRelationship('1A', '12A')).toBe('adjacent');
  });

  it('treats 8A and 8B as relative', () => {
    expect(keyRelationship('8A', '8B')).toBe('relative');
  });

  it('rejects 8A to 3A in strict mode', () => {
    const rel = keyRelationship('8A', '3A');
    expect(rel).toBe('other');
    expect(isKeyAllowed(rel, 'strict')).toBe(false);
    expect(isKeyAllowed(rel, 'relaxed')).toBe(false);
  });

  it('names energy-boost and diagonal moves, allowed only in relaxed mode', () => {
    expect(keyRelationship('8A', '10A')).toBe('energy_boost');
    expect(keyRelationship('11A', '1A')).toBe('energy_boost');
    expect(keyRelationship('8A', '9B')).toBe('diagonal');
    expect(keyRelationship('1A', '12B')).toBe('diagonal');
    expect(isKeyAllowed('energy_boost', 'strict')).toBe(false);
    expect(isKeyAllowed('energy_boost', 'relaxed')).toBe(true);
    expect(isKeyAllowed('diagonal', 'relaxed')).toBe(true);
  });

  it('energy boost is upward only: 8A to 6A is not a boost', () => {
    expect(keyRelationship('8A', '6A')).toBe('other');
  });
});

describe('BPM', () => {
  it('128 vs 64 has distance 0 when half/double is allowed', () => {
    expect(effectiveBpmDistance(128, 64, true)).toEqual({ distance: 0, mode: 'double' });
  });

  it('128 vs 64 has distance 64 when half/double is not allowed', () => {
    expect(effectiveBpmDistance(128, 64, false)).toEqual({ distance: 64, mode: 'normal' });
  });

  it('detects half time', () => {
    expect(effectiveBpmDistance(87, 174, true)).toEqual({ distance: 0, mode: 'half' });
  });

  it('prefers normal tempo on a tie', () => {
    expect(effectiveBpmDistance(120, 122, true).mode).toBe('normal');
  });

  it('scores 1 at a perfect match and 0 at the tolerance', () => {
    expect(bpmScore(0, 4)).toBe(1);
    expect(bpmScore(2, 4)).toBe(0.5);
    expect(bpmScore(4, 4)).toBe(0);
    expect(bpmScore(9, 4)).toBe(0);
  });
});

describe('Energy', () => {
  const rule = { min: 1, max: 2, target: 1 };
  it('scores the target 1 and the far edge at the edge score', () => {
    expect(energyScore(1, rule, 0.5)).toBe(1);
    expect(energyScore(2, rule, 0.5)).toBe(0.5);
    expect(energyScore(1.5, rule, 0.5)).toBeCloseTo(0.75);
  });
  it('scores out-of-range changes 0', () => {
    expect(energyScore(0, rule, 0.5)).toBe(0);
    expect(energyScore(3, rule, 0.5)).toBe(0);
  });
  it('tolerates decimal rounding at the edges', () => {
    expect(energyScore(7.5 - 7.0, { min: -0.5, max: 0.5, target: 0 }, 0.5)).toBe(0.5);
  });
});

describe('Pathway filters', () => {
  it.each(ALL_PATHWAYS)('%s excludes candidates outside its energy range', (p) => {
    const rule = DEFAULT_PATHWAYS[p].energy;
    const result = recommend(CURRENT, CATALOG, p, { settings: { keyStrictness: 'relaxed' } });
    expect(result.recommendations.length).toBeGreaterThan(0);
    for (const r of result.recommendations) {
      if (!rule) {
        // Genre switch: stars are rated within each genre, so energy is not compared.
        expect(r.deltas.energy).toBeNull();
        continue;
      }
      expect(r.deltas.energy).toBeGreaterThanOrEqual(rule.min);
      expect(r.deltas.energy).toBeLessThanOrEqual(rule.max);
    }
  });

  it('energy up returns the +1 track only (+2 is too big a jump on the 1 to 5 scale)', () => {
    const r = recommend(CURRENT, CATALOG, 'energy_up');
    expect(ids(r)).toEqual(['a-up-1']);
  });

  it('pull back returns the -1 track only', () => {
    const r = recommend(CURRENT, CATALOG, 'pull_back');
    expect(ids(r)).toEqual(['h-down-1']);
  });

  it('maintain pace drops incompatible keys and BPMs out of tolerance', () => {
    const r = recommend(CURRENT, CATALOG, 'maintain_pace');
    expect(ids(r)).not.toContain('e-badkey');
    expect(ids(r)).not.toContain('g-fast');
    expect(ids(r)).not.toContain('f-boost');
    expect(ids(r)).toContain('d-same');
  });

  it('relaxed key mode admits the energy-boost step', () => {
    const r = recommend(CURRENT, CATALOG, 'maintain_pace', { settings: { keyStrictness: 'relaxed' } });
    expect(ids(r)).toContain('f-boost');
    expect(ids(r)).not.toContain('e-badkey');
  });

  it('singalong returns only tracks with familiarity 4 or more, vocal or not', () => {
    const r = recommend(CURRENT, CATALOG, 'singalong', { settings: { keyStrictness: 'relaxed' } });
    for (const x of r.recommendations) expect(x.track.familiarity).toBeGreaterThanOrEqual(4);
    expect(ids(r).sort()).toEqual(['j-sing', 'l-instr']);
  });

  it('singalong leaves out tracks with no familiarity rating', () => {
    const unrated = makeTrack({ id: 'unrated', familiarity: null });
    expect(ids(recommend(CURRENT, [CURRENT, unrated], 'singalong'))).toEqual([]);
    expect(ids(recommend(CURRENT, [CURRENT, unrated], 'maintain_pace'))).toEqual(['unrated']);
  });

  it('singalong scores familiarity: 5/5 beats 4/5', () => {
    const four = makeTrack({ id: 'fam-4', familiarity: 4 });
    const five = makeTrack({ id: 'fam-5', familiarity: 5 });
    const r = recommend(CURRENT, [CURRENT, four, five], 'singalong');
    expect(ids(r)).toEqual(['fam-5', 'fam-4']);
    expect(r.recommendations[0].reasons).toContain('Singalong: familiarity 5/5');
  });

  it('genre switch never returns a track in the current genre family', () => {
    const r = recommend(CURRENT, CATALOG, 'genre_switch', { settings: { keyStrictness: 'relaxed' } });
    expect(r.recommendations.length).toBeGreaterThan(0);
    for (const x of r.recommendations) {
      expect(x.track.genre_families).not.toContain(CURRENT.genre_families[0]);
    }
    expect(ids(r)).not.toContain('o-cousin');
  });

  it('genre switch uses half/double time', () => {
    const r = recommend(CURRENT, CATALOG, 'genre_switch');
    const half = r.recommendations.find((x) => x.track.id === 'm-switch-half');
    expect(half?.deltas.tempoMode).toBe('double');
    expect(half?.deltas.bpmEffective).toBe(0);
  });

  it('same-genre pathways use half/double only when the candidate allows it', () => {
    const slow = makeTrack({ id: 'slow-ok', bpm: 60, bpm_half_double_ok: true });
    const slowNo = makeTrack({ id: 'slow-no', bpm: 60, bpm_half_double_ok: false });
    const r = recommend(CURRENT, [CURRENT, slow, slowNo], 'maintain_pace');
    expect(ids(r)).toEqual(['slow-ok']);
  });

  it('matches genre labels without caring about capitals', () => {
    const t = makeTrack({ id: 'case', genres: ['TEST GENRE ONE'] });
    expect(ids(recommend(CURRENT, [CURRENT, t], 'maintain_pace'))).toEqual(['case']);
  });
});

describe('Multiple genres', () => {
  // CURRENT is Test Genre One / Test Family X.
  const both = makeTrack({ id: 'both', genres: ['Test Genre Two', 'Test Genre One'], genre_families: ['Test Family Y', 'Test Family X'] });
  const other = makeTrack({ id: 'other', genres: ['Test Genre Two'], genre_families: ['Test Family Y'] });

  it('same-genre pathways accept a track sharing any one genre', () => {
    const r = recommend(CURRENT, [CURRENT, both, other], 'maintain_pace');
    expect(ids(r)).toEqual(['both']);
    expect(r.recommendations[0].reasons).toContain('Genre: shares Test Genre One (Test Genre Two, Test Genre One)');
  });

  it('genre switch rejects a track that shares any family', () => {
    const r = recommend(CURRENT, [CURRENT, both, other], 'genre_switch');
    expect(ids(r)).toEqual(['other']);
  });

  it('a multi-genre current track matches candidates in any of its genres', () => {
    const r = recommend(both, [both, CURRENT, other], 'maintain_pace');
    expect(ids(r).sort()).toEqual(['current', 'other']);
  });

  it('shows all genres joined with commas', () => {
    const tagged = makeTrack({ id: 'tagged', genres: ['Test Genre One', 'Test Genre Three'] });
    const r = recommend(CURRENT, [CURRENT, tagged], 'maintain_pace');
    expect(r.recommendations[0].reasons).toContain('Genre: shares Test Genre One (Test Genre One, Test Genre Three)');
    const single = recommend(CURRENT, [CURRENT, makeTrack({ id: 'single' })], 'maintain_pace');
    expect(single.recommendations[0].reasons).toContain('Genre: same (Test Genre One)');
  });
});

describe('History and current track', () => {
  it.each(ALL_PATHWAYS)('%s never returns the current track or anything in history', (p) => {
    const history = [CATALOG[1], CATALOG[4], CATALOG[10]];
    const r = recommend(CURRENT, CATALOG, p, { history, settings: { keyStrictness: 'relaxed' } });
    const out = ids(r);
    expect(out).not.toContain(CURRENT.id);
    for (const h of history) expect(out).not.toContain(h.id);
  });
});

describe('Scoring and reasons', () => {
  it.each(ALL_PATHWAYS)('%s gives every recommendation at least 3 reasons', (p) => {
    const r = recommend(CURRENT, CATALOG, p, { settings: { keyStrictness: 'relaxed' } });
    for (const x of r.recommendations) expect(x.reasons.length).toBeGreaterThanOrEqual(3);
  });

  it('writes readable reasons', () => {
    const r = recommend(CURRENT, CATALOG, 'energy_up');
    const a = r.recommendations.find((x) => x.track.id === 'a-up-1')!;
    expect(a.reasons).toContain('Key: 8A to 9A (adjacent)');
    expect(a.reasons).toContain('BPM: +2 (120 to 122, within 4)');
    expect(a.reasons).toContain('Energy: +1 (3 to 4)');
  });

  it('flags unverified tracks in the reasons', () => {
    const t = makeTrack({ id: 'unv', verified: false });
    const r = recommend(CURRENT, [CURRENT, t], 'maintain_pace');
    expect(r.recommendations[0].reasons).toContain('Note: BPM and key not yet verified');
  });

  it('combines parts with the default weights', () => {
    const r = recommend(CURRENT, CATALOG, 'maintain_pace');
    const d = r.recommendations.find((x) => x.track.id === 'd-same')!;
    // key same = 1, BPM gap 1 of 4 = 0.75, energy on target = 1, path = 1
    expect(d.score).toBeCloseTo(0.35 * 1 + 0.25 * 0.75 + 0.25 * 1 + 0.15 * 1);
  });

  it('sorts best first, breaking ties by BPM gap then verified', () => {
    const tie1 = makeTrack({ id: 'tie-unverified', bpm: 120, verified: false });
    const tie2 = makeTrack({ id: 'tie-verified', bpm: 120, verified: true });
    const near = makeTrack({ id: 'near', bpm: 121 });
    const r = recommend(CURRENT, [CURRENT, near, tie1, tie2], 'maintain_pace');
    expect(ids(r)).toEqual(['tie-verified', 'tie-unverified', 'near']);
  });

  it('honours weight and tolerance overrides from settings', () => {
    const r = recommend(CURRENT, CATALOG, 'maintain_pace', {
      settings: { bpmToleranceOverrides: { maintain_pace: 10 } },
    });
    expect(ids(r)).toContain('g-fast');
  });

  it('caps the list at maxResults', () => {
    const many = Array.from({ length: 15 }, (_, i) => makeTrack({ id: `many-${i}` }));
    const r = recommend(CURRENT, [CURRENT, ...many], 'maintain_pace');
    expect(r.recommendations).toHaveLength(10);
    expect(r.hint).toBeUndefined();
  });
});

describe('Empty and short results', () => {
  it('names the key filter when key compatibility is what blocks results', () => {
    const blocked = Array.from({ length: 3 }, (_, i) => makeTrack({ id: `k${i}`, key_camelot: '3A' }));
    const r = recommend(CURRENT, [CURRENT, ...blocked], 'maintain_pace');
    expect(r.recommendations).toHaveLength(0);
    expect(r.hint).toContain('No options found');
    expect(r.hint).toContain('strict key match');
    expect(r.hint).toContain('relaxed key mode');
  });

  it('names the BPM filter when tempo is what blocks results', () => {
    const blocked = Array.from({ length: 3 }, (_, i) => makeTrack({ id: `b${i}`, bpm: 140 }));
    const r = recommend(CURRENT, [CURRENT, ...blocked], 'maintain_pace');
    expect(r.hint).toContain('BPM within 4');
  });

  it('handles an empty catalog', () => {
    const r = recommend(CURRENT, [CURRENT], 'energy_up');
    expect(r.recommendations).toHaveLength(0);
    expect(r.hint).toContain('no other unplayed tracks');
  });
});

describe('Compatible keys', () => {
  it('lists the classic moves, then the owner moves, for 8A', () => {
    const keys = compatibleKeys('8A');
    expect(keys.map((k) => k.code)).toEqual(['8A', '9A', '7A', '8B', '10A', '9B', '7B', '11A', '1A', '3A']);
    expect(keys.filter((k) => k.group === 'owner').map((k) => k.move)).toEqual(['+3', '+5', '+7']);
  });

  it('wraps round the wheel', () => {
    expect(compatibleKeys('12B')[1].code).toBe('1B');
    expect(compatibleKeys('1A')[2].code).toBe('12A');
    expect(compatibleKeys('11A').find((k) => k.move === '+3')?.code).toBe('2A');
  });

  it('returns nothing for an invalid key', () => {
    expect(compatibleKeys('13C')).toEqual([]);
  });
});

describe('Best next', () => {
  const now = makeTrack({ id: 'bn-now' });
  const same = makeTrack({ id: 'bn-same', bpm: 121 });
  const family = makeTrack({ id: 'bn-family', bpm: 121, genres: ['Test Genre Two'] });
  const other = makeTrack({ id: 'bn-other', bpm: 121, genres: ['Test Genre Three'], genre_families: ['Test Family Y'] });
  const tooHot = makeTrack({ id: 'bn-hot', energy: 5 });
  const tooFast = makeTrack({ id: 'bn-fast', bpm: 125 });
  const played = makeTrack({ id: 'bn-played' });

  it('allows any genre but ranks closer genres higher', () => {
    const r = recommend(now, [now, other, family, same], 'best_next');
    expect(ids(r)).toEqual(['bn-same', 'bn-family', 'bn-other']);
    expect(r.recommendations.map((x) => x.parts.path)).toEqual([1, 0.5, 0]);
    expect(r.recommendations[2].reasons.join(' ')).toContain('different family');
  });

  it('requires same-genre energy within 1 and BPM within 4, and skips played tracks', () => {
    const r = recommend(now, [now, same, tooHot, tooFast, played], 'best_next', { history: [played] });
    expect(ids(r)).toEqual(['bn-same']);
  });
});

describe('Energy across genres (stars are rated within each genre)', () => {
  const now = makeTrack({ id: 'xg-now', energy: 5 });
  const genreTwo = { genres: ['Test Genre Two'], genre_families: ['Test Family Y'] };
  const low = makeTrack({ id: 'xg-low', energy: 1, ...genreTwo });
  const high = makeTrack({ id: 'xg-high', energy: 5, ...genreTwo });
  const cousinLow = makeTrack({ id: 'xg-cousin', energy: 1, genres: ['Test Genre Four'] });
  const sameGenreLow = makeTrack({ id: 'xg-same-low', energy: 1 });

  it.each(['genre_switch', 'best_next'] as PathwayId[])('%s keeps and scores other genres the same whatever their stars', (p) => {
    const r = recommend(now, [now, low, high], p);
    expect(ids(r).sort()).toEqual(['xg-high', 'xg-low']);
    const [a, b] = r.recommendations;
    expect(a.score).toBeCloseTo(b.score);
    for (const x of r.recommendations) {
      expect(x.deltas.energy).toBeNull();
      expect(x.parts.energy).toBe(DEFAULT_SCORING.energyNotComparableScore);
      expect(x.reasons).toContain('Energy: not compared (stars are rated within each genre)');
    }
  });

  it('best next still applies the energy rule within the same genre', () => {
    expect(ids(recommend(now, [now, sameGenreLow], 'best_next'))).toEqual([]);
  });

  it('does not compare different genres in one family', () => {
    const r = recommend(now, [now, cousinLow], 'best_next');
    expect(r.recommendations[0].deltas.energy).toBeNull();
  });

  it('compares tracks that share one of several genres', () => {
    const two = makeTrack({ id: 'xg-two', energy: 4, genres: [...now.genres, 'Test Genre Two'] });
    expect(recommend(now, [now, two], 'best_next').recommendations[0].deltas.energy).toBe(-1);
  });

  it('shows no energy change for other genres when browsing a key, and sorts them after comparable ones', () => {
    const list = tracksInKey(now, [now, low, sameGenreLow], now.key_camelot);
    expect(list.map((k) => [k.track.id, k.energyChange])).toEqual([['xg-same-low', -4], ['xg-low', null]]);
  });
});

describe('Tracks in a key', () => {
  const now = makeTrack({ id: 'k-now', bpm: 120 });
  const near = makeTrack({ id: 'k-near', key_camelot: '9A', bpm: 121 });
  const far = makeTrack({ id: 'k-far', key_camelot: '9A', bpm: 140 });
  const half = makeTrack({ id: 'k-half', key_camelot: '9A', bpm: 61, bpm_half_double_ok: true });
  const unmarked = makeTrack({ id: 'k-unmarked', key_camelot: '9A', bpm: 60 });
  const otherKey = makeTrack({ id: 'k-other', key_camelot: '10A', bpm: 120 });
  const played = makeTrack({ id: 'k-played', key_camelot: '9A', bpm: 120 });

  it('lists every unplayed track in the key, closest BPM first, with no cut-off', () => {
    const list = tracksInKey(now, [now, far, unmarked, half, near, otherKey, played], '9A', [played]);
    expect(list.map((k) => k.track.id)).toEqual(['k-near', 'k-half', 'k-far', 'k-unmarked']);
    expect(list[1].tempoMode).toBe('double');
    expect(list[3].bpmGap).toBe(60);
  });

  it('returns nothing for an invalid key', () => {
    expect(tracksInKey(now, [near], 'X')).toEqual([]);
  });
});
