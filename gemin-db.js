/* GEMIN FINANCE V27 — browser-local database adapter
 * Keeps financial data on this device. No database is uploaded to GitHub.
 * SQL.js is loaded from the pinned CDN; SQLite bytes persist in IndexedDB.
 */
(() => {
  "use strict";
  const DB_NAME = "GEMIN_FINANCE_LOCAL";
  const STORE = "sqlite";
  const KEY = "primary-v27";
  const SQL_JS = "https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-wasm.js";
  const SQL_WASM = "https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-wasm.wasm";
  let SQL = null, db = null, busy = Promise.resolve();

  function openStore() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
    });
  }
  async function readBytes() {
    const idb = await openStore();
    return new Promise((resolve, reject) => {
      const tx = idb.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve(req.result ? new Uint8Array(req.result) : null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => idb.close();
    });
  }
  async function saveBytes(bytes) {
    const idb = await openStore();
    return new Promise((resolve, reject) => {
      const tx = idb.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(bytes, KEY);
      tx.oncomplete = () => { idb.close(); resolve(true); };
      tx.onerror = () => { idb.close(); reject(tx.error || new Error("IndexedDB save failed")); };
      tx.onabort = () => { idb.close(); reject(tx.error || new Error("IndexedDB save aborted")); };
    });
  }
  async function loadEngine() {
    if (SQL) return SQL;
    if (!window.runSourceOperation) {
      await new Promise((resolve, reject) => { const s=document.createElement("script"); s.src="./gemin-sql-operations.js"; s.onload=resolve; s.onerror=()=>reject(new Error("Could not load source SQL operation engine.")); document.head.appendChild(s); });
    }
    if (!window.initSqlJs) {
      await new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = SQL_JS; s.onload = resolve; s.onerror = () => reject(new Error("Could not load SQL.js engine. Connect to the internet and reload."));
        document.head.appendChild(s);
      });
    }
    SQL = await window.initSqlJs({ locateFile: () => SQL_WASM });
    window.GeminSQL = SQL;
    return SQL;
  }
  function queryRows(database, sql, params = []) {
    const st = database.prepare(sql); st.bind(params);
    const out = []; while (st.step()) out.push(st.getAsObject()); st.free(); return out;
  }
  async function ensureLoaded() {
    if (db) return db;
    const engine = await loadEngine(), bytes = await readBytes();
    if (!bytes) throw new Error("ยังไม่มีฐานข้อมูล SQLite ในเครื่อง กรุณานำเข้าไฟล์ฐานข้อมูล GEMIN FINANCE ก่อน");
    db = new engine.Database(bytes);
    const check = queryRows(db, "PRAGMA integrity_check")[0]?.integrity_check;
    if (check !== "ok") { db.close(); db = null; throw new Error("SQLite integrity check failed: " + check); }
    return db;
  }
  async function status() {
    const database = await ensureLoaded();
    const version = Number(queryRows(database, "PRAGMA user_version")[0]?.user_version || 0);
    const tables = queryRows(database, "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").length;
    const counts = {};
    for (const row of queryRows(database, "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")) {
      const safe = String(row.name).replace(/"/g, '""');
      counts[row.name] = Number(queryRows(database, 'SELECT COUNT(*) AS n FROM "' + safe + '"')[0]?.n || 0);
    }
    const hasAdjustments=queryRows(database,"SELECT name FROM sqlite_master WHERE type='table' AND name='account_adjustments'").length>0;
    const impactSQL=hasAdjustments
      ? "(SELECT SUM(x.balance_impact) FROM (SELECT t.balance_impact FROM transactions t WHERE t.account_id=a.account_id AND t.status='ACTIVE' UNION ALL SELECT aa.balance_impact FROM account_adjustments aa WHERE aa.account_id=a.account_id AND aa.status='ACTIVE') x)"
      : "(SELECT SUM(t.balance_impact) FROM transactions t WHERE t.account_id=a.account_id AND t.status='ACTIVE')";
    const accounts = queryRows(database, "SELECT a.account_id,a.account_name,a.bank_name,a.account_role,a.currency,a.opening_balance,a.status,a.opening_balance + COALESCE("+impactSQL+",0) AS current_balance FROM accounts a ORDER BY a.created_at");
    const totals = queryRows(database, "SELECT a.currency,SUM(a.opening_balance + COALESCE("+impactSQL+",0)) AS total FROM accounts a WHERE a.status='ACTIVE' GROUP BY a.currency");
    const transactions = queryRows(database, "SELECT t.*,a.account_name,a.currency,c.category_name FROM transactions t LEFT JOIN accounts a ON a.account_id=t.account_id LEFT JOIN categories c ON c.category_id=t.category_id WHERE t.status='ACTIVE' ORDER BY t.occurred_at DESC LIMIT 100");
    const categories = queryRows(database, "SELECT category_id,category_name,flow_type FROM categories ORDER BY category_name");
    return {version,tables,integrity:"ok",counts,accounts,totals,transactions,allCategories:categories,incomeCategories:categories.filter(x=>x.flow_type==="INCOME"),expenseCategories:categories.filter(x=>x.flow_type==="EXPENSE")};
  }
  async function importDatabase(file) {
    if (!file || !/\\.(sqlite|db)$/i.test(file.name)) throw new Error("เลือกไฟล์ .sqlite หรือ .db เท่านั้น");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const engine = await loadEngine(), candidate = new engine.Database(bytes);
    try {
      const integrity = queryRows(candidate, "PRAGMA integrity_check")[0]?.integrity_check;
      const version = Number(queryRows(candidate, "PRAGMA user_version")[0]?.user_version || 0);
      const names = queryRows(candidate, "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
      if (integrity !== "ok") throw new Error("ไฟล์ฐานข้อมูลไม่ผ่าน integrity_check");
      const expectedTables={24:9,25:11,26:15,27:16};\n      if (expectedTables[version]!==names.length) throw new Error("Schema/table mismatch: V"+version+" / "+names.length+" tables");
      const required = ["accounts","transactions","categories","audit_logs"];
      for (const name of required) if (!names.some(x=>x.name===name)) throw new Error("ฐานข้อมูลไม่มีตาราง " + name);
      if (version === 27 && !names.some(x=>x.name==="account_adjustments")) throw new Error("V27 ต้องมี account_adjustments");
    } finally { candidate.close(); }
    await saveBytes(bytes);
    if (db) db.close(); db = null;
    return status();
  }
  async function exportDatabase() {
    const database = await ensureLoaded();
    const bytes = database.export();
    const blob = new Blob([bytes], {type:"application/x-sqlite3"});
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = "GEMIN_FINANCE_LOCAL_BACKUP.sqlite"; a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    await saveBytes(bytes);
  }
  function encodeBase64(bytes) {
    let binary=""; const step=0x8000;
    for(let i=0;i<bytes.length;i+=step) binary+=String.fromCharCode(...bytes.subarray(i,Math.min(i+step,bytes.length)));
    return btoa(binary);
  }
  function decodeBase64(value) {
    const raw=atob(value), out=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);
    return out;
  }
  async function backupCurrent() {
    const bytes=await readBytes(); if(!bytes)return;
    const idb=await openStore();
    return new Promise((resolve,reject)=>{
      const tx=idb.transaction(STORE,"readwrite");
      tx.objectStore(STORE).put(bytes,"backup-"+new Date().toISOString().replace(/[:.]/g,"-"));
      tx.oncomplete=()=>{idb.close();resolve(true);};
      tx.onerror=()=>{idb.close();reject(tx.error);};
    });
  }
  const READ_ONLY=new Set(["STATUS","GET_TRANSACTION_AUDIT","RATE_PREVIEW","GET_NOTIFICATION_HISTORY","GET_NOTIFICATION_SETTINGS","BUDGET_OVERVIEW","GET_FINANCIAL_INSIGHTS","GET_FINANCIAL_REPORT"]);
  async function dispatch(action) {
    let type=action&&action.type;
    if(type==="IMPORT_DATABASE") return {ok:true,type,status:await importDatabase(action.file)};
    if(type==="EXPORT_DATABASE") { await exportDatabase(); return {ok:true,type,data:{message:"Local SQLite backup exported."}}; }
    if(type==="STATUS"||type==="REFRESH") return {ok:true,type,status:await status()};
    if(type==="OPEN_NOTIFICATION_CENTER") { type="GET_NOTIFICATION_HISTORY"; action={...action,type}; }
    if(type==="GET_TRANSACTION_AUDIT_INLINE") { type="GET_TRANSACTION_AUDIT"; action={...action,type}; }
    const database=await ensureLoaded();
    const bytes=database.export(), input=encodeBase64(bytes);
    const operation={...action,type,created_at:new Date().toISOString()};
    const result=await window.runSourceOperation(input,operation);
    if(!result||result.ok!==true||!result.base64)throw new Error("Source SQL operation returned an invalid result.");
    const nextBytes=decodeBase64(result.base64);
    const engine=await loadEngine(), candidate=new engine.Database(nextBytes);
    try {
      const integrity=queryRows(candidate,"PRAGMA integrity_check")[0]?.integrity_check;
      const version=Number(queryRows(candidate,"PRAGMA user_version")[0]?.user_version||0);
      const tables=queryRows(candidate,"SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").length;
      if(integrity!=="ok")throw new Error("SQLite integrity check failed after "+type);
      const expected={MIGRATE_BUDGET_V25:[25,11],MIGRATE_V26:[26,15],MIGRATE_V27:[27,16]};
      const target=expected[type]||[Number(queryRows(database,"PRAGMA user_version")[0]?.user_version||0),Number(queryRows(database,"SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")[0]?.n||0)];
      if(version!==target[0]||tables!==target[1])throw new Error("Schema verification failed after "+type+": V"+version+" / "+tables+" tables");
    } finally { candidate.close(); }
    if(!READ_ONLY.has(type))await backupCurrent();
    await saveBytes(nextBytes);
    if(db)db.close(); db=null;
    const snapshot=await status();
    const data={...result}; delete data.ok; delete data.base64;
    return {ok:true,type,status:snapshot,data};
  }
  window.GeminDB = {
    dispatch(action) { const run = busy.then(()=>dispatch(action)); busy = run.catch(()=>{}); return run; },
    importDatabase, exportDatabase, status,
    get storageDescription() { return "SQLite + IndexedDB · local device only"; }
  };
})();