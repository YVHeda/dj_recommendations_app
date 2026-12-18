# Changelog

All notable changes to this project are documented here. Versions follow semantic versioning.

## [Unreleased]

### Added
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
