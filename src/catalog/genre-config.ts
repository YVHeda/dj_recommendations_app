// Reads config/genre-families.json:
//   {
//     "families": { "House": ["Tech House", "Deep House"] },
//     "umbrellaGenres": ["EDM"]
//   }
// "families" groups genres for the genre-switch pathway. "umbrellaGenres"
// are broad labels shown after the specific genre ("Tech House, EDM").

import type { GenreFamilies } from './validate.ts';

export interface GenreConfig {
  families: GenreFamilies;
  umbrellaGenres: string[];
}

export function parseGenreConfig(raw: unknown): GenreConfig {
  const shape = 'expected { "families": { "Family": ["Genre", ...] }, "umbrellaGenres": ["Genre", ...] }';
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error(shape);
  const r = raw as Record<string, unknown>;
  const families = r.families ?? {};
  const umbrella = r.umbrellaGenres ?? [];
  if (typeof families !== 'object' || families === null || Array.isArray(families)) throw new Error(`"families": ${shape}`);
  if (!Array.isArray(umbrella) || umbrella.some((u) => typeof u !== 'string')) {
    throw new Error(`"umbrellaGenres" must be a list of genre names, e.g. ["EDM"]`);
  }
  const unknown = Object.keys(r).filter((k) => k !== 'families' && k !== 'umbrellaGenres');
  if (unknown.length > 0) throw new Error(`unknown key(s) ${unknown.join(', ')}: ${shape}`);
  return { families: families as GenreFamilies, umbrellaGenres: umbrella as string[] };
}
