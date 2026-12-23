# Handoff: DJ Next-Track Assistant

Written at the end of the cloud session "Grill-me catalog setup" (session `session_015zw93zatJSBspMCFBXBYAD`), branch `claude/gallant-thompson-1okj0b`, before the owner moved to a local session. Read `CLAUDE.md`, `SPEC.md` and `CHANGELOG.md` first, as `CLAUDE.md` requires.

Note on accuracy: the early part of this session (M1 to M3) was compacted. Items below marked *(from compacted summary)* are reconstructed from that summary, not from the original messages. Check them against the code or git history before relying on exact numbers.

## Goal
`next-track` is a mobile-first PWA for a working DJ (the owner, who performs as HEDA). Given the track playing now, it recommends the next track along a pathway the DJ picks first: energy up, maintain pace, pull back, singalong or genre switch. It is both a portfolio project and a tool the owner will use at gigs. The owner must be able to explain every modelling decision in interviews, so the logic stays simple and commented.

This session took the repo from M0 (scaffold) through M5, in SPEC milestone order. M6 (release v0.1.0) is next.

## Decisions made (in order)
1. **Catalog source.** Use the owner's rekordbox library export, not Kaggle or Spotify. Spotify's audio-features endpoint is closed to apps registered after 27 Nov 2024, and Kaggle data is not the owner's library. *(from compacted summary)*
2. **Merging.** The owner said "just merge it in": Claude opens a PR per milestone and merges it itself once the CI `build` check passes, with no PR watching. Reason: the owner is the only editor. This is also saved in Claude Code memory for this repo as `feedback_merge_own_prs.md`.
3. **DJ software.** rekordbox only.
4. **Energy.** Taken from the rekordbox star rating on a 1 to 5 scale ("just scale down to 1-5 along with the stars"). 0 stars means unrated.
5. **Catalog size.** The full library, not a gig crate.
6. **Versions.** A radio edit and an extended mix of the same song are separate rows.
7. **Familiarity (1 to 5).** Suggested from Last.fm listener counts, then confirmed by the owner.
8. **Genre families.** Come from a mapping file, `config/genre-families.json`.
9. **Pipeline.** The importer merges the XML into `data/catalog.csv`, which stays the source of truth. It never overwrites owner-edited fields, or BPM and key on verified rows.
10. **Incomplete rows, option (a).** Rows missing energy, genre or genre family stay in the CSV but are held back from `public/catalog.json`, and the build lists them.
11. **Vocal.** No source ("no need for a comment tag such as vocal or playlist or later manual pass"). `vocal` is an optional, unused column. Singalong needs familiarity of 4 or more, and its path score is familiarity / 5.
12. **Energy ranges halved for the 1 to 5 scale** ("Apply these changes"):

    | Pathway | Range | Target |
    |---|---|---|
    | energy_up | +0.5 to +1 | +1 |
    | maintain_pace | 0 | 0 |
    | pull_back | -1 to -0.5 | -1 |
    | singalong | -0.5 to +0.5 | 0 |
    | genre_switch | -1 to +1 | 0 |

    Recorded in SPEC section 3.
13. **Multiple genres.** "EDM/Tech House" is two genres. They display with specific genres first and umbrella genres last ("Tech House, EDM").
14. **Throwback** is an umbrella genre, like EDM.
15. **Umbrella genres are ignored for matching.** Two EDM tracks are not the "same genre" just for being EDM.
16. **Draft genre families approved** ("Families look fine"). There are 11: House, Mainstage, Techno & Trance, Hard Dance, Bass, Pop, Hip-Hop & R&B, Desi, Latin & Caribbean, Rock, Downtempo. "Sample" is an excluded genre. Splitting Mainstage (Progressive House, Big Room, Electro House) from House was Claude's call, and the owner accepted it.
17. **Public catalog.** The real catalog is committed although the repo is public ("Commit it, public is fine"). The rekordbox XML itself is never committed: it holds local Windows file paths.
18. **M3 UI** built with the frontend-design skill:
    - booth-dark aubergine palette;
    - the Camelot wheel as the main visual, with keys colour-coded;
    - the Archivo font, self-hosted;
    - pathway buttons fixed at the bottom of the screen.

    *(from compacted summary)*
19. **Last.fm cache committed** (`data/lastfm-cache.json`), so lookups carry over between the owner's computers ("needs to be software that can be loaded up on any device that i use").
20. **Review fixes.** All 8 important code-review findings were fixed ("Fix all 8"), in PR #13.
21. **M5 scope.** Widened from gap-filling to a cross-check against GetSongBPM (option "Cross-check"). Reason: the rekordbox import already supplies BPM and key for every row. Recorded in SPEC section 8.
22. **Cloud environment.** Claude created a personal cloud environment named `dj_recommendations_app` that allows `getsongbpm.com`, to read the API docs. The owner approved it at the prompt. It matters only for cloud sessions.

**Deferred or open (not decided):**
- **Publishing third-party data.** Whether Last.fm's API terms allow publishing listener counts in a public repo was not checked: last.fm was unreachable from the cloud. Read https://www.last.fm/api/tos before pushing `data/lastfm-cache.json`. GetSongBPM's terms were read only as far as the mandatory backlink, which is in place. Whether they allow committing `data/getsongbpm-cache.json` publicly is unknown.
- **Listener thresholds** in `config/familiarity.json` are Claude's first guesses, to tune after a real run: 5 from 1,500,000, 4 from 500,000, 3 from 150,000, 2 from 30,000, otherwise 1.
- **SPEC section 11:**
  - Open decision 2 (public demo on a synthetic catalog only) is moot in practice, since the real catalog is public. It was never formally answered.
  - Open decision 3 (v1.1 priority: live name lookup or microphone recognition) is unanswered.

## Open questions
Unanswered from this session:
- Are the Last.fm and GetSongBPM caches allowed in a public repo (see above)?
- Do the listener thresholds hold up after a real Last.fm run? Bollywood and Punjabi tracks are expected to score low because Last.fm's listeners skew Western.

Next round of questions:
1. **M6 deliverables:**
   - Which phone screen recording should the demo GIF show?
   - Should the README product brief name the owner as HEDA?
   - Is `https://yvheda.github.io/dj_recommendations_app/` the live link to publish? It is unverified from the cloud.
2. **Skipped tracks.** The import skips 55 tracks:
   - 29 with no artist, many with "Artist - Title" written in the title field;
   - 25 not analysed (mostly Loopmasters samples);
   - 1 with no key.

   Should the importer split "Artist - Title" titles, or will the owner fix them in rekordbox?
3. **Junk version labels.** Resolved (Dec 2026): the importer drops website names from title, artist and mix. Five tracks now read "Unknown Artist" and need the real artist from the owner.
4. **Duplicates.** 46 duplicate songs get ids with an `-rb<TrackID>` suffix. Remove the duplicates in rekordbox? *(count from compacted summary)*
5. **Key strictness.** The spec's reference transition, Pitbull "Hotel Room Service" (9A) to Rihanna "Only Girl" (11A), is blocked in strict key mode. Should relaxed mode be the default for the owner?
6. **Diagonal keys.** "Diagonal" currently allows both directions (for example 8A to 9B and 8A to 7B). Many DJs use only one. Keep both?
7. **Review files.** `data/familiarity-suggestions.csv` and `data/enrichment-suggestions.csv` are gitignored. Should they be committed so a review can continue on another computer?
8. **Real phone.** Has the app been installed and checked in airplane mode on the owner's Android phone?

## Current state
**Done and merged into `main`:**

| PR | Work |
|---|---|
| #2 | M1 engine |
| #3 | M2 catalog pipeline |
| #4 | 1 to 5 energy and no vocal |
| #5 | rekordbox importer |
| #6 | multi-genre |
| #7 | real catalog |
| #8 | changelog |
| #9 | M3 UI |
| #10 | M4 PWA and offline |
| #11 | Last.fm familiarity |
| #12 | commit Last.fm cache |
| #13 | 8 review fixes |
| #14 | M5 GetSongBPM cross-check |

- `npm test`: 189 tests pass.
- `npm run build` passes.
- CI deploys to GitHub Pages on every merge to `main`.

**Real data:**
- 1,453 tracks in the export.
- 1,398 imported into `data/catalog.csv`.
- 1,373 published to the app; 25 held back.
- Familiarity is blank for every track, so singalong returns nothing. The Last.fm step is deferred (see Next steps).
- Every track is `verified=false` until the GetSongBPM step runs.

**Untested:**
- Live Last.fm and GetSongBPM runs. Both were tested only against stubbed `fetch` replies and unit tests. No keys were available in the cloud.
- Install and offline use on a physical Android phone. Checked only in headless Chromium: no install errors, and it loads offline.
- The live GitHub Pages URL, which was unreachable from the cloud.

**Known minor issues, not fixed:**
- `scripts/familiarity.mjs`:
  - the cache is not saved on Ctrl-C or a key-error exit;
  - a bad `--limit` value silently runs zero tracks.
- `src/catalog/familiarity.ts`: `cleanTitle` cuts a title at a standalone word "feat" or "ft".
- `package.json` has no `engines` field. The scripts need Node 22.18 or later.

**Files that matter most:**
- Engine:
  - `src/engine/recommend.ts` (scoring and filters, commented for a non-engineer)
  - `src/engine/camelot.ts`, `src/engine/bpm.ts`, `src/engine/energy.ts`, `src/engine/genres.ts`
- Config:
  - `config/pathways.json`, `config/scoring.json`
  - `config/genre-families.json`, `config/familiarity.json`
- Catalog pipeline:
  - `src/catalog/validate.ts`, `src/catalog/rekordbox.ts`, `src/catalog/merge.ts`
  - `src/catalog/familiarity.ts`, `src/catalog/enrich.ts`
- Scripts: `scripts/build-catalog.mjs`, `scripts/import-rekordbox.mjs`, `scripts/familiarity.mjs`, `scripts/enrich.mjs`
- UI: `src/ui/app.ts`, `src/ui/session.ts`, `src/ui/data.ts`, `src/ui/wheel.ts`, `src/ui/styles.css`
- PWA: `src/pwa/service-worker.js`, plus the service-worker plugin in `vite.config.ts`
- Data:
  - `data/catalog.csv` and `data/rekordbox-import-state.json` (the state records each row's rekordbox TrackID, so ids stay stable)
  - `data/sample-catalog.csv` (synthetic demo)

## Next steps
1. **Familiarity: to be developed (deferred 2026-12-21).** The owner paused this step because Last.fm's sign-up asked for a subscription. Singalong returns nothing until familiarity is filled, either by this step or by the owner rating tracks in `data/catalog.csv`. When it resumes, on the owner's computer:
   1. Put `LASTFM_API_KEY` in `.env`.
   2. Run `npm run familiarity:suggest`.
   3. Review `data/familiarity-suggestions.csv`.
   4. Run `npm run familiarity:apply` (or `-- --all`), then `npm run build:catalog`.
   5. Check the Last.fm terms, then commit `data/catalog.csv` and `data/lastfm-cache.json`.
   6. Tune `config/familiarity.json` if the levels look off.
2. **BPM and key check:**
   1. Register a GetSongBPM key at https://getsongbpm.com/api, giving the Pages URL as the site (it carries the backlink).
   2. Put `GETSONGBPM_API_KEY` in `.env` and run `npm run enrich`. It makes one call every 1.5 seconds, so a full run takes roughly 35 to 70 minutes.
   3. Review `data/enrichment-suggestions.csv`, then run `npm run enrich:apply` and `npm run build:catalog`.
   4. Commit the CSV and `data/getsongbpm-cache.json`.
3. **Phone check.** Install the Pages URL on the Android phone with Chrome, open it once online, then check it in airplane mode. Try the five pathways on real tracks.
4. **M6, release v0.1.0** (SPEC section 8 and section 12):
   - README rewritten as a product brief: problem, user, what was cut and why, limitations;
   - demo GIF;
   - live link;
   - CHANGELOG `[0.1.0]` section;
   - tag `v0.1.0` and a GitHub release.
5. **Optional cleanup:** the minor issues listed above, and the questions in "Open questions".

## Context to keep
**Hard rules from `CLAUDE.md`:**
- Never invent track metadata. Test fixtures must be synthetic ("Test Track A").
- No API keys in the repo or client code.
- No copyrighted audio.
- GetSongBPM attribution is required in the README and the app footer. Both are done, and the footer is at the bottom of the settings sheet.
- No em dashes anywhere.
- Engine logic stays pure.

**Owner preferences:**
- No em dashes.
- Direct, information-first replies without pleasantries or flattery.
- Merge own PRs once CI passes (decision 2).
- Ask before adding new dependencies. None were added: the CSV parser and the service worker are hand-written.

**Keys:** `LASTFM_API_KEY` and `GETSONGBPM_API_KEY` go in `.env` (gitignored). `.env.example` lists both. The app never sees them.

**Private file:** `data/rekordbox.xml` is gitignored (`data/*.xml`). It holds Windows paths and the owner's username, so never commit it. The cloud copy is lost with the cloud machine; re-export from rekordbox (File > Export Collection in xml format) when needed.

**Runtime:** the scripts run TypeScript through Node's type stripping, so they need Node 22.18 or later. `--env-file-if-exists` needs Node 22.9 or later.

**Commands:**
- `npm run dev`, `npm run build`, `npm test`, `npm run build:catalog`
- `npm run import:rekordbox -- <xml> [--dry-run]`
- `npm run familiarity:suggest` and `npm run familiarity:apply`
- `npm run enrich` and `npm run enrich:apply`

**Hosting:**
- GitHub Pages, with Vite `base: '/dj_recommendations_app/'`.
- Workflow "Test and deploy to GitHub Pages", whose job `build` is the CI check.

**Links relied on:**
- https://getsongbpm.com/api (endpoint `https://api.getsong.co/search/`; fields `tempo`, `key_of`, `open_key`, `artist.name`; 3,000 calls an hour)
- https://www.last.fm/api/account/create (key) and https://www.last.fm/api/tos (terms, not yet read)
- PRs: https://github.com/YVHeda/dj_recommendations_app/pull/2 through https://github.com/YVHeda/dj_recommendations_app/pull/14
