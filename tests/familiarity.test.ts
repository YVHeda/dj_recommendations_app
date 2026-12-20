import { describe, expect, it } from 'vitest';
import {
  applySuggestions,
  carryOverReview,
  artistCandidates,
  cleanTitle,
  LastfmError,
  listenersToFamiliarity,
  matchQuality,
  parseFamiliarityConfig,
  parseTrackInfo,
} from '../src/catalog/familiarity.ts';
import realConfig from '../config/familiarity.json';

const config = parseFamiliarityConfig({
  levels: [
    { familiarity: 4, minListeners: 500 },
    { familiarity: 5, minListeners: 1000 },
  ],
  below: 1,
});

describe('listenersToFamiliarity', () => {
  it('takes the highest level reached, whatever order the config lists them', () => {
    expect(listenersToFamiliarity(1000, config)).toBe(5);
    expect(listenersToFamiliarity(999, config)).toBe(4);
    expect(listenersToFamiliarity(10, config)).toBe(1);
  });
  it('accepts the shipped config', () => {
    const c = parseFamiliarityConfig(realConfig);
    expect(listenersToFamiliarity(0, c)).toBe(1);
    expect(listenersToFamiliarity(10_000_000, c)).toBe(5);
  });
  it('rejects levels outside 1 to 5', () => {
    expect(() => parseFamiliarityConfig({ levels: [{ familiarity: 7, minListeners: 1 }], below: 1 })).toThrow();
  });
});

describe('cleanTitle', () => {
  it('drops DJ version tags and feat. credits', () => {
    expect(cleanTitle('Test Track A (Extended Mix)')).toBe('Test Track A');
    expect(cleanTitle('Test Track A (Radio Edit)')).toBe('Test Track A');
    expect(cleanTitle('Test Track A (feat. Test Singer)')).toBe('Test Track A');
    expect(cleanTitle('Test Track A [Explicit]')).toBe('Test Track A');
    expect(cleanTitle('Test Track A ft. Test Singer')).toBe('Test Track A');
  });
  it('keeps remixes and other parentheticals', () => {
    expect(cleanTitle('Test Track A (Test Artist Remix)')).toBe('Test Track A (Test Artist Remix)');
    expect(cleanTitle('Test Track A (Part Two)')).toBe('Test Track A (Part Two)');
  });
});

describe('artistCandidates', () => {
  it('tries the full credit, then the first artist', () => {
    expect(artistCandidates('Test Artist A, Test Artist B')).toEqual(['Test Artist A, Test Artist B', 'Test Artist A']);
    expect(artistCandidates('Test Artist A ft. Test Artist B')).toEqual(['Test Artist A ft. Test Artist B', 'Test Artist A']);
    expect(artistCandidates('Test Artist A')).toEqual(['Test Artist A']);
  });
  it('drops (Dirty) style tags from the artist', () => {
    expect(artistCandidates('Test Artist A (Dirty)')).toEqual(['Test Artist A']);
  });
});

describe('parseTrackInfo', () => {
  it('reads listeners as a number', () => {
    const reply = { track: { name: 'Test Track A', listeners: '12345', artist: { name: 'Test Artist A' } } };
    expect(parseTrackInfo(reply)).toEqual({ artist: 'Test Artist A', title: 'Test Track A', listeners: 12345 });
  });
  it('treats "track not found" as no match', () => {
    expect(parseTrackInfo({ error: 6, message: 'Track not found' })).toBeNull();
  });
  it('throws on other errors so the script can stop or retry', () => {
    expect(() => parseTrackInfo({ error: 10, message: 'Invalid API key' })).toThrow(LastfmError);
  });
});

describe('matchQuality', () => {
  const ours = { artist: 'Test Artist A', title: 'Test Track A (Extended Mix)' };
  it('grades how far Last.fm moved the names', () => {
    expect(matchQuality(ours, { artist: 'test artist a', title: 'Test Track A', listeners: 1 })).toBe('same');
    expect(matchQuality(ours, { artist: 'Test Artist A', title: 'Test Track A (feat. Test Singer)', listeners: 1 })).toBe('same');
    expect(matchQuality(ours, { artist: 'Test Artist A & Test Artist B', title: 'Test Track A', listeners: 1 })).toBe('close');
    expect(matchQuality(ours, { artist: 'Someone Else', title: 'Other Song', listeners: 1 })).toBe('check');
    expect(matchQuality(ours, null)).toBe('not found');
  });
});

describe('applySuggestions', () => {
  const suggestions = [
    'id,artist,title,lastfm_artist,lastfm_title,listeners,match,suggested,accept',
    'test-a,,,,,,same,5,y',
    'test-b,,,,,,same,4,',
    'test-c,,,,,,check,2,n',
    'test-d,,,,,,same,3,y',
    'test-e,,,,,,same,9,y',
    'test-zz,,,,,,same,3,y',
  ].join('\n');
  const rows = () => [
    { id: 'test-a', familiarity: '' },
    { id: 'test-b', familiarity: '' },
    { id: 'test-c', familiarity: '' },
    { id: 'test-d', familiarity: '2' },
    { id: 'test-e', familiarity: '' },
  ];

  it('by default takes only rows marked y, and never replaces an existing value', () => {
    const r = rows();
    const report = applySuggestions(r, suggestions, { all: false });
    expect(r.map((x) => x.familiarity)).toEqual(['5', '', '', '2', '']);
    expect(report.keptExisting).toEqual([{ id: 'test-d', catalog: '2', suggested: '3' }]);
    expect(report.invalid).toEqual([{ id: 'test-e', value: '9' }]);
    expect(report.unknownIds).toEqual(['test-zz']);
  });

  it('with all, takes every row not marked n', () => {
    const r = rows();
    applySuggestions(r, suggestions, { all: true });
    expect(r.map((x) => x.familiarity)).toEqual(['5', '4', '', '2', '']);
  });
});

describe('review fixes: match grading and review carry-over', () => {
  it('grades any match found with only the first artist as check', () => {
    const ours = { artist: 'Test Artist A & Test Artist B', title: 'Test Track A' };
    const theirs = { artist: 'Test Artist A', title: 'Test Track A', listeners: 1 };
    expect(matchQuality(ours, theirs)).toBe('close');
    expect(matchQuality(ours, theirs, { usedFallbackArtist: true })).toBe('check');
  });

  it('compares names in non-Latin scripts on their own letters', () => {
    const ours = { artist: '\u0915\u0916', title: '\u0917\u0918' };
    expect(matchQuality(ours, { artist: '\u0915\u0916', title: '\u0917\u0918', listeners: 1 })).toBe('same');
    expect(matchQuality(ours, { artist: '\u0915\u0916', title: '\u0919\u091a', listeners: 1 })).toBe('check');
  });

  it('grades a name with no letters or digits as check', () => {
    expect(matchQuality({ artist: '...', title: '!!!' }, { artist: '...', title: '!!!', listeners: 1 })).toBe('check');
  });

  it('keeps accept marks and edited suggestions when the file is written again', () => {
    const previous = [
      'id,artist,title,lastfm_artist,lastfm_title,listeners,match,suggested,accept',
      'test-a,,,,,2000,same,5,y',
      'test-b,,,,,2000,same,3,',
      'test-c,,,,,600,same,4,',
      'test-d,,,,,,not found,,n',
    ].join('\n');
    const row = (id: string, listeners: string, suggested: string) => ({
      id, artist: '', title: '', lastfm_artist: '', lastfm_title: '', listeners, match: 'same', suggested, accept: '',
    });
    const fresh = [row('test-a', '2000', '5'), row('test-b', '2000', '5'), row('test-c', '600', '4'), row('test-d', '', ''), row('test-e', '10', '1')];
    expect(carryOverReview(fresh, previous, config)).toBe(3);
    expect(fresh.map((r) => [r.suggested, r.accept])).toEqual([
      ['5', 'y'],
      ['3', ''],
      ['4', ''],
      ['', 'n'],
      ['1', ''],
    ]);
  });
});
