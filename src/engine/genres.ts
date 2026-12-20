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
 * Puts specific genres first and umbrella genres (broad labels such as "EDM")
 * last, so ["EDM", "Tech House"] shows as "Tech House, EDM". The order is
 * otherwise kept as written.
 */
export function orderGenres(labels: string[], umbrellaGenres: string[]): string[] {
  const umbrella = new Set(umbrellaGenres.map((u) => u.trim().toLowerCase()));
  const specific = labels.filter((l) => !umbrella.has(l.toLowerCase()));
  const broad = labels.filter((l) => umbrella.has(l.toLowerCase()));
  return [...specific, ...broad];
}

/** Labels found in both lists, ignoring capitals, in the order of `b`. */
export function sharedLabels(a: string[], b: string[]): string[] {
  const inA = new Set(a.map((x) => x.toLowerCase()));
  return b.filter((x) => inA.has(x.toLowerCase()));
}
