import { describe, expect, it } from 'vitest';
import {
  convertTracks,
  mergeImport,
  parseRekordboxXml,
  ratingToStars,
  readCatalogRows,
  slugify,
  stripSiteLabels,
  toCamelot,
  validateCatalog,
  genreFamilyLookup,
  COLUMNS,
  parseGenreConfig,
  knownTrackIds,
  type ImportedTrack,
} from '../src/catalog/index.ts';
import { displayGenres, recommend, separateUmbrellas } from '../src/engine';
import shippedConfig from '../config/genre-families.json';
import xml from './fixtures/rekordbox-synthetic.xml?raw';

describe('Website labels in tags', () => {
  it('removes website names and leaves everything else alone', () => {
    expect(stripSiteLabels('www.example.com')).toBe('');
    expect(stripSiteLabels('Test Track - www.Example.com')).toBe('Test Track');
    expect(stripSiteLabels('Test Artist [Example.com]')).toBe('Test Artist');
    for (const keep of ['test.i.am', 'Test Track (Vol. 2)', 'Test Mix [Extended]', 'Test - Artist']) expect(stripSiteLabels(keep)).toBe(keep);
  });

  it('imports a labelled track without the label, and never guesses an artist', () => {
    const track = { ...parseRekordboxXml(xml)[0], title: 'Test Track Z', artist: 'www.example.com', mix: 'www.example.com' };
    const [t] = convertTracks([track]).imported;
    expect(t.id).toBe('unknown-artist-test-track-z');
    expect(t.fields).toMatchObject({ title: 'Test Track Z', artist: 'Unknown Artist', version: '' });
  });
});

describe('rekordbox XML', () => {
  const parsed = parseRekordboxXml(xml);

  it('reads collection tracks only, not playlist entries', () => {
    expect(parsed).toHaveLength(7);
    expect(parsed.map((t) => t.trackId)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
  });

  it('decodes XML entities and keeps accents', () => {
    expect(parsed[2].title).toBe('Test Track B & Friends');
    expect(parsed[2].artist).toBe('Tést Ärtist');
  });

  it('rejects a file with no collection', () => {
    expect(() => parseRekordboxXml('<DJ_PLAYLISTS></DJ_PLAYLISTS>')).toThrow(/COLLECTION/);
  });
});

describe('Conversions', () => {
  it.each([
    ['Am', '8A'], ['C', '8B'], ['F#m', '11A'], ['Gbm', '11A'], ['Db', '3B'], ['C#', '3B'],
    ['Ebm', '2A'], ['B', '1B'], ['Bbm', '3A'], ['8A', '8A'], ['12b', '12B'], ['A minor', '8A'],
    ['Amaj', '11B'], ['F♯m', '11A'],
  ])('key %s is Camelot %s', (k, c) => {
    expect(toCamelot(k)).toBe(c);
  });

  it('returns null for unknown keys', () => {
    expect(toCamelot('Hm')).toBeNull();
    expect(toCamelot('')).toBeNull();
    expect(toCamelot('13A')).toBeNull();
  });

  it('converts rekordbox ratings to stars', () => {
    expect([0, 51, 102, 153, 204, 255].map((r) => ratingToStars(String(r)))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(ratingToStars('')).toBe(0);
  });

  it('builds ids from artist, title and mix', () => {
    expect(slugify('Tést Ärtist Test Track B & Friends')).toBe('test-artist-test-track-b-friends');
  });
});

describe('convertTracks', () => {
  const { imported, skipped } = convertTracks(parseRekordboxXml(xml));
  const byId = Object.fromEntries(imported.map((t) => [t.id, t]));

  it('gives each version its own row', () => {
    expect(byId['test-artist-test-track-a-extended-mix'].fields.duration_sec).toBe('360');
    expect(byId['test-artist-test-track-a-radio-edit'].fields.duration_sec).toBe('200');
  });

  it('gives a duplicate track in the library a distinct id', () => {
    expect(byId['test-artist-test-track-a-extended-mix-rb7']).toBeDefined();
  });

  it('maps fields: key to Camelot, stars to energy, BPM rounded to the nearest whole number', () => {
    expect(byId['test-artist-test-track-a-extended-mix'].fields).toEqual({
      title: 'Test Track A',
      artist: 'Test Artist',
      version: 'Extended Mix',
      bpm: '124',
      key_camelot: '8A',
      duration_sec: '360',
      genre: 'Test House',
      energy: '4',
    });
    expect(byId['test-artist-test-track-b-friends'].fields).toMatchObject({ bpm: '101', energy: '' });
  });

  it('skips tracks rekordbox has not analysed or whose key it cannot read', () => {
    expect(skipped.map((s) => [s.trackId, s.reason])).toEqual([
      ['4', 'not analysed: no BPM'],
      ['5', 'key "Hm" not recognised'],
    ]);
  });
});

const track = (id: string, fields: Partial<ImportedTrack['fields']> = {}): ImportedTrack => ({
  id,
  trackId: '1',
  fields: {
    title: 'Test Track',
    artist: 'Test Artist',
    version: '',
    bpm: '124',
    key_camelot: '8A',
    duration_sec: '300',
    genre: 'Test House',
    energy: '3',
    ...fields,
  },
});

describe('mergeImport', () => {
  it('adds new tracks with owner fields blank and verified false', () => {
    const { csv, report } = mergeImport('', [track('t1')], {});
    const rows = readCatalogRows(csv);
    expect(report.added).toEqual(['t1']);
    expect(rows[0]).toMatchObject({ id: 't1', bpm: '124', verified: 'false', source: 'rekordbox', familiarity: '', vocal: '' });
  });

  it('updates fields that still hold the last imported value (stars changed in rekordbox)', () => {
    const first = mergeImport('', [track('t1')], {});
    const second = mergeImport(first.csv, [track('t1', { energy: '5' })], first.state);
    expect(readCatalogRows(second.csv)[0].energy).toBe('5');
    expect(second.report.updated).toEqual(['t1']);
    expect(second.state.t1.energy).toBe('5');
  });

  it('keeps values the owner edited in the CSV', () => {
    const first = mergeImport('', [track('t1')], {});
    const edited = first.csv.replace(',Test House,', ',Owner Genre,');
    const second = mergeImport(edited, [track('t1', { genre: 'Test Techno' })], first.state);
    expect(readCatalogRows(second.csv)[0].genre).toBe('Owner Genre');
    expect(second.report.keptEdits).toEqual([
      { id: 't1', field: 'genre', csvValue: 'Owner Genre', rekordboxValue: 'Test Techno', why: 'owner edit' },
    ]);
  });

  it('never changes BPM or key on verified rows', () => {
    const first = mergeImport('', [track('t1')], {});
    const verified = first.csv.replace(',false,rekordbox', ',true,rekordbox');
    const second = mergeImport(verified, [track('t1', { bpm: '126', key_camelot: '9A', energy: '4' })], first.state);
    const row = readCatalogRows(second.csv)[0];
    expect(row).toMatchObject({ bpm: '124', key_camelot: '8A', energy: '4', verified: 'true' });
    expect(second.report.keptEdits.map((k) => [k.field, k.why])).toEqual([
      ['bpm', 'verified'],
      ['key_camelot', 'verified'],
    ]);
  });

  it('never touches owner-only columns or non-rekordbox rows', () => {
    const first = mergeImport('', [track('t1')], {});
    const rows = readCatalogRows(first.csv);
    rows[0].familiarity = '5';
    rows[0].notes = 'peak time, "big" one';
    const owner = Object.fromEntries(COLUMNS.map((c) => [c, '']));
    Object.assign(owner, { id: 'owner-row', title: 'Test Manual', source: 'owner', bpm: '99' });
    const header = COLUMNS.join(',');
    const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const csv = [header, ...[rows[0], owner].map((r) => COLUMNS.map((c) => esc(r[c])).join(','))].join('\n');
    const second = mergeImport(csv, [track('t1', { energy: '4' })], first.state);
    const out = readCatalogRows(second.csv);
    expect(out[0]).toMatchObject({ familiarity: '5', notes: 'peak time, "big" one', energy: '4' });
    expect(out[1]).toMatchObject({ id: 'owner-row', bpm: '99', source: 'owner' });
  });

  it('treats a pre-existing row with no import history as owner data', () => {
    const header = COLUMNS.join(',');
    const row = COLUMNS.map((c) => ({ id: 't1', bpm: '125', source: 'owner' } as Record<string, string>)[c] ?? '').join(',');
    const { csv } = mergeImport(`${header}\n${row}`, [track('t1')], {});
    expect(readCatalogRows(csv)[0]).toMatchObject({ bpm: '125', title: 'Test Track' });
  });

  it('reports rekordbox rows missing from a later export without deleting them', () => {
    const first = mergeImport('', [track('t1'), track('t2')], {});
    const second = mergeImport(first.csv, [track('t1')], first.state);
    expect(second.report.missingFromExport).toEqual(['t2']);
    expect(readCatalogRows(second.csv)).toHaveLength(2);
  });

  it('refuses to drop unknown columns', () => {
    expect(() => mergeImport(`${COLUMNS.join(',')},extra\n`, [], {})).toThrow(/extra/);
  });
});

describe('Multiple genres in rekordbox', () => {
  const multi = `<DJ_PLAYLISTS><COLLECTION>
    <TRACK TrackID="1" Name="Test Track M" Artist="Test Artist" Genre="Test EDM/Test Tech House" AverageBpm="126" Tonality="Am" TotalTime="300" Rating="153"/>
    <TRACK TrackID="2" Name="Test Track N" Artist="Test Artist" Genre="Test EDM / test edm ;Test Pop," AverageBpm="126" Tonality="Am" TotalTime="300" Rating="153"/>
  </COLLECTION></DJ_PLAYLISTS>`;
  const { imported } = convertTracks(parseRekordboxXml(multi));
  const { csv } = mergeImport('', imported, {});

  it('splits a slash-separated genre into a comma list for the CSV', () => {
    expect(imported[0].fields.genre).toBe('Test EDM, Test Tech House');
    expect(imported[1].fields.genre).toBe('Test EDM, Test Pop');
    expect(csv).toContain('"Test EDM, Test Tech House"');
  });

  const families = { 'Test Family EDM': ['Test EDM'], 'Test Family House': ['Test Tech House'] };

  it('gives the track every genre and every family', () => {
    const r = validateCatalog(csv, { genreFamilies: families });
    expect(r.tracks[0]).toMatchObject({
      genres: ['Test EDM', 'Test Tech House'],
      genre_families: ['Test Family EDM', 'Test Family House'],
    });
  });

  it('holds a row back if any one of its genres has no family', () => {
    const r = validateCatalog(csv, { genreFamilies: families });
    expect(r.tracks).toHaveLength(1);
    expect(r.heldBack[0].unmappedGenres).toEqual(['Test Pop']);
  });

  it('accepts hand-typed lists with slash, comma or semicolon', () => {
    const typed = csv.replace('"Test EDM, Test Tech House"', 'Test EDM;Test Tech House');
    const r = validateCatalog(typed, { genreFamilies: families });
    expect(r.tracks[0].genres).toEqual(['Test EDM', 'Test Tech House']);
  });
});

describe('Import then validate', () => {
  const { imported } = convertTracks(parseRekordboxXml(xml));
  const { csv } = mergeImport('', imported, {});

  it('holds back unrated and genre-less rows, and rows with unmapped genres', () => {
    const r = validateCatalog(csv);
    expect(r.errors).toEqual([]);
    expect(r.tracks).toHaveLength(0);
    expect(r.heldBack.length).toBe(imported.length);
  });

  it('fills genre family from the mapping, and a CSV value overrides it', () => {
    const r = validateCatalog(csv, { genreFamilies: { 'Test Family House': ['test house'] } });
    expect(r.errors).toEqual([]);
    expect(r.tracks.map((t) => t.genre_families)).toEqual([['Test Family House'], ['Test Family House'], ['Test Family House']]);
    const unmapped = r.heldBack.flatMap((h) => h.unmappedGenres ?? []);
    expect(unmapped).toEqual(['Test Pop']);

    const overridden = csv.replace(/Test House,,4/, 'Test House,Owner Family,4');
    const r2 = validateCatalog(overridden, { genreFamilies: { 'Test Family House': ['Test House'] } });
    expect(r2.tracks[0].genre_families).toEqual(['Owner Family']);
  });

  it('rejects a mapping that lists one genre under two families', () => {
    expect(genreFamilyLookup({ X: ['Test House'], Y: ['test house'] }).problems).toHaveLength(1);
    expect(validateCatalog(csv, { genreFamilies: { X: ['A'], Y: ['A'] } }).errors[0].message).toContain('both');
  });
});

describe('Umbrella genres', () => {
  const multi = `<DJ_PLAYLISTS><COLLECTION>
    <TRACK TrackID="1" Name="Test Track U" Artist="Test Artist" Genre="EDM/Tech House" AverageBpm="126" Tonality="Am" TotalTime="300" Rating="153"/>
  </COLLECTION></DJ_PLAYLISTS>`;
  const { csv } = mergeImport('', convertTracks(parseRekordboxXml(multi)).imported, {});
  const families = { 'Test Family EDM': ['EDM'], 'Test Family House': ['Tech House'] };

  it('shows the specific genre first and the umbrella genre last', () => {
    const r = validateCatalog(csv, { genreFamilies: families, umbrellaGenres: ['edm'] });
    expect(r.tracks[0]).toMatchObject({ genres: ['Tech House'], umbrella_genres: ['EDM'] });
    expect(displayGenres(r.tracks[0])).toBe('Tech House, EDM');
  });

  it('umbrella genres need no family', () => {
    const r = validateCatalog(csv, { genreFamilies: { 'Test Family House': ['Tech House'] }, umbrellaGenres: ['EDM'] });
    expect(r.tracks[0].genre_families).toEqual(['Test Family House']);
  });

  it('treats everything as specific when no umbrella genres are set', () => {
    expect(validateCatalog(csv, { genreFamilies: families }).tracks[0].genres).toEqual(['EDM', 'Tech House']);
  });

  it('separateUmbrellas keeps the written order in each group', () => {
    expect(separateUmbrellas(['Throwback', 'Pop', 'EDM', 'Trap'], ['EDM', 'Throwback'])).toEqual({
      specific: ['Pop', 'Trap'],
      umbrella: ['Throwback', 'EDM'],
    });
  });

  it('holds back excluded genres without listing them as unmapped', () => {
    const sample = csv.replace('"EDM, Tech House"', 'Sample');
    const r = validateCatalog(sample, { genreFamilies: families, excludedGenres: ['Sample'] });
    expect(r.tracks).toHaveLength(0);
    expect(r.heldBack[0].message).toContain('excluded genre (Sample)');
    expect(r.heldBack[0].unmappedGenres).toBeUndefined();
  });
});

describe('Umbrella genres in matching', () => {
  const t = (id: string, genres: string[], umbrella: string[], families: string[]) => ({
    id, title: `Test ${id}`, artist: 'Test Artist', version: '', bpm: 124, bpm_half_double_ok: false,
    key_camelot: '8A', duration_sec: null, genres, umbrella_genres: umbrella, genre_families: families,
    energy: 3, vocal: null, familiarity: 4, verified: true, source: 'synthetic',
  });
  const techHouse = t('tech', ['Test Tech House'], ['EDM'], ['Test House']);
  const dubstep = t('dub', ['Test Dubstep'], ['EDM'], ['Test Bass']);
  const techHouse2 = t('tech2', ['Test Tech House'], ['EDM', 'Throwback'], ['Test House']);
  const onlyEdm = t('edm', [], ['EDM'], ['Test EDM']);

  it('two EDM tracks with different specific genres are not the same genre', () => {
    const r = recommend(techHouse, [techHouse, dubstep, techHouse2], 'maintain_pace');
    expect(r.recommendations.map((x) => x.track.id)).toEqual(['tech2']);
    expect(r.recommendations[0].reasons).toContain('Genre: same (Test Tech House, EDM, Throwback)');
  });

  it('a track with only umbrella genres matches on those', () => {
    const edm2 = t('edm2', [], ['EDM'], ['Test EDM']);
    expect(recommend(onlyEdm, [onlyEdm, edm2, techHouse], 'maintain_pace').recommendations.map((x) => x.track.id)).toEqual(['edm2']);
  });
});

describe('Genre config file', () => {
  it('reads families and umbrella genres', () => {
    expect(parseGenreConfig({ families: { House: ['Tech House'] }, umbrellaGenres: ['EDM'] })).toEqual({
      families: { House: ['Tech House'] },
      umbrellaGenres: ['EDM'],
      excludedGenres: [],
    });
  });

  it('rejects the wrong shape with a readable message', () => {
    expect(() => parseGenreConfig({ House: ['Tech House'] })).toThrow(/unknown key/);
    expect(() => parseGenreConfig({ umbrellaGenres: 'EDM' })).toThrow(/umbrellaGenres/);
  });

  it('the shipped config file parses', () => {
    const c = parseGenreConfig(shippedConfig);
    expect(c.umbrellaGenres).toEqual(['EDM', 'Throwback']);
    expect(c.excludedGenres).toEqual(['Sample']);
  });
});

describe('review fixes: rekordbox ids and tag parsing', () => {
  const trackXml = (id: string, name: string) =>
    `<TRACK TrackID="${id}" Name="${name}" Artist="Test Artist" Mix="" Genre="Test House" AverageBpm="124.00" Tonality="8A" TotalTime="300" Rating="102"/>`;
  const doc = (...tracks: string[]) => `<DJ_PLAYLISTS><COLLECTION>${tracks.join('')}</COLLECTION></DJ_PLAYLISTS>`;

  it('keeps a duplicate copy on its id when the first copy is deleted', () => {
    const both = convertTracks(parseRekordboxXml(doc(trackXml('10', 'Test Song'), trackXml('20', 'Test Song'))));
    expect(both.imported.map((t) => t.id)).toEqual(['test-artist-test-song', 'test-artist-test-song-rb20']);
    const first = mergeImport('', both.imported, {});
    const known = knownTrackIds(first.state);
    expect(known.get('20')).toBe('test-artist-test-song-rb20');

    const later = convertTracks(parseRekordboxXml(doc(trackXml('20', 'Test Song'))), known);
    expect(later.imported.map((t) => t.id)).toEqual(['test-artist-test-song-rb20']);
  });

  it('does not let a new copy take an id already given to another track', () => {
    const known = new Map([['20', 'test-artist-test-song']]);
    const r = convertTracks(parseRekordboxXml(doc(trackXml('5', 'Test Song'), trackXml('20', 'Test Song'))), known);
    expect(Object.fromEntries(r.imported.map((t) => [t.trackId, t.id]))).toEqual({
      '5': 'test-artist-test-song-rb5',
      '20': 'test-artist-test-song',
    });
  });

  it('reads every attribute when a value contains an unescaped >', () => {
    const [t] = parseRekordboxXml(doc(trackXml('1', 'Test Up > Down')));
    expect(t.title).toBe('Test Up > Down');
    expect(t.averageBpm).toBe('124.00');
    expect(t.tonality).toBe('8A');
  });
});
