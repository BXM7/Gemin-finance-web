// GEMIN FINANCE — GITHUB DASHBOARD → DEV SQLITE STATUS BRIDGE
// READ-ONLY FIRST CONNECTION.
// Loads the real GitHub Dashboard, intercepts its real Connect DEV Database STATUS request,
// then reads the EXISTING local DEV SQLite using the existing local SQL.js engine.
// NEVER creates folders, copies Stable, migrates, or writes to SQLite.

const DASHBOARD_URL = "https://bxm7.github.io/Gemin-finance-web/";
const DEV_FOLDER = "GEMIN_FINANCE_V24_DEV";
const DEV_DB = "gemin_finance_v24_dev.sqlite";
const ENGINE_FILE = "sql-wasm-inline.js";
const TIMEOUT_SECONDS = 25;

async function showResult(title, message) {
  const alert = new Alert();
  alert.title = title;
  alert.message = String(message);
  alert.addAction("OK");
  await alert.present();
}

function extractParameter(url, key) {
  const q = url.indexOf("?");
  if (q < 0) return null;
  const parts = url.slice(q + 1).split("#")[0].split("&");
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i].indexOf("=");
    const k = p < 0 ? parts[i] : parts[i].slice(0, p);
    if (k === key) {
      const v = p < 0 ? "" : parts[i].slice(p + 1);
      return decodeURIComponent(v.replace(/\+/g, " "));
    }
  }
  return null;
}

async function readOnlyDatabaseStatus(engineSource, databaseBase64) {
  const sqlWeb = new WebView();
  await sqlWeb.loadHTML(
    "<!DOCTYPE html><html><body><script>" +
    engineSource +
    "</script></body></html>"
  );

  const js = `
  void (async function () {
    let db = null;
    try {
      const SQL = await initSqlJs();
      const raw = atob(${JSON.stringify(databaseBase64)});
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      db = new SQL.Database(bytes);

      function rows(sql) {
        const stmt = db.prepare(sql);
        const out = [];
        while (stmt.step()) out.push(stmt.getAsObject());
        stmt.free();
        return out;
      }

      const integrity = rows("PRAGMA integrity_check")[0].integrity_check;
      const version = Number(rows("PRAGMA user_version")[0].user_version);
      const tables = rows(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
      );
      const counts = {};
      for (const item of tables) {
        const safeName = String(item.name).replace(/"/g, '""');
        counts[item.name] = Number(rows('SELECT COUNT(*) AS n FROM "' + safeName + '"')[0].n);
      }

      const accounts = rows(
        "SELECT a.account_id,a.account_name,a.bank_name,a.account_role,a.currency,a.status," +
        "a.opening_balance + COALESCE((SELECT SUM(x.balance_impact) FROM (" +
        "SELECT t.balance_impact FROM transactions t WHERE t.account_id=a.account_id AND t.status='ACTIVE' " +
        "UNION ALL SELECT aa.balance_impact FROM account_adjustments aa WHERE aa.account_id=a.account_id AND aa.status='ACTIVE'" +
        ") x),0) AS current_balance FROM accounts a ORDER BY a.created_at"
      );
      const transactionCount = counts.transactions || 0;
      const accountCount = counts.accounts || 0;

      db.close();
      db = null;
      completion(JSON.stringify({
        ok:true,
        integrity:integrity,
        version:version,
        tables:tables.length,
        counts:counts,
        accountCount:accountCount,
        transactionCount:transactionCount,
        accounts:accounts
      }));
    } catch (error) {
      if (db) { try { db.close(); } catch (_) {} }
      completion(JSON.stringify({ok:false,error:String(error)}));
    }
  })();
  "STARTED";
  `;

  const raw = await sqlWeb.evaluateJavaScript(js, true);
  if (typeof raw !== "string") {
    throw new Error("SQL.js returned an unsupported response type: " + typeof raw);
  }
  return JSON.parse(raw);
}

let capturedAction = null;
let captureError = null;

try {
  const request = new Request(DASHBOARD_URL);
  request.timeoutInterval = TIMEOUT_SECONDS;
  const html = await request.loadString();
  if (!html || html.length < 1000) throw new Error("GitHub Pages returned an empty Dashboard.");

  const web = new WebView();
  web.shouldAllowRequest = navigation => {
    const url = String(navigation.url || "");
    const prefix = "scriptable:///run?scriptName=GEMIN_WEB_BRIDGE";
    if (url.indexOf(prefix) === 0) {
      try {
        const raw = extractParameter(url, "geminAction");
        if (!raw) throw new Error("Connect request has no geminAction.");
        capturedAction = JSON.parse(raw);
      } catch (error) {
        captureError = String(error);
      }
      return false;
    }
    return true;
  };

  await web.loadHTML(html, DASHBOARD_URL);
  await web.present(true);

  if (captureError) throw new Error("Could not read Dashboard action: " + captureError);
  if (!capturedAction) {
    throw new Error("No Connect request was captured. Open this script again and tap Connect DEV Database once.");
  }
  if (capturedAction.type !== "STATUS") {
    throw new Error("Read-only first connection accepts STATUS only. Received: " + capturedAction.type);
  }

  const fm = FileManager.local();
  const docs = fm.documentsDirectory();
  const root = fm.joinPath(docs, DEV_FOLDER);
  const dbPath = fm.joinPath(root, DEV_DB);
  const enginePath = fm.joinPath(root, ENGINE_FILE);

  // Strict read-only path checks. No directory creation or Stable fallback.
  if (!fm.fileExists(root)) throw new Error("Existing DEV folder not found. No folder was created.");
  if (!fm.fileExists(dbPath)) throw new Error("Existing DEV SQLite not found. No database was created.");
  if (!fm.fileExists(enginePath)) throw new Error("Existing DEV SQL.js engine not found. No copy was made.");

  const engineSource = fm.readString(enginePath);
  const databaseBase64 = fm.read(dbPath).toBase64String();
  const status = await readOnlyDatabaseStatus(engineSource, databaseBase64);

  if (!status.ok) throw new Error("DEV SQLite read failed: " + status.error);
  if (status.integrity !== "ok") throw new Error("SQLite integrity check failed: " + status.integrity);

  await showResult(
    "GEMIN DEV DATABASE — READ ONLY",
    "PASS — GitHub Dashboard Connect reached Scriptable and the existing DEV SQLite was read successfully.\n\n" +
    "Schema version: V" + status.version +
    "\nTables: " + status.tables +
    "\nIntegrity: " + status.integrity +
    "\nAccounts: " + status.accountCount +
    "\nTransactions: " + status.transactionCount +
    "\n\nDEV folder: " + DEV_FOLDER +
    "\n\nNo database changes were made. Stable was not accessed."
  );
} catch (error) {
  await showResult(
    "GEMIN DEV STATUS BRIDGE — ERROR",
    String(error) + "\n\nNo SQLite writes, migrations, or Stable copies were performed."
  );
}

Script.complete();
