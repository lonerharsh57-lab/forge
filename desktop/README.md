# Forge 4.0.0 · desktop and iOS

Offline training and meal journal. This is an unsigned preview. [Windows preview](https://github.com/lonerharsh57-lab/forge/releases/tag/4.0.0-preview.1) · [Build results and simulator artifact](https://github.com/lonerharsh57-lab/forge/actions/runs/50962011457) · [Training methodology](methodology.md)

![Overview with example data](forge-overview.png)

## Install on Windows 10 or 11 x64

1. Export your previous journal to a private JSON file before upgrading. Close Forge.
2. Run forge-setup-4.0.0.exe. The installer is unsigned. Check the download hash against the release you obtained.
3. Launch Forge from Start. The per-user install folder is %LOCALAPPDATA%\Programs\Forge. The desktop app uses a bundled Electron runtime and local resources. No server or separate browser is needed.
4. Settings → Journal & backups supports JSON import from Forge 3 or 4. Use Versions for local recovery. Uninstall in Windows Settings. The uninstall script leaves %APPDATA%\Forge alone. Keep backups before changing Windows accounts or reinstalling the OS.

## Daily use

Choose your display units, equipment, increments, experience, goals and time in Settings. The five-day default is push, pull, legs and abs, recovery, upper, lower with abs, recovery. The dates use device time. Change split for three to six days or choose each weekday. Use Workout → Exercises to edit the selected date, then Repeat this weekday to save a custom routine. Existing sessions retain their exercise lists. Explicit custom lists override the equipment filter.

Use Set to record actual performance. Record one dumbbell for a dumbbell press and assistance for assisted pull-ups. Log bodyweight as zero external load. Mark individual sides, warm-ups and drops. Superset labels pair exercises manually. Use the book icon for cues and personal records. Check your inputs before logging. If unwell, in pain or dizzy, stop training. The app cannot evaluate form or symptoms.

In Nutrition, plan meals ahead and mark food eaten separately. Portions are grams. Verify the preparation state and label. Adjust the example targets before using them. Save a meal as a recipe to reuse it. In Progress, choose a date range and trend. Select a point to open that date. Select a muscle on Physique and compare a prior date.

## Source and builds

Run commands from the desktop folder. Use Node 24 and npm. Windows requires NSIS 3 with makensis on PATH or the MAKENSIS environment variable pointing to its executable.

~~~sh
npm ci
npm test
npm start
npm run dist:win
~~~

The build script creates the x64 unpacked runtime, generates an exact uninstall manifest and compiles setup.nsi. Output goes in release. The NSIS version and package version must be changed together. For the headless Linux renderer test, run in a clean source copy.

~~~sh
npm install --ignore-scripts --no-save @sparticuz/chromium@158.0.1 playwright-core@1.66.1
node ui.test.mjs
~~~

On macOS with Xcode, install XcodeGen and run the following. Open Forge.xcodeproj to select a development team and unique bundle identifier for a device. A signed distribution needs Apple credentials and a distribution icon catalog. The iOS target uses SwiftUI, UIKit, WKWebView and local resources shared with Windows. The simulator target compiled in CI. Installation on an iPhone needs signing.

~~~sh
brew install xcodegen
xcodegen generate
xcodebuild -project Forge.xcodeproj -scheme Forge -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
~~~

The workflow belongs at .github/workflows/forge.yml in the repository root. It defines Linux tests, a Windows installer, an unsigned simulator build and a prerelease for v4 tags. Check the Actions run before relying on any output.

## Architecture and recovery

- engine.js contains schema validation, migration, catalog, plans, coaching, food totals and rank calculations. app.js contains the six views, date selection, edits, import review and charting. anatomy.js shapes the vector paths from assets.js. Local Inter font license is in font.css. Lucide and react-native-body-highlighter licenses accompany the assets.
- main.cjs restricts privileged operations to the main frame. preload.cjs exposes the journal bridge. storage.cjs uses SQLite WAL, FULL synchronization and an immediate transaction for each validated change. The schema is revisions(id INTEGER PRIMARY KEY, saved_at TEXT NOT NULL, contents TEXT NOT NULL, checksum TEXT NOT NULL). Revision contents are complete JSON snapshots with a SHA-256 checksum on plaintext. New Windows revisions and private JPEGs use Electron safeStorage. Older revisions may remain plaintext. The program checks the database and latest revision on open.
- The migration keeps legacy movement IDs 0–30 and food IDs 0–11. Old custom food IDs shift to follow the expanded catalog. Dates and units are preserved. Opening an older journal migrates in memory. A subsequent save writes version 4. Do not downgrade against a converted database.
- Every 50 revisions Windows retains the latest 150 plus the final revision of each prior UTC day. The picker shows the newest 365. ForgeApp.swift uses atomic protected files and keeps the last 150 versions. Uninstalling on iOS can remove its data. Revisions on the same disk cannot protect against device loss. Photos are separate and excluded from exports. Keep originals. Backup JSON is limited to 20 MiB. CSV is a reporting format only.
- Move a JSON export manually through a private cloud folder. Merge adds missing dates and asks which device wins for each conflicting day. Matching custom exercise and food catalogs are required. Merge keeps local settings and recipes. Replace restores the whole incoming journal after confirmation. Exports contain unencrypted personal data. There is no background sync, remote account or remote analytics.

## Test report and boundaries

Nine Node tests passed on Linux including duplicate saves, rollback on abrupt exit, migration, corrupt revision detection, restore, nutrition, split generation, rank changes, all 18 vector regions and recommendation rules. The encryption test uses a test adapter. The offline Chromium integration test passed at 390, 900 and 1440 pixels for navigation, then exercised set entry, edits, deletion, pause, resume, reload, substitutions, a custom day, recipe and meal entry, hydration, bodyweight, muscle selection, split, unit changes and JSON replacement. Screenshots show synthetic data in the renderer. No demo records are seeded into the shipped app.

[Run 2](https://github.com/lonerharsh57-lab/forge/actions/runs/50962011457) passed the Linux tests, iOS simulator compilation and a Windows build. The Windows runner installed its own build, checked for the Forge window and SQLite file, closed the app, uninstalled it and verified that the database remained. The attached release installer was separately packaged on Linux from the same app source. Upgrades with real journals, native dialogs, encryption round trips on Windows, physical photo capture, iOS runtime and device signing remain unverified. Check these before everyday use. The custom food field supports manual barcode lookup only. There are no exercise videos, automated form analysis, or live food database calls. The illustration uses scaled paths, not measured body composition. No guarantee against data loss is possible. Confirm backups restore on a second device before deleting your original data.
