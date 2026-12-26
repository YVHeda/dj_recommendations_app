// Runs the engine over the owner's real catalog (data/catalog.csv, imported
// from rekordbox) and checks the rules hold for every track and pathway.
// These tests assert behaviour, not specific BPM or key values, because the
// metadata is not yet verified by the owner.
import { describe, expect, it } from 'vitest';
import { parseGenreConfig, validateCatalog } from '../src/catalog/index.ts';
import { DEFAULT_PATHWAYS, matchGenres, recommend, sharedLabels, type PathwayId, type Track } from '../src/engine';
import catalogCsv from '../data/catalog.csv?raw';
import genreConfigJson from '../config/genre-families.json';

const config = parseGenreConfig(genreConfigJson);
const result = validateCatalog(catalogCsv, {
  genreFamilies: config.families,
  umbrellaGenres: config.umbrellaGenres,
  excludedGenres: config.excludedGenres,
});
const tracks = result.tracks;
const PATHWAYS = Object.keys(DEFAULT_PATHWAYS) as PathwayId[];

describe('Real catalog', () => {
  it('validates with no errors and publishes most rows', () => {
    expect(result.errors).toEqual([]);
    expect(tracks.length).toBeGreaterThan(1000);
  });

  it('never treats an umbrella genre as a specific one', () => {
    const umbrella = new Set(config.umbrellaGenres.map((u) => u.toLowerCase()));
    for (const t of tracks) for (const g of t.genres) expect(umbrella.has(g.toLowerCase()), `${t.id}: ${g}`).toBe(false);
  });

  it('holds every pathway rule for every track', { timeout: 60_000 }, () => {
    // Pick a spread of history so the history rule is exercised too.
    const history: Track[] = tracks.filter((_, i) => i % 97 === 0);
    const historyIds = new Set(history.map((t) => t.id));
    for (const p of PATHWAYS) {
      const rule = DEFAULT_PATHWAYS[p];
      for (const current of tracks) {
        const r = recommend(current, tracks, p, { history: history.filter((h) => h.id !== current.id) });
        for (const rec of r.recommendations) {
          const c = rec.track;
          expect(c.id).not.toBe(current.id);
          if (current.id !== c.id && !historyIds.has(current.id)) expect(historyIds.has(c.id)).toBe(false);
          expect(rec.reasons.length).toBeGreaterThanOrEqual(3);
          // Stars are rated within each genre, so energy is only checked when a genre is shared.
          const comparable = sharedLabels(matchGenres(current), matchGenres(c)).length > 0;
          if (rule.energy && comparable) {
            const d = c.energy - current.energy;
            expect(d).toBeGreaterThanOrEqual(rule.energy.min - 1e-9);
            expect(d).toBeLessThanOrEqual(rule.energy.max + 1e-9);
          } else {
            expect(rec.deltas.energy).toBeNull();
          }
          expect(rec.deltas.bpmEffective).toBeLessThanOrEqual(rule.bpmTolerance);
          if (rule.genreRule === 'same_genre') expect(sharedLabels(matchGenres(current), matchGenres(c)).length).toBeGreaterThan(0);
          if (rule.genreRule === 'different_family') expect(sharedLabels(current.genre_families, c.genre_families)).toEqual([]);
          if (rule.minFamiliarity !== undefined) expect(c.familiarity ?? 0).toBeGreaterThanOrEqual(rule.minFamiliarity);
        }
        if (r.recommendations.length < 10) expect(r.hint).toBeTruthy();
      }
    }
  });

  it('results are sorted best first (ties within rounding allowed)', () => {
    for (const current of tracks.slice(0, 200)) {
      const scores = recommend(current, tracks, 'genre_switch').recommendations.map((x) => x.score);
      // Scores within rounding error are ties, broken by BPM gap, so allow 1e-9.
      for (let i = 1; i < scores.length; i++) expect(scores[i]).toBeLessThanOrEqual(scores[i - 1] + 1e-9);
    }
  });
});
