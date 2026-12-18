# Next Track: DJ next-track assistant

A mobile-first installable web app (PWA) that helps a working DJ pick the next track. You choose what you want to do to the room first (energy up, maintain pace, pull back, singalong, or genre switch), and the app ranks options from your own catalog by harmonic key (Camelot), BPM and energy, with a plain-English reason for each pick.

Status: milestone M1 (recommendation engine) complete. No UI yet. See [SPEC.md](SPEC.md) for the full v1 plan and [CHANGELOG.md](CHANGELOG.md) for progress.

## Why a web app
- Installs on Android from Chrome and runs on a laptop, from one codebase.
- Works offline once installed, which matters in a booth with no signal.
- No app store review or fees.

## Develop
```
npm install
npm run dev      # local dev server
npm test         # unit tests
npm run build    # production build into dist/
```

## Data
Track metadata comes from the owner's curated catalog (`data/catalog.csv`, template in `data/catalog.template.csv`). The repository contains no audio and no invented track metadata.
