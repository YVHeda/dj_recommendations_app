// Privacy check: these data files are public (in the repo, and the catalog on
// the live site). A rekordbox export holds file paths with the computer's
// username, so fail the build if anything like that ever gets in.
import { describe, expect, it } from 'vitest';
import catalogCsv from '../data/catalog.csv?raw';
import importState from '../data/rekordbox-import-state.json?raw';

const PRIVATE: [string, RegExp][] = [
  ['email address', /[\w.+-]+@[\w-]+\.[a-z]{2,}/i],
  ['Windows file path', /\b[a-z]:[\\/]/i],
  ['home folder path', /[\\/](users|home)[\\/]/i],
  ['file link', /file:\/\//i],
  ['website address', /\bwww\.[\w-]+\./i],
];

describe('Public data files', () => {
  for (const [file, text] of [['catalog.csv', catalogCsv], ['rekordbox-import-state.json', importState]]) {
    for (const [what, pattern] of PRIVATE) {
      it(`${file} contains no ${what}`, () => {
        expect(pattern.exec(text)?.[0]).toBeUndefined();
      });
    }
  }

  it('the patterns catch what they are meant to', () => {
    const samples = ['test@example.com', 'C:\\Music\\a.mp3', '/Users/test/Music', 'file://localhost/a.mp3', 'www.example.com'];
    samples.forEach((s, i) => expect(PRIVATE[i][1].test(s)).toBe(true));
  });
});
