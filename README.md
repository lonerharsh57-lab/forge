# forge — training journal

A minimalist, installable strength and nutrition tracker for iPhone and Windows. [Live Forge](https://forge-lift-8db21.lissomecamel4096.chatgpt.site). The hosted app requires an authenticated account and uses a private per-account journal.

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

The local preview uses persistent SQLite with a fixed local test identity and serves localhost only by default. It is for development, never a production server. Production uses a Cloudflare Worker, D1, and trusted platform authentication headers. The build produces the Worker and migration bundle in dist/. The separate root files are the app source; use the build command before starting it. For your own hosting, replace the identity integration with verified authentication; never trust user-supplied identity headers.

## Storage

Every cloud write appends an immutable, account-scoped revision in D1. Compare-and-set prevents concurrent writes from silently overwriting each other. A three-way merge combines independent edits. Concurrent edits to the same data pause sync and allow review and export of both copies. Custom food indexes are treated conservatively. The local journal is saved before syncing, allowing offline edits. Reconnect to sync. The last 50 saved cloud versions are accessible for download and restore, and the device also keeps recovery copies. A pending offline change can still be lost if local browser data is removed before syncing. Backups are strongly recommended. Do not commit real logs or exported backups.

## Training and nutrition

Three- and five-day templates, session overrides, exercise cues, recovery timer, per-set effort logging, meal planning, weight records and daily macros. The profile links to ACSM, Morton et al. and USDA sources and explains the limits. Example targets are editable. XP rewards completed days only. The load progression rule is a heuristic, not a validated medical prescription.

## Verification

`npm test` exercises journal validation, account isolation, optimistic concurrency, version history, duplicate retries, conflict detection, the install manifest and existing workout/macro/rank behaviors. Hosted D1 and device installation still require integration testing.
