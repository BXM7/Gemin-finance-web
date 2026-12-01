# GEMIN FINANCE — Standalone V27 browser port

## Runtime now committed
- `index.html`: existing GEMIN dashboard UI, with the Scriptable deep-link bridge replaced by a local browser dispatch.
- `gemin-db.js`: local SQLite + IndexedDB adapter, import/export, integrity checks, atomic IndexedDB writes, and a pre-write local backup.
- `gemin-sql-operations.js`: SQL operation body extracted from `GEMIN FINANCE_LEDGER_FINAL(4).js` (V27 source).
- `sw.js`: PWA cache includes the standalone runtime.

## Storage and privacy
- SQLite bytes are persisted in this browser's IndexedDB on this device.
- Financial database contents are not written to GitHub or sent to a cloud database.
- The SQL.js runtime is loaded from cdnjs (internet is required the first time it is loaded).
- Use the in-app Backup button regularly. Browser site-data clearing can remove IndexedDB.

## Import
Use **Import DB** and choose a SQLite `.sqlite` or `.db` file. Supported schemas are V24/9 tables, V25/11, V26/15, and V27/16. Import validates SQLite integrity and schema table count before replacing the local database. Migration actions are performed by the source V27 SQL operation engine.

## Important validation status
The repository now has the browser database bridge and source SQL operation layer. It has not yet been end-to-end tested on the user's iPhone/Safari with their real database. Do not treat it as production-verified until import, migration, account CRUD, manual income/expense, transfer, balance adjustment, budget, notification, reports, and backup/restore tests pass on the device.
