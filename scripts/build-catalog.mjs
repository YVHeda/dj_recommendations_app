// npm run build:catalog (milestone M2)
//
// Validates each catalog CSV and writes the JSON the app loads:
//   data/sample-catalog.csv -> public/sample-catalog.json  (synthetic demo, always built)
//   data/catalog.csv        -> public/catalog.json         (owner catalog, built if present)
// Any error stops the build and lists every bad row, with its row number.
// Rows missing energy or genre family are held back (not an error) and counted.
//
// The validation logic lives in src/catalog/ (TypeScript). Node 22.18 and
// later run it directly by stripping the type annotations.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatIssue, validateCatalog } from '../src/catalog/index.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const CATALOGS = [
  { input: 'data/sample-catalog.csv', output: 'public/sample-catalog.json', required: true },
  { input: 'data/catalog.csv', output: 'public/catalog.json', required: false },
];

let failed = false;

for (const { input, output, required } of CATALOGS) {
  const inPath = join(root, input);
  if (!existsSync(inPath)) {
    if (required) {
      console.error(`${input}: not found.`);
      failed = true;
    } else {
      console.log(`${input}: not found, skipped. Copy data/catalog.template.csv to ${input} to start your catalog.`);
    }
    continue;
  }

  const { tracks, errors, warnings, heldBack } = validateCatalog(readFileSync(inPath, 'utf8'));
  for (const w of warnings) console.warn(`${input}: warning: ${formatIssue(w)}`);

  if (errors.length > 0) {
    console.error(`\n${input}: ${errors.length} error(s), nothing written:`);
    for (const e of errors) console.error(`  ${formatIssue(e)}`);
    failed = true;
    continue;
  }

  const outPath = join(root, output);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify({ version: 1, tracks }, null, 2) + '\n');
  const unverified = tracks.filter((t) => !t.verified).length;
  console.log(`${input}: ${tracks.length} track(s), ${unverified} unverified -> ${relative(root, outPath)}`);
  if (heldBack.length > 0) {
    console.log(`${input}: ${heldBack.length} row(s) held back until energy or genre_family is filled in:`);
    for (const h of heldBack.slice(0, 20)) console.log(`  ${formatIssue(h)}`);
    if (heldBack.length > 20) console.log(`  ...and ${heldBack.length - 20} more`);
  }
}

process.exit(failed ? 1 : 0);
