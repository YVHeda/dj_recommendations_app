<img src="public/icons/icon.svg" width="96" height="96" alt="Next Track logo">

# Next Track: DJ next-track assistant

A mobile-first installable web app (PWA) that helps a working DJ pick the next track. You choose what you want to do to the room first (energy up, maintain pace, pull back, singalong, or genre switch), and the app ranks options from your own catalog by harmonic key (Camelot), BPM and energy, with a plain-English reason for each pick.

**Live app:** [https://yvheda.github.io/dj_recommendations_app/](https://yvheda.github.io/dj_recommendations_app/). Anyone can open it, no sign-in needed. It loads the owner's catalog (metadata only, no audio); Settings can switch to a synthetic demo catalog. Your set and settings are saved only in your own browser.

Status: milestones M1 to M5 complete (engine, catalog pipeline with rekordbox importer, mobile UI, install and offline use, BPM and key cross-check). Next: M6, the v0.1.0 release.

## Install on Android
1. Open https://yvheda.github.io/dj_recommendations_app/ in Chrome on your phone.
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
2. `npm run import:rekordbox -- path/to/rekordbox.xml` (add `--dry-run` to preview). Title, artist, mix, BPM (rounded to the nearest whole number), key (converted to Camelot), length, genre and star rating (energy, 1 to 5) are merged into `data/catalog.csv`, one row per version.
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

## Familiarity from Last.fm
Singalong needs familiarity (1 to 5). It is suggested from Last.fm listener counts and only reaches the catalog once you accept it.
1. Get a free API key at https://www.last.fm/api/account/create. Copy `.env.example` to `.env` and fill in `LASTFM_API_KEY`. `.env` is gitignored and the app never sees the key.
2. `npm run familiarity:suggest` looks up every track with no familiarity (`-- --limit 50` for a trial run) and writes `data/familiarity-suggestions.csv`. Doubtful matches (`check`: Last.fm changed the artist or title) are listed first.
3. Edit any `suggested` value you disagree with. Then either type `y` in `accept` for the rows you want and run `npm run familiarity:apply`, or type `n` on the rows you reject and run `npm run familiarity:apply -- --all`.
4. `npm run build:catalog`.

A familiarity already in the catalog is never replaced. Lookups are cached in `data/lastfm-cache.json`. Commit it: then a run on any of your computers only asks Last.fm about tracks no earlier run has seen, and the key is needed only for new tracks. The app itself never needs the key, because accepted values live in `catalog.csv`. Listener thresholds for each level are in `config/familiarity.json`. Listener data from [Last.fm](https://www.last.fm).

## Checking BPM and key against GetSongBPM
rekordbox analyses BPM and key from the audio. It is usually right, but it can land on half or double time, or mix up a key with its relative major or minor. `npm run enrich` asks [GetSongBPM](https://getsongbpm.com) for a second opinion on every track not yet verified, so you can check the disagreements by ear and mark the rest verified. Verified tracks win ties in the ranking and lose the "not yet verified" note.
1. Get a free API key at https://getsongbpm.com/api and add `GETSONGBPM_API_KEY` to `.env`.
2. `npm run enrich` (`-- --limit 50` for a trial run) writes `data/enrichment-suggestions.csv`. Each row shows both sources and grades them:
   - BPM: `agree` (within 1 BPM), `half/double`, `differs`, or `missing` (your catalog has none; GetSongBPM's value is offered).
   - Key: `agree`, `relative` (8A against 8B), `differs`, or `missing`.
   Disagreements and doubtful name matches are listed first.
3. Where they disagree, listen, and type the BPM and key you trust in the `bpm` and `key` columns. Type `y` in `accept` to mark a row verified, or `n` to skip it.
4. `npm run enrich:apply` takes rows marked `y`. `npm run enrich:apply -- --all` also takes unmarked rows, but only where BPM and key both agree.
5. `npm run build:catalog`.

GetSongBPM allows 3,000 calls an hour, so the script makes one call every 1.5 seconds: a first run over about 1,400 tracks takes 35 to 70 minutes (a second call is made when the full artist credit is not found). If the key is blocked for going over the limit, the script stops, keeps what it has, and continues on the next run. A row already verified in the catalog is never changed, and re-imports from rekordbox never change BPM or key on verified rows. Lookups are cached in `data/getsongbpm-cache.json`; commit it so your other computers skip tracks already looked up. BPM and key data from [GetSongBPM](https://getsongbpm.com).
