// Reading a rekordbox collection export (File > Export Collection in xml format).
//
// The export lists every track in <COLLECTION> as a <TRACK .../> element whose
// attributes hold the analysed data: Name, Artist, Mix, AverageBpm, Tonality
// (the key), TotalTime (seconds), Genre and Rating (stars, stored as 0 to 255).
// Playlists further down the file only point back at those tracks, so they
// are ignored here.
//
// Pure module: takes the file's text, returns rows. No file access.

import { formatGenres, splitGenres } from '../engine/genres.ts';
import { roundBpm } from './validate.ts';

export interface RekordboxTrack {
  trackId: string;
  title: string;
  artist: string;
  mix: string;
  averageBpm: string;
  tonality: string;
  totalTime: string;
  genre: string;
  rating: string;
}

/** The catalog fields rekordbox supplies. Everything else is the owner's. */
export const REKORDBOX_FIELDS = [
  'title',
  'artist',
  'version',
  'bpm',
  'key_camelot',
  'duration_sec',
  'genre',
  'energy',
] as const;
export type RekordboxField = (typeof REKORDBOX_FIELDS)[number];

export interface ImportedTrack {
  id: string;
  trackId: string;
  fields: Record<RekordboxField, string>;
}

export interface SkippedTrack {
  trackId: string;
  label: string;
  reason: string;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeXml(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (whole, code: string) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[code] ?? whole;
  });
}

function attributes(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([A-Za-z_][\w.-]*)="([^"]*)"/g)) out[m[1]] = decodeXml(m[2]);
  return out;
}

export function parseRekordboxXml(xml: string): RekordboxTrack[] {
  const start = xml.indexOf('<COLLECTION');
  const end = xml.indexOf('</COLLECTION>');
  if (start === -1 || end === -1) {
    throw new Error('Not a rekordbox collection export: no <COLLECTION> section found.');
  }
  const section = xml.slice(start, end);
  const tracks: RekordboxTrack[] = [];
  // Attribute values may legally contain ">" (a title like "Up > Down"), so the
  // tag is matched attribute by attribute instead of "up to the first >".
  for (const m of section.matchAll(/<TRACK\b((?:\s+[A-Za-z_][\w.-]*\s*=\s*"[^"]*")*)\s*\/?>/g)) {
    const a = attributes(m[1]);
    tracks.push({
      trackId: a.TrackID ?? '',
      title: (a.Name ?? '').trim(),
      artist: (a.Artist ?? '').trim(),
      mix: (a.Mix ?? '').trim(),
      averageBpm: a.AverageBpm ?? '',
      tonality: (a.Tonality ?? '').trim(),
      totalTime: a.TotalTime ?? '',
      genre: (a.Genre ?? '').trim(),
      rating: a.Rating ?? '',
    });
  }
  return tracks;
}

// Classic key names to Camelot. rekordbox shows keys either this way ("Am",
// "F#m", "Db") or already in Camelot-style alphanumeric ("8A"), depending on
// the key display setting. Sharps and flats of the same note are both listed.
const MAJOR: Record<string, string> = {
  C: '8B', 'C#': '3B', Db: '3B', D: '10B', 'D#': '5B', Eb: '5B', E: '12B', F: '7B',
  'F#': '2B', Gb: '2B', G: '9B', 'G#': '4B', Ab: '4B', A: '11B', 'A#': '6B', Bb: '6B', B: '1B',
};
const MINOR: Record<string, string> = {
  C: '5A', 'C#': '12A', Db: '12A', D: '7A', 'D#': '2A', Eb: '2A', E: '9A', F: '4A',
  'F#': '11A', Gb: '11A', G: '6A', 'G#': '1A', Ab: '1A', A: '8A', 'A#': '3A', Bb: '3A', B: '10A',
};

/** Converts a rekordbox key ("Am", "F#m", "Db", "8A") to Camelot, or null if it is not recognised. */
export function toCamelot(tonality: string): string | null {
  const t = tonality.trim().replace('♯', '#').replace('♭', 'b');
  const camelot = /^(1[0-2]|[1-9])([AB])$/i.exec(t);
  if (camelot) return `${camelot[1]}${camelot[2].toUpperCase()}`;
  const classic = /^([A-Ga-g])([#b]?)\s*(m|min|minor|maj|major)?$/.exec(t);
  if (!classic) return null;
  const note = classic[1].toUpperCase() + classic[2];
  const minor = classic[3] !== undefined && classic[3].startsWith('m') && !classic[3].startsWith('maj');
  return (minor ? MINOR : MAJOR)[note] ?? null;
}

/** rekordbox stores stars as 0, 51, 102, 153, 204, 255. Returns 0 to 5. */
export function ratingToStars(rating: string): number {
  const n = Number(rating);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(5, Math.max(0, Math.round(n / 51)));
}

/** "Test Artist - Track (Extended Mix)" -> "test-artist-track-extended-mix". Accents are dropped. */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Removes website names that some files carry in their tags, such as
 * "www.example.com", "Title - www.example.com" or "Artist [Example.com]".
 * Only addresses starting with www. or a site name in brackets are removed,
 * so artist names with a dot in them are left alone.
 */
export function stripSiteLabels(text: string): string {
  const cleaned = text
    .replace(/\s*[[(]\s*(?:www\.)?[\w-]+\.(?:com|net|org|info|mobi|pk|in)\s*[\])]/gi, '')
    .replace(/(?:\s+[-|:]\s*)?\bwww\.[\w-]+(?:\.[\w-]+)+/gi, '');
  return cleaned === text ? text : cleaned.trim();
}

/** Shown when a track's only "artist" was a website name. We do not guess the real one. */
export const UNKNOWN_ARTIST = 'Unknown Artist';

// BPM is stored as a whole number, rounded to the nearest (see roundBpm).
function formatBpm(n: number): string {
  return String(roundBpm(n));
}

/**
 * Turns parsed rekordbox tracks into catalog fields. Tracks rekordbox has not
 * analysed (no BPM or key) are skipped with a reason, since the app cannot
 * use them and the catalog must not guess.
 *
 * `knownIds` (rekordbox TrackID -> catalog id, from the import state) keeps a
 * track's id the same between imports. Without it, deleting the first of two
 * copies of a song would hand its plain id to the other copy, and the owner's
 * edits would land on the wrong row.
 */
export function convertTracks(
  tracks: RekordboxTrack[],
  knownIds: ReadonlyMap<string, string> = new Map(),
): { imported: ImportedTrack[]; skipped: SkippedTrack[] } {
  const imported: ImportedTrack[] = [];
  const skipped: SkippedTrack[] = [];
  const usedIds = new Set<string>();
  // Reserve the ids of tracks seen before, so a new copy cannot take one.
  const present = new Set(tracks.map((t) => t.trackId));
  for (const [trackId, id] of knownIds) if (present.has(trackId)) usedIds.add(id);

  const sorted = [...tracks].sort((a, b) => Number(a.trackId) - Number(b.trackId));
  for (const t of sorted) {
    const label = `${t.artist || '(no artist)'} - ${t.title || '(no title)'}${t.mix ? ` (${t.mix})` : ''}`;
    const skip = (reason: string) => skipped.push({ trackId: t.trackId, label, reason });

    const title = stripSiteLabels(t.title);
    const artist = t.artist && (stripSiteLabels(t.artist) || UNKNOWN_ARTIST);
    const mix = stripSiteLabels(t.mix);

    if (!title) { skip('no title'); continue; }
    if (!artist) { skip('no artist'); continue; }
    const bpm = Number(t.averageBpm);
    if (!Number.isFinite(bpm) || bpm <= 0) { skip('not analysed: no BPM'); continue; }
    const key = toCamelot(t.tonality);
    if (!key) { skip(t.tonality ? `key "${t.tonality}" not recognised` : 'not analysed: no key'); continue; }

    const duration = Number(t.totalTime);
    const stars = ratingToStars(t.rating);

    // The id is built from artist, title and mix, so each version gets its own row.
    // A track imported before keeps the id it was given then.
    let id = knownIds.get(t.trackId);
    if (id === undefined) {
      id = slugify(`${artist} ${title} ${mix}`) || `rekordbox-${t.trackId}`;
      if (usedIds.has(id)) id = `${id}-rb${t.trackId}`; // the same track twice in the library
      usedIds.add(id);
    }

    imported.push({
      id,
      trackId: t.trackId,
      fields: {
        title,
        artist,
        version: mix,
        bpm: formatBpm(bpm),
        key_camelot: key,
        duration_sec: Number.isInteger(duration) && duration > 0 ? String(duration) : '',
        // "EDM/Tech House" is two genres, written to the CSV as "EDM, Tech House".
        genre: formatGenres(splitGenres(t.genre)),
        // 0 stars means "not rated yet": left empty so the row is held back.
        energy: stars > 0 ? String(stars) : '',
      },
    });
  }
  return { imported, skipped };
}
