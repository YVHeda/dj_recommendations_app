# CLAUDE.md

Project: DJ Next-Track Assistant (working name: `next-track`)

## What this is
A mobile-first installable web app (PWA, used on Android via Chrome) for a working DJ. Given the track currently playing, it recommends the next track along a pathway the DJ chooses first: energy up, maintain pace, pull back, singalong, or genre switch. Full requirements are in `SPEC.md`. Read it before writing code.

## Owner context
- The owner is a DJ (performs as HEDA) with a business and finance background, building this as a portfolio project and as a tool he will use himself.
- He will read and explain every modeling decision in interviews. Prefer simple, transparent logic over clever logic. Comment the scoring function so a non-engineer can follow it.
- Visible iteration matters. Work on branches, merge via pull request, tag releases (`v0.1.0`, `v0.2.0`), and keep `CHANGELOG.md` current.

## Hard rules
1. **Never invent track metadata.** BPM, key, duration, genre and energy come from a source or from the owner. No hardcoded "example" tracks with made-up numbers. Test fixtures must be clearly synthetic (titles like `Test Track A`).
2. **No API keys in the repo or in client code.** Enrichment runs as an offline script reading keys from environment variables. Keep `.env` in `.gitignore`.
3. **No copyrighted audio in the repo.** Metadata only.
4. **Attribution:** if GetSongBPM data is used, the README and the app footer must link to https://getsongbpm.com (their API terms require it).
5. **No em dashes** in README, docs, UI copy or comments. Use commas, colons or periods.
6. Keep recommendation logic in a pure module with no UI or network imports, so it is unit-testable.

## Stack (default, change only with a reason)
- Vite + TypeScript, no framework for v1 (vanilla TS and small modules)
- Vitest for unit tests
- PWA: web manifest + service worker, offline-capable
- Static hosting on GitHub Pages
- Data: `data/catalog.csv` (owner-curated) compiled to `public/catalog.json` by `scripts/build-catalog`
- Enrichment script: `scripts/enrich` (Node or Python), calls GetSongBPM, writes suggestions for the owner to review. It never overwrites owner-verified fields.
- Offline data scripts (Node 22.18+, run TypeScript from `src/catalog/` directly): `scripts/import-rekordbox.mjs` (rekordbox XML into `data/catalog.csv`), `scripts/familiarity.mjs` (Last.fm familiarity suggestions), `scripts/enrich.mjs` (GetSongBPM BPM and key cross-check). Keys come from `.env`, never the repo.

## Commands (create these in package.json)
- `npm run dev`, `npm run build`, `npm test`, `npm run build:catalog`, `npm run enrich`
- Also: `npm run import:rekordbox`, `npm run familiarity:suggest`, `npm run familiarity:apply`, `npm run enrich:apply`, `npm run graph:update`

## Knowledge graph (graphify)
- `graphify-out/` maps the code and docs: `GRAPH_REPORT.md` (start here), `graph.json`, `graph.html`.
- Use the graph before reading source files, to save tokens: `graphify query "<question>"` for broad questions, and `graphify def NAME`, `graphify callers NAME`, `graphify importers FILE`, `graphify outline FILE` for precise lookups. Then read only the lines they point to.
- Keep it current on every commit pushed to GitHub, so the next prompt always works from an up-to-date graph. Before each push, refresh it and put the refreshed `graphify-out/` in the same commit (or a follow-up commit on the same branch):
  - Code-only commits (most of them): run `npm run graph:update` directly. It uses graphify's own update command, which re-maps changed code with no model calls, so it costs almost nothing. No subagent.
  - Commits that change docs (SPEC, CHANGELOG, README, HANDOFF, CLAUDE.md, index.html): a subagent runs `/graphify . --update`, because reading docs needs the model. Leave out `public/icons/` and `public/fonts/OFL.txt`.
- After a `/graphify` rebuild, replace em dashes in the generated `GRAPH_REPORT.md` and `graph.html` with hyphens (`npm run graph:update` does this itself).
- `graphify-out/.graphify_python` and `.graphify_root` hold local paths and stay gitignored.

## Working agreement
- Start each session by reading `SPEC.md` and `CHANGELOG.md`.
- Build in the milestone order in `SPEC.md`. Do not start a milestone before the previous one passes its acceptance checks.
- Ask the owner before adding paid services or new dependencies beyond the stack above.
- After each milestone: run tests, update `CHANGELOG.md`, and summarize what changed and what was cut.
