# Graph Report - dj_recommendations_app  (2026-12-23)

## Corpus Check
- 51 files · ~75,424 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: (none) 3, .csv 3, .woff2 2)

## Summary
- 516 nodes · 1100 edges · 20 communities (16 shown, 4 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 25 edges (avg confidence: 0.9)
- Token cost: 120,782 input · 0 output

## Graph Freshness
- Built from commit: `ba700686`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Familiarity and Enrich Scripts
- Mobile UI and Session
- Recommendation Engine Scoring
- Last.fm familiarity suggestions (familiarity:suggest / apply)
- Recommendation logic (src/engine pure module)
- catalog/index.ts
- CI Deploy Workflow
- rekordbox.test.ts
- Catalog Build and Import
- TypeScript Config
- Synthetic Test Data
- v1 Features
- Pathways (chosen before results)
- CLAUDE.md project brief
- scripts
- rekordbox importer (import:rekordbox)
- Service worker with content-hash version (vite.config.ts plugin)
- Genre-family mapping (config/genre-families.json)

## God Nodes (most connected - your core abstractions)
1. `startApp()` - 41 edges
2. `recommend()` - 20 edges
3. `suggest()` - 15 edges
4. `Track` - 14 edges
5. `esc()` - 14 edges
6. `suggest()` - 13 edges
7. `compilerOptions` - 13 edges
8. `parseCsv()` - 12 edges
9. `scripts` - 12 edges
10. `keyColor()` - 11 edges

## Surprising Connections (you probably didn't know these)
- `apply()` --calls--> `applyEnrichment()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/enrich.ts
- `lookup()` --calls--> `parseGetSongBpmReply()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/enrich.ts
- `suggest()` --calls--> `carryOverEnrichReview()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/enrich.ts
- `suggest()` --calls--> `compareBpm()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/enrich.ts
- `suggest()` --calls--> `compareKey()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/enrich.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Five DJ pathways** - spec_energy_up, spec_maintain_pace, spec_pull_back, spec_singalong, spec_genre_switch [EXTRACTED 1.00]
- **Weighted score components (key, BPM, energy, path)** - spec_combined_score, spec_camelot_compatibility, spec_effective_bpm_distance, spec_energy_fit, spec_singalong [EXTRACTED 1.00]
- **Offline catalog pipeline (import, familiarity, enrich, build)** - changelog_rekordbox_importer, changelog_lastfm_familiarity, changelog_getsongbpm_crosscheck, changelog_build_catalog_validation, claude_offline_data_scripts [INFERRED 0.85]

## Communities (20 total, 4 thin omitted)

### Community 0 - "Familiarity and Enrich Scripts"
Cohesion: 0.07
Nodes (55): apply(), cachePath, [command, ...args], csvPath, FAILED, field(), flag(), isNoResult() (+47 more)

### Community 1 - "Mobile UI and Session"
Cohesion: 0.06
Nodes (75): CatalogResult, KeyStrictness, PathwayId, Track, Weights, root, ButtonPathway, energyPips() (+67 more)

### Community 2 - "Recommendation Engine Scoring"
Cohesion: 0.08
Nodes (54): BpmMatch, bpmScore(), effectiveBpmDistance(), KeyTrack, tracksInKey(), addSteps(), CamelotKey, clockwiseSteps() (+46 more)

### Community 3 - "Last.fm familiarity suggestions (familiarity:suggest / apply)"
Cohesion: 0.15
Nodes (16): Listener thresholds (config/familiarity.json), data/getsongbpm-cache.json (committed), GetSongBPM BPM and key cross-check (enrich, enrich:apply), data/lastfm-cache.json (committed), Last.fm familiarity suggestions (familiarity:suggest / apply), HANDOFF: cloud to local session, Known minor issues (familiarity.mjs, cleanTitle, engines field), Next steps: familiarity run, enrich run, phone check, M6 (+8 more)

### Community 4 - "Recommendation logic (src/engine pure module)"
Cohesion: 0.13
Nodes (16): build:catalog validation with row numbers, Camelot wheel playing-now card, Dependency-free CSV reader (src/catalog/csv.ts), Held-back rows (no energy, genre or family), M3 mobile UI (src/ui), Open: relaxed key mode default for owner, Camelot compatibility scoring, catalog.csv data model (+8 more)

### Community 5 - "catalog/index.ts"
Cohesion: 0.07
Nodes (59): CsvRecord, parseCsv(), applyEnrichment(), BPM_AGREE_WITHIN, BpmStatus, carryOverEnrichReview(), compareBpm(), compareKey() (+51 more)

### Community 6 - "CI Deploy Workflow"
Cohesion: 0.06
Nodes (35): runs-on, steps, concurrency, cancel-in-progress, group, environment, if, needs (+27 more)

### Community 7 - "rekordbox.test.ts"
Cohesion: 0.06
Nodes (7): vitest, GOOD, HEADER, PRIVATE, config, PATHWAYS, result

### Community 9 - "Catalog Build and Import"
Cohesion: 0.08
Nodes (16): CATALOGS, mappingPath, root, run, args, csvPath, dryRun, { imported, skipped } (+8 more)

### Community 10 - "TypeScript Config"
Cohesion: 0.13
Nodes (14): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, noUnusedLocals, noUnusedParameters (+6 more)

### Community 15 - "Pathways (chosen before results)"
Cohesion: 0.14
Nodes (15): Configurable genre rule per pathway, energyEdgeScore deviation (edges score 0.5), Energy as rekordbox star rating 1 to 5, config/pathways.json and config/scoring.json, repeatPenalty not implemented, Owner: DJ HEDA, Combined weighted score, effectiveBpmDistance with half/double time (+7 more)

### Community 16 - "CLAUDE.md project brief"
Cohesion: 0.20
Nodes (9): CHANGELOG, Knowledge graph of code and docs added (graphify), Knowledge graph (graphify-out: GRAPH_REPORT, graph.json, graph.html), CLAUDE.md project brief, Stack: Vite + TypeScript vanilla, Vitest, GitHub Pages, Working agreement (milestone order, changelog, ask before deps), GitHub Pages deploy workflow (build check), README: Next Track (+1 more)

### Community 17 - "scripts"
Cohesion: 0.09
Nodes (22): devDependencies, typescript@^7.1.2, vite@^8.4.4, vitest@^5.1.2, name, private, scripts, build (+14 more)

### Community 18 - "rekordbox importer (import:rekordbox)"
Cohesion: 0.20
Nodes (9): Owner's real rekordbox catalog (1,373 published), rekordbox importer (import:rekordbox), Safe re-import via rekordbox-import-state.json, Offline data scripts (import-rekordbox, familiarity, enrich), Open: skipped tracks, junk version labels, duplicates, Open decisions (synthetic demo, v1.1 priority), Out of v1: playback, mic recognition, live lookup, Recognition APIs (AudD, ACRCloud) (+1 more)

### Community 21 - "Service worker with content-hash version (vite.config.ts plugin)"
Cohesion: 0.29
Nodes (6): Archivo font self-hosted, Service worker with content-hash version (vite.config.ts plugin), Web app manifest and Camelot wheel icons, index.html app shell, Install on Android via Chrome, M4: PWA and offline

### Community 22 - "Genre-family mapping (config/genre-families.json)"
Cohesion: 0.33
Nodes (6): Genre-family mapping (config/genre-families.json), Multiple genres per track, Umbrella genres (EDM, Throwback) ignored for matching, 11 approved genre families, Genre switch pathway, Reference scenario: Hotel Room Service to Only Girl

## Knowledge Gaps
- **30 isolated node(s):** `Synthetic demo catalog (data/sample-catalog.csv)`, `v1 features list`, `Configurable genre rule per pathway`, `energyEdgeScore deviation (edges score 0.5)`, `repeatPenalty not implemented` (+25 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 196 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** - run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `rekordbox.test.ts` to `Familiarity and Enrich Scripts`, `Mobile UI and Session`, `Recommendation Engine Scoring`, `catalog/index.ts`, `scripts`?**
  _High betweenness centrality (0.090) - this node is a cross-community bridge._
- **What connects `Synthetic demo catalog (data/sample-catalog.csv)`, `v1 features list`, `Configurable genre rule per pathway` to the rest of the system?**
  _30 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Familiarity and Enrich Scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.06557377049180328 - nodes in this community are weakly interconnected._
- **Why does `startApp()` connect `Mobile UI and Session` to `Recommendation Engine Scoring`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Should `Mobile UI and Session` be split into smaller, more focused modules?**
  _Cohesion score 0.060144346431435444 - nodes in this community are weakly interconnected._
- **Should `Recommendation Engine Scoring` be split into smaller, more focused modules?**
  _Cohesion score 0.07960199004975124 - nodes in this community are weakly interconnected._
- **Should `Last.fm familiarity suggestions (familiarity:suggest / apply)` be split into smaller, more focused modules?**
  _Cohesion score 0.14705882352941177 - nodes in this community are weakly interconnected._