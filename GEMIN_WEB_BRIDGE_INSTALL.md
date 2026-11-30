# GEMIN FINANCE Web — one-time iPhone bridge setup

The GitHub Pages Dashboard uses the UI and calculation/workflow functions from `GEMIN FINANCE_LEDGER_FINAL(3).js`.

GitHub Pages cannot access Scriptable's private local files directly. This companion script runs the original SQLite V27 engine locally on the iPhone and returns the result to Safari. Transaction data is not uploaded to this repository.

## One-time setup

1. Open [GEMIN_WEB_BRIDGE.js](https://github.com/BXM7/Gemin-finance-web/blob/main/GEMIN_WEB_BRIDGE.js).
2. Tap **Raw**, then use Select All → Copy.
3. Open Scriptable on the iPhone, create a **new** script named exactly `GEMIN_WEB_BRIDGE`, paste the complete code, and save.
4. Do not replace the existing `Expense` script or the Shortcut notification-queue script.
5. Open [GEMIN FINANCE Dashboard](https://bxm7.github.io/Gemin-finance-web/), go to **More**, and tap **Connect DEV Database**.

## Runtime

- Dashboard commands and confirmations start in the web Dashboard.
- Scriptable opens briefly to read or update the existing DEV SQLite file, then returns to Safari.
- All writes reuse the source's `executeAction()` and `safeSave()` routines, including backup and verification.
- The bridge requires the existing DEV folder, SQLite database, and SQL.js engine. It never creates a DEV database from Stable and never writes to Stable.
- Normal finance actions require SQLite V27 / 16 tables. Schema migrations are offered only for the exact source versions and create a verified DEV backup first.

## Local paths

- `GEMIN_FINANCE_V24_DEV/gemin_finance_v24_dev.sqlite`
- `GEMIN_FINANCE_V24_DEV/sql-wasm-inline.js`

This is a one-time companion installation. The Dashboard remains the place where records are entered, confirmed, searched, edited, cancelled, and deleted.
