// Tracks can carry more than one genre, written in one cell such as
// "EDM/Tech House", "EDM, Tech House" or "EDM; Tech House". These helpers
// split, compare and display those lists the same way everywhere.

/** "EDM/Tech House" -> ["EDM", "Tech House"]. Blank parts and repeats (any capitals) are dropped. */
export function splitGenres(cell: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of cell.split(/[/,;]/)) {
    const label = part.trim().replace(/\s+/g, ' ');
    const key = label.toLowerCase();
    if (label === '' || seen.has(key)) continue;
    seen.add(key);
    out.push(label);
  }
  return out;
}

/** ["EDM", "Tech House"] -> "EDM, Tech House". This is how the app shows genres. */
export function formatGenres(labels: string[]): string {
  return labels.join(', ');
}

/**
 * Splits labels into specific genres and umbrella genres (broad labels such
 * as "EDM" or "Throwback"), keeping the written order within each group.
 */
export function separateUmbrellas(labels: string[], umbrellaGenres: string[]): { specific: string[]; umbrella: string[] } {
  const set = new Set(umbrellaGenres.map((u) => u.trim().toLowerCase()));
  return {
    specific: labels.filter((l) => !set.has(l.toLowerCase())),
    umbrella: labels.filter((l) => set.has(l.toLowerCase())),
  };
}

interface HasGenres {
  genres: string[];
  umbrella_genres: string[];
}

/**
 * The genres used for matching: the specific ones, so two "EDM" tracks are
 * not the same genre just for being EDM. A track with only umbrella genres
 * falls back to those.
 */
export function matchGenres(t: HasGenres): string[] {
  return t.genres.length > 0 ? t.genres : t.umbrella_genres;
}

/** How the app shows a track's genres: specific first, then umbrellas. "Tech House, EDM, Throwback". */
export function displayGenres(t: HasGenres): string {
  return formatGenres([...t.genres, ...t.umbrella_genres]);
}

/** Labels found in both lists, ignoring capitals, in the order of `b`. */
export function sharedLabels(a: string[], b: string[]): string[] {
  const inA = new Set(a.map((x) => x.toLowerCase()));
  return b.filter((x) => inA.has(x.toLowerCase()));
}
