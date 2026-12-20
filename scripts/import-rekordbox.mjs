// npm run import:rekordbox -- <path to rekordbox.xml> [--dry-run]
//
// Merges a rekordbox collection export into data/catalog.csv.
// Export it from rekordbox with: File > Export Collection in xml format.
// See src/catalog/merge.ts for exactly which fields are updated and which are kept.
// --dry-run prints the report without writing anything.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertTracks, knownTrackIds, mergeImport, parseRekordboxXml } from '../src/catalog/index.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const csvPath = join(root, 'data/catalog.csv');
const statePath = join(root, 'data/rekordbox-import-state.json');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const xmlPath = args.find((a) => !a.startsWith('--')) ?? join(root, 'data/rekordbox.xml');

if (!existsSync(xmlPath)) {
  console.error(`No rekordbox export at ${xmlPath}.`);
  console.error('In rekordbox: File > Export Collection in xml format, then run:');
  console.error('  npm run import:rekordbox -- path/to/rekordbox.xml');
  process.exit(1);
}

let parsed;
try {
  parsed = parseRekordboxXml(readFileSync(xmlPath, 'utf8'));
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

const existing = existsSync(csvPath) ? readFileSync(csvPath, 'utf8') : '';
const previous = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : {};
const { imported, skipped } = convertTracks(parsed, knownTrackIds(previous));

let result;
try {
  result = mergeImport(existing, imported, previous);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
const { report } = result;

console.log(`rekordbox export: ${parsed.length} track(s) read.`);
console.log(`  ${report.added.length} added, ${report.updated.length} updated, ${report.unchanged} unchanged.`);
if (skipped.length > 0) {
  console.log(`  ${skipped.length} skipped (not usable without guessing):`);
  const byReason = {};
  for (const s of skipped) (byReason[s.reason] ??= []).push(s.label);
  for (const [reason, labels] of Object.entries(byReason)) {
    console.log(`    ${labels.length} x ${reason}, e.g. ${labels.slice(0, 3).join('; ')}`);
  }
}
if (report.keptEdits.length > 0) {
  console.log(`  ${report.keptEdits.length} value(s) kept where your CSV differs from rekordbox:`);
  for (const k of report.keptEdits.slice(0, 20)) {
    console.log(`    ${k.id} ${k.field}: kept "${k.csvValue}", rekordbox has "${k.rekordboxValue}" (${k.why})`);
  }
  if (report.keptEdits.length > 20) console.log(`    ...and ${report.keptEdits.length - 20} more`);
}
if (report.missingFromExport.length > 0) {
  console.log(`  ${report.missingFromExport.length} catalog row(s) from rekordbox are no longer in the export (left as they are):`);
  for (const id of report.missingFromExport.slice(0, 20)) console.log(`    ${id}`);
}

if (dryRun) {
  console.log('Dry run: nothing written.');
} else {
  writeFileSync(csvPath, result.csv);
  writeFileSync(statePath, JSON.stringify(result.state, null, 2) + '\n');
  console.log('Wrote data/catalog.csv and data/rekordbox-import-state.json. Next: npm run build:catalog');
}
