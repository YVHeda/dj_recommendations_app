import { describe, expect, it } from 'vitest';
import {
  applyEnrichment,
  carryOverEnrichReview,
  compareBpm,
  compareKey,
  ENRICH_COLUMNS,
  GetSongBpmError,
  parseGetSongBpmReply,
  openKeyToCamelot,
  proposedValues,
  type EnrichRow,
} from '../src/catalog/enrich.ts';

describe('parseGetSongBpmReply', () => {
  it('reads tempo and converts the key to Camelot', () => {
    const reply = { search: [{ title: 'Test Track A', tempo: '124', key_of: 'Am', artist: { name: 'Test Artist A' } }] };
    expect(parseGetSongBpmReply(reply)).toEqual({ artist: 'Test Artist A', title: 'Test Track A', bpm: 124, key: '8A' });
  });
  it('treats "no result" as no match', () => {
    expect(parseGetSongBpmReply({ search: { error: 'no result' } })).toBeNull();
    expect(parseGetSongBpmReply({ search: [] })).toBeNull();
  });
  it('keeps a match with no usable tempo or key as null fields', () => {
    expect(parseGetSongBpmReply({ search: [{ title: 'Test Track A', tempo: '', key_of: 'X' }] })).toEqual({
      artist: '', title: 'Test Track A', bpm: null, key: null,
    });
  });
  it('throws on other errors so the script can retry or stop', () => {
    expect(() => parseGetSongBpmReply({ error: 'API key invalid' })).toThrow(GetSongBpmError);
  });
});

describe('compareBpm', () => {
  it('agrees within 1 BPM', () => {
    expect(compareBpm(124, 124.9)).toBe('agree');
    expect(compareBpm(124, 126)).toBe('differs');
  });
  it('spots half and double time', () => {
    expect(compareBpm(174, 87)).toBe('half/double');
    expect(compareBpm(70, 140)).toBe('half/double');
  });
  it('reports a gap or an unknown', () => {
    expect(compareBpm(null, 124)).toBe('missing');
    expect(compareBpm(124, null)).toBe('unknown');
  });
});

describe('compareKey', () => {
  it('separates relative-key mix-ups from real differences', () => {
    expect(compareKey('8A', '8a')).toBe('agree');
    expect(compareKey('8A', '8B')).toBe('relative');
    expect(compareKey('8A', '9A')).toBe('differs');
    expect(compareKey('12A', '1A')).toBe('differs');
    expect(compareKey(null, '8A')).toBe('missing');
    expect(compareKey('8A', null)).toBe('unknown');
  });
});

describe('proposedValues', () => {
  it('keeps the catalog value and only fills gaps', () => {
    const theirs = { artist: '', title: '', bpm: 128, key: '9B' };
    expect(proposedValues({ bpm: '124', key: '8A' }, theirs)).toEqual({ bpm: '124', key: '8A' });
    expect(proposedValues({ bpm: '', key: '' }, theirs)).toEqual({ bpm: '128', key: '9B' });
    expect(proposedValues({ bpm: '', key: '' }, null)).toEqual({ bpm: '', key: '' });
  });
});

const header = ENRICH_COLUMNS.join(',');
const line = (r: Partial<EnrichRow>) => ENRICH_COLUMNS.map((c) => r[c] ?? '').join(',');

describe('applyEnrichment', () => {
  const review = [
    header,
    line({ id: 'test-a', bpm_status: 'agree', key_status: 'agree', bpm: '124', key: '8A' }),
    line({ id: 'test-b', bpm_status: 'half/double', key_status: 'agree', bpm: '87', key: '8A', accept: 'y' }),
    line({ id: 'test-c', bpm_status: 'differs', key_status: 'agree', bpm: '124', key: '8A' }),
    line({ id: 'test-d', bpm_status: 'agree', key_status: 'agree', bpm: '124', key: '8A', accept: 'y' }),
    line({ id: 'test-e', bpm_status: 'agree', key_status: 'agree', bpm: '124', key: '8A', accept: 'n' }),
    line({ id: 'test-f', bpm_status: 'agree', key_status: 'agree', bpm: '124', key: '13A', accept: 'y' }),
  ].join('\n');
  const rows = () => [
    { id: 'test-a', bpm: '124', key_camelot: '8A', verified: 'false' },
    { id: 'test-b', bpm: '174', key_camelot: '8A', verified: 'false' },
    { id: 'test-c', bpm: '124', key_camelot: '8A', verified: '' },
    { id: 'test-d', bpm: '130', key_camelot: '3B', verified: 'true' },
    { id: 'test-e', bpm: '124', key_camelot: '8A', verified: 'false' },
    { id: 'test-f', bpm: '124', key_camelot: '8A', verified: 'false' },
  ];

  it('by default takes only rows marked y, writing the bpm the owner chose', () => {
    const r = rows();
    const report = applyEnrichment(r, review, { all: false });
    expect(report.verified).toEqual(['test-b']);
    expect(r[1]).toMatchObject({ bpm: '87', verified: 'true' });
    expect(report.changed).toEqual([{ id: 'test-b', field: 'bpm', from: '174', to: '87' }]);
  });

  it('rounds the bpm it writes to the nearest whole number', () => {
    const r = [{ id: 'test-a', bpm: '124', key_camelot: '8A', verified: 'false' }];
    const report = applyEnrichment(r, [header, line({ id: 'test-a', bpm_status: 'agree', key_status: 'agree', bpm: '123.6', key: '8A', accept: 'y' })].join('\n'), { all: false });
    expect(report.verified).toEqual(['test-a']);
    expect(r[0].bpm).toBe('124');
  });

  it('never touches a row that is already verified', () => {
    const r = rows();
    const report = applyEnrichment(r, review, { all: false });
    expect(report.alreadyVerified).toEqual(['test-d']);
    expect(r[3]).toMatchObject({ bpm: '130', key_camelot: '3B' });
  });

  it('with all, adds unmarked rows only where both sources agree', () => {
    const r = rows();
    const report = applyEnrichment(r, review, { all: true });
    expect(report.verified).toEqual(['test-a', 'test-b']);
    expect(report.needsDecision).toEqual(['test-c']);
    expect(r[4].verified).toBe('false');
  });

  it('rejects an invalid key typed in the review file', () => {
    const r = rows();
    const report = applyEnrichment(r, review, { all: false });
    expect(report.invalid.map((x) => x.id)).toEqual(['test-f']);
    expect(r[5].verified).toBe('false');
  });
});

describe('carryOverEnrichReview', () => {
  it('keeps accept marks and values the owner typed, and nothing else', () => {
    const previous = [
      header,
      line({ id: 'test-a', rekordbox_bpm: '174', rekordbox_key: '8A', getsongbpm_bpm: '87', getsongbpm_key: '8A', bpm: '87', key: '8A', accept: 'y' }),
      line({ id: 'test-b', rekordbox_bpm: '124', rekordbox_key: '8A', getsongbpm_bpm: '124', getsongbpm_key: '8A', bpm: '124', key: '8A' }),
      line({ id: 'test-c', rekordbox_bpm: '', rekordbox_key: '8A', getsongbpm_bpm: '128', getsongbpm_key: '8A', bpm: '128', key: '8A', accept: 'n' }),
    ].join('\n');
    const fresh = (id: string, bpm: string): EnrichRow =>
      Object.fromEntries(ENRICH_COLUMNS.map((c) => [c, c === 'id' ? id : c === 'bpm' ? bpm : c === 'key' ? '8A' : ''])) as EnrichRow;
    const out = [fresh('test-a', '174'), fresh('test-b', '124'), fresh('test-c', '128'), fresh('test-d', '100')];
    expect(carryOverEnrichReview(out, previous)).toBe(2);
    expect(out.map((r) => [r.bpm, r.accept])).toEqual([
      ['87', 'y'],
      ['124', ''],
      ['128', 'n'],
      ['100', ''],
    ]);
  });
});

describe('openKeyToCamelot', () => {
  it('maps Open Key to Camelot around the whole wheel', () => {
    expect(openKeyToCamelot('1m')).toBe('8A');
    expect(openKeyToCamelot('1d')).toBe('8B');
    expect(openKeyToCamelot('2m')).toBe('9A');
    expect(openKeyToCamelot('6d')).toBe('1B');
    expect(openKeyToCamelot('12m')).toBe('7A');
    expect(openKeyToCamelot('13m')).toBeNull();
  });
  it('is used when the published key is not recognised', () => {
    const reply = { search: [{ title: 'Test Track A', tempo: '124', key_of: '?', open_key: '1m' }] };
    expect(parseGetSongBpmReply(reply)?.key).toBe('8A');
  });
  it('reads a top-level "no result" error as no match', () => {
    expect(parseGetSongBpmReply({ error: 'no result' })).toBeNull();
  });
});
