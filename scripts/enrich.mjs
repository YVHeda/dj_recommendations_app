// BPM and key cross-check against GetSongBPM (milestone M5).
//
//   npm run enrich [-- --limit 50] [-- --refresh]
//     Looks up every catalog track that is not verified yet (and any with a
//     blank BPM or key) and writes data/enrichment-suggestions.csv for you to
//     review. Nothing in the catalog changes. Needs GETSONGBPM_API_KEY in
//     your environment or in .env. Get a free key at https://getsongbpm.com/api
//
//   npm run enrich:apply [-- --all]
//     Marks reviewed rows as verified in data/catalog.csv, writing the bpm and
//     key from the review file first if you changed them.
//     Default: only rows where you typed y in the accept column.
//     --all: also unmarked rows, but only where BPM and key both agree.
//     A row already verified in the catalog is never touched.
//
// Lookups are cached in data/getsongbpm-cache.json, which is committed, so a
// run on any computer only asks about tracks no earlier run has seen.
// See src/catalog/enrich.ts for how BPM and key are compared.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ENRICH_COLUMNS,
  GetSongBpmError,
  applyEnrichment,
  artistCandidates,
  carryOverEnrichReview,
  cleanTitle,
  compareBpm,
  compareKey,
  matchQuality,
  parseGetSongBpmReply,
  proposedValues,
  readCatalogRows,
  toCsv,
} from '../src/catalog/index.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const csvPath = join(root, 'data/catalog.csv');
const reviewPath = join(root, 'data/enrichment-suggestions.csv');
const cachePath = join(root, 'data/getsongbpm-cache.json');

// Search endpoint, from https://getsongbpm.com/api. The key goes in the
// X-API-KEY header (allowed by their docs) so it never appears in a URL.
const SEARCH_URL = 'https://api.getsong.co/search/';
// GetSongBPM allows 3,000 calls an hour and blocks the key for an hour past
// that. One call every 1.5 seconds stays under, at 2,400 an hour.
const CALL_GAP_MS = 1500;

// Returned by lookup() when GetSongBPM could not answer (network, rate limit).
const FAILED = Symbol('lookup failed');

const [command, ...args] = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

if (command === 'apply') apply();
else await suggest();

async function suggest() {
  const key = process.env.GETSONGBPM_API_KEY;
  if (!key) {
    console.error('GETSONGBPM_API_KEY is not set, so nothing was looked up.');
    console.error('Get a free key at https://getsongbpm.com/api and put this line in .env:');
    console.error('  GETSONGBPM_API_KEY=your_key');
    process.exit(1);
  }
  requireCatalog();
  const rows = readCatalogRows(readFileSync(csvPath, 'utf8'));
  const limitArg = option('--limit');
  const limit = limitArg === undefined ? Infinity : Number(limitArg);
  if (!(limit > 0)) {
    console.error('--limit needs a number of tracks, for example: npm run enrich -- --limit 50');
    process.exit(1);
  }
  const isVerified = (r) => ['true', 'yes', 'y', '1'].includes((r.verified ?? '').trim().toLowerCase());
  const todo = rows.filter((r) => !isVerified(r) || r.bpm === '' || r.key_camelot === '').slice(0, limit);
  const cache = !flag('--refresh') && existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : {};
  const stop = () => {
    saveCache(cache);
    process.exit(130);
  };
  process.on('SIGINT', stop);

  console.log(`Looking up ${todo.length} track(s) on GetSongBPM...`);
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
        const answer = await lookup(key, artist, title, cache);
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
    const ours = { bpm: row.bpm ?? '', key: (row.key_camelot ?? '').toUpperCase() };
    const proposed = proposedValues(ours, found);
    out.push({
      id: row.id,
      artist: row.artist,
      title: row.title,
      rekordbox_bpm: ours.bpm,
      rekordbox_key: ours.key,
      getsongbpm_artist: found?.artist ?? '',
      getsongbpm_title: found?.title ?? '',
      getsongbpm_bpm: found?.bpm != null ? String(found.bpm) : '',
      getsongbpm_key: found?.key ?? '',
      match,
      bpm_status: found ? compareBpm(ours.bpm === '' ? null : Number(ours.bpm), found.bpm) : 'unknown',
      key_status: found ? compareKey(ours.key === '' ? null : ours.key, found.key) : 'unknown',
      bpm: proposed.bpm,
      key: proposed.key,
      accept: '',
    });
    if ((i + 1) % 100 === 0) console.log(`  ${i + 1} of ${todo.length}`);
  }
  saveCache(cache);
  process.off('SIGINT', stop);
  const keptReview = existsSync(reviewPath) ? carryOverEnrichReview(out, readFileSync(reviewPath, 'utf8')) : 0;

  // What needs your ears first: disagreements and doubtful matches, then
  // gaps, then agreements, then tracks GetSongBPM does not know.
  const rank = (r) => {
    if (r.match === 'lookup failed' || r.match === 'not found') return 5;
    if (r.match === 'check') return 0;
    if (r.bpm_status === 'differs' || r.key_status === 'differs') return 1;
    if (r.bpm_status === 'half/double' || r.key_status === 'relative') return 2;
    if (r.bpm_status === 'missing' || r.key_status === 'missing') return 3;
    return 4;
  };
  out.sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
  const csv = [ENRICH_COLUMNS.join(','), ...out.map((r) => ENRICH_COLUMNS.map((c) => field(r[c])).join(','))];
  writeFileSync(reviewPath, csv.join('\n') + '\n');

  const count = (fn) => out.filter(fn).length;
  const tally = (col, values) => values.map((v) => `${v} ${count((r) => r[col] === v)}`).join(', ');
  console.log(`\nWrote ${out.length} row(s) to data/enrichment-suggestions.csv (${calls} GetSongBPM call(s)).`);
  if (keptReview > 0) console.log(`  kept your accept marks and edits on ${keptReview} row(s) from the previous file.`);
  console.log(`  match: ${tally('match', ['same', 'close', 'check', 'not found', 'lookup failed'])}`);
  console.log(`  BPM:   ${tally('bpm_status', ['agree', 'half/double', 'differs', 'missing', 'unknown'])}`);
  console.log(`  key:   ${tally('key_status', ['agree', 'relative', 'differs', 'missing', 'unknown'])}`);
  console.log('\nNext: open the file. Where the two sources disagree, check by ear and type the BPM');
  console.log('and key you trust in the "bpm" and "key" columns. Type y in "accept" to mark a row');
  console.log('verified, or n to skip it. --all also takes unmarked rows where both sources agree.');
  console.log('Then: npm run enrich:apply   (or: npm run enrich:apply -- --all)');
}

async function lookup(key, artist, title, cache) {
  const url = new URL(SEARCH_URL);
  url.search = new URLSearchParams({ type: 'both', lookup: `song:${title} artist:${artist}`, limit: '1' });
  for (let attempt = 1; ; attempt++) {
    await sleep(CALL_GAP_MS);
    try {
      const res = await fetch(url, { headers: { 'X-API-KEY': key, 'User-Agent': 'next-track-enrich/0.1' } });
      if (res.status === 401 || res.status === 403) {
        saveCache(cache);
        console.error(`GetSongBPM refused the key (HTTP ${res.status}). Check GETSONGBPM_API_KEY.`);
        process.exit(1);
      }
      if (res.status === 429) {
        saveCache(cache);
        console.error('GetSongBPM says the hourly limit is reached, which blocks the key for an hour.');
        console.error('Lookups so far are saved. Run npm run enrich again in an hour to continue.');
        process.exit(1);
      }
      const body = await res.json().catch(() => null);
      // A "no result" reply may come with an error status; it is still an answer.
      if (!res.ok && !isNoResult(body)) throw new Error(`HTTP ${res.status}`);
      return parseGetSongBpmReply(body);
    } catch (e) {
      if (attempt >= 4) {
        const why = e instanceof GetSongBpmError ? `GetSongBPM said "${e.message}"` : e.message;
        console.error(`  gave up on "${artist} - ${title}" for now: ${why}`);
        return FAILED;
      }
      await sleep(1000 * 2 ** attempt);
    }
  }
}

function apply() {
  requireCatalog();
  if (!existsSync(reviewPath)) {
    console.error('No data/enrichment-suggestions.csv. Run npm run enrich first.');
    process.exit(1);
  }
  const rows = readCatalogRows(readFileSync(csvPath, 'utf8'));
  const report = applyEnrichment(rows, readFileSync(reviewPath, 'utf8'), { all: flag('--all') });
  for (const c of report.changed) console.log(`  ${c.id} ${c.field}: ${c.from || '(blank)'} -> ${c.to}`);
  for (const k of report.invalid) console.log(`  skipped ${k.id}: ${k.problem}`);
  for (const id of report.alreadyVerified) console.log(`  skipped ${id}: already verified in catalog.csv`);
  for (const id of report.unknownIds) console.log(`  skipped ${id}: no such id in catalog.csv`);
  if (report.needsDecision.length > 0) {
    console.log(`  ${report.needsDecision.length} row(s) left alone because the two sources do not both agree (or GetSongBPM has no match): type y or n on them.`);
  }
  if (report.verified.length > 0) writeFileSync(csvPath, toCsv(rows));
  console.log(`Marked ${report.verified.length} track(s) verified in data/catalog.csv.`);
  if (report.verified.length === 0 && !flag('--all')) console.log('No rows had y in "accept". Use -- --all to take unmarked rows where both sources agree.');
}

function isNoResult(body) {
  const err = body?.search?.error ?? body?.error;
  return typeof err === 'string' && /no result/i.test(err);
}

function requireCatalog() {
  if (!existsSync(csvPath)) {
    console.error('No data/catalog.csv yet. Import your library first: npm run import:rekordbox');
    process.exit(1);
  }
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
