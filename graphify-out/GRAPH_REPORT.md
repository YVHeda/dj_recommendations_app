# Graph Report - dj_recommendations_app  (2026-12-21)

## Corpus Check
- 2 files · ~72,134 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 467 nodes · 1003 edges · 15 communities (11 shown, 4 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 25 edges (avg confidence: 0.9)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Familiarity and Enrich Scripts
- Mobile UI and Session
- Recommendation Engine Scoring
- Project Rules and Data Decisions
- Scoring Design and Milestones
- Catalog Validation and Loading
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
4. `parseCsv()` - 13 edges
5. `suggest()` - 13 edges
6. `compilerOptions` - 13 edges
7. `Track` - 12 edges
8. `validateCatalog()` - 12 edges
9. `renderResults()` - 11 edges
10. `readCatalogRows()` - 11 edges

## Surprising Connections (you probably didn't know these)
- `apply()` --calls--> `applyEnrichment()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/enrich.ts
- `suggest()` --calls--> `carryOverEnrichReview()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/enrich.ts
- `suggest()` --calls--> `compareBpm()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/enrich.ts
- `suggest()` --calls--> `compareKey()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/enrich.ts
- `lookup()` --calls--> `parseGetSongBpmReply()`  [EXTRACTED]
  scripts/enrich.mjs → src/catalog/enrich.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Five DJ pathways** - spec_energy_up, spec_maintain_pace, spec_pull_back, spec_singalong, spec_genre_switch [EXTRACTED 1.00]
- **Weighted score components (key, BPM, energy, path)** - spec_combined_score, spec_camelot_compatibility, spec_effective_bpm_distance, spec_energy_fit, spec_singalong [EXTRACTED 1.00]
- **Offline catalog pipeline (import, familiarity, enrich, build)** - changelog_rekordbox_importer, changelog_lastfm_familiarity, changelog_getsongbpm_crosscheck, changelog_build_catalog_validation, claude_offline_data_scripts [INFERRED 0.85]

## Communities (15 total, 4 thin omitted)

### Community 0 - "Familiarity and Enrich Scripts"
Cohesion: 0.06
Nodes (76): apply(), cachePath, [command, ...args], csvPath, FAILED, field(), flag(), isNoResult() (+68 more)

### Community 1 - "Mobile UI and Session"
Cohesion: 0.07
Nodes (64): CamelotKey, clockwiseSteps(), isKeyAllowed(), keyRelationship(), parseCamelot(), RELATIONSHIP_LABELS, RELAXED_ALLOWED, STRICT_ALLOWED (+56 more)

### Community 2 - "Recommendation Engine Scoring"
Cohesion: 0.08
Nodes (44): BpmMatch, bpmScore(), effectiveBpmDistance(), relationshipLabel(), energyScore(), isEnergyInRange(), displayGenres(), formatGenres() (+36 more)

### Community 3 - "Project Rules and Data Decisions"
Cohesion: 0.05
Nodes (38): CHANGELOG, Listener thresholds (config/familiarity.json), Genre-family mapping (config/genre-families.json), data/getsongbpm-cache.json (committed), GetSongBPM BPM and key cross-check (enrich, enrich:apply), Knowledge graph of code and docs added (graphify), data/lastfm-cache.json (committed), Last.fm familiarity suggestions (familiarity:suggest / apply) (+30 more)

### Community 4 - "Scoring Design and Milestones"
Cohesion: 0.06
Nodes (39): Archivo font self-hosted, build:catalog validation with row numbers, Camelot wheel playing-now card, Configurable genre rule per pathway, Dependency-free CSV reader (src/catalog/csv.ts), energyEdgeScore deviation (edges score 0.5), Energy as rekordbox star rating 1 to 5, config/pathways.json and config/scoring.json (+31 more)

### Community 5 - "Catalog Validation and Loading"
Cohesion: 0.08
Nodes (25): GenreConfig, parseGenreConfig(), BPM_MAX, BPM_MIN, CatalogIssue, CatalogResult, Column, COLUMNS (+17 more)

### Community 6 - "CI Deploy Workflow"
Cohesion: 0.06
Nodes (33): runs-on, steps, concurrency, cancel-in-progress, group, environment, if, needs (+25 more)

### Community 7 - "rekordbox Import and Merge"
Cohesion: 0.11
Nodes (23): csvField(), ImportState, KeptEdit, MergeReport, MergeResult, PROTECTED_WHEN_VERIFIED, TRUE_WORDS, attributes() (+15 more)

### Community 8 - "Package Manifest"
Cohesion: 0.10
Nodes (22): devDependencies, typescript@^7.1.2, vite@^8.4.4, vitest@^5.1.2, name, private, scripts, build (+14 more)

### Community 9 - "Catalog Build and Import"
Cohesion: 0.10
Nodes (13): CATALOGS, mappingPath, root, args, csvPath, dryRun, { imported, skipped }, root (+5 more)

### Community 10 - "TypeScript Config"
Cohesion: 0.13
Nodes (14): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, noUnusedLocals, noUnusedParameters (+6 more)

## Knowledge Gaps
- **30 isolated node(s):** `Open: skipped tracks, junk version labels, duplicates`, `Recognition APIs (AudD, ACRCloud)`, `Spotify audio-features closed to new apps`, `Install on Android via Chrome`, `M3: Mobile UI` (+25 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 172 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** - run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `Package Manifest` to `Familiarity and Enrich Scripts`, `Mobile UI and Session`, `Recommendation Engine Scoring`, `Catalog Validation and Loading`, `rekordbox Import and Merge`?**
  _High betweenness centrality (0.082) - this node is a cross-community bridge._
- **What connects `Open: skipped tracks, junk version labels, duplicates`, `Recognition APIs (AudD, ACRCloud)`, `Spotify audio-features closed to new apps` to the rest of the system?**
  _30 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Familiarity and Enrich Scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.057711950970377936 - nodes in this community are weakly interconnected._
- **Why does `recommend()` connect `Recommendation Engine Scoring` to `Mobile UI and Session`, `Catalog Validation and Loading`, `rekordbox Import and Merge`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Should `Mobile UI and Session` be split into smaller, more focused modules?**
  _Cohesion score 0.06963470319634703 - nodes in this community are weakly interconnected._
- **Should `Recommendation Engine Scoring` be split into smaller, more focused modules?**
  _Cohesion score 0.08166969147005444 - nodes in this community are weakly interconnected._
- **Should `Project Rules and Data Decisions` be split into smaller, more focused modules?**
  _Cohesion score 0.05391120507399577 - nodes in this community are weakly interconnected._