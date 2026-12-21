# Graph Report - dj_recommendations_app  (2026-12-21)

## Corpus Check
- 55 files · ~71,932 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: (none) 3, .csv 3, .woff2 2)

## Summary
- 465 nodes · 999 edges · 21 communities (16 shown, 5 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 24 edges (avg confidence: 0.9)
- Token cost: 120,782 input · 0 output

## Community Hubs (Navigation)
- CSV Parsing and Enrichment
- Recommendation Engine Scoring
- Mobile UI and Session
- Familiarity and Enrich Scripts
- CI Deploy Workflow
- Package Manifest
- Catalog Build and Import
- Third-Party Data and Rules
- Scoring Design Decisions
- TypeScript Config
- rekordbox Catalog Source
- PWA Shell and Install
- Key Compatibility and Engine
- Project Process and Stack
- Genre Families
- Catalog Pipeline Spec
- Synthetic Test Data
- v1 Features

## God Nodes (most connected - your core abstractions)
1. `startApp()` - 33 edges
2. `recommend()` - 21 edges
3. `suggest()` - 15 edges
4. `suggest()` - 13 edges
5. `parseCsv()` - 13 edges
6. `compilerOptions` - 13 edges
7. `validateCatalog()` - 12 edges
8. `Track` - 12 edges
9. `scripts` - 11 edges
10. `readCatalogRows()` - 11 edges

## Surprising Connections (you probably didn't know these)
- `suggest()` --calls--> `carryOverEnrichReview()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/enrich.ts
- `suggest()` --calls--> `compareBpm()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/enrich.ts
- `suggest()` --calls--> `compareKey()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/enrich.ts
- `suggest()` --calls--> `proposedValues()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/enrich.ts
- `lookup()` --calls--> `parseGetSongBpmReply()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/enrich.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Five DJ pathways** - spec_energy_up, spec_maintain_pace, spec_pull_back, spec_singalong, spec_genre_switch [EXTRACTED 1.00]
- **Weighted score components (key, BPM, energy, path)** - spec_combined_score, spec_camelot_compatibility, spec_effective_bpm_distance, spec_energy_fit, spec_singalong [EXTRACTED 1.00]
- **Offline catalog pipeline (import, familiarity, enrich, build)** - changelog_rekordbox_importer, changelog_lastfm_familiarity, changelog_getsongbpm_crosscheck, changelog_build_catalog_validation, claude_offline_data_scripts [INFERRED 0.85]

## Communities (21 total, 5 thin omitted)

### Community 0 - "CSV Parsing and Enrichment"
Cohesion: 0.06
Nodes (65): CsvRecord, parseCsv(), applyEnrichment(), BPM_AGREE_WITHIN, BpmStatus, carryOverEnrichReview(), compareBpm(), compareKey() (+57 more)

### Community 1 - "Recommendation Engine Scoring"
Cohesion: 0.07
Nodes (57): BpmMatch, bpmScore(), CamelotKey, clockwiseSteps(), isKeyAllowed(), keyRelationship(), parseCamelot(), RELATIONSHIP_LABELS (+49 more)

### Community 2 - "Mobile UI and Session"
Cohesion: 0.07
Nodes (58): KeyStrictness, PathwayId, Weights, root, energyPips(), esc(), fmtBpm(), KEY_SUMMARY (+50 more)

### Community 3 - "Familiarity and Enrich Scripts"
Cohesion: 0.06
Nodes (52): apply(), cachePath, [command, ...args], csvPath, FAILED, field(), flag(), isNoResult() (+44 more)

### Community 4 - "CI Deploy Workflow"
Cohesion: 0.06
Nodes (33): runs-on, steps, concurrency, cancel-in-progress, group, environment, if, needs (+25 more)

### Community 5 - "Package Manifest"
Cohesion: 0.10
Nodes (22): devDependencies, typescript@^7.1.2, vite@^8.4.4, vitest@^5.1.2, name, private, scripts, build (+14 more)

### Community 6 - "Catalog Build and Import"
Cohesion: 0.10
Nodes (13): CATALOGS, mappingPath, root, args, csvPath, dryRun, { imported, skipped }, root (+5 more)

### Community 7 - "Third-Party Data and Rules"
Cohesion: 0.15
Nodes (15): Listener thresholds (config/familiarity.json), data/getsongbpm-cache.json (committed), GetSongBPM BPM and key cross-check (enrich, enrich:apply), data/lastfm-cache.json (committed), Last.fm familiarity suggestions (familiarity:suggest / apply), Known minor issues (familiarity.mjs, cleanTitle, engines field), Next steps: familiarity run, enrich run, phone check, M6, Open: Last.fm / GetSongBPM terms for public caches (+7 more)

### Community 8 - "Scoring Design Decisions"
Cohesion: 0.14
Nodes (15): Configurable genre rule per pathway, energyEdgeScore deviation (edges score 0.5), Energy as rekordbox star rating 1 to 5, config/pathways.json and config/scoring.json, repeatPenalty not implemented, Owner: DJ HEDA, Combined weighted score, effectiveBpmDistance with half/double time (+7 more)

### Community 9 - "TypeScript Config"
Cohesion: 0.13
Nodes (14): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, noUnusedLocals, noUnusedParameters (+6 more)

### Community 10 - "rekordbox Catalog Source"
Cohesion: 0.20
Nodes (9): Owner's real rekordbox catalog (1,373 published), rekordbox importer (import:rekordbox), Safe re-import via rekordbox-import-state.json, Offline data scripts (import-rekordbox, familiarity, enrich), Open: skipped tracks, junk version labels, duplicates, Open decisions (synthetic demo, v1.1 priority), Out of v1: playback, mic recognition, live lookup, Recognition APIs (AudD, ACRCloud) (+1 more)

### Community 11 - "PWA Shell and Install"
Cohesion: 0.22
Nodes (9): Archivo font self-hosted, M3 mobile UI (src/ui), Service worker with content-hash version (vite.config.ts plugin), Web app manifest and Camelot wheel icons, index.html app shell, Install on Android via Chrome, Explainability: reasons[] required, M3: Mobile UI (+1 more)

### Community 12 - "Key Compatibility and Engine"
Cohesion: 0.22
Nodes (8): Camelot wheel playing-now card, Open: relaxed key mode default for owner, Camelot compatibility scoring, Empty results hint (binding constraint), keyStrictness setting (strict / relaxed), M1: Engine, Recommendation logic (src/engine pure module), Runtime types: Track, Pathway, Recommendation, SessionState

### Community 13 - "Project Process and Stack"
Cohesion: 0.22
Nodes (8): CHANGELOG, CLAUDE.md project brief, Stack: Vite + TypeScript vanilla, Vitest, GitHub Pages, Working agreement (milestone order, changelog, ask before deps), GitHub Pages deploy workflow (build check), HANDOFF: cloud to local session, README: Next Track, DJ Next-Track Assistant (v1 spec)

### Community 14 - "Genre Families"
Cohesion: 0.33
Nodes (6): Genre-family mapping (config/genre-families.json), Multiple genres per track, Umbrella genres (EDM, Throwback) ignored for matching, 11 approved genre families, Genre switch pathway, Reference scenario: Hotel Room Service to Only Girl

### Community 15 - "Catalog Pipeline Spec"
Cohesion: 0.40
Nodes (5): build:catalog validation with row numbers, Dependency-free CSV reader (src/catalog/csv.ts), Held-back rows (no energy, genre or family), catalog.csv data model, M2: Catalog pipeline

## Knowledge Gaps
- **31 isolated node(s):** `Energy up pathway`, `Maintain pace pathway`, `Pull back pathway`, `Runtime types: Track, Pathway, Recommendation, SessionState`, `Empty results hint (binding constraint)` (+26 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 173 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **5 thin communities (<3 nodes) omitted from report** - run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `Package Manifest` to `CSV Parsing and Enrichment`, `Recommendation Engine Scoring`, `Mobile UI and Session`, `Familiarity and Enrich Scripts`?**
  _High betweenness centrality (0.083) - this node is a cross-community bridge._
- **What connects `Energy up pathway`, `Maintain pace pathway`, `Pull back pathway` to the rest of the system?**
  _31 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `CSV Parsing and Enrichment` be split into smaller, more focused modules?**
  _Cohesion score 0.05553923009109609 - nodes in this community are weakly interconnected._
- **Why does `recommend()` connect `Recommendation Engine Scoring` to `CSV Parsing and Enrichment`, `Mobile UI and Session`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Should `Recommendation Engine Scoring` be split into smaller, more focused modules?**
  _Cohesion score 0.06553128470936691 - nodes in this community are weakly interconnected._
- **Should `Mobile UI and Session` be split into smaller, more focused modules?**
  _Cohesion score 0.0741745816372682 - nodes in this community are weakly interconnected._
- **Should `Familiarity and Enrich Scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.06487434248977206 - nodes in this community are weakly interconnected._