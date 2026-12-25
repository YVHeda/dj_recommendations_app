# SPEC: DJ Next-Track Assistant (v1)

## 1. Problem and user
The user is a working DJ who mixes harmonically (Camelot), keeps tempo within a few BPM, and programs energy deliberately. Mid-set, he needs fast, explainable options for the next track, organized by what he wants to do to the room, not by an opaque "similar songs" list.

## 2. Product summary
1. User identifies the current track (search the catalog, or enter it manually).
2. App shows a track card: BPM, key, Camelot code, genre, energy, verified marker.
3. App shows a Best next list right away, ranked across all genres (see 5.8). The user can pick a pathway to replace it.
4. Either list shows the top 3 options, expandable to 10, each with a one-line reason.
5. User taps "Played this" to make the chosen track the new current track. History prevents repeats.

## 3. Pathways

| Pathway | Genre rule | Energy rule (candidate minus current, same genre only) | Extra rule |
|---|---|---|---|
| Energy up | same genre | +0.5 to +1 (one star up) | none |
| Maintain pace | same genre | 0 | tightest BPM match preferred |
| Pull back | same genre | -1 to -0.5 (one star down) | none |
| Singalong | same genre | within +/-0.5 | candidate must have `familiarity >= 4` |
| Genre switch | different genre family | none: energy is not compared | wider BPM tolerance, half/double-time allowed |
| Best next (default, not a button) | any genre, closeness scored | within +/-1 for tracks sharing a genre, not compared otherwise | shown before a pathway is chosen (see 5.8) |

Owner decision (Dec 2026): energy is the rekordbox star rating on a 1 to 5 scale, so the ranges above are half the original 1 to 10 ranges. The vocal flag has no source and is not required by any pathway.

Owner decision (Dec 2026): stars are rated **within each genre**. A 5-star hip-hop track is high energy for hip-hop, not equal to a 5-star big room track. So energy is only compared between tracks that share at least one genre (umbrella genres such as EDM do not count unless a track has nothing else). See 5.3.

All ranges live in `config/pathways.json`, not in code. The owner will tune them.

Reference scenario for the genre-switch pathway: moving from Pitbull "Hotel Room Service" into Rihanna "Only Girl (In the World)". Use it as a manual test only after the owner has verified both tracks' metadata. Do not hardcode their BPM or key.

## 4. Data model

`data/catalog.csv` columns (owner-curated; one row per track):

| Column | Type | Notes |
|---|---|---|
| id | string | stable slug, e.g. `artist-title-version` |
| title | string | |
| artist | string | |
| version | string | e.g. Original Mix, Radio Edit. Version matters for BPM, key and duration. |
| bpm | whole number | as played, rounded to the nearest whole number (owner decision, Dec 2026; 127.5 and up becomes 128) |
| bpm_half_double_ok | bool | true if the track can be mixed at half or double its tempo |
| key_camelot | string | `1A` to `12B` |
| duration_sec | integer | |
| genre | string | one or more owner labels. Several genres go in one cell separated by `/`, `,` or `;` (e.g. `EDM/Tech House`); the importer writes them as `EDM, Tech House`, which is also how the app displays them. |
| genre_family | string | coarser grouping used by the genre-switch pathway. Optional: filled from `config/genre-families.json` per genre, so a two-genre track can have two families. Can hold several values like `genre`. |
| energy | integer | 1 to 5, the rekordbox star rating, rated within the track's genre: average energy over the whole track plus crowd energy, with BPM left out. Not comparable across genres. Empty or 0 means unrated: the row is held back from the app. |
| vocal | bool | optional, informational only |
| familiarity | integer | 1 to 5, how recognizable to a general crowd. Optional: unrated tracks are left out of singalong only. Suggested from Last.fm listener counts, confirmed by the owner. |
| verified | bool | true once the owner has checked BPM and key by ear or in software |
| source | string | `owner`, `getsongbpm`, `rekordbox`, etc. |
| notes | string | optional |

`data/catalog.template.csv` has the header only. Do not ship fabricated rows. A synthetic fixture set for tests lives in `tests/fixtures/` with obviously fake titles.

Runtime types: `Track`, `Pathway`, `Recommendation { track, score, reasons[], deltas }`, `SessionState { current, history[] }`.

## 5. Recommendation logic (pure module: `src/engine/`)

### 5.1 Camelot compatibility
Parse `key_camelot` into `(number 1-12, letter A|B)`.

| Relationship | Definition | Default score |
|---|---|---|
| Same | identical code | 1.0 |
| Adjacent | same letter, number +/-1 (wrap 12 to 1) | 0.9 |
| Relative | same number, other letter | 0.9 |
| Energy-boost step | same letter, number +2 (wrap) | 0.5 |
| Diagonal | other letter, number +/-1 | 0.4 |
| Other | everything else | 0.0 |

Setting `keyStrictness`:
- `strict` (default): only Same, Adjacent, Relative are allowed. Everything else is filtered out.
- `relaxed`: also allow Energy-boost step and Diagonal at their scores.

### 5.2 BPM distance with half/double time
`effectiveBpmDistance(a, b)`: if `b.bpm_half_double_ok` or the pathway allows it, compute `min(|a - b|, |a - 2b|, |a - b/2|)`, otherwise `|a - b|`.
- Hard filter: distance <= tolerance. Default tolerance 4 BPM for same-genre pathways, 6 for genre switch. Both configurable in the UI.
- BPM score = `1 - distance / tolerance`, floored at 0.

### 5.3 Energy fit
Applies only when the two tracks share a genre. Let `delta = candidate.energy - current.energy`. Each pathway defines `[min, max]` and a `target`.
- Hard filter: delta within `[min, max]`.
- Energy score: 1.0 at the target, falling in a straight line to `energyEdgeScore` (default 0.5) at the edge of the range.

When the tracks share no genre, their stars cannot be compared: there is no energy filter, the energy score is `energyNotComparableScore` (default 0.75, midway between the best and worst score a comparable track can get), and the reason says energy was not compared. Both values live in `config/scoring.json`.

### 5.4 Pathway-specific score
- Singalong: `familiarity / 5`.
- Best next: genre closeness (see 5.8).
- Other pathways: 1.0 (no extra term).

### 5.5 Combined score
```
score = wKey*keyScore + wBpm*bpmScore + wEnergy*energyScore + wPath*pathScore
```
Default weights: `wKey 0.35, wBpm 0.25, wEnergy 0.25, wPath 0.15`. Candidates already in `history` are excluded. The current track is excluded. Ties break by smaller BPM distance, then by `verified = true`.

### 5.6 Explainability (required)
Every recommendation returns `reasons[]`, plain English, e.g. "Key: 8A to 9A (adjacent)", "BPM: +2 (within 4)", "Energy: +1 (3 to 4)". The UI shows the main reason inline and the rest on expand. No recommendation may be shown without reasons.

### 5.7 Empty results
If a pathway returns fewer than 10 options, show what exists and a hint naming the binding constraint (for example "No same-genre tracks within +/-4 BPM and a compatible key. Try relaxed key mode or add tracks to the catalog.").

### 5.8 Compatible keys and Best next
Owner decision (Dec 2026): the app supports the DJ's own choices instead of deciding everything.
- **Compatible keys.** The playing-now card lists the keys worth mixing into, each with the number of unplayed tracks in it. Two groups:
  - Mixes (the moves scored in 5.1): same key, +1 and -1, relative, +2 energy boost, the two diagonals.
  - Your moves (the owner's): +3, +5 and +7 numbers clockwise on the wheel, same letter. Steps are Camelot numbers, not semitones. These are listed for the DJ to choose and are never used to rank tracks.
  - Example for 8A: 8A, 9A, 7A, 8B, 10A, 9B, 7B, then 11A, 1A, 3A.
- **Tracks in a key.** Tapping a key lists every unplayed track in it, closest BPM first (half/double time only when the track is marked), with the BPM gap and, for tracks sharing a genre, the energy change. No cut-off and no ranking.
- **Best next.** As soon as a track is selected, a ranked list shows without choosing a direction. It uses the normal scoring (5.5) with: any genre allowed, energy change within +/-1 for tracks sharing a genre (not compared otherwise, see 5.3), BPM within 4, and a pathway term for genre closeness (same genre 1, shared family 0.5, different family 0). Choosing a pathway replaces it; tapping the chosen pathway again goes back to it.

## 6. Features in v1

1. **Track input:** search the catalog by title or artist; manual entry form for tracks not in the catalog (BPM, key, genre, genre family, energy, optional familiarity). Manual entries can be saved to the local catalog.
2. **Track card** with a visible "verified / unverified" marker. Editing fields on the card was cut in M3: edits happen in `data/catalog.csv`.
3. **Pathway selector** (five buttons). Before one is chosen, the Best next list shows (5.8).
   Compatible keys on the track card, each tappable to list the tracks in that key (5.8).
4. **Results list:** top 3, "show 10" expander, per-option reasons, BPM/energy deltas, Camelot relationship chip.
5. **Set flow:** "Played this" button, session history, undo last.
6. **Settings:** BPM tolerance, key strictness, weights (advanced), persisted locally.
7. **Catalog import:** load `catalog.json` bundled with the app; allow importing a CSV from the device.
8. **PWA:** installable on Android, works offline, includes a **synthetic** sample catalog so any visitor can try the app.
9. **Footer attribution** link to GetSongBPM if its data is used.

## 7. Explicitly out of v1
- Audio playback or streaming, automatic mixing
- Song recognition from the microphone (v1.1, paid quota, see section 10)
- Live name-based lookup of unknown tracks (v1.1, needs a server-side proxy so the API key stays secret)
- Setlist planning, learning from picks (v2 and v3)

## 8. Milestones and acceptance checks

**M0: Repo scaffold.** Vite + TS + Vitest, `.gitignore`, README stub, `CHANGELOG.md`, Pages deploy workflow. Check: `npm test` and `npm run build` pass; empty app deploys.

**M1: Engine.** Camelot, BPM distance, energy fit, pathway filters, scoring, reasons. Pure functions, no UI.
Checks (unit tests with synthetic fixtures):
- Camelot wrap: 12A and 1A are adjacent; 8A and 8B are relative; 8A and 3A are incompatible in strict mode.
- BPM: 128 vs 64 has distance 0 when half/double is allowed, and 64 when not.
- Each pathway with an energy range excludes same-genre candidates outside it.
- Tracks that share no genre are never filtered or ranked by their stars.
- Singalong never returns a track with `familiarity` below 4 or unrated.
- Genre switch never returns a track in the current genre family.
- History and current track are never returned.
- Every returned recommendation has at least 3 reasons.

**M2: Catalog pipeline.** `build:catalog` validates the CSV (key format, ranges, required fields) and writes `public/catalog.json`. Fails loudly with row numbers on bad data.

**M3: UI.** Mobile-first screens: input, track card, pathway selector, results, history, settings. Check: usable at 360px width; thumb-reachable controls; Best next shows as soon as a track is picked, and choosing a pathway replaces it.

**M4: PWA + offline.** Manifest, icons, service worker. Check: installs on Android Chrome, loads in airplane mode.

**M5: Enrichment script.** `npm run enrich` queries GetSongBPM using `GETSONGBPM_API_KEY` for every unverified track and any track lacking BPM or key, and writes `data/enrichment-suggestions.csv`: a cross-check of rekordbox's BPM and key (agree, half/double, relative key, differs) plus values for gaps. `npm run enrich:apply` marks accepted rows verified. It never writes to verified rows. Check: runs without a key and exits with a clear message. (Owner decision: widened from gap-filling to a cross-check, because the rekordbox importer already supplies BPM and key for every row.)

**M6: Release v0.1.0.** README as product brief (problem, user, what was cut and why, limitations), demo GIF, live link, tagged release.

## 9. v2 and v3 (do not build yet)
- **v2 tuning:** log each shown suggestion set and the track actually played; compute hit rate in top 3 and top 10; adjust weights against the owner's past sets.
- **v3 setlist planner:** user supplies a start track and a target energy curve; the engine searches track sequences (beam search) using the same pathway logic at each step, so sets can be planned ahead.

## 10. Data source notes (verify before relying on them)
- Spotify's audio-features endpoint is closed to new apps (deprecated for apps registered on or after 27 Nov 2024). Do not build on it.
- GetSongBPM: free API, requires a visible backlink, returns BPM and key only (no energy, mood or danceability). Lookups are by name. Tempo values may be listed with half-time or double-time variants, so normalize.
- Recognition APIs: AudD offers a small free allocation (300 requests at signup) then paid; ACRCloud offers a 14-day trial. Treat recognition as a metered, optional feature.
- Rekordbox, Serato and Traktor exports already contain analyzed BPM and key. If the owner uses one, an importer is cheaper than any API. Ask the owner which one before building an importer.

## 11. Open decisions (ask the owner)
1. Catalog source: decided. rekordbox XML export, merged into `data/catalog.csv` by an importer that never overwrites owner-edited or verified fields. Full library, one row per version. Genre families come from a mapping file.
2. Is the first public demo built on a synthetic catalog only? (Default: yes.)
3. v1.1 priority: live name lookup via proxy, or microphone recognition?

## 12. Definition of done for v0.1.0
Owner can install the app on his Android phone, load his own catalog, pick a track, choose a pathway, and get ranked options with reasons, offline. README, changelog, tests and a tagged release are in place.
