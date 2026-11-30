# GEMIN FINANCE Web — one-time iPhone bridge setup

The GitHub Pages Dashboard is rebuilt from the UI and workflows in `GEMIN FINANCE_LEDGER_FINAL(3).js`.

GitHub Pages cannot directly read Scriptable's private local files. A small Scriptable loader fetches the full bridge code from this repository and runs the original SQLite V27 engine locally on the iPhone. The database itself is never uploaded to GitHub.

## One-time setup on iPhone

1. Open [GEMIN_WEB_BRIDGE.js](https://github.com/BXM7/Gemin-finance-web/blob/main/GEMIN_WEB_BRIDGE.js).
2. Tap **Raw**, then Select All → Copy. This is the small loader, not the full bridge source.
3. Open Scriptable, create a **new** script named exactly `GEMIN_WEB_BRIDGE`, paste the loader, and save.
4. Do not replace the existing `Expense` script or the Shortcut notification-queue script.
5. Open [GEMIN FINANCE Dashboard](https://bxm7.github.io/Gemin-finance-web/), go to **More**, and tap **Connect DEV Database**.

## Runtime and data safety

- Dashboard actions and confirmations start in the web Dashboard.
- Scriptable opens briefly to process the action against the existing local DEV SQLite file, then returns to Safari.
- The full bridge reuses the source's `executeAction()` and `safeSave()` routines, including backup and verification.
- The bridge requires the existing DEV folder, SQLite database, and SQL.js engine. It never calls `prepareDevelopmentCopy()`, never creates or seeds DEV from Stable, and never writes to Stable.
- Normal finance actions require SQLite V27 / 16 tables. Source migrations V25 → V26 and V26 → V27 appear only for the matching DEV version and require confirmation in the Dashboard.

## Local paths used

- `GEMIN_FINANCE_V24_DEV/gemin_finance_v24_dev.sqlite`
- `GEMIN_FINANCE_V24_DEV/sql-wasm-inline.js`

This is a one-time companion setup. After it is installed, the Dashboard remains the place to add, review, edit, confirm, cancel, and delete records.
