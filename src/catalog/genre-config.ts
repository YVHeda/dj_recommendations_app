// Reads config/genre-families.json:
//   {
//     "families": { "House": ["Tech House", "Deep House"] },
//     "umbrellaGenres": ["EDM", "Throwback"],
//     "excludedGenres": ["Sample"]
//   }
// "families" groups genres for the genre-switch pathway. "umbrellaGenres"
// are broad labels shown after the specific genre ("Tech House, EDM") and
// not used for matching. "excludedGenres" keep rows out of the app entirely.

import type { GenreFamilies } from './validate.ts';

export interface GenreConfig {
  families: GenreFamilies;
  umbrellaGenres: string[];
  excludedGenres: string[];
}

export function parseGenreConfig(raw: unknown): GenreConfig {
  const shape = 'expected { "families": { "Family": ["Genre", ...] }, "umbrellaGenres": ["Genre", ...] }';
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error(shape);
  const r = raw as Record<string, unknown>;
  const families = r.families ?? {};
  const umbrella = r.umbrellaGenres ?? [];
  const excluded = r.excludedGenres ?? [];
  if (typeof families !== 'object' || families === null || Array.isArray(families)) throw new Error(`"families": ${shape}`);
  if (!Array.isArray(umbrella) || umbrella.some((u) => typeof u !== 'string')) {
    throw new Error(`"umbrellaGenres" must be a list of genre names, e.g. ["EDM"]`);
  }
  if (!Array.isArray(excluded) || excluded.some((u) => typeof u !== 'string')) {
    throw new Error(`"excludedGenres" must be a list of genre names, e.g. ["Sample"]`);
  }
  const unknown = Object.keys(r).filter((k) => !['families', 'umbrellaGenres', 'excludedGenres'].includes(k));
  if (unknown.length > 0) throw new Error(`unknown key(s) ${unknown.join(', ')}: ${shape}`);
  return { families: families as GenreFamilies, umbrellaGenres: umbrella as string[], excludedGenres: excluded as string[] };
}
