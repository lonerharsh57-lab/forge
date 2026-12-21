# forge — training journal

A minimalist, installable strength and nutrition tracker for iPhone and Windows. The hosted app requires an authenticated account and uses a private per-account journal.

## Install

- iPhone: open the hosted app in Safari, share → Add to Home Screen → Open as Web App.
- Windows: open the hosted app in Microsoft Edge, menu → Apps → Install this site as an app.
- Both use the same account. These are progressive web app installs; no App Store or Microsoft Store binary is included.

## Run from source

Install Node.js 22 or newer, then run:

```sh
npm run build
npm test
npm run dev
```

The local preview uses persistent SQLite with a fixed local test identity and serves localhost only by default. It is for development, never a production server. Production uses a Cloudflare Worker, D1, and trusted platform authentication headers. For your own hosting, replace the identity integration with verified authentication; never trust user-supplied identity headers.

## Storage

Every cloud write appends an immutable, account-scoped revision in D1. Compare-and-set prevents concurrent writes from silently overwriting each other. A three-way merge combines independent edits. Concurrent edits to the same data pause sync and allow review and export of both copies. Custom food indexes are treated conservatively. The local journal is saved before syncing, allowing offline edits. Reconnect to sync. The last 50 saved cloud versions are accessible for download and restore, and the device also keeps recovery copies. A pending offline change can still be lost if local browser data is removed before syncing. Backups are strongly recommended. Do not commit real logs or exported backups.

## Training and nutrition

Three- and five-day templates, session overrides, exercise cues, recovery timer, per-set effort logging, meal planning, weight records and daily macros. The profile links to ACSM, Morton et al. and USDA sources and explains the limits. Example targets are editable. XP rewards completed days only. The load progression rule is a heuristic, not a validated medical prescription.

## Verification

`npm test` exercises journal validation, account isolation, optimistic concurrency, version history, duplicate retries, conflict detection, the install manifest and existing workout/macro/rank behaviors. Hosted D1 and device installation still require integration testing.

### Purposeful weekly exercise variation

The five-day template uses different movements on the two upper-body and two lower-body training days, e.g. incline dumbbell press on push day and flat barbell bench press on upper day. The three-day full-body split also uses separate A/B/C sessions. Repeat the same scheduled sessions each week to track progressive overload. Existing saved/custom workouts are not rewritten.

- Kassiano et al. (2022), systematic review of exercise variation: [PubMed 35438660](https://pubmed.ncbi.nlm.nih.gov/35438660/). Planned variation can help regional muscular adaptations and strength but excessive/random rotation may hinder progress.
- ACSM resistance training position stand: [ACSM resistance training guidelines](https://acsm.org/resistance-training-guidelines-update/). Multiple equipment types are effective; there is no established universal hypertrophy advantage for one press type over another.

### Physique avatar

A generic adult male mannequin morphs independently across 14 muscle groups. A primary muscle receives one set credit and an assisting muscle receives half a credit. Two credits within a date unlock one training day for that muscle. Ranks and morphs are gamified consistency measures, not estimates of actual muscle mass, physique, recovery or strength. Missed days do not remove ranks. The display rotates by dragging or using the front/back controls; selecting a muscle shows its rank and qualifying days, and the iron comparison uses the starting shape. No continuous animation, external asset dependency or personal photos are required.

The basemesh and morph targets originate from [MakeHuman community](https://github.com/makehumancommunity/makehuman), released as CC0 core assets. Forge's mapping, mesh packaging and application logic are original. To regenerate the bundled mesh, place the original `base.obj`, `african-male-young.target`, `asian-male-young.target`, `caucasian-male-young.target`, `universal-male-young-minmuscle-averageweight.target`, and `universal-male-young-maxmuscle-averageweight.target` from the MakeHuman core data directory in one folder, install Python with NumPy, then run `python generate-avatar.py path/to/assets physique.json`. The asset is self-contained and included in offline caching.
