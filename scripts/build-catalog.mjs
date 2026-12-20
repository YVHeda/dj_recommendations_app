// npm run build:catalog (milestone M2)
//
// Validates each catalog CSV and writes the JSON the app loads:
//   data/sample-catalog.csv -> public/sample-catalog.json  (synthetic demo, always built)
//   data/catalog.csv        -> public/catalog.json         (owner catalog, built if present)
// Any error stops the build and lists every bad row, with its row number.
// Rows missing energy, genre or genre family are held back (not an error) and counted.
// Blank genre families are filled from config/genre-families.json, and the
// umbrella genres listed there (such as "EDM") are put after specific ones.
//
// The validation logic lives in src/catalog/ (TypeScript). Node 22.18 and
// later run it directly by stripping the type annotations.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatIssue, parseGenreConfig, validateCatalog } from '../src/catalog/index.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const CATALOGS = [
  { input: 'data/sample-catalog.csv', output: 'public/sample-catalog.json', required: true, useMapping: false },
  { input: 'data/catalog.csv', output: 'public/catalog.json', required: false, useMapping: true },
];

const mappingPath = join(root, 'config/genre-families.json');
let genreConfig;
try {
  genreConfig = parseGenreConfig(JSON.parse(readFileSync(mappingPath, 'utf8')));
} catch (e) {
  console.error(`config/genre-families.json: ${e.message}`);
  process.exit(1);
}

let failed = false;

for (const { input, output, required, useMapping } of CATALOGS) {
  const inPath = join(root, input);
  if (!existsSync(inPath)) {
    if (required) {
      console.error(`${input}: not found.`);
      failed = true;
    } else {
      console.log(
        `${input}: not found, skipped. Run npm run import:rekordbox, or copy data/catalog.template.csv to ${input}.`,
      );
    }
    continue;
  }

  const { tracks, errors, warnings, heldBack } = validateCatalog(readFileSync(inPath, 'utf8'), {
    genreFamilies: useMapping ? genreConfig.families : {},
    umbrellaGenres: genreConfig.umbrellaGenres,
    excludedGenres: genreConfig.excludedGenres,
  });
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
    console.log(`${input}: ${heldBack.length} row(s) held back until filled in.`);
    const counts = {};
    for (const h of heldBack) counts[h.message] = (counts[h.message] ?? 0) + 1;
    for (const [reason, n] of Object.entries(counts)) console.log(`  ${n} x ${reason}`);

    const genres = {};
    for (const h of heldBack) for (const g of h.unmappedGenres ?? []) genres[g] = (genres[g] ?? 0) + 1;
    const list = Object.entries(genres).sort((a, b) => b[1] - a[1]);
    if (list.length > 0) {
      console.log(`  Genres with no family in config/genre-families.json (tracks):`);
      for (const [g, n] of list.slice(0, 30)) console.log(`    ${g} (${n})`);
      if (list.length > 30) console.log(`    ...and ${list.length - 30} more`);
    }
  }
}

process.exit(failed ? 1 : 0);
