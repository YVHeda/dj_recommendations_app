# Next Track: DJ next-track assistant

A mobile-first installable web app (PWA) that helps a working DJ pick the next track. You choose what you want to do to the room first (energy up, maintain pace, pull back, singalong, or genre switch), and the app ranks options from your own catalog by harmonic key (Camelot), BPM and energy, with a plain-English reason for each pick.

Status: milestones M1 (recommendation engine) and M2 (catalog pipeline) complete. No UI yet. See [SPEC.md](SPEC.md) for the full v1 plan and [CHANGELOG.md](CHANGELOG.md) for progress.

## Why a web app
- Installs on Android from Chrome and runs on a laptop, from one codebase.
- Works offline once installed, which matters in a booth with no signal.
- No app store review or fees.

## Develop
```
npm install
npm run dev      # local dev server
npm test         # unit tests
npm run build:catalog  # validate CSVs in data/ and write JSON to public/
npm run build    # production build into dist/ (runs build:catalog first)
```

## Data
Track metadata comes from the owner's curated catalog (`data/catalog.csv`, template in `data/catalog.template.csv`). Run `npm run build:catalog` after editing it: any bad row is reported with its row number. `data/sample-catalog.csv` is a synthetic demo catalog (fake tracks) so the app can be tried without real data. The repository contains no audio and no invented metadata for real tracks.

Requires Node 22.18 or later (the build script runs TypeScript directly).
