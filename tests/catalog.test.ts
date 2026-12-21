import { describe, expect, it } from 'vitest';
import { COLUMNS, formatIssue, parseCsv, validateCatalog } from '../src/catalog/index.ts';
import { recommend, type PathwayId } from '../src/engine';
import templateCsv from '../data/catalog.template.csv?raw';
import sampleCsv from '../data/sample-catalog.csv?raw';

const HEADER = COLUMNS.join(',');
// A valid synthetic row. Tests change one field at a time.
const GOOD: Record<string, string> = {
  id: 'test-track-a',
  title: 'Test Track A',
  artist: 'Test Artist',
  version: 'Test Mix',
  bpm: '124',
  bpm_half_double_ok: 'false',
  key_camelot: '8A',
  duration_sec: '300',
  genre: 'Test Genre',
  genre_family: 'Test Family',
  energy: '4',
  vocal: 'true',
  familiarity: '3',
  verified: 'true',
  source: 'synthetic',
  notes: '',
};
const row = (overrides: Record<string, string> = {}) =>
  COLUMNS.map((c) => overrides[c] ?? GOOD[c]).join(',');
const csv = (...rows: string[]) => [HEADER, ...rows].join('\n');

describe('CSV reader', () => {
  it('handles quotes, embedded commas, doubled quotes and CRLF', () => {
    const out = parseCsv('a,b,c\r\n"x, y","say ""hi""",z\r\n');
    expect(out).toEqual([
      { row: 1, fields: ['a', 'b', 'c'] },
      { row: 2, fields: ['x, y', 'say "hi"', 'z'] },
    ]);
  });

  it('keeps line breaks inside quotes and counts rows correctly after them', () => {
    const out = parseCsv('h\n"line1\nline2"\nnext\n');
    expect(out[1]).toEqual({ row: 2, fields: ['line1\nline2'] });
    expect(out[2].row).toBe(4);
  });

  it('strips the Excel byte-order mark and skips blank lines', () => {
    const out = parseCsv('\uFEFFa,b\n\n1,2\n\n');
    expect(out.map((r) => r.fields)).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('reports an unclosed quote', () => {
    expect(() => parseCsv('a\n"oops\n')).toThrow(/Row 2/);
  });
});

describe('Catalog validation', () => {
  it('accepts a good row and converts types', () => {
    const { tracks, errors } = validateCatalog(csv(row()));
    expect(errors).toEqual([]);
    expect(tracks[0]).toMatchObject({ bpm: 124, energy: 4, vocal: true, familiarity: 3, duration_sec: 300 });
    expect(tracks[0].notes).toBeUndefined();
  });

  it('accepts columns in any order and yes/no booleans', () => {
    const cols = [...COLUMNS].reverse();
    const values = cols.map((c) => (c === 'vocal' ? 'Yes' : GOOD[c]));
    const { tracks, errors } = validateCatalog([cols.join(','), values.join(',')].join('\n'));
    expect(errors).toEqual([]);
    expect(tracks[0].vocal).toBe(true);
  });

  it('rounds BPM to the nearest whole number', () => {
    const bpms = ['127.4', '127.5', '127.6', '128'].map((bpm) => validateCatalog(csv(row({ bpm }))).tracks[0].bpm);
    expect(bpms).toEqual([127, 128, 128, 128]);
  });

  it('normalizes lowercase keys', () => {
    expect(validateCatalog(csv(row({ key_camelot: '12b' }))).tracks[0].key_camelot).toBe('12B');
  });

  it('fails on missing header columns', () => {
    const { errors } = validateCatalog('id,title\nx,y');
    expect(errors[0].row).toBe(1);
    expect(errors[0].message).toContain('bpm');
  });

  it.each([
    ['key_camelot', '13A', 'Camelot'],
    ['key_camelot', '8C', 'Camelot'],
    ['bpm', 'fast', 'number'],
    ['bpm', '12', 'between'],
    ['energy', '6', 'between'],
    ['energy', '2.5', 'whole number'],
    ['familiarity', '3.5', 'whole number'],
    ['familiarity', '6', 'between'],
    ['vocal', 'maybe', 'true or false'],
    ['duration_sec', '-5', 'between'],
    ['id', 'Has Spaces', 'lowercase'],
    ['title', '', 'required'],
    ['source', '', 'required'],
  ])('rejects %s = "%s" with the row number', (column, value, text) => {
    const { errors, tracks } = validateCatalog(csv(row(), row({ id: 'test-track-b', [column]: value })));
    expect(tracks).toHaveLength(1);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ row: 3, column });
    expect(errors[0].message).toContain(text);
  });

  it('reports every bad field, not just the first', () => {
    const { errors } = validateCatalog(csv(row({ bpm: 'x', energy: '99', key_camelot: 'Q' })));
    expect(errors.map((e) => e.column).sort()).toEqual(['bpm', 'energy', 'key_camelot']);
  });

  it('holds back rows with no energy (empty or 0 stars) or no genre family, without failing', () => {
    const { tracks, errors, heldBack } = validateCatalog(
      csv(
        row(),
        row({ id: 'test-track-b', energy: '' }),
        row({ id: 'test-track-c', energy: '0' }),
        row({ id: 'test-track-d', genre_family: '' }),
      ),
    );
    expect(errors).toEqual([]);
    expect(tracks.map((t) => t.id)).toEqual(['test-track-a']);
    expect(heldBack.map((h) => h.row)).toEqual([3, 4, 5]);
    expect(heldBack[0].message).toContain('energy');
    expect(heldBack[2].message).toContain('genre_family');
  });

  it('keeps rows with no familiarity or vocal, as null', () => {
    const { tracks, errors } = validateCatalog(csv(row({ familiarity: '', vocal: '' })));
    expect(errors).toEqual([]);
    expect(tracks[0]).toMatchObject({ familiarity: null, vocal: null });
  });

  it('rejects duplicate ids and names the first row', () => {
    const { errors } = validateCatalog(csv(row(), row()));
    expect(errors[0]).toMatchObject({ row: 3, column: 'id' });
    expect(errors[0].message).toContain('row 2');
  });

  it('treats empty half/double and verified as false, and empty duration as unknown', () => {
    const { tracks, errors } = validateCatalog(
      csv(row({ bpm_half_double_ok: '', verified: '', duration_sec: '' })),
    );
    expect(errors).toEqual([]);
    expect(tracks[0]).toMatchObject({ bpm_half_double_ok: false, verified: false, duration_sec: null });
  });

  it('warns when genre labels differ only in capitals', () => {
    const { warnings, errors } = validateCatalog(csv(row(), row({ id: 'test-track-b', genre: 'test genre' })));
    expect(errors).toEqual([]);
    expect(warnings[0]).toMatchObject({ row: 3, column: 'genre' });
  });

  it('warns on a header-only file', () => {
    const { tracks, errors, warnings } = validateCatalog(HEADER);
    expect(tracks).toEqual([]);
    expect(errors).toEqual([]);
    expect(warnings[0].message).toContain('no tracks');
  });

  it('formats issues for the console', () => {
    expect(formatIssue({ row: 4, column: 'bpm', message: 'bad' })).toBe('Row 4, bpm: bad');
  });
});

describe('Shipped CSV files', () => {
  it('the template has exactly the expected header and no rows', () => {
    const text = templateCsv.trim();
    expect(text).toBe(HEADER);
  });

  it('the synthetic sample catalog validates and every track is marked synthetic', () => {
    const { tracks, errors } = validateCatalog(sampleCsv);
    expect(errors).toEqual([]);
    expect(tracks.length).toBeGreaterThan(0);
    for (const t of tracks) {
      expect(t.source).toBe('synthetic');
      expect(t.title).toMatch(/^Sample Track /);
    }
  });

  it('the sample catalog gives every pathway something to show', () => {
    const { tracks } = validateCatalog(sampleCsv);
    const pathways: PathwayId[] = ['energy_up', 'maintain_pace', 'pull_back', 'singalong', 'genre_switch'];
    for (const p of pathways) {
      const found = tracks.some((t) => recommend(t, tracks, p).recommendations.length > 0);
      expect(found, p).toBe(true);
    }
  });
});
