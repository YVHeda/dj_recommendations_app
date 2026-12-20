# Next Track: DJ next-track assistant

A mobile-first installable web app (PWA) that helps a working DJ pick the next track. You choose what you want to do to the room first (energy up, maintain pace, pull back, singalong, or genre switch), and the app ranks options from your own catalog by harmonic key (Camelot), BPM and energy, with a plain-English reason for each pick.

Status: milestones M1 to M4 complete (engine, catalog pipeline with rekordbox importer, mobile UI, install and offline use). Next: M5 enrichment.

## Install on Android
1. Open the app's GitHub Pages address in Chrome on your phone.
2. Chrome menu > Add to Home screen (or Install app).
3. Open it once with a connection, then reload. Settings should say "Saved on this device: works with no signal". From then on it works in airplane mode.

After a new deploy, open the app with a connection and reload to get the update. See [SPEC.md](SPEC.md) for the full v1 plan and [CHANGELOG.md](CHANGELOG.md) for progress.

## Why a web app
- Installs on Android from Chrome and runs on a laptop, from one codebase.
- Works offline once installed, which matters in a booth with no signal.
- No app store review or fees.

## Develop
```
npm install
npm run dev      # local dev server
npm test         # unit tests
npm run import:rekordbox -- path/to/rekordbox.xml  # merge a rekordbox export into data/catalog.csv
npm run build:catalog  # validate CSVs in data/ and write JSON to public/
npm run build    # production build into dist/ (runs build:catalog first)
```

## Data
Track metadata comes from the owner's curated catalog (`data/catalog.csv`, template in `data/catalog.template.csv`). Run `npm run build:catalog` after editing it: any bad row is reported with its row number. `data/sample-catalog.csv` is a synthetic demo catalog (fake tracks) so the app can be tried without real data. The repository contains no audio and no invented metadata for real tracks.

Requires Node 22.18 or later (the build script runs TypeScript directly).

## Importing from rekordbox
1. In rekordbox: File > Export Collection in xml format.
2. `npm run import:rekordbox -- path/to/rekordbox.xml` (add `--dry-run` to preview). Title, artist, mix, BPM, key (converted to Camelot), length, genre and star rating (energy, 1 to 5) are merged into `data/catalog.csv`, one row per version.
3. Fill `config/genre-families.json`:
   ```json
   {
     "families": { "House": ["Tech House", "Deep House"] },
     "umbrellaGenres": ["EDM", "Throwback"],
     "excludedGenres": ["Sample"]
   }
   ```
   `families` groups genres for the genre-switch pathway; a value typed in the `genre_family` column of the CSV overrides it. A track tagged `EDM/Tech House` has two genres. `umbrellaGenres` are broad labels shown after the specific one (`Tech House, EDM`) and ignored for matching, so two EDM tracks are not the same genre just for being EDM. `excludedGenres` keep rows out of the app (sampler one-shots).
4. `npm run build:catalog`. Rows with no star rating, genre or genre family are held back from the app and listed, with the genres that still need a family.

Re-importing is safe: a value you changed in the CSV is kept, BPM and key on rows marked `verified` are never changed, and owner-only columns (familiarity, vocal, half/double, notes) are never touched. `data/rekordbox-import-state.json` records what the last import wrote so the importer can tell your edits apart; commit it with the CSV. The XML export itself is gitignored because it contains file paths from your computer.
