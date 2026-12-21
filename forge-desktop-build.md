# forge desktop 3.0

Native Windows desktop installation with a self-contained Electron runtime and local files. Forge does not open or embed the hosted journal website; it works offline after installation and stores the active journal durably using SQLite. It contains the varied training split, set/rep and effort logging, next-set progression, rest timer, meal planning, weight and muscle ranks.

## Install
Run `forge-setup-3.0.0.exe` on Windows 10/11 x64. The installer is unsigned. Installation is per user under `%LOCALAPPDATA%\Programs\Forge`, and creates Start menu and desktop shortcuts. No separate browser, server, or Node.js installation is required.

## Migrate from the hosted app
Open the hosted Forge profile, export backup, then open desktop Forge > settings > import backup and select the JSON file. The current local journal is kept in version history on replacement. No automatic cloud syncing is implemented in this desktop version. Export and copy a backup off-device periodically. Do not upload real journal data to source control.

## Data safety
The per-user database is stored in Electron's userData directory (normally `%APPDATA%\Forge\journal.sqlite`). Each save validates the complete journal, then appends a checksummed SQLite revision in a transaction with WAL and full synchronization. A successful status means the transaction succeeded. Uninstalling only removes program files and shortcuts, never the database. Backups and previous revisions can be recovered using settings. Data is not encrypted at rest.

## Source
- `main.cjs` desktop process and restricted local IPC
- `preload.cjs` narrow renderer bridge
- `storage.cjs` validation, transactions, checksums and version recovery
- `renderer/` original monochrome desktop design, offline journal UI and original scalable 2D muscle map (rank-based illustration, not a measurement of muscle mass)
- `installer/` NSIS installer, uninstaller and build tool
- `tests/` storage and renderer compatibility tests

### Build
Install Node.js 24+ and NSIS 3.x (make `makensis` available on PATH). Use `npm ci`, `npm test` and `npm run dist:win`. For an NSIS installation outside PATH set the `MAKENSIS` environment variable to the compiler path. The output is `release/forge-setup-3.0.0.exe`. Builds are unsigned and the installer should be smoke-tested on Windows before public distribution.

The existing hosted app is separate. The desktop app is not an iOS release; a native iOS release will require a macOS/Xcode build and Apple's signing process.

## Research
Movement variation and progression principles are retained from the existing Forge app. Sources in settings include Kassiano et al. (2022), Saeterbakken et al. (2011), ACSM resistance training guidelines, Morton et al. (2018), and USDA FoodData Central. The rank illustration is deliberately fictional: ranks reward qualifying logged training days, not measured physical changes.
