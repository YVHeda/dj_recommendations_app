import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  EMPTY_STATE,
  chooseKey,
  choosePathway,
  engineSettings,
  play,
  restoreState,
  sanitizeSettings,
  searchTracks,
  serializeState,
  undo,
  unresolvedIds,
} from '../src/ui/session';
import { keyColor, keyName, wheelSvg } from '../src/ui/wheel';
import { makeTrack } from './fixtures/tracks';

const a = makeTrack({ id: 'ui-a', title: 'Test Alpha', artist: 'Test Artist One' });
const b = makeTrack({ id: 'ui-b', title: 'Test Bravo', artist: 'Test Ärtist Two', version: 'Extended Mix' });
const c = makeTrack({ id: 'ui-c', title: 'Another Test', artist: 'Alpha Test Band' });

describe('Session', () => {
  it('tapping a key shows its tracks and clears the direction; tapping it again clears it', () => {
    let s = choosePathway(play(EMPTY_STATE, a), 'energy_up');
    s = chooseKey(s, '9A');
    expect(s.keyFilter).toBe('9A');
    expect(s.pathway).toBeNull();
    expect(chooseKey(s, '9A').keyFilter).toBeNull();
  });

  it('picking a direction or playing a track clears the key', () => {
    const s = chooseKey(play(EMPTY_STATE, a), '9A');
    expect(choosePathway(s, 'pull_back').keyFilter).toBeNull();
    expect(play(s, b).keyFilter).toBeNull();
  });

  it('tapping the chosen direction again goes back to Best next', () => {
    const s = choosePathway(play(EMPTY_STATE, a), 'energy_up');
    expect(choosePathway(s, 'energy_up').pathway).toBeNull();
  });

  it('playing a track moves the previous one into history and clears the pathway', () => {
    let s = play(EMPTY_STATE, a);
    s = choosePathway(s, 'energy_up');
    s = play(s, b);
    expect(s.current?.id).toBe('ui-b');
    expect(s.history.map((t) => t.id)).toEqual(['ui-a']);
    expect(s.pathway).toBeNull();
  });

  it('playing the same track again changes nothing', () => {
    const s = play(EMPTY_STATE, a);
    expect(play(s, a)).toBe(s);
  });

  it('replaying a track from history takes it out of history', () => {
    const s = play(play(play(EMPTY_STATE, a), b), a);
    expect(s.current?.id).toBe('ui-a');
    expect(s.history.map((t) => t.id)).toEqual(['ui-b']);
  });

  it('undo steps back one track, and to nothing at the start', () => {
    const s = play(play(EMPTY_STATE, a), b);
    const back = undo(s);
    expect(back.current?.id).toBe('ui-a');
    expect(back.history).toEqual([]);
    expect(undo(back).current).toBeNull();
  });

  it('round-trips through storage by id, dropping tracks no longer in the catalog', () => {
    const s = play(play(play(EMPTY_STATE, a), b), c);
    const saved = JSON.parse(JSON.stringify(serializeState(s)));
    const restored = restoreState(saved, new Map([a, c].map((t) => [t.id, t])));
    expect(restored.current?.id).toBe('ui-c');
    expect(restored.history.map((t) => t.id)).toEqual(['ui-a']);
    expect(restoreState('junk', new Map())).toEqual(EMPTY_STATE);
  });

  it('keeps played ids the loaded catalog does not have, so saving does not forget them', () => {
    const s = play(play(play(EMPTY_STATE, a), b), c);
    const saved = JSON.parse(JSON.stringify(serializeState(s)));
    const byId = new Map([[a.id, a]]);
    const restored = restoreState(saved, byId);
    const unresolved = unresolvedIds(saved, byId);
    expect(unresolved).toEqual(['ui-b', 'ui-c']);
    const next = play(restored, a);
    expect(serializeState(next, unresolved)).toEqual({ current: 'ui-a', history: ['ui-b', 'ui-c'] });
    const all = new Map([a, b, c].map((t) => [t.id, t]));
    const back = restoreState(serializeState(next, unresolved), all);
    expect(back.history.map((t) => t.id)).toEqual(['ui-b', 'ui-c']);
  });
});

describe('Settings', () => {
  it('maps tolerances onto every pathway', () => {
    const e = engineSettings({ ...DEFAULT_SETTINGS, bpmToleranceSameGenre: 3, bpmToleranceSwitch: 8 });
    expect(e.bpmToleranceOverrides).toEqual({ energy_up: 3, maintain_pace: 3, pull_back: 3, singalong: 3, genre_switch: 8 });
  });

  it('falls back to defaults for missing or invalid stored values', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    const s = sanitizeSettings({ keyStrictness: 'relaxed', bpmToleranceSameGenre: 'x', weights: { key: 5 }, catalogSource: 'demo' });
    expect(s.keyStrictness).toBe('relaxed');
    expect(s.bpmToleranceSameGenre).toBe(4);
    expect(s.weights.key).toBe(0.35);
    expect(s.catalogSource).toBe('demo');
  });
});

describe('Search', () => {
  const all = [a, b, c];
  it('matches every word across title, artist and version, ignoring accents and case', () => {
    expect(searchTracks(all, 'artist two').map((t) => t.id)).toEqual(['ui-b']);
    expect(searchTracks(all, 'extended').map((t) => t.id)).toEqual(['ui-b']);
  });
  it('ranks titles starting with the query, then artists starting with it, then other matches', () => {
    expect(searchTracks(all, 'test').map((t) => t.id)).toEqual(['ui-a', 'ui-b', 'ui-c']);
    expect(searchTracks(all, 'alpha').map((t) => t.id)).toEqual(['ui-c', 'ui-a']);
  });
  it('returns nothing for an empty query and respects the limit', () => {
    expect(searchTracks(all, '   ')).toEqual([]);
    expect(searchTracks(all, 'test', 2)).toHaveLength(2);
  });
});

describe('Key display', () => {
  it('names keys', () => {
    expect(keyName('8A')).toBe('A minor');
    expect(keyName('8B')).toBe('C major');
    expect(keyName('1A')).toBe('G♯ minor');
    expect(keyName('12B')).toBe('E major');
    expect(keyName('nope')).toBe('');
  });

  it('gives every key its own colour, minor deeper than major', () => {
    const colours = new Set<string>();
    for (let n = 1; n <= 12; n++) for (const l of ['A', 'B']) colours.add(keyColor(`${n}${l}`));
    expect(colours.size).toBe(24);
    expect(keyColor('8A')).toMatch(/^oklch\(0\.70 /);
    expect(keyColor('8B')).toMatch(/^oklch\(0\.82 /);
  });

  it('lights the current key and the keys that mix with it', () => {
    const svg = wheelSvg('8A', 'strict');
    expect(svg.match(/wseg-now/g)).toHaveLength(1);
    expect(svg.match(/wseg-mix/g)).toHaveLength(3); // 7A, 9A, 8B
    expect(wheelSvg('8A', 'relaxed').match(/wseg-mix/g)).toHaveLength(6); // + 10A, 7B, 9B
  });
});
