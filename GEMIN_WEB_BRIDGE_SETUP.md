# GEMIN FINANCE Web Dashboard — One-time iPhone Bridge Setup

The web page is generated from the Dashboard HTML/CSS/JavaScript embedded in `GEMIN FINANCE_LEDGER_FINAL(3).js` (BUILD 12.3.0 DEV). The GitHub repository stores application code only; the SQLite database remains in Scriptable Local Storage on the iPhone.

## 1. Install the small Scriptable loader once

1. Open [GEMIN_WEB_BRIDGE.js](https://github.com/BXM7/Gemin-finance-web/blob/main/GEMIN_WEB_BRIDGE.js).
2. Open **Raw** and copy the complete file.
3. In Scriptable, create a new script named exactly `GEMIN_WEB_BRIDGE`.
4. Paste the loader code and save.

The loader downloads and runs `GEMIN_WEB_BRIDGE_CORE.js` from this repository whenever the Dashboard invokes it. You do not need to paste the large Core file into Scriptable.

Do not replace the existing `Expense` script, Queue script, DEV database, or Stable database.

## 2. Connect from the Dashboard

1. Open [GEMIN FINANCE](https://bxm7.github.io/Gemin-finance-web/).
2. Select **More**.
3. In **Local DEV Database**, tap **Connect DEV Database**.
4. Allow iOS to open Scriptable. After the read-only status and current-month Insights are loaded, the Bridge returns to Safari.

The Bridge expects the existing local files:
- `GEMIN_FINANCE_V24_DEV/gemin_finance_v24_dev.sqlite`
- `GEMIN_FINANCE_V24_DEV/sql-wasm-inline.js`

It does not call the DEV bootstrap/copy routine and will not create or seed the DEV database from Stable.

## 3. Dashboard actions

The Dashboard asks for confirmation before write actions. Scriptable then performs the selected operation against the DEV database and returns the result to Safari. All writes go through the original `executeAction()` and `safeSave()` functions, including verified backup, temporary file, integrity checks, and restore-on-failure.

GitHub Pages cannot read Scriptable's private files directly. On iPhone, the local Bridge therefore causes a temporary app switch to Scriptable and returns to Safari; it is not a persistent background service.

## 4. Data and database safety

- Normal Dashboard actions require DEV SQLite V27 / 16 tables.
- Migration actions follow the version checks and migration code from BUILD 12.3.0.
- Stable is not the write target.
- No transaction records or SQLite database are uploaded to GitHub.
