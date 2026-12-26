# Changelog

All notable changes to this project are documented here. Versions follow semantic versioning.

## [Unreleased]

### Security
- The published page has a Content Security Policy: it only runs code, loads files and sends requests from its own site. Links out no longer pass on the page address.
- The deploy workflow is read-only except for the publish step, and its actions are pinned to exact commits.
- A test fails the build if an email address or a computer file path gets into the public catalog files.

### Changed
- Energy is only compared between tracks that share a genre, because the owner's stars are rated within each genre. Before, Genre switch and Best next compared stars across genres, so they dropped or ranked tracks on a difference that has no meaning.
  - Genre switch has no energy rule any more. Best next keeps its one-star rule for tracks sharing a genre.
  - Tracks that share no genre get a neutral energy score (`energyNotComparableScore` in `config/scoring.json`, 0.75), and their reasons say energy was not compared. The one-line summary and the key list leave energy out for them.
- SPEC corrected to match the app: Best next shows before a pathway is chosen, the energy score formula, no repeat penalty, and the 1 to 5 scale in the example reason. The energy field now records how stars are rated.
- New logo: the twelve key numbers of the wheel with one lit, around the skip-to-next symbol. It is in the app header, the home screen icons and the README, and the name is now written "Next Track" everywhere.
- Visual polish: neutral grey surfaces instead of purple, one 4px spacing grid, three type weights, three corner sizes, and one set of line icons for the directions. The compatible keys are equal pads with colour only in a small key tag, and the playing-now card is tighter so the first Best next track shows without scrolling on larger phones for most titles. The start screen shows the full key wheel as a reference. The app icon and browser bar match.
- Website names left in file tags are removed from the catalog (61 tracks), and the rekordbox importer now strips them, so a re-import does not bring them back. Five tracks had only a website name as the artist and now read "Unknown Artist" until the owner fills them in.
- The live app link (https://yvheda.github.io/dj_recommendations_app/) is now in the README and in the repository's About section, so visitors can find it.
- BPM is now a whole number, rounded to the nearest (127.5 and up becomes 128), by the owner's decision. The 156 decimal BPMs in `data/catalog.csv` were rounded (75 up, 81 down), along with the import state, so a re-import does not mistake them for owner edits. The rekordbox importer, the GetSongBPM apply step, CSV loading and manual entry all round the same way (`roundBpm` in `src/catalog/validate.ts`).

### Added
- Compatible keys on the playing-now card (SPEC 5.8): the classic Camelot moves (same, +1, -1, relative, +2, diagonals) and the owner's own moves (+3, +5, +7 on the wheel), each with a count of unplayed tracks. Tapping a key lists every unplayed track in it, closest BPM first, with no ranking.
- Best next: a ranked list shows as soon as a track is picked, before any direction. Any genre may appear; same genre scores highest, shared family next. Picking a direction replaces it, and tapping that direction again goes back.
- Knowledge graph of the code and docs in `graphify-out/` (built with graphify): `GRAPH_REPORT.md` (overview, core functions, communities), `graph.json` (queryable) and `graph.html` (open in a browser). Code is mapped structurally; the six main docs were read by the model. App icons and the font licence were left out. A subagent refreshes it with `/graphify . --update` as development continues (see `CLAUDE.md`).
- M5 BPM and key cross-check against GetSongBPM (`npm run enrich`, `npm run enrich:apply`):
  - Scope changed from SPEC by the owner's decision: the rekordbox importer already supplies BPM and key for every row, so instead of only filling gaps, every unverified track is compared with GetSongBPM and graded (BPM: agree within 1, half/double, differs; key: agree, relative, differs). Gaps are still filled.
  - Review file `data/enrichment-suggestions.csv` (gitignored), disagreements first. The owner types the BPM and key they trust and marks rows; apply writes those and sets `verified`. `--all` only takes unmarked rows where both sources agree. Verified rows are never touched.
  - Key from `GETSONGBPM_API_KEY` in the environment or `.env`, sent in the `X-API-KEY` header; without it the script exits with a clear message. One call every 1.5 seconds to stay under GetSongBPM's 3,000 an hour; on a rate-limit reply the script saves and stops. Failed lookups are not cached. Cache `data/getsongbpm-cache.json` is committed.
  - Endpoint and reply fields checked against https://getsongbpm.com/api. The published key (`key_of`) is used, with Open Key (`open_key`) as a fallback.
  - Credits for GetSongBPM and Last.fm at the foot of the settings sheet, and in the README (GetSongBPM requires the backlink).

### Deferred
- Last.fm familiarity run: to be developed. The owner paused it because Last.fm's sign-up asked for a subscription. Until familiarity is filled, the singalong pathway returns no tracks; the other four pathways are unaffected.

### Fixed
- Last.fm: a lookup that fails (network, rate limit) is no longer cached as "not found"; it shows as `lookup failed` and the next run asks again.
- Last.fm: a match found with only the first artist is graded `check`, not `close`.
- Last.fm: names in non-Latin scripts are compared on their own letters; before, any two of them counted as the same.
- Last.fm: running `familiarity:suggest` again keeps the accept marks and edited suggestions already in the review file.
- rekordbox: a track keeps its catalog id between imports (the state file now records its rekordbox TrackID), so deleting one copy of a duplicated song no longer moves the other copy's edits to the wrong row.
- rekordbox: a `>` inside a title or artist no longer cuts off the rest of the track's data.
- App: each catalog (yours, the demo) keeps its own set, so a look at the demo no longer wipes the played list. Played tracks missing from a newly imported CSV are remembered instead of dropped.
- App: importing a CSV too large for the browser to keep now says so, instead of reporting success and falling back to the built-in catalog.

### Changed
- `data/lastfm-cache.json` is now committed instead of gitignored, so Last.fm lookups carry over between the owner's computers. Saved sorted and indented, keyed "artist | title", so diffs show only what changed.

### Added
- Familiarity suggestions from Last.fm (`npm run familiarity:suggest`, `npm run familiarity:apply`):
  - Offline script; the key comes from `LASTFM_API_KEY` in the environment or `.env`, never the repo or the app.
  - Titles are cleaned before lookup (version tags and feat. credits dropped, remixes kept); the full artist credit is tried, then the first artist.
  - Listener counts map to 1 to 5 by thresholds in `config/familiarity.json`: 5 from 1,500,000 listeners, 4 from 500,000, 3 from 150,000, 2 from 30,000, else 1. These are first guesses, to be tuned once real results are in.
  - Each suggestion is graded `same`, `close`, `check` or `not found` against our artist and title, and written to `data/familiarity-suggestions.csv` for the owner to review. Only accepted rows are copied into the catalog, and an existing familiarity is never replaced.
- M4 install and offline use:
  - Web app manifest (`public/manifest.webmanifest`): standalone, portrait, booth-dark theme.
  - Icons drawn from the Camelot wheel (`public/icons/`): 192, 512 and a maskable 512 for Android's icon shapes. SVG sources included.
  - Service worker (`src/pwa/service-worker.js`) that saves every built file, the catalogs and the fonts on first visit, then serves them from the device. A small plugin in `vite.config.ts` writes the file list and a content-hash version into `dist/sw.js` on each build, so a deploy with new code or a new catalog replaces the old saved copy on the next visit with a connection.
  - Settings shows whether the app is saved for offline use.
- Checked in Chromium: no installability errors, manifest parses, and with the network off the app loads with the session restored, the full catalog, recommendations and fonts.

### Added
- M3 mobile UI (`src/ui/`), vanilla TypeScript:
  - Search by title, artist or version (accents and case ignored).
  - Playing-now card: Camelot wheel with the current key lit and compatible keys glowing (follows strict/relaxed), condensed BPM readout, key name, energy pips, genres (`Tech House, EDM`), verified marker.
  - Pathway bar fixed at the bottom for thumb reach; results only render after a pathway is chosen.
  - Results: top 3, expandable to 10, each with a key chip in the key's colour, a one-line summary (`Adjacent key, +1 BPM, same energy`), the full reasons on expand, and "Played this". Short lists show the engine's hint.
  - Set history with undo and "Start a new set"; session, settings and history persist on the device.
  - Settings: strict/relaxed keys, BPM range for same-genre and genre-switch pathways, score weights, my catalog or demo catalog, CSV import from the device (same validation as the build, errors by row), add a track by hand.
- Archivo variable font self-hosted under `public/fonts/` (SIL Open Font License, `OFL.txt` included), so the app needs no network for fonts.
- 13 UI logic tests (session, settings, search, key display). Browser checks at 360px: manual entry, CSV import (bad and good), HTML in imported data rendered as text, demo switch, reload persistence, keyboard focus.

### Cut from M3
- Editing a catalog track's fields from the track card (SPEC feature 2). Tracks added by hand are saved; catalog edits still happen in `data/catalog.csv`.
- Offline support and install (M4).

### Added
- The owner's real catalog: `data/catalog.csv` imported from rekordbox (1,453 tracks read, 1,398 imported, 55 skipped for no artist, no BPM or no key). 1,373 tracks published to `public/catalog.json`; 25 held back (7 sampler one-shots, 8 with no star rating, 10 tagged only `Other`). All unverified.
- Genre-family mapping in `config/genre-families.json` covering the library's 48 genre labels in 11 families (drafted, then approved by the owner).
- `Throwback` added as an umbrella genre alongside `EDM`. `excludedGenres` (`Sample`) keeps sampler one-shots out.
- `tests/real-catalog.test.ts`: checks every pathway rule for every track in the real catalog.

### Changed
- Umbrella genres are ignored for matching: tracks match on their specific genres, and fall back to umbrella genres only when they have nothing else. `Track` now has `genres` (specific) and `umbrella_genres`; `displayGenres` shows both, specific first. Umbrella genres need no family.

### Added
- Multiple genres per track. A genre cell such as `EDM/Tech House`, `EDM, Tech House` or `EDM; Tech House` is two genres. The rekordbox importer splits on `/`, `,` and `;` and writes `EDM, Tech House`; the app shows genres the same way (`formatGenres`).
- Each genre maps to its family, so a two-genre track can belong to two families. If any of a track's genres has no family in `config/genre-families.json`, the row is held back and the genre is listed by `build:catalog`.
- Pathway rules on genre lists: same genre means at least one genre in common; genre switch means no family in common. Reasons name the shared genre, e.g. `Genre: shares Tech House (EDM, Tech House)`.
- A two-genre track in the synthetic sample catalog.
- Umbrella genres: `config/genre-families.json` now has `families` and `umbrellaGenres` (seeded with `EDM`). Umbrella genres are listed after specific ones, so `EDM/Tech House` displays as `Tech House, EDM`. Applied at build time; the CSV keeps the order rekordbox gave.

### Changed
- `Track.genre` and `Track.genre_family` are now the lists `genres` and `genre_families`. CSV column names are unchanged.
- Family names in `config/genre-families.json` may not contain `/`, `,` or `;` if typed into the CSV `genre_family` column, since those split values there.

### Added
- rekordbox importer: `npm run import:rekordbox -- <export.xml> [--dry-run]` merges a rekordbox collection export into `data/catalog.csv`. Keys are converted to Camelot (classic or alphanumeric notation), star ratings become energy 1 to 5, each version gets its own row. Tracks with no BPM or an unreadable key are skipped and listed.
- Safe re-import: `data/rekordbox-import-state.json` records what the importer last wrote, so values the owner edited in the CSV are kept. BPM and key on verified rows are never changed. Owner-only columns are never touched. Tracks gone from rekordbox are reported, not deleted.
- Genre-family mapping (`config/genre-families.json`, empty until the owner fills it) applied at build time to rows with a blank `genre_family`. `build:catalog` lists the genres that still need a family.
- 35 importer tests on a synthetic rekordbox export (116 total).

### Changed
- A blank `genre` now holds a row back instead of failing the build (rekordbox often has no genre).

### Changed (owner decisions, Dec 2026, overriding the original SPEC)
- Energy is the rekordbox star rating, 1 to 5 (was 1 to 10). Pathway energy ranges halved: energy up +0.5 to +1, maintain 0, pull back -1 to -0.5, singalong +/-0.5, genre switch +/-1. With whole-star ratings each pathway allows one energy step, so energy no longer ranks tracks within a pathway.
- Vocal is optional and no pathway requires it. Singalong qualifies on familiarity 4 or more, and its score is familiarity / 5.
- Rows with no energy (empty or 0 stars) or no genre family are held back from `catalog.json` instead of failing the build. `build:catalog` prints how many and which rows.
- Familiarity is optional. Unrated tracks are left out of singalong only.
- Synthetic sample catalog and test fixtures moved to the 1 to 5 energy scale.

### Added
- M2 catalog pipeline: `npm run build:catalog` validates `data/catalog.csv` (if present) and `data/sample-catalog.csv`, then writes `public/catalog.json` and `public/sample-catalog.json`. Errors list every bad field with its spreadsheet row number and stop the build.
- Validation rules: all columns present (any order), unique slug ids, Camelot keys 1A to 12B, BPM 30 to 300, energy 1 to 10, familiarity whole number 1 to 5, vocal true/false, duration a positive whole number if given. Warns when genre labels differ only in capitals.
- Dependency-free CSV reader (`src/catalog/csv.ts`) that handles quoted fields, line breaks in quotes, CRLF and the Excel byte-order mark. Shared with the in-app CSV import planned for M3.
- Synthetic demo catalog (`data/sample-catalog.csv`, 36 tracks named `Sample Track ...`, source `synthetic`, unverified). Not real tracks.
- 31 catalog tests (78 total).

### Changed
- `npm run dev` and `npm run build` now run `build:catalog` first, so CI validates the catalogs on every push.
- `duration_sec` is optional and may be null (the engine does not use it).
- Empty `bpm_half_double_ok` and `verified` read as false. Empty `vocal` is an error, since false would be a claim about the track.

- M1 engine (`src/engine/`): Camelot parsing and key relationships with strict/relaxed modes, BPM distance with half/double time, energy fit, five pathway filters, weighted scoring, plain-English reasons, and a hint naming the tightest rule when results are short.
- `config/pathways.json` (energy ranges, targets, BPM tolerance, genre rule per pathway) and `config/scoring.json` (weights, key scores, defaults). The owner tunes these without touching code.
- 47 unit tests on synthetic fixtures (`tests/fixtures/tracks.ts`) covering every M1 acceptance check.

### Changed (deviations from SPEC, flagged for owner review)
- Energy score: range edges score 0.5 (`energyEdgeScore`) instead of 0. The SPEC 5.3 formula scores both edges of a +1 to +2 range at 0, which with whole-number energy ratings scores almost every valid candidate at 0.
- Energy targets chosen: energy up +1, pull back -1, others 0. SPEC gave ranges but no targets.
- `repeatPenalty` not implemented: played tracks are excluded outright, so the penalty would always be 0.
- Genre rule is configurable per pathway (`same_genre`, `same_family`, `different_family`). With the SPEC defaults, a track in the same family but a different genre label is reachable from no pathway.

- M0 scaffold: Vite + TypeScript, Vitest, placeholder app, engine module stub, GitHub Pages deploy workflow.
- Project brief (`CLAUDE.md`) and v1 specification (`SPEC.md`).
- Catalog CSV template (`data/catalog.template.csv`), header only.
