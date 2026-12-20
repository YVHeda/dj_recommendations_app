// Familiarity suggestions from Last.fm.
//
//   npm run familiarity:suggest [-- --limit 50] [-- --refresh] [-- --rated]
//     Looks up every catalog track that has no familiarity yet and writes
//     data/familiarity-suggestions.csv for you to review. Nothing in the
//     catalog changes. Needs LASTFM_API_KEY in your environment or in .env.
//     Get a free key at https://www.last.fm/api/account/create
//
//   npm run familiarity:apply [-- --all]
//     Copies reviewed suggestions into data/catalog.csv.
//     Default: only rows where you typed y in the accept column.
//     --all: every row with a suggestion, except rows you marked n.
//     A familiarity already in the catalog is never replaced.
//
// Lookups are cached in data/lastfm-cache.json, which is committed, so a run
// on any computer only asks Last.fm about tracks no earlier run has seen.
// --refresh ignores the cache.
// The mapping from listeners to 1 to 5 lives in config/familiarity.json.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LastfmError,
  SUGGESTION_COLUMNS,
  applySuggestions,
  carryOverReview,
  artistCandidates,
  cleanTitle,
  listenersToFamiliarity,
  matchQuality,
  parseFamiliarityConfig,
  parseTrackInfo,
  readCatalogRows,
  toCsv,
} from '../src/catalog/index.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const csvPath = join(root, 'data/catalog.csv');
const suggestionsPath = join(root, 'data/familiarity-suggestions.csv');
const cachePath = join(root, 'data/lastfm-cache.json');
const configPath = join(root, 'config/familiarity.json');

// Returned by lookup() when Last.fm could not answer (network, rate limit).
const FAILED = Symbol('lookup failed');

const [command, ...args] = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

if (!existsSync(csvPath)) {
  console.error('No data/catalog.csv yet. Import your library first: npm run import:rekordbox');
  process.exit(1);
}

if (command === 'suggest') await suggest();
else if (command === 'apply') apply();
else {
  console.error('Usage: npm run familiarity:suggest, or npm run familiarity:apply');
  process.exit(1);
}

async function suggest() {
  const key = process.env.LASTFM_API_KEY;
  if (!key) {
    console.error('LASTFM_API_KEY is not set.');
    console.error('Get a free key at https://www.last.fm/api/account/create and put this line in .env:');
    console.error('  LASTFM_API_KEY=your_key');
    process.exit(1);
  }
  const config = parseFamiliarityConfig(JSON.parse(readFileSync(configPath, 'utf8')));
  const rows = readCatalogRows(readFileSync(csvPath, 'utf8'));
  const limit = option('--limit') ? Number(option('--limit')) : Infinity;
  const todo = rows.filter((r) => flag('--rated') || (r.familiarity ?? '').trim() === '').slice(0, limit);
  const cache = !flag('--refresh') && existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : {};

  console.log(`Looking up ${todo.length} track(s) on Last.fm...`);
  const out = [];
  let calls = 0;
  for (const [i, row] of todo.entries()) {
    const title = cleanTitle(row.title);
    let found = null;
    let failed = false;
    let usedFallbackArtist = false;
    for (const [n, artist] of artistCandidates(row.artist).entries()) {
      const cacheKey = `${artist} | ${title}`;
      if (!(cacheKey in cache)) {
        const answer = await lookup(key, artist, title);
        calls++;
        // A failed call is not cached, so the next run asks again.
        if (answer === FAILED) {
          failed = true;
          break;
        }
        cache[cacheKey] = answer;
        if (calls % 50 === 0) saveCache(cache);
      }
      found = cache[cacheKey];
      if (found) {
        usedFallbackArtist = n > 0;
        break;
      }
    }
    const match = failed && !found ? 'lookup failed' : matchQuality(row, found, { usedFallbackArtist });
    out.push({
      id: row.id,
      artist: row.artist,
      title: row.title,
      lastfm_artist: found?.artist ?? '',
      lastfm_title: found?.title ?? '',
      listeners: found ? String(found.listeners) : '',
      match,
      suggested: found ? String(listenersToFamiliarity(found.listeners, config)) : '',
      accept: '',
    });
    if ((i + 1) % 100 === 0) console.log(`  ${i + 1} of ${todo.length}`);
  }
  saveCache(cache);
  const keptReview = existsSync(suggestionsPath) ? carryOverReview(out, readFileSync(suggestionsPath, 'utf8'), config) : 0;

  // Doubtful matches first, so they get your attention before you tire.
  const order = { check: 0, close: 1, same: 2, 'not found': 3, 'lookup failed': 4 };
  out.sort((a, b) => order[a.match] - order[b.match] || Number(b.listeners) - Number(a.listeners));
  const csv = [SUGGESTION_COLUMNS.join(','), ...out.map((r) => SUGGESTION_COLUMNS.map((c) => field(r[c])).join(','))];
  writeFileSync(suggestionsPath, csv.join('\n') + '\n');

  const count = (fn) => out.filter(fn).length;
  console.log(`\nWrote ${out.length} suggestion(s) to data/familiarity-suggestions.csv (${calls} Last.fm call(s)).`);
  if (keptReview > 0) console.log(`  kept your accept marks and edits on ${keptReview} row(s) from the previous file.`);
  console.log(`  match: ${['same', 'close', 'check', 'not found', 'lookup failed'].map((m) => `${m} ${count((r) => r.match === m)}`).join(', ')}`);
  console.log(`  suggested: ${[5, 4, 3, 2, 1].map((f) => `${f}: ${count((r) => r.suggested === String(f))}`).join(', ')}`);
  console.log('\nNext: open the file, fix any suggestion you disagree with, and either type y in');
  console.log('"accept" for the rows you want, or n for the ones you reject and run with --all.');
  console.log('Then: npm run familiarity:apply   (or: npm run familiarity:apply -- --all)');
}

async function lookup(key, artist, title) {
  const url = new URL('https://ws.audioscrobbler.com/2.0/');
  url.search = new URLSearchParams({ method: 'track.getInfo', api_key: key, artist, track: title, autocorrect: '1', format: 'json' });
  for (let attempt = 1; ; attempt++) {
    await sleep(250); // Last.fm asks for no more than 5 calls a second.
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'next-track-familiarity/0.1' } });
      const body = await res.json();
      return parseTrackInfo(body);
    } catch (e) {
      if (e instanceof LastfmError && [10, 26].includes(e.code)) {
        console.error(`${e.message}. Check LASTFM_API_KEY.`);
        process.exit(1);
      }
      if (attempt >= 4) {
        console.error(`  gave up on "${artist} - ${title}" for now: ${e.message}`);
        return FAILED;
      }
      await sleep(1000 * 2 ** attempt);
    }
  }
}

function apply() {
  if (!existsSync(suggestionsPath)) {
    console.error('No data/familiarity-suggestions.csv. Run npm run familiarity:suggest first.');
    process.exit(1);
  }
  const rows = readCatalogRows(readFileSync(csvPath, 'utf8'));
  const report = applySuggestions(rows, readFileSync(suggestionsPath, 'utf8'), { all: flag('--all') });
  for (const k of report.keptExisting) console.log(`  kept ${k.id}: catalog has ${k.catalog}, suggestion was ${k.suggested}`);
  for (const k of report.invalid) console.log(`  skipped ${k.id}: "${k.value}" is not 1 to 5`);
  for (const id of report.unknownIds) console.log(`  skipped ${id}: no such id in catalog.csv`);
  if (report.applied.length > 0) writeFileSync(csvPath, toCsv(rows));
  console.log(`Set familiarity on ${report.applied.length} track(s) in data/catalog.csv.`);
  if (report.applied.length === 0 && !flag('--all')) console.log('No rows had y in "accept". Use -- --all to take every row not marked n.');
}

// Sorted and indented, so commits of the cache show only what changed.
function saveCache(cache) {
  const sorted = Object.fromEntries(Object.keys(cache).sort().map((k) => [k, cache[k]]));
  writeFileSync(cachePath, JSON.stringify(sorted, null, 1) + '\n');
}

function field(v) {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
