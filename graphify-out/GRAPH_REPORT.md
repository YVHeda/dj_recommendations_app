# Graph Report - dj_recommendations_app  (2026-12-21)

## Corpus Check
- 49 files · ~72,401 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: (none) 3, .csv 3, .woff2 2)

## Summary
- 471 nodes · 1009 edges · 15 communities (11 shown, 4 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 25 edges (avg confidence: 0.9)
- Token cost: 120,782 input · 0 output

## Graph Freshness
- Built from commit: `352632de`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Familiarity and Enrich Scripts
- Mobile UI and Session
- Recommendation Engine Scoring
- Project Rules and Data Decisions
- Scoring Design and Milestones
- enrich.mjs
- CI Deploy Workflow
- rekordbox Import and Merge
- Package Manifest
- Catalog Build and Import
- TypeScript Config
- Synthetic Test Data
- v1 Features

## God Nodes (most connected - your core abstractions)
1. `startApp()` - 33 edges
2. `recommend()` - 21 edges
3. `suggest()` - 15 edges
4. `suggest()` - 13 edges
5. `parseCsv()` - 13 edges
6. `compilerOptions` - 13 edges
7. `Track` - 12 edges
8. `validateCatalog()` - 12 edges
9. `scripts` - 12 edges
10. `readCatalogRows()` - 11 edges

## Surprising Connections (you probably didn't know these)
- `suggest()` --calls--> `artistCandidates()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/familiarity.ts
- `suggest()` --calls--> `cleanTitle()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/familiarity.ts
- `suggest()` --calls--> `matchQuality()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/familiarity.ts
- `apply()` --calls--> `readCatalogRows()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/merge.ts
- `suggest()` --calls--> `readCatalogRows()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/merge.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Five DJ pathways** - spec_energy_up, spec_maintain_pace, spec_pull_back, spec_singalong, spec_genre_switch [EXTRACTED 1.00]
- **Weighted score components (key, BPM, energy, path)** - spec_combined_score, spec_camelot_compatibility, spec_effective_bpm_distance, spec_energy_fit, spec_singalong [EXTRACTED 1.00]
- **Offline catalog pipeline (import, familiarity, enrich, build)** - changelog_rekordbox_importer, changelog_lastfm_familiarity, changelog_getsongbpm_crosscheck, changelog_build_catalog_validation, claude_offline_data_scripts [INFERRED 0.85]

## Communities (15 total, 4 thin omitted)

### Community 0 - "Familiarity and Enrich Scripts"
Cohesion: 0.07
Nodes (59): apply(), cachePath, [command, ...args], configPath, csvPath, FAILED, field(), flag() (+51 more)

### Community 1 - "Mobile UI and Session"
Cohesion: 0.07
Nodes (65): isKeyAllowed(), keyRelationship(), parseCamelot(), KeyStrictness, Weights, root, energyPips(), esc() (+57 more)

### Community 2 - "Recommendation Engine Scoring"
Cohesion: 0.07
Nodes (49): BpmMatch, bpmScore(), effectiveBpmDistance(), CamelotKey, clockwiseSteps(), RELATIONSHIP_LABELS, relationshipLabel(), RELAXED_ALLOWED (+41 more)

### Community 3 - "Project Rules and Data Decisions"
Cohesion: 0.05
Nodes (38): CHANGELOG, Listener thresholds (config/familiarity.json), Genre-family mapping (config/genre-families.json), data/getsongbpm-cache.json (committed), GetSongBPM BPM and key cross-check (enrich, enrich:apply), Knowledge graph of code and docs added (graphify), data/lastfm-cache.json (committed), Last.fm familiarity suggestions (familiarity:suggest / apply) (+30 more)

### Community 4 - "Scoring Design and Milestones"
Cohesion: 0.06
Nodes (39): Archivo font self-hosted, build:catalog validation with row numbers, Camelot wheel playing-now card, Configurable genre rule per pathway, Dependency-free CSV reader (src/catalog/csv.ts), energyEdgeScore deviation (edges score 0.5), Energy as rekordbox star rating 1 to 5, config/pathways.json and config/scoring.json (+31 more)

### Community 5 - "enrich.mjs"
Cohesion: 0.10
Nodes (35): apply(), cachePath, [command, ...args], csvPath, FAILED, field(), flag(), isNoResult() (+27 more)

### Community 6 - "CI Deploy Workflow"
Cohesion: 0.06
Nodes (33): runs-on, steps, concurrency, cancel-in-progress, group, environment, if, needs (+25 more)

### Community 7 - "rekordbox Import and Merge"
Cohesion: 0.13
Nodes (21): attributes(), convertTracks(), decodeXml(), ENTITIES, formatBpm(), ImportedTrack, MAJOR, MINOR (+13 more)

### Community 8 - "Package Manifest"
Cohesion: 0.07
Nodes (26): devDependencies, typescript@^7.1.2, vite@^8.4.4, vitest@^5.1.2, name, private, scripts, build (+18 more)

### Community 9 - "Catalog Build and Import"
Cohesion: 0.09
Nodes (14): CATALOGS, mappingPath, root, run, args, csvPath, dryRun, { imported, skipped } (+6 more)

### Community 10 - "TypeScript Config"
Cohesion: 0.13
Nodes (14): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, noUnusedLocals, noUnusedParameters (+6 more)

## Knowledge Gaps
- **30 isolated node(s):** `Synthetic demo catalog (data/sample-catalog.csv)`, `v1 features list`, `Listener thresholds (config/familiarity.json)`, `Safe re-import via rekordbox-import-state.json`, `Umbrella genres (EDM, Throwback) ignored for matching` (+25 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 175 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** - run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `Package Manifest` to `Familiarity and Enrich Scripts`, `Mobile UI and Session`, `Recommendation Engine Scoring`, `enrich.mjs`, `rekordbox Import and Merge`?**
  _High betweenness centrality (0.083) - this node is a cross-community bridge._
- **What connects `Synthetic demo catalog (data/sample-catalog.csv)`, `v1 features list`, `Listener thresholds (config/familiarity.json)` to the rest of the system?**
  _30 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Familiarity and Enrich Scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.06559356136820925 - nodes in this community are weakly interconnected._
- **Why does `recommend()` connect `Recommendation Engine Scoring` to `Mobile UI and Session`, `rekordbox Import and Merge`, `Package Manifest`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Should `Mobile UI and Session` be split into smaller, more focused modules?**
  _Cohesion score 0.06666666666666667 - nodes in this community are weakly interconnected._
- **Should `Recommendation Engine Scoring` be split into smaller, more focused modules?**
  _Cohesion score 0.07475678443420379 - nodes in this community are weakly interconnected._
- **Should `Project Rules and Data Decisions` be split into smaller, more focused modules?**
  _Cohesion score 0.05496828752642706 - nodes in this community are weakly interconnected._