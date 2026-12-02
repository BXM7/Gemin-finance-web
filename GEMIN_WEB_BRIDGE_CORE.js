// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: red; icon-glyph: sf:wand.and.stars;
// ============================================================
// GEMIN FINANCE V2.4 — INTEGRATED ENTRY ROUTER
// BUILD 12.3.0 DEV — Negative Balance Support | Accounting Rules + Notification Queue Intake
// Shortcut calls this same Scriptable script named: Expense
// Queue is a separate JSON file; finance SQLite schema remains unchanged.
// Accounting: external TRANSFER_OUT = EXPENSE; TRANSFER_IN = INCOME.
// MANUAL_TRANSFER pairs between own accounts affect balances only, not P&L.
// ============================================================

const __shortcutInput = args.shortcutParameter;
const __hasShortcutInput = __shortcutInput !== null &&
  __shortcutInput !== undefined && String(__shortcutInput).length > 0;

if (__hasShortcutInput) {
  // SHORTCUT MODE: persist every notification as PENDING; do not create transactions.
  const __fm = FileManager.local();
  const __docs = __fm.documentsDirectory();
  const __devRoot = __fm.joinPath(__docs, "GEMIN_FINANCE_V24_DEV");
  const __queuePath = __fm.joinPath(__devRoot, "notification_queue.json");
  const __backupDir = __fm.joinPath(__devRoot, "notification_queue_backups");

  function __queueID() {
    return "NQ_" + Date.now() + "_" + Math.random().toString(36).slice(2, 9);
  }
  function __inputText(value) {
    if (typeof value === "string") return value;
    try { return JSON.stringify(value); }
    catch (_) { return String(value); }
  }
  function __extractField(raw, pattern) {
    const m = raw.match(pattern);
    return m ? m[1].trim() : "";
  }
  function __writeQueueSafely(queue) {
    const tempPath = __queuePath + ".tmp";
    const backupPath = __fm.joinPath(__backupDir,
      "notification_queue_" + Date.now() + ".json");
    const serialized = JSON.stringify(queue, null, 2);
    __fm.writeString(tempPath, serialized);
    if (!__fm.fileExists(tempPath) || __fm.readString(tempPath) !== serialized) {
      throw new Error("Queue temporary-file verification failed");
    }
    let movedOld = false;
    try {
      if (__fm.fileExists(__queuePath)) {
        __fm.move(__queuePath, backupPath);
        movedOld = true;
      }
      __fm.move(tempPath, __queuePath);
      if (!__fm.fileExists(__queuePath) || __fm.readString(__queuePath) !== serialized) {
        throw new Error("Queue final-file verification failed");
      }
    } catch (e) {
      if (__fm.fileExists(__queuePath)) __fm.remove(__queuePath);
      if (movedOld && __fm.fileExists(backupPath)) __fm.move(backupPath, __queuePath);
      if (__fm.fileExists(tempPath)) __fm.remove(tempPath);
      throw e;
    }
  }

  try {
    if (!__fm.fileExists(__devRoot)) __fm.createDirectory(__devRoot, true);
    if (!__fm.fileExists(__backupDir)) __fm.createDirectory(__backupDir, true);

    const __raw = __inputText(__shortcutInput);
    let __queue = [];
    if (__fm.fileExists(__queuePath)) {
      const __existing = JSON.parse(__fm.readString(__queuePath));
      if (!Array.isArray(__existing)) throw new Error("Queue file format is invalid; existing file was not changed");
      __queue = __existing;
    }

    const __now = new Date();
    const __entry = {
      queue_id: __queueID(),
      received_at: __now.toISOString(),
      local_received_at: __now.getFullYear() + "-" +
        String(__now.getMonth() + 1).padStart(2, "0") + "-" +
        String(__now.getDate()).padStart(2, "0") + "T" +
        String(__now.getHours()).padStart(2, "0") + ":" +
        String(__now.getMinutes()).padStart(2, "0") + ":" +
        String(__now.getSeconds()).padStart(2, "0"),
      source_app: __extractField(__raw, /^(?:App|Application|Source)\s*:\s*(.+)$/im) || "UNKNOWN",
      title: __extractField(__raw, /^Title\s*:\s*(.+)$/im),
      body: __extractField(__raw, /^(?:Body|Message|Notification)\s*:\s*(.+)$/im),
      raw_text: __raw,
      processing_status: "PENDING",
      transaction_created: false,
      duplicate_protection: false
    };
    __queue.push(__entry); // Deliberately records every Shortcut invocation.
    __writeQueueSafely(__queue);
    // No Alert/UI in Shortcut mode. The Shortcut action remains silent.
    Script.complete();
  } catch (__error) {
    // Throw to Scriptable/Shortcuts so a failed save is not reported as success.
    throw new Error("GEMIN FINANCE Notification Queue: " + String(__error));
  }
} else {
  // APP MODE: launch the original Dashboard, unchanged.

// ============================================================
// GEMIN FINANCE V2.4 — DEVELOPMENT COPY
// BUILD 11.8.2 DEV — DASHBOARD STARTUP TOP FIX | BASE 11.7.2
// ISOLATED DATABASE — NEVER WRITES TO STABLE
// BLUE & WHITE | STRICT FOUR-TAB DASHBOARD | BUDGET INSIDE STATISTICS
// ============================================================

const APP = "GEMIN FINANCE V2.4 — WEB BRIDGE";
const SOURCE_ROOT = "GEMIN_FINANCE_V24";
const ROOT = "GEMIN_FINANCE_V24_DEV";
const DB = "gemin_finance_v24_dev.sqlite";
const ENGINE = "sql-wasm-inline.js";

const fm = FileManager.local();
const documents = fm.documentsDirectory();
const sourceRoot = fm.joinPath(documents, SOURCE_ROOT);
const sourceDBPath = fm.joinPath(sourceRoot, "gemin_finance_v24.sqlite");
const sourceEnginePath = fm.joinPath(sourceRoot, ENGINE);
const root = fm.joinPath(documents, ROOT);
const dbPath = fm.joinPath(root, DB);
const enginePath = fm.joinPath(root, ENGINE);

// Create an isolated Development folder and seed it once from Stable.
// Existing Development data is NEVER overwritten by this bootstrap.
function prepareDevelopmentCopy() {
  if (!fm.fileExists(sourceRoot)) {
    throw new Error("Stable folder not found: " + sourceRoot);
  }
  if (!fm.fileExists(sourceDBPath)) {
    throw new Error("Stable database not found: " + sourceDBPath);
  }
  if (!fm.fileExists(sourceEnginePath)) {
    throw new Error("Stable SQLite engine not found: " + sourceEnginePath);
  }

  if (!fm.fileExists(root)) {
    fm.createDirectory(root, true);
  }

  if (!fm.fileExists(dbPath)) {
    fm.copy(sourceDBPath, dbPath);
    if (!fm.fileExists(dbPath) || !sameData(fm.read(dbPath), fm.read(sourceDBPath))) {
      throw new Error("Development database copy verification failed");
    }
  }

  if (!fm.fileExists(enginePath)) {
    fm.copy(sourceEnginePath, enginePath);
    if (!fm.fileExists(enginePath) || fm.readString(enginePath) !== fm.readString(sourceEnginePath)) {
      throw new Error("Development SQLite engine copy verification failed");
    }
  }
}

function uid(prefix) {
  return prefix + "_" + Date.now() + "_" +
    Math.random().toString(36).slice(2, 8);
}

async function alertBox(title, message) {
  const a = new Alert();
  a.title = title;
  a.message = message;
  a.addAction("OK");
  await a.present();
}

function sameData(a, b) {
  return a.toBase64String() === b.toBase64String();
}

async function runSQL(engineSource, base64, operation) {
  const web = new WebView();

  await web.loadHTML(
    "<!DOCTYPE html><html><body><script>" +
    engineSource +
    "</script></body></html>"
  );

  const js = `
  void (async function () {
    let db = null;
    try {
      const SQL = await initSqlJs();
      const raw = atob(${JSON.stringify(base64)});
      const bytes = new Uint8Array(raw.length);

      for (let i = 0; i < raw.length; i++) {
        bytes[i] = raw.charCodeAt(i);
      }

      db = new SQL.Database(bytes);

      const op = ${JSON.stringify(operation)};

      function rows(sql, params) {
        const stmt = db.prepare(sql);
        stmt.bind(params || []);
        const out = [];

        while (stmt.step()) {
          out.push(stmt.getAsObject());
        }

        stmt.free();
        return out;
      }

      function execute(sql, params) {
        db.run(sql, params || []);
      }

      function makeID(prefix) {
        return prefix + "_" + Date.now() + "_" +
          Math.random().toString(36).slice(2, 8);
      }

      function send(extra) {
        const output = db.export();
        let binary = "";

        for (let i = 0; i < output.length; i++) {
          binary += String.fromCharCode(output[i]);
        }

        db.close();
        db = null;

        completion(JSON.stringify({
          ok: true,
          base64: btoa(binary),
          ...(extra || {})
        }));
      }

      function audit(txID, action, data) {
        execute(
          "INSERT INTO audit_logs " +
          "(audit_id,transaction_id,action,old_data,new_data,changed_at) " +
          "VALUES (?,?,?,?,?,?)",
          [
            makeID("AUD"),
            txID || null,
            action,
            null,
            JSON.stringify(data),
            op.created_at
          ]
        );
      }

      function getAccounts() {
        return rows(
          "SELECT a.account_id,a.account_name,a.bank_name," +
          "a.account_role,a.currency,a.opening_balance,a.status," +
          "a.opening_balance + COALESCE((" +
          "SELECT SUM(x.balance_impact) FROM (" +
          "SELECT t.balance_impact FROM transactions t WHERE t.account_id=a.account_id AND t.status='ACTIVE' " +
          "UNION ALL SELECT aa.balance_impact FROM account_adjustments aa WHERE aa.account_id=a.account_id AND aa.status='ACTIVE'" +
          ") x" +
          "),0) AS current_balance " +
          "FROM accounts a ORDER BY a.created_at",
          []
        );
      }

      function getTotals() {
        return rows(
          "SELECT a.currency,SUM(a.opening_balance + COALESCE((" +
          "SELECT SUM(x.balance_impact) FROM (" +
          "SELECT t.balance_impact FROM transactions t WHERE t.account_id=a.account_id AND t.status='ACTIVE' " +
          "UNION ALL SELECT aa.balance_impact FROM account_adjustments aa WHERE aa.account_id=a.account_id AND aa.status='ACTIVE'" +
          ") x" +
          "),0)) AS total " +
          "FROM accounts a WHERE a.status='ACTIVE' GROUP BY a.currency",
          []
        );
      }

function getExpenseCategories() {
  return rows(
    "SELECT category_id,category_name " +
    "FROM categories " +
    "WHERE flow_type='EXPENSE' " +
    "ORDER BY category_name",
    []
  );
}

      if (op.type === "STATUS") {
        const integrity = rows(
          "PRAGMA integrity_check", []
        )[0].integrity_check;

        const version = rows(
          "PRAGMA user_version", []
        )[0].user_version;

        const tables = rows(
          "SELECT name FROM sqlite_master WHERE type='table' " +
          "AND name NOT LIKE 'sqlite_%'",
          []
        ).length;

        
const names = rows(
  "SELECT name FROM sqlite_master " +
  "WHERE type='table' AND name NOT LIKE 'sqlite_%'",
  []
).map(x => x.name);

const counts = {};

for (const name of names) {
  counts[name] = rows(
    'SELECT COUNT(*) AS n FROM "' +
    name.replace(/"/g, '""') + '"',
    []
  )[0].n;
}

const indexNames = rows(
  "SELECT name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  []
).map(x => x.name);

        const schema = {};
        for (const tableName of ["transactions", "categories", "accounts", "exchange_rates"]) {
          schema[tableName] = rows(
            'PRAGMA table_info("' + tableName + '")', []
          ).map(c => ({
            name:c.name,
            type:c.type,
            notnull:c.notnull,
            default_value:c.dflt_value,
            primary_key:c.pk
          }));
        }

        const categoryFlows = rows(
          "SELECT flow_type,category_id,category_name " +
          "FROM categories ORDER BY flow_type,category_name", []
        );

        const rateSamples = rows(
          "SELECT from_currency,to_currency,exchange_rate,rate_source,effective_date " +
          "FROM exchange_rates ORDER BY effective_date DESC,created_at DESC LIMIT 20", []
        );

        send({
          integrity,
          version,
          tables,
          counts,
          tableNames:names,
          indexNames,
          schema,
          categoryFlows,
          rateSamples,
          accounts: getAccounts(),
          totals: getTotals(),
          expenseCategories: getExpenseCategories(),
          incomeCategories: rows(
            "SELECT category_id,category_name FROM categories " +
            "WHERE flow_type='INCOME' ORDER BY category_name", []
          ),
          allCategories: rows(
            "SELECT category_id,category_name,flow_type FROM categories " +
            "ORDER BY flow_type,category_name", []
          ),
          transactions: rows(
            "SELECT * FROM transactions ORDER BY occurred_at DESC",
            []
          )
        });

        return;
      }

      // READ-ONLY TRANSACTION DETAIL + AUDIT HISTORY — BUILD 09.8
      if (op.type === "GET_TRANSACTION_AUDIT") {
        const txID = String(op.transaction_id || "");
        if (!txID) throw new Error("ไม่พบรหัสรายการ");
        const transaction = rows(
          "SELECT t.*, a.account_name, a.bank_name, c.category_name " +
          "FROM transactions t LEFT JOIN accounts a ON a.account_id=t.account_id " +
          "LEFT JOIN categories c ON c.category_id=t.category_id " +
          "WHERE TRIM(CAST(t.transaction_id AS TEXT))=TRIM(?)", [txID]
        )[0];
        if (!transaction) {
          const available = rows(
            "SELECT transaction_id,description FROM transactions " +
            "ORDER BY occurred_at DESC LIMIT 8", []
          );
          throw new Error(
            "ไม่พบรายการธุรกรรมใน DEV Database. Requested ID: " + txID +
            ". Recent IDs: " + available.map(x=>String(x.transaction_id||"")).join(" | ")
          );
        }
        const auditHistory = rows(
          "SELECT audit_id,transaction_id,action,old_data,new_data,changed_at " +
          "FROM audit_logs WHERE transaction_id=? ORDER BY changed_at ASC,audit_id ASC",
          [txID]
        );
        send({transaction, audit_history:auditHistory});
        return;
      }

      function getRate(currency, purpose, date) {
        if (currency === "LAK") {
          return {
            rate:1,
            source:"LAK_BASE",
            rate_id:null,
            effective_date:date
          };
        }

        let found = [];

        // Source foreign currency: Manual Buying first.
        if (purpose === "SOURCE") {
          found = rows(
            "SELECT rate_id,exchange_rate,rate_source,effective_date " +
            "FROM exchange_rates WHERE from_currency=? AND to_currency='LAK' " +
            "AND effective_date<=? AND rate_source LIKE 'MANUAL_BUYING:%' " +
            "ORDER BY effective_date DESC,created_at DESC LIMIT 1",
            [currency, date]
          );
        }

        // Destination foreign currency: Online Reference only.
        // Source currency falls back to Online if no Manual Buying exists.
        if (!found.length) {
          found = rows(
            "SELECT rate_id,exchange_rate,rate_source,effective_date " +
            "FROM exchange_rates WHERE from_currency=? AND to_currency='LAK' " +
            "AND effective_date<=? AND rate_source LIKE 'ONLINE:%' " +
            "ORDER BY effective_date DESC,created_at DESC LIMIT 1",
            [currency, date]
          );
        }

        if (!found.length || !(Number(found[0].exchange_rate) > 0)) {
          throw new Error(
            "ไม่มีเรต " + currency + " ที่ใช้ได้ ณ วันที่ " + date +
            " — ระบบไม่อนุญาตให้ใช้เรต 1.00 แทน"
          );
        }

        return {
          rate:Number(found[0].exchange_rate),
          source:found[0].rate_source,
          rate_id:found[0].rate_id,
          effective_date:found[0].effective_date
        };
      }

      // ======================================================
      // V26 BUDGET EVENT ENGINE — MANUAL TRANSACTION HOOKS
      // Events are written inside the caller's SQLite transaction.
      // Push scheduling is deliberately deferred until after commit.
      // ======================================================
      function currentLocalPeriod() {
        const now = new Date();
        return {year:now.getFullYear(), month:now.getMonth()+1,
          period:String(now.getFullYear())+"-"+String(now.getMonth()+1).padStart(2,"0")};
      }

      function expenseContribution(tx, categoryID, period) {
        if (!tx || tx.status === "CANCELLED" || tx.direction !== "OUT" ||
            tx.report_class !== "EXPENSE" || tx.source_app === "MANUAL_TRANSFER") return 0;
        const txPeriod = String(tx.occurred_at || "").slice(0,7);
        if (txPeriod !== period) return 0;
        if (categoryID === null ? tx.category_id != null : String(tx.category_id || "") !== String(categoryID)) return 0;
        return Number(tx.amount_lak) || 0;
      }

      function createBudgetEventsForChange(beforeTx, afterTx, cycleID) {
        // V26 alerts are live-month only. Historical edits recalculate reports,
        // but must never send stale notifications for a previous month.
        const live = currentLocalPeriod();
        const oldPeriod = beforeTx && String(beforeTx.occurred_at || "").slice(0,7);
        const newPeriod = afterTx && String(afterTx.occurred_at || "").slice(0,7);
        const periods = [oldPeriod,newPeriod].filter((x,i,a)=>x && a.indexOf(x)===i);
        if (!periods.includes(live.period)) return {created:0,group_id:null};

        const relevant = [beforeTx,afterTx].filter(Boolean);
        if (!relevant.some(tx=>tx.direction === "OUT" && tx.report_class === "EXPENSE" && tx.source_app !== "MANUAL_TRANSFER"))
          return {created:0,group_id:null};

        const scopeMap = new Map();
        for (const tx of relevant) {
          if (tx.direction !== "OUT" || tx.report_class !== "EXPENSE" || tx.source_app === "MANUAL_TRANSFER") continue;
          const period = String(tx.occurred_at || "").slice(0,7);
          if (period !== live.period) continue;
          const key = period + "|" + (tx.category_id == null ? "__UNCATEGORIZED__" : String(tx.category_id));
          if (!scopeMap.has(key)) scopeMap.set(key,{period,category_id:tx.category_id == null ? null : String(tx.category_id)});
        }

        const cycle = String(cycleID || op.processing_cycle_id || makeID("PC"));
        let group = rows("SELECT * FROM notification_groups WHERE processing_cycle_id=?",[cycle])[0];
        let created = 0;
        const pendingEvents = [];
        for (const scope of scopeMap.values()) {
          const [year,month] = scope.period.split("-").map(Number);
          const afterSpentRow = rows(
            "SELECT COALESCE(SUM(amount_lak),0) AS total FROM transactions " +
            "WHERE status='ACTIVE' AND direction='OUT' AND report_class='EXPENSE' " +
            "AND source_app <> 'MANUAL_TRANSFER' " +
            "AND substr(occurred_at,1,7)=? AND " +
            (scope.category_id === null ? "category_id IS NULL" : "category_id=?"),
            scope.category_id === null ? [scope.period] : [scope.period,scope.category_id]
          )[0];
          const afterSpent = Number(afterSpentRow.total)||0;
          const oldContribution = expenseContribution(beforeTx,scope.category_id,scope.period);
          const newContribution = expenseContribution(afterTx,scope.category_id,scope.period);
          const beforeSpent = Math.max(0,afterSpent-newContribution+oldContribution);
          const budget = scope.category_id === null ? null : rows(
            "SELECT budget_id,amount_lak FROM budgets WHERE budget_type='CATEGORY' " +
            "AND status='ACTIVE' AND category_id=? AND budget_year=? AND budget_month=? LIMIT 1",
            [scope.category_id,year,month]
          )[0] || null;
          const events = [];
          if (scope.category_id === null) {
            if (beforeSpent <= 0 && afterSpent > 0) events.push({type:"UNCATEGORIZED",threshold:null,budget:null});
          } else if (!budget) {
            if (beforeSpent <= 0 && afterSpent > 0) events.push({type:"NO_BUDGET",threshold:null,budget:null});
          } else {
            const budgetAmount = Number(budget.amount_lak)||0;
            if (budgetAmount > 0) {
              const beforePct = beforeSpent / budgetAmount * 100;
              const afterPct = afterSpent / budgetAmount * 100;
              if (beforePct < 80 && afterPct >= 80) events.push({type:"BUDGET_WARNING",threshold:80,budget});
              if (beforePct < 100 && afterPct >= 100) events.push({type:"BUDGET_OVER",threshold:100,budget});
            }
          }
          for (const ev of events) {
            const existingCount = Number(rows(
              "SELECT COUNT(*) AS n FROM notification_events WHERE event_type=? " +
              "AND budget_year=? AND budget_month=? AND " +
              (scope.category_id === null ? "category_id IS NULL" : "category_id=?"),
              scope.category_id === null ? [ev.type,year,month] : [ev.type,year,month,scope.category_id]
            )[0].n)||0;
            const sequence = existingCount + 1;
            const eventID = makeID("EVT");
            const eventKey = [ev.type,scope.period,scope.category_id||"NONE",sequence].join("|");
            const category = scope.category_id === null ? null : rows(
              "SELECT category_name FROM categories WHERE category_id=?",[scope.category_id]
            )[0];
            const categoryName = category ? category.category_name : "Uncategorized";
            const title = ev.type === "BUDGET_WARNING" ? categoryName+" — Budget Warning" :
              ev.type === "BUDGET_OVER" ? categoryName+" — Over Budget" :
              ev.type === "NO_BUDGET" ? categoryName+" — Needs Budget" : "Uncategorized Expense";
            const detail = ev.type === "BUDGET_WARNING" ? categoryName+" spending reached "+Math.round(afterSpent/(Number(ev.budget.amount_lak)||1)*100)+"% of budget." :
              ev.type === "BUDGET_OVER" ? categoryName+" spending reached or exceeded its budget." :
              ev.type === "NO_BUDGET" ? categoryName+" has expenses but no budget." :
              "An expense needs categorization.";
            execute("INSERT INTO notification_events(event_id,event_key,event_type,category_id,transaction_id,budget_id,processing_cycle_id,budget_year,budget_month,threshold_percent,spent_lak,budget_lak,crossing_sequence,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",[
              eventID,eventKey,ev.type,scope.category_id,afterTx ? afterTx.transaction_id : (beforeTx ? beforeTx.transaction_id : null),
              ev.budget ? ev.budget.budget_id : null,cycle,year,month,ev.threshold,afterSpent,
              ev.budget ? Number(ev.budget.amount_lak) : null,sequence,op.created_at
            ]);
            pendingEvents.push({event_id:eventID,type:ev.type,title,detail,category_name:categoryName,
              amount_lak:afterTx ? Number(afterTx.amount_lak)||0 : Number(beforeTx.amount_lak)||0,
              transaction_id:afterTx ? afterTx.transaction_id : (beforeTx ? beforeTx.transaction_id : null)});
          }
        }

        if (!pendingEvents.length) return {created:0,group_id:group ? group.group_id : null};
        if (!group) {
          const groupID = makeID("GRP");
          const allPushDisabled = pendingEvents.every(e=>{
            const key = e.type === "BUDGET_WARNING" ? "push_budget_warning" :
              e.type === "BUDGET_OVER" ? "push_budget_over" :
              e.type === "NO_BUDGET" ? "push_no_budget" : "push_uncategorized";
            const setting = rows("SELECT setting_value FROM notification_settings WHERE setting_key=?",[key])[0];
            return setting && String(setting.setting_value).toLowerCase() === "false";
          });
          const privacy = rows("SELECT setting_value FROM notification_settings WHERE setting_key='privacy_mode'",[])[0];
          const isPrivacy = !privacy || privacy.setting_value !== "DETAILED";
          execute("INSERT INTO notification_groups(group_id,processing_cycle_id,event_count,notification_title,privacy_message,detailed_message,created_at,delivery_status) VALUES(?,?,?,?,?,?,?,?)",[
            groupID,cycle,0,"GEMIN FINANCE — "+pendingEvents.length+" budget alerts",
            "GEMIN FINANCE — New Budget Alert", "GEMIN FINANCE — "+pendingEvents.map(e=>e.detail).join(" "),
            op.created_at,allPushDisabled ? "NOT_REQUIRED" : "PENDING"
          ]);
          group = {group_id:groupID,event_count:0};
        }
        for (const e of pendingEvents) {
          const settingKey = e.type === "BUDGET_WARNING" ? "push_budget_warning" :
            e.type === "BUDGET_OVER" ? "push_budget_over" :
            e.type === "NO_BUDGET" ? "push_no_budget" : "push_uncategorized";
          const setting = rows("SELECT setting_value FROM notification_settings WHERE setting_key=?",[settingKey])[0];
          const pushEnabled = !setting || String(setting.setting_value).toLowerCase() !== "false";
          const privacy = rows("SELECT setting_value FROM notification_settings WHERE setting_key='privacy_mode'",[])[0];
          const message = privacy && privacy.setting_value === "DETAILED" ? e.detail : "A budget event needs your attention.";
          execute("INSERT INTO notification_history(notification_id,event_id,group_id,title,message,category_name_snapshot,description_snapshot,amount_lak,event_type,read_status,created_at) VALUES(?,?,?,?,?,?,?,?,?,'UNREAD',?)",[
            makeID("NTF"),e.event_id,group.group_id,e.title,message,e.category_name,e.detail,e.amount_lak,e.type,op.created_at
          ]);
          created++;
        }
        execute("UPDATE notification_groups SET event_count=(SELECT COUNT(*) FROM notification_history WHERE group_id=?), notification_title='GEMIN FINANCE — '||(SELECT COUNT(*) FROM notification_history WHERE group_id=?)||' budget alerts' WHERE group_id=?",[group.group_id,group.group_id,group.group_id]);
        return {created,group_id:group.group_id};
      }

      function calculateTransfer(d) {
        if (!d.from_account || !d.to_account) {
          throw new Error("กรุณาเลือกบัญชีต้นทางและปลายทาง");
        }

        if (d.from_account === d.to_account) {
          throw new Error("บัญชีต้นทางและปลายทางต้องต่างกัน");
        }

        if (!d.date || !d.time) {
          throw new Error("กรุณาระบุวันที่และเวลา");
        }

        const fromAmount = Number(d.from_amount);

        if (!Number.isFinite(fromAmount) || fromAmount <= 0) {
          throw new Error("จำนวนเงินต้นทางไม่ถูกต้อง");
        }

        const from = rows(
          "SELECT * FROM accounts WHERE account_id=? AND status='ACTIVE'",
          [d.from_account]
        )[0];

        const to = rows(
          "SELECT * FROM accounts WHERE account_id=? AND status='ACTIVE'",
          [d.to_account]
        )[0];

        if (!from || !to) {
          throw new Error("ไม่พบบัญชีหรือบัญชีถูกปิดใช้งาน");
        }

        let fromRateInfo;
        let toRateInfo;
        let toAmount;

        if (from.currency === to.currency) {
          fromRateInfo = getRate(from.currency, "SOURCE", d.date);
          toRateInfo = fromRateInfo;
          toAmount = fromAmount;
        } else {
          fromRateInfo = getRate(from.currency, "SOURCE", d.date);
          toRateInfo = getRate(to.currency, "DESTINATION", d.date);

          toAmount =
            (fromAmount * fromRateInfo.rate) / toRateInfo.rate;
        }

        if (to.currency === "LAK") {
          toAmount = Math.round(toAmount);
        } else {
          toAmount = Math.round(toAmount * 100) / 100;
        }

        if (!Number.isFinite(toAmount) || toAmount <= 0) {
          throw new Error("ยอดเงินปลายทางคำนวณไม่ได้");
        }

        return {
          from,
          to,
          fromAmount,
          toAmount,
          fromRateInfo,
          toRateInfo,
          fromRate: fromRateInfo.rate,
          toRate: toRateInfo.rate
        };
      }

      if (op.type === "RATE_PREVIEW") {
        const c = calculateTransfer(op.data || {});

        send({
          preview:true,
          preview_input:op.data || {},

          from_account:c.from.account_name,
          from_account_id:c.from.account_id,
          from_currency:c.from.currency,

          to_account:c.to.account_name,
          to_account_id:c.to.account_id,
          to_currency:c.to.currency,

          from_amount:c.fromAmount,
          to_amount:c.toAmount,

          from_rate:c.fromRate,
          to_rate:c.toRate,

          from_rate_source:c.fromRateInfo.source,
          to_rate_source:c.toRateInfo.source,

          from_rate_date:c.fromRateInfo.effective_date,
          to_rate_date:c.toRateInfo.effective_date,

          amount_lak:c.fromAmount*c.fromRate
        });

        return;
      }
            if (op.type === "TRANSFER") {
        const d = op.data || {};

        // Recalculate FX from the database at confirmation time.
        const c = calculateTransfer(d);

        const from = c.from;
        const to = c.to;
        const fromAmount = c.fromAmount;
        const toAmount = c.toAmount;
        const fromRate = c.fromRate;
        const toRate = c.toRate;

        const bal = rows(
          "SELECT COALESCE(SUM(balance_impact),0) AS total FROM (" +
          "SELECT balance_impact FROM transactions WHERE account_id=? AND status='ACTIVE' " +
          "UNION ALL SELECT balance_impact FROM account_adjustments WHERE account_id=? AND status='ACTIVE')",
          [from.account_id,from.account_id]
        )[0];

        const available =
          Number(from.opening_balance) + Number(bal.total);

        if (fromAmount > available + 0.000001) {
          throw new Error(
            "ยอดเงินต้นทางไม่เพียงพอ\\nยอดคงเหลือ: " +
            available.toLocaleString() + " " + from.currency
          );
        }

        const catOut = rows(
          "SELECT category_id FROM categories " +
          "WHERE category_name='Transfer Out' " +
          "AND flow_type='EXPENSE' LIMIT 1",
          []
        )[0];

        const catIn = rows(
          "SELECT category_id FROM categories " +
          "WHERE category_name='Transfer In' " +
          "AND flow_type='INCOME' LIMIT 1",
          []
        )[0];

        const transferID = makeID("TRF");
        const outID = makeID("TX");
        const inID = makeID("TX");

        const occurred = d.date + "T" + d.time + ":00";
        const fromLak = fromAmount * fromRate;
        const toLak = toAmount * toRate;

        const fxMeta = {
          transfer_id:transferID,
          note:d.note || "",
          from_rate_source:c.fromRateInfo.source,
          from_rate_id:c.fromRateInfo.rate_id,
          from_rate_effective_date:c.fromRateInfo.effective_date,
          to_rate_source:c.toRateInfo.source,
          to_rate_id:c.toRateInfo.rate_id,
          to_rate_effective_date:c.toRateInfo.effective_date
        };

        db.run("BEGIN TRANSACTION");

        try {
          const columns =
            "transaction_id,reference_id,source_app,notification_title," +
            "transaction_type,direction,report_class,pnl_class,amount,currency," +
            "account_id,category_id,description,occurred_at,status,duplicate_status," +
            "exchange_rate_to_lak,amount_lak,balance_impact,profit_loss_impact," +
            "raw_notification,created_at,updated_at";

          const marks = "?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?";

          // TRANSFER OUT
          execute(
            "INSERT INTO transactions (" + columns + ") VALUES (" + marks + ")",
            [
              outID, transferID, "MANUAL_TRANSFER", null,
              "TRANSFER_OUT", "OUT", "EXPENSE", "NONE",
              fromAmount, from.currency, from.account_id,
              catOut ? catOut.category_id : null,
              "Transfer to " + to.account_name, occurred,
              "ACTIVE", "CLEAR", fromRate, fromLak,
              -fromAmount, 0, JSON.stringify(fxMeta),
              op.created_at, op.created_at
            ]
          );

          // TRANSFER IN
          execute(
            "INSERT INTO transactions (" + columns + ") VALUES (" + marks + ")",
            [
              inID, transferID, "MANUAL_TRANSFER", null,
              "TRANSFER_IN", "IN", "INCOME", "NONE",
              toAmount, to.currency, to.account_id,
              catIn ? catIn.category_id : null,
              "Transfer from " + from.account_name, occurred,
              "ACTIVE", "CLEAR", toRate, toLak,
              toAmount, 0, JSON.stringify(fxMeta),
              op.created_at, op.created_at
            ]
          );

          audit(outID, "TRANSFER_CREATED", {
            ...fxMeta,
            from_account:from.account_name,
            to_account:to.account_name,
            from_amount:fromAmount,
            from_currency:from.currency,
            to_amount:toAmount,
            to_currency:to.currency
          });

          db.run("COMMIT");

        } catch (e) {
          db.run("ROLLBACK");
          throw e;
        }

        send({
          message:"Transfer completed",
          transfer_id:transferID,
          from_account:from.account_name,
          to_account:to.account_name,
          from_amount:fromAmount,
          from_currency:from.currency,
          to_amount:toAmount,
          to_currency:to.currency,
          from_rate:fromRate,
          to_rate:toRate,
          from_rate_source:c.fromRateInfo.source,
          to_rate_source:c.toRateInfo.source
        });

        return;
      }
     
      if (op.type === "CANCEL_TRANSFER") {
        const pair = rows(
          "SELECT * FROM transactions WHERE reference_id=?",
          [op.transfer_id]
        );

        if (pair.length !== 2) {
          throw new Error("ไม่พบรายการโอนที่มีข้อมูลครบทั้งสองฝั่ง");
        }

        const out = pair.find(
          x => x.transaction_type === "TRANSFER_OUT"
        );

        const incoming = pair.find(
          x => x.transaction_type === "TRANSFER_IN"
        );

        if (
          !out || !incoming ||
          out.status !== "ACTIVE" ||
          incoming.status !== "ACTIVE"
        ) {
          throw new Error(
            "รายการโอนนี้ถูกยกเลิกไปแล้วหรือข้อมูลไม่ถูกต้อง"
          );
        }

        const destSum = rows(
          "SELECT COALESCE(SUM(balance_impact),0) AS total FROM (" +
          "SELECT balance_impact FROM transactions WHERE account_id=? AND status='ACTIVE' " +
          "UNION ALL SELECT balance_impact FROM account_adjustments WHERE account_id=? AND status='ACTIVE')",
          [incoming.account_id,incoming.account_id]
        )[0].total;

        const destAccount = rows(
          "SELECT opening_balance FROM accounts WHERE account_id=?",
          [incoming.account_id]
        )[0];

        if (!destAccount) {
          throw new Error("ไม่พบบัญชีปลายทาง");
        }

        const destinationBalance =
          Number(destAccount.opening_balance) +
          Number(destSum);

        const balanceAfterReversal =
          destinationBalance - Number(incoming.amount);

        if (balanceAfterReversal < -0.000001) {
          throw new Error(
            "ไม่สามารถยกเลิกได้ เพราะยอดเงินปลายทางไม่พอหลังย้อนรายการ"
          );
        }

        db.run("BEGIN TRANSACTION");

        try {
          execute(
            "UPDATE transactions SET status='CANCELLED',updated_at=? " +
            "WHERE reference_id=? AND status='ACTIVE'",
            [op.created_at, op.transfer_id]
          );

          audit(out.transaction_id, "TRANSFER_CANCELLED", {
            transfer_id: op.transfer_id,
            cancelled: true
          });

          db.run("COMMIT");

        } catch (e) {
          db.run("ROLLBACK");
          throw e;
        }

        send({
          message: "Transfer cancelled successfully"
        });

        return;
      }

      // ACCOUNT MANAGEMENT — BUILD 10.8.0
      if (op.type === "UPDATE_ACCOUNT") {
        const d = op.data || {};
        const id = String(d.account_id || "");
        const old = rows("SELECT * FROM accounts WHERE account_id=?", [id])[0];
        if (!old) throw new Error("ไม่พบบัญชีที่ต้องการแก้ไข");
        if (String(old.status).toUpperCase() !== "ACTIVE") throw new Error("บัญชีนี้ถูกเก็บถาวรแล้ว");
        const name = String(d.account_name || "").trim();
        const bank = String(d.bank_name || "").trim();
        const role = String(d.account_role || "").trim();
        const currency = String(d.currency || "").trim();
        if (!name) throw new Error("กรุณาระบุชื่อบัญชี");
        if (!["BANK","CASH","E-WALLET","SAVINGS","OTHER"].includes(role)) throw new Error("Account role ไม่ถูกต้อง");
        if (!["LAK","THB","USD","CNY"].includes(currency)) throw new Error("Currency ไม่รองรับ");
        const count = Number(rows("SELECT (SELECT COUNT(*) FROM transactions WHERE account_id=?)+(SELECT COUNT(*) FROM account_adjustments WHERE account_id=?) AS n",[id,id])[0].n||0);
        const openingBalance = Number(old.opening_balance || 0);
        if (currency !== old.currency && (count > 0 || Math.abs(openingBalance) > 0.000001)) {
          throw new Error("บัญชีนี้มียอดเปิดบัญชีหรือประวัติธุรกรรมแล้ว จึงไม่อนุญาตให้เปลี่ยนสกุลเงิน เพื่อป้องกันยอดเงินผิดพลาด");
        }
        db.run("BEGIN TRANSACTION");
        try {
          execute("UPDATE accounts SET account_name=?,bank_name=?,account_role=?,currency=?,updated_at=? WHERE account_id=?",[name,bank,role,currency,op.created_at,id]);
          audit(id,"ACCOUNT_UPDATED",{before:old,after:{account_name:name,bank_name:bank,account_role:role,currency}});
          db.run("COMMIT");
        } catch(e){db.run("ROLLBACK");throw e;}
        send({message:"Account updated",account_id:id,account_name:name,currency}); return;
      }

      if (op.type === "BALANCE_ADJUSTMENT") {
        const d = op.data || {};
        const id = String(d.account_id || "");
        const account = rows("SELECT * FROM accounts WHERE account_id=? AND status='ACTIVE'",[id])[0];
        if (!account) throw new Error("ไม่พบบัญชีที่ใช้งานอยู่");
        const amount = Number(d.amount);
        const direction = String(d.direction||"").toUpperCase();
        const date = String(d.date||"");
        const note = String(d.note||"").trim();
        if (!Number.isFinite(amount)||amount<=0) throw new Error("จำนวนเงินต้องมากกว่า 0");
        if (!["ADD","SUBTRACT"].includes(direction)) throw new Error("ประเภทรายการไม่ถูกต้อง");
        if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(date)) throw new Error("วันที่ไม่ถูกต้อง");
        const balance = Number(account.opening_balance) + Number(rows("SELECT COALESCE(SUM(balance_impact),0) AS total FROM (SELECT balance_impact FROM transactions WHERE account_id=? AND status='ACTIVE' UNION ALL SELECT balance_impact FROM account_adjustments WHERE account_id=? AND status='ACTIVE')",[id,id])[0].total||0);
        if (direction === "SUBTRACT" && amount > balance + 0.000001) throw new Error("ยอดคงเหลือไม่เพียงพอ: "+balance+" "+account.currency);
        let rate = 1, rateSource = "BASE";
        if (account.currency !== "LAK") {
          const found = rows("SELECT exchange_rate,rate_source FROM exchange_rates WHERE from_currency=? AND to_currency='LAK' AND effective_date<=? ORDER BY effective_date DESC,created_at DESC LIMIT 1",[account.currency,date])[0];
          if (!found || !(Number(found.exchange_rate)>0)) throw new Error("ไม่พบอัตราแลกเปลี่ยน "+account.currency+" สำหรับวันที่นี้ — กรุณาบันทึกเรตก่อน");
          rate=Number(found.exchange_rate); rateSource=found.rate_source||"MANUAL";
        }
        const adjustmentID=makeID("ADJ"); const impact=direction==="ADD"?amount:-amount;
        const occurred=date+"T12:00:00";
        db.run("BEGIN TRANSACTION");
        try {
          execute("INSERT INTO account_adjustments (adjustment_id,legacy_transaction_id,account_id,direction,amount,currency,balance_impact,exchange_rate_to_lak,amount_lak,note,occurred_at,status,raw_data,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",[
            adjustmentID,null,id,direction,amount,account.currency,impact,rate,amount*rate,note|| (direction==="ADD"?"Balance adjustment (add)":"Balance adjustment (subtract)"),occurred,"ACTIVE",JSON.stringify({rate_source:rateSource}),op.created_at,op.created_at
          ]);
          audit(adjustmentID,"BALANCE_ADJUSTMENT",{account_id:id,account_name:account.account_name,direction,amount,currency:account.currency,balance_before:balance,balance_after:balance+impact,note,exchange_rate:rate,rate_source:rateSource,storage:"account_adjustments"});
          db.run("COMMIT");
        } catch(e){db.run("ROLLBACK");throw e;}
        send({message:"Balance adjusted",adjustment_id:adjustmentID,account_name:account.account_name,direction,amount,currency:account.currency,new_balance:balance+impact}); return;
      }

      if (op.type === "DELETE_OR_ARCHIVE_ACCOUNT") {
        const id=String((op.data||{}).account_id||"");
        const account=rows("SELECT * FROM accounts WHERE account_id=?",[id])[0];
        if(!account) throw new Error("ไม่พบบัญชี");
        if(String(account.status).toUpperCase()!=="ACTIVE") throw new Error("บัญชีนี้ถูกเก็บถาวรอยู่แล้ว");
        const count=Number(rows("SELECT (SELECT COUNT(*) FROM transactions WHERE account_id=?)+(SELECT COUNT(*) FROM account_adjustments WHERE account_id=?) AS n",[id,id])[0].n||0);
        db.run("BEGIN TRANSACTION");
        try {
          if(count===0){ execute("DELETE FROM accounts WHERE account_id=?",[id]); audit(id,"ACCOUNT_DELETED",{account_id:id,account_name:account.account_name,hard_delete:true}); }
          else { execute("UPDATE accounts SET status='INACTIVE',updated_at=? WHERE account_id=?",[op.created_at,id]); audit(id,"ACCOUNT_ARCHIVED",{account_id:id,account_name:account.account_name,transaction_count:count}); }
          db.run("COMMIT");
        } catch(e){db.run("ROLLBACK");throw e;}
        send({message:count===0?"Account deleted":"Account archived",account_name:account.account_name,archived:count>0,transaction_count:count}); return;
      }

      if (op.type === "REACTIVATE_ACCOUNT") {
        const id=String((op.data||{}).account_id||"");
        const account=rows("SELECT * FROM accounts WHERE account_id=?",[id])[0];
        if(!account) throw new Error("ไม่พบบัญชี");
        execute("UPDATE accounts SET status='ACTIVE',updated_at=? WHERE account_id=?",[op.created_at,id]);
        audit(id,"ACCOUNT_REACTIVATED",{account_id:id,account_name:account.account_name});
        send({message:"Account reactivated",account_name:account.account_name}); return;
      }

      // ADD NEW ACCOUNT
      if (op.type === "ADD_ACCOUNT") {
        const d = op.data || {};

        const accountName = String(d.account_name || "").trim();
        const bankName = String(d.bank_name || "").trim();
        const accountRole = String(d.account_role || "").trim();
        const currency = String(d.currency || "").trim();
        const openingBalance = Number(d.opening_balance ?? 0);

        // Validate account details.
        if (!accountName) {
          throw new Error("กรุณาระบุชื่อบัญชี");
        }

        if (!["BANK", "CASH", "E-WALLET", "SAVINGS", "OTHER"].includes(accountRole)) {
          throw new Error("Account role ไม่ถูกต้อง");
        }

        if (!["LAK", "THB", "USD", "CNY"].includes(currency)) {
          throw new Error("Currency ไม่รองรับ");
        }

        if (
          !Number.isFinite(openingBalance) ||
          openingBalance < 0
        ) {
          throw new Error("Opening balance ไม่ถูกต้อง");
        }

        // Read the actual SQLite account table structure.
        const accountSchema = rows(
          "PRAGMA table_info(accounts)",
          []
        );

        if (!accountSchema.length) {
          throw new Error("ไม่พบตาราง accounts");
        }

        const columnNames = new Set(
          accountSchema.map(c => c.name)
        );

        const requiredCore = [
          "account_id",
          "account_name",
          "bank_name",
          "account_role",
          "currency",
          "opening_balance",
          "status"
        ];

        const missingCore = requiredCore.filter(
          name => !columnNames.has(name)
        );

        if (missingCore.length) {
          throw new Error(
            "Account schema missing columns: " +
            missingCore.join(", ")
          );
        }

        const accountID = makeID("ACC");

        // Only insert columns that actually exist in this database.
        const accountValues = {
          account_id: accountID,
          account_name: accountName,
          bank_name: bankName,
          account_role: accountRole,
          currency: currency,
          opening_balance: openingBalance,
          status: "ACTIVE",
          created_at: op.created_at,
          updated_at: op.created_at
        };

        // Prevent inserting without values into unknown required columns.
        const missingRequired = accountSchema.filter(c =>
          Number(c.notnull) === 1 &&
          c.dflt_value === null &&
          Number(c.pk) === 0 &&
          !Object.prototype.hasOwnProperty.call(accountValues, c.name)
        );

        if (missingRequired.length) {
          throw new Error(
            "Account table has additional required columns: " +
            missingRequired.map(c => c.name).join(", ")
          );
        }

        const insertColumns = Object.keys(accountValues).filter(
          name => columnNames.has(name)
        );

        const quotedColumns = insertColumns.map(
          name => '"' + name.replace(/"/g, '""') + '"'
        );

        const placeholders = insertColumns.map(() => "?").join(",");

        const insertValues = insertColumns.map(
          name => accountValues[name]
        );

        db.run("BEGIN TRANSACTION");

        try {
          execute(
            "INSERT INTO accounts (" +
              quotedColumns.join(",") +
            ") VALUES (" + placeholders + ")",
            insertValues
          );

          audit(accountID, "ACCOUNT_CREATED", {
            account_id: accountID,
            account_name: accountName,
            bank_name: bankName,
            account_role: accountRole,
            currency: currency,
            opening_balance: openingBalance
          });

          db.run("COMMIT");

        } catch (e) {
          db.run("ROLLBACK");
          throw e;
        }

        send({
          message: "Account created successfully",
          account_id: accountID,
          account_name: accountName,
          bank_name: bankName,
          account_role: accountRole,
          currency: currency,
          opening_balance: openingBalance
        });

        return;
      }


      // ======================================================
      // CLOUD INBOX IMPORT — idempotent queue-based Ledger write
      // ======================================================
      if (op.type === "IMPORT_CLOUD_NOTIFICATION") {
        const d = op.data || {};
        const queueID = String(d.queue_id || "").trim();
        const flow = String(d.flow_type || "").toUpperCase();
        const transactionType = String(d.transaction_type || "").toUpperCase();
        const accountID = String(d.account_id || "");
        const amount = Number(d.amount);
        const currency = String(d.currency || "").toUpperCase();
        const date = String(d.date || "");
        const time = String(d.time || "");
        const description = String(d.description || "").trim();
        const sourceApp = String(d.source_app || "UNKNOWN");
        const raw = String(d.raw_notification || "");
        if (!queueID) throw new Error("Cloud queue ID is required.");
        if (!["INCOME","EXPENSE"].includes(flow)) throw new Error("Invalid Income / Expense mapping.");
        if (!["INCOME","EXPENSE","TRANSFER_IN","TRANSFER_OUT"].includes(transactionType)) throw new Error("Unsupported transaction type.");
        if ((transactionType==="TRANSFER_IN" && flow!=="INCOME") || (transactionType==="TRANSFER_OUT" && flow!=="EXPENSE")) throw new Error("Transfer direction does not match P&L classification.");
        if (!Number.isFinite(amount) || amount<=0) throw new Error("Invalid transaction amount.");
        if (!["LAK","THB","USD","CNY"].includes(currency)) throw new Error("Unsupported currency.");
        if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(date) || !/^\\d{2}:\\d{2}$/.test(time)) throw new Error("Invalid notification date or time.");
        if (!description) throw new Error("Transaction description is required.");
        const account = rows("SELECT * FROM accounts WHERE account_id=? AND status='ACTIVE'",[accountID])[0];
        if (!account) throw new Error("Select an active Ledger account.");
        if (String(account.currency).toUpperCase()!==currency) throw new Error("Selected account currency must match notification currency.");
        const already = rows("SELECT transaction_id FROM transactions WHERE source_app='CLOUD_INBOX' AND raw_notification LIKE ? LIMIT 1",["%"+queueID+"%"])[0];
        if (already) {
          send({message:"Already imported; duplicate prevented.",duplicate:true,transaction_id:already.transaction_id,queue_id:queueID});
          return;
        }
        const rateInfo = getRate(currency,"SOURCE",date);
        const amountLak = Math.round(amount*rateInfo.rate);
        const balanceImpact = flow==="INCOME"?amount:-amount;
        const pnlImpact = flow==="INCOME"?amountLak:-amountLak;
        const txID = makeID("TX");
        const occurred = date+"T"+time+":00";
        const rawMeta = JSON.stringify({queue_id:queueID,source_app:sourceApp,raw_notification:raw,parser_version:2,rate_id:rateInfo.rate_id,rate_source:rateInfo.source});
        let budgetEvents = {created:0,group_id:null};
        db.run("BEGIN TRANSACTION");
        try {
          execute(
            "INSERT INTO transactions (transaction_id,reference_id,source_app,notification_title,transaction_type,direction,report_class,pnl_class,amount,currency,account_id,category_id,description,occurred_at,status,duplicate_status,exchange_rate_to_lak,amount_lak,balance_impact,profit_loss_impact,raw_notification,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            [txID,queueID,"CLOUD_INBOX",String(d.title||""),transactionType,flow==="INCOME"?"IN":"OUT",flow,flow,amount,currency,accountID,null,description,occurred,"ACTIVE","CLEAR",rateInfo.rate,amountLak,balanceImpact,pnlImpact,rawMeta,op.created_at,op.created_at]
          );
          audit(txID,"CLOUD_NOTIFICATION_IMPORTED",{queue_id:queueID,source_app:sourceApp,transaction_type:transactionType,flow_type:flow,amount,currency,account_id:accountID,amount_lak:amountLak,exchange_rate:rateInfo.rate,rate_source:rateInfo.source});
          const createdTx = rows("SELECT * FROM transactions WHERE transaction_id=?",[txID])[0];
          budgetEvents = flow==="EXPENSE" ? createBudgetEventsForChange(null,createdTx,op.processing_cycle_id) : {created:0,group_id:null};
          db.run("COMMIT");
        } catch(e) { db.run("ROLLBACK"); throw e; }
        send({message:"Cloud notification imported",transaction_id:txID,queue_id:queueID,flow_type:flow,transaction_type:transactionType,amount,currency,amount_lak:amountLak,exchange_rate:rateInfo.rate,rate_source:rateInfo.source,budget_events_created:budgetEvents.created});
        return;
      }

      // ======================================================
      // MANUAL INCOME / EXPENSE — DEVELOPMENT BUILD 09.5
      // ======================================================
      if (op.type === "ADD_MANUAL_TRANSACTION") {
        const d = op.data || {};
        const flow = String(d.flow_type || "").toUpperCase();
        const accountID = String(d.account_id || "");
        const categoryID = String(d.category_id || "");
        const amount = Number(d.amount);
        const date = String(d.date || "");
        const time = String(d.time || "");
        const description = String(d.description || "").trim();

        if (!["INCOME", "EXPENSE"].includes(flow))
          throw new Error("ประเภทรายการไม่ถูกต้อง");
        if (!accountID)
          throw new Error("กรุณาเลือกบัญชี");
        if (flow === "INCOME" && !categoryID)
          throw new Error("Income ต้องเลือกหมวดหมู่");
        if (!Number.isFinite(amount) || amount <= 0)
          throw new Error("จำนวนเงินต้องมากกว่า 0");
        if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(date) ||
            !/^\\d{2}:\\d{2}$/.test(time))
          throw new Error("วันที่หรือเวลาไม่ถูกต้อง");
        if (!description)
          throw new Error("กรุณาระบุรายละเอียดรายการ");

        const account = rows(
          "SELECT * FROM accounts WHERE account_id=? AND status='ACTIVE'",
          [accountID]
        )[0];
        if (!account) throw new Error("ไม่พบบัญชีหรือบัญชีไม่ Active");

        const category = categoryID ? rows(
          "SELECT category_id,category_name,flow_type FROM categories WHERE category_id=?",
          [categoryID]
        )[0] : null;
        if (categoryID && (!category || category.flow_type !== flow))
          throw new Error("หมวดหมู่ไม่ตรงกับประเภทรายการ");

        const rateInfo = getRate(account.currency, "SOURCE", date);
        const amountLak = Math.round(amount * rateInfo.rate);
        const balanceImpact = flow === "INCOME" ? amount : -amount;
        const pnlImpact = flow === "INCOME" ? amountLak : -amountLak;

        // BUILD 12.2.0: Expenses are recorded even when this makes the account negative.
        // The normal negative balance_impact is retained.

        if (!categoryID) {
          const categoryColumn = rows("PRAGMA table_info(transactions)", [])
            .find(column => column.name === "category_id");
          if (!categoryColumn || Number(categoryColumn.notnull) === 1) {
            throw new Error("ฐานข้อมูล DEV ยังไม่อนุญาต Uncategorized Expense (category_id NOT NULL). ต้องทำ Schema Migration ก่อนบันทึกรายการนี้");
          }
        }

        const txID = makeID("TX");
        const occurred = date + "T" + time + ":00";
        const meta = {
          entry_type: "MANUAL_" + flow,
          rate_id: rateInfo.rate_id,
          rate_source: rateInfo.source,
          rate_effective_date: rateInfo.effective_date
        };

        let budgetEvents = {created:0,group_id:null};
        db.run("BEGIN TRANSACTION");
        try {
          execute(
            "INSERT INTO transactions (" +
            "transaction_id,reference_id,source_app,notification_title," +
            "transaction_type,direction,report_class,pnl_class,amount,currency," +
            "account_id,category_id,description,occurred_at,status,duplicate_status," +
            "exchange_rate_to_lak,amount_lak,balance_impact,profit_loss_impact," +
            "raw_notification,created_at,updated_at" +
            ") VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            [
              txID, null, "MANUAL_ENTRY", null,
              "MANUAL_" + flow, flow === "INCOME" ? "IN" : "OUT",
              flow, flow, amount, account.currency,
              accountID, categoryID || null, description, occurred,
              "ACTIVE", "CLEAR", rateInfo.rate, amountLak,
              balanceImpact, pnlImpact, JSON.stringify(meta),
              op.created_at, op.created_at
            ]
          );
          audit(txID, "MANUAL_" + flow + "_CREATED", {
            transaction_id: txID,
            account_id: accountID,
            category_id: categoryID,
            amount, currency: account.currency,
            amount_lak: amountLak,
            exchange_rate_to_lak: rateInfo.rate,
            rate_source: rateInfo.source,
            occurred_at: occurred,
            description
          });
          const createdTx = rows("SELECT * FROM transactions WHERE transaction_id=?",[txID])[0];
          budgetEvents = flow === "EXPENSE" ? createBudgetEventsForChange(null,createdTx,op.processing_cycle_id) : {created:0};
          db.run("COMMIT");
        } catch (e) {
          db.run("ROLLBACK");
          throw e;
        }

        send({
          message: flow + " saved",
          transaction_id: txID,
          flow_type: flow,
          account_name: account.account_name,
          currency: account.currency,
          amount,
          amount_lak: amountLak,
          exchange_rate: rateInfo.rate,
          rate_source: rateInfo.source,
          category_name: category ? category.category_name : "Uncategorized",
          needs_categorization: !category,
          budget_events_created: budgetEvents.created
        });
        return;
      }


      // DIRECT EDIT: MANUAL INCOME / EXPENSE ONLY — BUILD 09.5
      if (op.type === "UPDATE_MANUAL_TRANSACTION") {
        const d = op.data || {};
        const txID = String(d.transaction_id || "");
        const flow = String(d.flow_type || "").toUpperCase();
        const accountID = String(d.account_id || "");
        const categoryID = String(d.category_id || "");
        const amount = Number(d.amount);
        const date = String(d.date || "");
        const time = String(d.time || "");
        const description = String(d.description || "").trim();

        if (!txID || !["INCOME","EXPENSE"].includes(flow))
          throw new Error("รายการหรือประเภทรายการไม่ถูกต้อง");
        if (!accountID || !description || (flow === "INCOME" && !categoryID))
          throw new Error("กรุณากรอกบัญชี รายละเอียด และหมวดหมู่สำหรับ Income");
        if (!Number.isFinite(amount) || amount <= 0)
          throw new Error("จำนวนเงินต้องมากกว่า 0");
        if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(date) || !/^\\d{2}:\\d{2}$/.test(time))
          throw new Error("วันที่หรือเวลาไม่ถูกต้อง");

        const old = rows("SELECT * FROM transactions WHERE transaction_id=?", [txID])[0];
        if (!old || String(old.transaction_type||"").startsWith("TRANSFER_") ||
            String(old.source_app||"")==="MANUAL_TRANSFER")
          throw new Error("รายการ Transfer ต้องแก้ไขทั้งคู่ผ่านระบบจัดการ Transfer");
        if (old.status !== "ACTIVE") throw new Error("รายการนี้ไม่ได้อยู่ในสถานะ ACTIVE");

        const account = rows(
          "SELECT * FROM accounts WHERE account_id=? AND status='ACTIVE'", [accountID]
        )[0];
        if (!account) throw new Error("ไม่พบบัญชีหรือบัญชีไม่ Active");
        const category = categoryID ? rows(
          "SELECT category_id,category_name,flow_type FROM categories WHERE category_id=?",
          [categoryID]
        )[0] : null;
        if (categoryID && (!category || category.flow_type !== flow))
          throw new Error("หมวดหมู่ไม่ตรงกับประเภทรายการ");

        const rateInfo = getRate(account.currency, "SOURCE", date);
        const amountLak = Math.round(amount * rateInfo.rate);
        const balanceImpact = flow === "INCOME" ? amount : -amount;
        const pnlImpact = flow === "INCOME" ? amountLak : -amountLak;

        // BUILD 12.2.0: Editing an Expense may also result in a negative account balance.
        // Balance and P&L impacts remain unchanged.

        if (!categoryID) {
          const categoryColumn = rows("PRAGMA table_info(transactions)", [])
            .find(column => column.name === "category_id");
          if (!categoryColumn || Number(categoryColumn.notnull) === 1) {
            throw new Error("ฐานข้อมูล DEV ยังไม่อนุญาต Uncategorized Expense (category_id NOT NULL). ต้องทำ Schema Migration ก่อนแก้รายการนี้");
          }
        }

        const occurred = date + "T" + time + ":00";
        let oldMeta = {};
        try { oldMeta = JSON.parse(old.raw_notification || "{}"); } catch (ignore) {}
        const meta = {
          ...oldMeta, entry_type:"MANUAL_" + flow,
          rate_id:rateInfo.rate_id, rate_source:rateInfo.source,
          rate_effective_date:rateInfo.effective_date,
          last_edited_at:op.created_at
        };
        const after = {
          transaction_id:txID, flow_type:flow, account_id:accountID,
          category_id:categoryID || null, category_name:category ? category.category_name : "Uncategorized",
          amount, currency:account.currency, amount_lak:amountLak,
          exchange_rate_to_lak:rateInfo.rate, rate_source:rateInfo.source,
          description, occurred_at:occurred, balance_impact:balanceImpact,
          profit_loss_impact:pnlImpact
        };

        let budgetEvents = {created:0,group_id:null};
        db.run("BEGIN TRANSACTION");
        try {
          execute(
            "UPDATE transactions SET direction=?,report_class=?,pnl_class=?," +
            "amount=?,currency=?,account_id=?,category_id=?,description=?,occurred_at=?," +
            "exchange_rate_to_lak=?,amount_lak=?,balance_impact=?,profit_loss_impact=?," +
            "raw_notification=?,updated_at=? WHERE transaction_id=? AND status='ACTIVE'",
            [flow==="INCOME"?"IN":"OUT", flow, flow,
             amount, account.currency, accountID, categoryID || null, description, occurred,
             rateInfo.rate, amountLak, balanceImpact, pnlImpact,
             JSON.stringify(meta), op.created_at, txID]
          );
          const changed = Number(rows("SELECT changes() AS n", [])[0].n);
          if (changed !== 1) throw new Error("ไม่สามารถอัปเดตรายการเดิมได้");
          audit(txID, "MANUAL_TRANSACTION_EDITED", {
            before:{
              transaction_type:old.transaction_type, amount:old.amount,
              currency:old.currency, account_id:old.account_id,
              category_id:old.category_id, description:old.description,
              occurred_at:old.occurred_at, exchange_rate_to_lak:old.exchange_rate_to_lak,
              amount_lak:old.amount_lak, balance_impact:old.balance_impact,
              profit_loss_impact:old.profit_loss_impact
            },
            after
          });
          const updatedTx = rows("SELECT * FROM transactions WHERE transaction_id=?",[txID])[0];
          budgetEvents = (old.direction === "OUT" || updatedTx.direction === "OUT")
            ? createBudgetEventsForChange(old,updatedTx,op.processing_cycle_id) : {created:0};
          db.run("COMMIT");
        } catch(e) { db.run("ROLLBACK"); throw e; }

        send({message:"Manual transaction updated", ...after,
          budget_events_created:budgetEvents.created});
        return;
      }

      // PERMANENT HARD DELETE — BUILD 12.3.1
      // Linked manual transfers are deleted as a complete OUT/IN pair.
      if (op.type === "HARD_DELETE_TRANSACTION") {
        const txID = String(op.transaction_id || "");
        if (!txID) throw new Error("Transaction ID is required.");
        const target = rows("SELECT * FROM transactions WHERE transaction_id=?", [txID])[0];
        if (!target) throw new Error("Transaction not found.");
        let ids = [txID];
        const isTransfer = String(target.transaction_type||"").startsWith("TRANSFER_") ||
          String(target.source_app||"")==="MANUAL_TRANSFER";
        if (isTransfer) {
          const ref = String(target.reference_id||"");
          if (!ref) throw new Error("Transfer reference is missing; nothing was deleted.");
          const pair = rows("SELECT transaction_id,transaction_type FROM transactions WHERE reference_id=?", [ref]);
          if (pair.length !== 2 || !pair.some(x=>x.transaction_type==="TRANSFER_OUT") ||
              !pair.some(x=>x.transaction_type==="TRANSFER_IN"))
            throw new Error("Transfer pair is incomplete; nothing was deleted.");
          ids = pair.map(x=>x.transaction_id);
        }
        db.run("BEGIN IMMEDIATE TRANSACTION");
        try {
          for (const id of ids) {
            const eventIDs = rows("SELECT event_id FROM notification_events WHERE transaction_id=?", [id]).map(x=>x.event_id);
            for (const eventID of eventIDs) {
              execute("DELETE FROM notification_history WHERE event_id=?", [eventID]);
              execute("DELETE FROM notification_events WHERE event_id=?", [eventID]);
            }
            execute("DELETE FROM audit_logs WHERE transaction_id=?", [id]);
          }
          if (isTransfer) execute("DELETE FROM transactions WHERE reference_id=?", [target.reference_id]);
          else execute("DELETE FROM transactions WHERE transaction_id=?", [txID]);
          const remaining = isTransfer
            ? Number(rows("SELECT COUNT(*) AS n FROM transactions WHERE reference_id=?", [target.reference_id])[0].n||0)
            : Number(rows("SELECT COUNT(*) AS n FROM transactions WHERE transaction_id=?", [txID])[0].n||0);
          if (remaining !== 0) throw new Error("Delete verification failed; transaction rolled back.");
          db.run("COMMIT");
        } catch(e) { try { db.run("ROLLBACK"); } catch(ignore) {} throw e; }
        send({message:"Transaction permanently deleted",deleted_transaction_ids:ids,deleted_count:ids.length,transfer_pair:isTransfer});
        return;
      }

      // CANCEL / REVERSE MANUAL INCOME & EXPENSE — BUILD 09.6
      if (op.type === "CANCEL_MANUAL_TRANSACTION") {
        const txID = String(op.transaction_id || "");
        if (!txID) throw new Error("ไม่พบรหัสรายการ");

        const old = rows(
          "SELECT * FROM transactions WHERE transaction_id=?", [txID]
        )[0];
        if (!old || old.source_app !== "MANUAL_ENTRY" ||
            !["MANUAL_INCOME", "MANUAL_EXPENSE"].includes(old.transaction_type)) {
          throw new Error("ยกเลิกได้เฉพาะรายการ Income / Expense ที่เพิ่มด้วยตนเอง");
        }
        if (old.status !== "ACTIVE")
          throw new Error("รายการนี้ถูกยกเลิกไปแล้ว หรือไม่ได้อยู่ในสถานะ ACTIVE");

        const account = rows(
          "SELECT account_id,account_name,currency,opening_balance FROM accounts WHERE account_id=?",
          [old.account_id]
        )[0];
        if (!account) throw new Error("ไม่พบบัญชีของรายการนี้");

        // Reversing income removes funds. Never allow the account to go negative.
        if (old.transaction_type === "MANUAL_INCOME") {
          const sums = rows(
            "SELECT COALESCE(SUM(balance_impact),0) AS total FROM (" +
            "SELECT balance_impact FROM transactions WHERE account_id=? AND status='ACTIVE' " +
            "UNION ALL SELECT balance_impact FROM account_adjustments WHERE account_id=? AND status='ACTIVE')",
            [old.account_id,old.account_id]
          )[0];
          const currentBalance = Number(account.opening_balance) + Number(sums.total);
          const balanceAfter = currentBalance - Number(old.balance_impact);
          if (balanceAfter < -0.000001) {
            throw new Error(
              "ไม่สามารถยกเลิกรายการ Income ได้ เพราะยอดเงินปัจจุบันไม่เพียงพอหลังย้อนรายการ\\n" +
              "ยอดคงเหลือปัจจุบัน: " + currentBalance.toLocaleString() + " " + account.currency
            );
          }
        }

        let budgetEvents = {created:0,group_id:null};
        db.run("BEGIN TRANSACTION");
        try {
          execute(
            "UPDATE transactions SET status='CANCELLED',updated_at=? " +
            "WHERE transaction_id=? AND source_app='MANUAL_ENTRY' AND status='ACTIVE'",
            [op.created_at, txID]
          );
          const changed = Number(rows("SELECT changes() AS n", [])[0].n);
          if (changed !== 1) throw new Error("ไม่สามารถยกเลิกรายการได้");
          audit(txID, "MANUAL_TRANSACTION_CANCELLED", {
            before: { status: old.status, transaction_type: old.transaction_type,
              amount: old.amount, currency: old.currency, account_id: old.account_id,
              balance_impact: old.balance_impact, profit_loss_impact: old.profit_loss_impact },
            after: { status: "CANCELLED", reversed: true }
          });
          const cancelledTx = {...old,status:"CANCELLED"};
          budgetEvents = old.direction === "OUT" && old.report_class === "EXPENSE"
            ? createBudgetEventsForChange(old,cancelledTx,op.processing_cycle_id) : {created:0};
          db.run("COMMIT");
        } catch (e) { db.run("ROLLBACK"); throw e; }

        send({ message: "Manual transaction cancelled", transaction_id: txID,
          account_name: account.account_name, amount: old.amount, currency: old.currency });
        return;
      }

      // ======================================================
      // V26 NOTIFICATION CENTER DATA ACTIONS
      // ======================================================
      if (op.type === "GET_NOTIFICATION_HISTORY") {
        const limit = Math.max(1, Math.min(30, Number((op.data||{}).limit)||30));
        const offset = Math.max(0, Number((op.data||{}).offset)||0);
        const filter = String((op.data||{}).filter||"ALL").toUpperCase();
        const where = filter === "UNREAD" ? "WHERE read_status='UNREAD'" :
          filter === "READ" ? "WHERE read_status='READ'" : "";
        const items = rows("SELECT notification_id,event_id,group_id,title,message,category_name_snapshot,merchant_snapshot,description_snapshot,amount_lak,transaction_reference,event_type,read_status,created_at,read_at FROM notification_history " + where + " ORDER BY created_at DESC,notification_id DESC LIMIT ? OFFSET ?",[limit,offset]);
        const counts = rows("SELECT COUNT(*) AS total, SUM(CASE WHEN read_status='UNREAD' THEN 1 ELSE 0 END) AS unread FROM notification_history",[])[0] || {};
        send({items,total:Number(counts.total)||0,unread:Number(counts.unread)||0,limit,offset,filter});
        return;
      }
      if (op.type === "MARK_NOTIFICATION_READ" || op.type === "MARK_NOTIFICATION_UNREAD") {
        const id = String((op.data||{}).notification_id||"");
        if (!id) throw new Error("Notification ID is required");
        const status = op.type === "MARK_NOTIFICATION_READ" ? "READ" : "UNREAD";
        execute("UPDATE notification_history SET read_status=?,read_at=? WHERE notification_id=?",[status,status==="READ"?op.created_at:null,id]);
        if (Number(rows("SELECT changes() AS n",[])[0].n)!==1) throw new Error("Notification not found");
        send({message:"Notification updated",notification_id:id,read_status:status});
        return;
      }
      if (op.type === "MARK_ALL_NOTIFICATIONS_READ") {
        execute("UPDATE notification_history SET read_status='READ',read_at=? WHERE read_status='UNREAD'",[op.created_at]);
        send({message:"All notifications marked as read",changed:Number(rows("SELECT changes() AS n",[])[0].n)||0});
        return;
      }
      if (op.type === "CLEAR_NOTIFICATION_HISTORY") {
        const count = Number(rows("SELECT COUNT(*) AS n FROM notification_history",[])[0].n)||0;
        execute("DELETE FROM notification_history",[]);
        execute("DELETE FROM notification_groups",[]);
        // Keep notification_events permanently to prevent replaying old events.
        send({message:"Notification history cleared; event registry preserved",cleared:count});
        return;
      }
      if (op.type === "GET_NOTIFICATION_SETTINGS") {
        const settings = rows("SELECT setting_key,setting_value,updated_at FROM notification_settings ORDER BY setting_key",[]);
        send({settings});
        return;
      }
      if (op.type === "UPDATE_NOTIFICATION_SETTINGS") {
        const d=op.data||{};
        const allowed=["push_budget_warning","push_budget_over","push_no_budget","push_uncategorized","privacy_mode","badge_enabled","permission_prompted"];
        const key=String(d.setting_key||"");
        if (!allowed.includes(key)) throw new Error("Unsupported notification setting");
        let value=String(d.setting_value);
        if (key==="privacy_mode" && !["PRIVACY","DETAILED"].includes(value)) throw new Error("Invalid privacy mode");
        if (key!=="privacy_mode" && !["true","false"].includes(value.toLowerCase())) throw new Error("Boolean setting must be true or false");
        execute("INSERT INTO notification_settings(setting_key,setting_value,updated_at) VALUES(?,?,?) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value,updated_at=excluded.updated_at",[key,value,op.created_at]);
        send({message:"Notification setting updated",setting_key:key,setting_value:value});
        return;
      }

      // ======================================================
      // BUDGET ENGINE V25 — BUILD 10.0
      // MONTHLY TOTAL + CATEGORY BUDGET
      // ======================================================

      function getBudgetSpending(year, month) {
        const period = String(year) + "-" + String(month).padStart(2, "0");
        return rows(
          "SELECT category_id, COALESCE(SUM(amount_lak),0) AS spent_lak " +
          "FROM transactions WHERE status='ACTIVE' AND direction='OUT' " +
          "AND report_class='EXPENSE' " +
          "AND (transaction_type NOT IN ('TRANSFER_OUT','TRANSFER_IN') OR source_app <> 'MANUAL_TRANSFER') " +
          "AND substr(occurred_at,1,7)=? GROUP BY category_id",
          [period]
        );
      }

      function getBudgetOverview(year, month) {
        year = Number(year); month = Number(month);
        if (!Number.isInteger(year) || year < 2000 ||
            !Number.isInteger(month) || month < 1 || month > 12) {
          throw new Error("Budget period ไม่ถูกต้อง");
        }
        const budgets = rows(
          "SELECT b.*, c.category_name FROM budgets b " +
          "LEFT JOIN categories c ON c.category_id=b.category_id " +
          "WHERE b.budget_year=? AND b.budget_month=? " +
          "AND b.status='ACTIVE' AND b.budget_type='CATEGORY' " +
          "ORDER BY b.category_id", [year, month]
        );
        const spending = getBudgetSpending(year, month);
        const spentByCategory = Object.create(null);
        let totalSpent = 0, uncategorizedSpent = 0;
        for (const item of spending) {
          const amount = Number(item.spent_lak) || 0;
          totalSpent += amount;
          if (item.category_id) spentByCategory[item.category_id] = amount;
          else uncategorizedSpent += amount;
        }
        const budgetByCategory = Object.create(null);
        for (const b of budgets) budgetByCategory[b.category_id] = Number(b.amount_lak) || 0;
        const results = budgets.map(b => {
          const budgetAmount = Number(b.amount_lak) || 0;
          const spent = Number(spentByCategory[b.category_id] || 0);
          const remaining = budgetAmount - spent;
          const percent = budgetAmount > 0 ? spent / budgetAmount * 100 : 0;
          const status = percent >= 100 ? "OVER_BUDGET" : percent >= 80 ? "WARNING" : "NORMAL";
          return {
            budget_id:b.budget_id, budget_type:"CATEGORY", category_id:b.category_id,
            category_name:b.category_name || "Unknown", budget_lak:budgetAmount,
            spent_lak:spent, remaining_lak:remaining,
            usage_percent:Math.round(percent*100)/100,
            is_over_budget:percent >= 100, budget_status:status
          };
        });
        const needsBudget = spending.filter(x => x.category_id &&
          !Object.prototype.hasOwnProperty.call(budgetByCategory, x.category_id))
          .map(x => {
            const c = rows("SELECT category_name FROM categories WHERE category_id=?", [x.category_id])[0];
            return {category_id:x.category_id, category_name:c ? c.category_name : "Unknown",
              spent_lak:Number(x.spent_lak)||0, budget_status:"NEEDS_BUDGET"};
          });
        const totalBudget = budgets.reduce((sum,b) => sum + (Number(b.amount_lak)||0), 0);
        const warningCount = results.filter(x => x.budget_status === "WARNING").length;
        const overCount = results.filter(x => x.budget_status === "OVER_BUDGET").length;
        return {
          year, month, currency:"LAK", total_spent_lak:totalSpent,
          total_budget_lak:totalBudget,
          total_remaining_lak:totalBudget-totalSpent,
          budget_utilization_percent:totalBudget > 0 ? Math.round(totalSpent/totalBudget*10000)/100 : 0,
          uncategorized_spent_lak:uncategorizedSpent,
          needs_categorization:uncategorizedSpent > 0,
          needs_budget:needsBudget,
          warning_count:warningCount, over_budget_count:overCount,
          budgets:results, budget_count:results.length
        };
      }
      // BUDGET ENGINE V25 — BUILD 10.2
      // CREATE + OVERVIEW + ALERTS
      // ======================================================

      // CREATE NEW BUDGET
      if (op.type === "ADD_BUDGET") {

        const d = op.data || {};

        const budgetType = String(
          d.budget_type || ""
        ).trim();

        const year = Number(d.year);
        const month = Number(d.month);
        const amount = Number(d.amount_lak);

        const categoryID = String(
          d.category_id || ""
        ).trim();

        if (budgetType !== "CATEGORY") {
          throw new Error("V26 รองรับเฉพาะ Category Budget เท่านั้น");
        }

        if (
          !Number.isInteger(year) ||
          year < 2000 ||
          year > 2100 ||
          !Number.isInteger(month) ||
          month < 1 ||
          month > 12
        ) {
          throw new Error("Budget period ไม่ถูกต้อง");
        }

        if (!Number.isFinite(amount) || amount <= 0) {
          throw new Error("Budget amount ต้องมากกว่า 0");
        }

        if (budgetType === "CATEGORY") {

          if (!categoryID) {
            throw new Error("กรุณาเลือก Expense Category");
          }

          const category = rows(
            "SELECT category_id FROM categories " +
            "WHERE category_id=? AND flow_type='EXPENSE'",
            [categoryID]
          )[0];

          if (!category) {
            throw new Error("ไม่พบ Expense Category");
          }
        }

        if (budgetType === "TOTAL" && categoryID) {
          throw new Error("Total Budget ไม่ต้องระบุ Category");
        }

        let duplicate = [];

        if (budgetType === "TOTAL") {

          duplicate = rows(
            "SELECT budget_id FROM budgets " +
            "WHERE budget_type='TOTAL' " +
            "AND budget_year=? " +
            "AND budget_month=? " +
            "AND status='ACTIVE'",
            [year, month]
          );

        } else {

          duplicate = rows(
            "SELECT budget_id FROM budgets " +
            "WHERE budget_type='CATEGORY' " +
            "AND category_id=? " +
            "AND budget_year=? " +
            "AND budget_month=? " +
            "AND status='ACTIVE'",
            [categoryID, year, month]
          );

        }

        if (duplicate.length > 0) {
          throw new Error(
            "มี Budget ประเภทนี้ในเดือนที่เลือกแล้ว"
          );
        }

        const budgetID = makeID("BUD");

        const budgetData = {
          budget_id: budgetID,
          budget_type: budgetType,
          category_id:
            budgetType === "CATEGORY"
              ? categoryID
              : null,
          budget_year: year,
          budget_month: month,
          amount_lak: amount,
          status: "ACTIVE",
          created_at: op.created_at,
          updated_at: op.created_at
        };

        db.run("BEGIN TRANSACTION");

        try {

          execute(
            "INSERT INTO budgets (" +
            "budget_id,budget_type,category_id," +
            "budget_year,budget_month,amount_lak," +
            "status,created_at,updated_at" +
            ") VALUES (?,?,?,?,?,?,?,?,?)",
            [
              budgetData.budget_id,
              budgetData.budget_type,
              budgetData.category_id,
              budgetData.budget_year,
              budgetData.budget_month,
              budgetData.amount_lak,
              budgetData.status,
              budgetData.created_at,
              budgetData.updated_at
            ]
          );

          // Budget is not a transaction.
          // Keep audit transaction_id NULL.
          audit(
            null,
            "BUDGET_CREATED",
            budgetData
          );

          db.run("COMMIT");

        } catch (e) {

          db.run("ROLLBACK");
          throw e;

        }

        send({
          message: "Budget created successfully",
          ...budgetData
        });

        return;
      }


      // READ MONTHLY BUDGET
      if (op.type === "BUDGET_OVERVIEW") {

        const d = op.data || {};

        const result = getBudgetOverview(
          d.year,
          d.month
        );

        send({
          message: "Budget overview loaded",
          ...result
        });

        return;
      }


      // CHECK AND CREATE BUDGET ALERTS
      if (op.type === "BUDGET_CHECK_ALERTS") {
        // V26: legacy budget_alerts are retained for history, but no new rows are generated.
        const d = op.data || {};
        const overview = getBudgetOverview(d.year, d.month);
        send({message:"Legacy alert generation disabled; V26 Event Engine is the replacement.",
          alerts_created:0, legacy_generation:false, year:overview.year, month:overview.month});
        return;

        /* V25 legacy implementation retained below for source traceability, unreachable. */
        const legacyData = op.data || {};

        const legacyOverview = getBudgetOverview(
          d.year,
          d.month
        );

        const thresholds = [80, 100];
        const createdAlerts = [];

        db.run("BEGIN TRANSACTION");

        try {

          for (const budget of legacyOverview.budgets) {

            if (budget.budget_lak <= 0) {
              continue;
            }

            for (const threshold of thresholds) {

              if (budget.usage_percent < threshold) {
                continue;
              }

              const existing = rows(
                "SELECT alert_id FROM budget_alerts " +
                "WHERE budget_id=? " +
                "AND budget_year=? " +
                "AND budget_month=? " +
                "AND alert_level=?",
                [
                  budget.budget_id,
                  legacyOverview.year,
                  legacyOverview.month,
                  threshold
                ]
              );

              if (existing.length > 0) {
                continue;
              }

              const alertID = makeID("BAL");

              const alertData = {
                alert_id: alertID,
                budget_id: budget.budget_id,
                budget_year: legacyOverview.year,
                budget_month: legacyOverview.month,
                alert_level: threshold,
                threshold_percent: threshold,
                spent_lak: budget.spent_lak,
                budget_lak: budget.budget_lak,
                created_at: op.created_at
              };

              execute(
                "INSERT INTO budget_alerts (" +
                "alert_id,budget_id,budget_year,budget_month," +
                "alert_level,threshold_percent,spent_lak," +
                "budget_lak,created_at" +
                ") VALUES (?,?,?,?,?,?,?,?,?)",
                [
                  alertData.alert_id,
                  alertData.budget_id,
                  alertData.budget_year,
                  alertData.budget_month,
                  alertData.alert_level,
                  alertData.threshold_percent,
                  alertData.spent_lak,
                  alertData.budget_lak,
                  alertData.created_at
                ]
              );

              audit(
                null,
                "BUDGET_ALERT_CREATED",
                alertData
              );

              createdAlerts.push({
                ...alertData,
                category_name: budget.category_name,
                budget_type: budget.budget_type
              });

            }
          }

          db.run("COMMIT");

        } catch (e) {

          db.run("ROLLBACK");
          throw e;

        }

        send({
          message: "Budget alert check completed",
          year: legacyOverview.year,
          month: legacyOverview.month,
          alerts_created: createdAlerts.length,
          alerts: createdAlerts
        });

        return;
      }

      // ======================================================
      // SQLITE V26 -> V27 MIGRATION
      // Separates historical Balance Adjustments from transactions.
      // Verifies exact row counts and balance-impact totals before deleting legacy rows.
      // ======================================================
      if (op.type === "MIGRATE_V27") {
        const version = Number(rows("PRAGMA user_version", [])[0].user_version);
        const tableNames = rows("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'", []).map(x=>x.name);
        const existing = tableNames.includes("account_adjustments");
        if (version === 27 && existing) {
          const check = rows("PRAGMA integrity_check", [])[0].integrity_check;
          if (check !== "ok") throw new Error("V27 integrity check failed: "+check);
          send({message:"V27 already installed and verified",migrated:false,version:27,tables:tableNames.length,integrity:check});
          return;
        }
        if (version !== 26 || tableNames.length !== 15 || existing) {
          throw new Error("V27 migration requires DEV SQLite V26 / 15 tables with no account_adjustments table. Found V"+version+" / "+tableNames.length+" tables. No changes made.");
        }
        const legacy = rows("SELECT * FROM transactions WHERE transaction_type IN ('BALANCE_ADJUSTMENT_IN','BALANCE_ADJUSTMENT_OUT') OR source_app='MANUAL_ADJUSTMENT' OR report_class='ADJUSTMENT'", []);
        const beforeCount = legacy.length;
        const beforeImpact = legacy.reduce((s,r)=>s+Number(r.balance_impact||0),0);
        db.run("BEGIN IMMEDIATE TRANSACTION");
        try {
          execute("CREATE TABLE account_adjustments ("+
            "adjustment_id TEXT PRIMARY KEY, legacy_transaction_id TEXT UNIQUE, account_id TEXT NOT NULL, "+
            "direction TEXT NOT NULL CHECK(direction IN ('ADD','SUBTRACT')), amount REAL NOT NULL CHECK(amount>0), "+
            "currency TEXT NOT NULL, balance_impact REAL NOT NULL, exchange_rate_to_lak REAL NOT NULL DEFAULT 1, "+
            "amount_lak REAL NOT NULL DEFAULT 0, note TEXT, occurred_at TEXT NOT NULL, "+
            "status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','CANCELLED')), "+
            "raw_data TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)");
          execute("CREATE INDEX idx_account_adjustments_account_date ON account_adjustments(account_id,occurred_at DESC)");
          execute("CREATE INDEX idx_account_adjustments_status ON account_adjustments(status)");
          for (const r of legacy) {
            const direction = Number(r.balance_impact||0) >= 0 ? "ADD" : "SUBTRACT";
            execute("INSERT INTO account_adjustments (adjustment_id,legacy_transaction_id,account_id,direction,amount,currency,balance_impact,exchange_rate_to_lak,amount_lak,note,occurred_at,status,raw_data,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [
              "ADJ_MIG_"+r.transaction_id, r.transaction_id, r.account_id, direction,
              Math.abs(Number(r.amount||r.balance_impact||0)), r.currency,
              Number(r.balance_impact||0), Number(r.exchange_rate_to_lak||1),
              Number(r.amount_lak||0), r.description||"", r.occurred_at,
              r.status==="CANCELLED"?"CANCELLED":"ACTIVE",
              JSON.stringify({legacy_transaction:r,source:"V26_TO_V27_MIGRATION"}),
              r.created_at||op.created_at, r.updated_at||r.created_at||op.created_at
            ]);
          }
          const copied = rows("SELECT COUNT(*) AS n,COALESCE(SUM(balance_impact),0) AS total FROM account_adjustments", [])[0];
          if (Number(copied.n)!==beforeCount || Math.abs(Number(copied.total||0)-beforeImpact)>0.000001) {
            throw new Error("Adjustment copy verification failed; transaction rows retained.");
          }
          execute("DELETE FROM transactions WHERE transaction_type IN ('BALANCE_ADJUSTMENT_IN','BALANCE_ADJUSTMENT_OUT') OR source_app='MANUAL_ADJUSTMENT' OR report_class='ADJUSTMENT'", []);
          const remaining = Number(rows("SELECT COUNT(*) AS n FROM transactions WHERE transaction_type IN ('BALANCE_ADJUSTMENT_IN','BALANCE_ADJUSTMENT_OUT') OR source_app='MANUAL_ADJUSTMENT' OR report_class='ADJUSTMENT'", [])[0].n||0);
          if (remaining!==0) throw new Error("Legacy adjustment cleanup verification failed.");
          execute("PRAGMA user_version = 27", []);
          const integrity = rows("PRAGMA integrity_check", [])[0].integrity_check;
          if (integrity!=="ok") throw new Error("V27 integrity_check failed: "+integrity);
          const totalAfter = rows("SELECT COUNT(*) AS n,COALESCE(SUM(balance_impact),0) AS total FROM account_adjustments", [])[0];
          if (Number(totalAfter.n)!==beforeCount || Math.abs(Number(totalAfter.total||0)-beforeImpact)>0.000001) throw new Error("Final adjustment verification failed.");
          db.run("COMMIT");
          send({message:"SQLite V27 migration completed",migrated:true,version:27,tables:16,integrity:"ok",moved_adjustments:beforeCount,verified_balance_impact:beforeImpact,remaining_legacy_rows:0});
          return;
        } catch(e) { try{db.run("ROLLBACK");}catch(_){} throw e; }
      }

      // ======================================================
      // SQLITE V25 -> V26 MIGRATION
      // Adds exactly four notification tables; preserves all V25 data.
      // No foreign keys to mutable finance records; IDs and snapshots are retained.
      // ======================================================
      if (op.type === "MIGRATE_V26") {
        const version = Number(rows("PRAGMA user_version", [])[0].user_version);
        const tableNames = rows(
          "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name", []
        ).map(x => x.name);
        const required = ["notification_events", "notification_groups", "notification_history", "notification_settings"];
        const requiredIndexes = [
          "idx_notification_events_period", "idx_notification_events_cycle",
          "idx_notification_groups_created", "idx_notification_groups_delivery",
          "idx_notification_history_created", "idx_notification_history_read",
          "idx_notification_history_group", "idx_notification_history_type"
        ];
        const coreV25 = ["transactions", "categories", "accounts", "exchange_rates", "audit_logs", "budgets", "budget_alerts"];
        const expectedColumns = {
          notification_events:["event_id","event_key","event_type","category_id","transaction_id","budget_id","processing_cycle_id","budget_year","budget_month","threshold_percent","spent_lak","budget_lak","crossing_sequence","created_at"],
          notification_groups:["group_id","processing_cycle_id","event_count","notification_title","privacy_message","detailed_message","ios_notification_id","created_at","delivery_status","attempt_count","last_attempt_at","last_error","scheduled_at"],
          notification_history:["notification_id","event_id","group_id","title","message","category_name_snapshot","merchant_snapshot","description_snapshot","amount_lak","transaction_reference","event_type","read_status","created_at","read_at"],
          notification_settings:["setting_key","setting_value","updated_at"]
        };
        function validateV26Schema() {
          const actualTables = rows("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'", []).map(x=>x.name);
          const actualIndexes = rows("SELECT name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%'", []).map(x=>x.name);
          if (actualTables.length !== 15 || !required.every(x=>actualTables.includes(x))) throw new Error("V26 table verification failed");
          if (!requiredIndexes.every(x=>actualIndexes.includes(x))) throw new Error("V26 index verification failed");
          for (const table of required) {
            const cols = rows('PRAGMA table_info("'+table+'")', []).map(x=>x.name);
            if (!expectedColumns[table].every(x=>cols.includes(x))) throw new Error("V26 column verification failed: "+table);
          }
          const settingKeys = rows("SELECT setting_key FROM notification_settings", []).map(x=>x.setting_key);
          const expectedSettings = ["push_budget_warning","push_budget_over","push_no_budget","push_uncategorized","privacy_mode","permission_prompted","badge_enabled"];
          if (!expectedSettings.every(x=>settingKeys.includes(x))) throw new Error("V26 default settings verification failed");
          const check = rows("PRAGMA integrity_check", [])[0].integrity_check;
          if (check !== "ok") throw new Error("V26 integrity check failed: "+check);
          return {tables:actualTables.length,indexes:requiredIndexes.length,integrity:check};
        }
        if (version === 26) {
          const validated = validateV26Schema();
          send({message:"V26 already installed and schema verified", migrated:false, version:26, tables:validated.tables, indexes:validated.indexes, integrity:validated.integrity});
          return;
        }
        if (version !== 25 || tableNames.length !== 11) {
          throw new Error("V26 migration requires SQLite V25 / 11 tables. Found V" + version + " / " + tableNames.length + " tables. No changes made.");
        }
        if (!coreV25.every(x=>tableNames.includes(x))) {
          throw new Error("V25 core schema is incomplete. Required finance tables are missing; migration stopped.");
        }
        if (required.some(x => tableNames.includes(x))) {
          throw new Error("Partial V26 table set detected in V25 database. Migration stopped for manual inspection.");
        }
        db.run("BEGIN IMMEDIATE TRANSACTION");
        try {
          execute(
            "CREATE TABLE notification_events (" +
            "event_id TEXT PRIMARY KEY," +
            "event_key TEXT NOT NULL UNIQUE," +
            "event_type TEXT NOT NULL CHECK(event_type IN ('BUDGET_WARNING','BUDGET_OVER','NO_BUDGET','UNCATEGORIZED'))," +
            "category_id TEXT, transaction_id TEXT, budget_id TEXT, processing_cycle_id TEXT," +
            "budget_year INTEGER NOT NULL, budget_month INTEGER NOT NULL CHECK(budget_month BETWEEN 1 AND 12)," +
            "threshold_percent REAL, spent_lak REAL, budget_lak REAL," +
            "crossing_sequence INTEGER NOT NULL DEFAULT 1 CHECK(crossing_sequence >= 1)," +
            "created_at TEXT NOT NULL" +
            ")", []
          );
          execute(
            "CREATE TABLE notification_groups (" +
            "group_id TEXT PRIMARY KEY, processing_cycle_id TEXT NOT NULL UNIQUE," +
            "event_count INTEGER NOT NULL DEFAULT 0 CHECK(event_count >= 0)," +
            "notification_title TEXT NOT NULL, privacy_message TEXT, detailed_message TEXT," +
            "ios_notification_id TEXT, created_at TEXT NOT NULL," +
            "delivery_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(delivery_status IN ('PENDING','SCHEDULED','FAILED','NOT_REQUIRED'))," +
            "attempt_count INTEGER NOT NULL DEFAULT 0 CHECK(attempt_count >= 0)," +
            "last_attempt_at TEXT, last_error TEXT, scheduled_at TEXT" +
            ")", []
          );
          execute(
            "CREATE TABLE notification_history (" +
            "notification_id TEXT PRIMARY KEY, event_id TEXT NOT NULL, group_id TEXT," +
            "title TEXT NOT NULL, message TEXT NOT NULL, category_name_snapshot TEXT," +
            "merchant_snapshot TEXT, description_snapshot TEXT, amount_lak REAL," +
            "transaction_reference TEXT, event_type TEXT NOT NULL," +
            "read_status TEXT NOT NULL DEFAULT 'UNREAD' CHECK(read_status IN ('READ','UNREAD'))," +
            "created_at TEXT NOT NULL, read_at TEXT" +
            ")", []
          );
          execute(
            "CREATE TABLE notification_settings (" +
            "setting_key TEXT PRIMARY KEY, setting_value TEXT NOT NULL, updated_at TEXT NOT NULL" +
            ")", []
          );
          execute("CREATE INDEX idx_notification_events_period ON notification_events(budget_year,budget_month,created_at)", []);
          execute("CREATE INDEX idx_notification_events_cycle ON notification_events(processing_cycle_id)", []);
          execute("CREATE INDEX idx_notification_groups_created ON notification_groups(created_at)", []);
          execute("CREATE INDEX idx_notification_groups_delivery ON notification_groups(delivery_status)", []);
          execute("CREATE INDEX idx_notification_history_created ON notification_history(created_at DESC,notification_id)", []);
          execute("CREATE INDEX idx_notification_history_read ON notification_history(read_status,created_at DESC)", []);
          execute("CREATE INDEX idx_notification_history_group ON notification_history(group_id)", []);
          execute("CREATE INDEX idx_notification_history_type ON notification_history(event_type)", []);
          const defaults = [
            ["push_budget_warning","true"], ["push_budget_over","true"],
            ["push_no_budget","true"], ["push_uncategorized","true"],
            ["privacy_mode","PRIVACY"], ["permission_prompted","false"],
            ["badge_enabled","true"]
          ];
          for (const item of defaults) {
            execute("INSERT INTO notification_settings(setting_key,setting_value,updated_at) VALUES(?,?,?)",
              [item[0],item[1],op.created_at]);
          }
          execute("PRAGMA user_version = 26", []);
          const migratedVersion = Number(rows("PRAGMA user_version", [])[0].user_version);
          if (migratedVersion !== 26) throw new Error("V26 user_version verification failed");
          validateV26Schema();
          db.run("COMMIT");
        } catch (e) {
          try { db.run("ROLLBACK"); } catch (_) {}
          throw e;
        }
        send({message:"SQLite V26 migration completed", migrated:true, version:26, tables:15, indexes:8, integrity:"ok", added_tables:required});
        return;
      }

      // END BUDGET ENGINE V25
      // MIGRATE SQLITE V24 TO V25
      if (op.type === "MIGRATE_BUDGET_V25") {

        const version = Number(
          rows("PRAGMA user_version", [])[0].user_version
        );

        const existingTables = Number(
          rows(
            "SELECT COUNT(*) AS n FROM sqlite_master " +
            "WHERE type='table' AND name NOT LIKE 'sqlite_%'",
            []
          )[0].n
        );

        if (version === 25 && existingTables === 11) {
          send({
            message:"Budget V25 already installed",
            migrated:false
          });
          return;
        }

        if (version !== 24 || existingTables !== 9) {
          throw new Error(
            "Migration stopped. Expected SQLite V24 / 9 tables. " +
            "Found V" + version + " / " + existingTables + " tables."
          );
        }

        db.run("BEGIN TRANSACTION");

        try {

          execute(
            "CREATE TABLE budgets (" +
            "budget_id TEXT PRIMARY KEY, " +
            "budget_type TEXT NOT NULL " +
            "CHECK (budget_type IN ('TOTAL','CATEGORY')), " +
            "category_id TEXT, " +
            "budget_year INTEGER NOT NULL, " +
            "budget_month INTEGER NOT NULL " +
            "CHECK (budget_month BETWEEN 1 AND 12), " +
            "amount_lak REAL NOT NULL " +
            "CHECK (amount_lak >= 0), " +
            "status TEXT NOT NULL DEFAULT 'ACTIVE' " +
            "CHECK (status IN ('ACTIVE','INACTIVE')), " +
            "created_at TEXT NOT NULL, " +
            "updated_at TEXT NOT NULL" +
            ")",
            []
          );

          execute(
            "CREATE UNIQUE INDEX idx_budget_total_period " +
            "ON budgets (budget_year, budget_month) " +
            "WHERE budget_type='TOTAL' AND status='ACTIVE'",
            []
          );

          execute(
            "CREATE UNIQUE INDEX idx_budget_category_period " +
            "ON budgets (category_id, budget_year, budget_month) " +
            "WHERE budget_type='CATEGORY' AND status='ACTIVE'",
            []
          );

          execute(
            "CREATE TABLE budget_alerts (" +
            "alert_id TEXT PRIMARY KEY, " +
            "budget_id TEXT NOT NULL, " +
            "budget_year INTEGER NOT NULL, " +
            "budget_month INTEGER NOT NULL, " +
            "alert_level INTEGER NOT NULL " +
            "CHECK (alert_level IN (80,100)), " +
            "threshold_percent REAL NOT NULL, " +
            "spent_lak REAL NOT NULL, " +
            "budget_lak REAL NOT NULL, " +
            "created_at TEXT NOT NULL, " +
            "UNIQUE (budget_id, budget_year, budget_month, alert_level)" +
            ")",
            []
          );

          execute(
            "CREATE INDEX idx_budget_alerts_period " +
            "ON budget_alerts (budget_year,budget_month)",
            []
          );

          execute("PRAGMA user_version = 25", []);

          const newVersion = Number(
            rows("PRAGMA user_version", [])[0].user_version
          );

          const newTables = Number(
            rows(
              "SELECT COUNT(*) AS n FROM sqlite_master " +
              "WHERE type='table' AND name NOT LIKE 'sqlite_%'",
              []
            )[0].n
          );

          if (newVersion !== 25 || newTables !== 11) {
            throw new Error(
              "Migration verification failed"
            );
          }

          db.run("COMMIT");

        } catch (e) {
          db.run("ROLLBACK");
          throw e;
        }

        send({
          message:"Budget database migration completed",
          migrated:true,
          version:25,
          tables:11
        });

        return;
      }

      // READ-ONLY FINANCIAL INSIGHTS — BUILD 09.9
      if (op.type === "GET_FINANCIAL_INSIGHTS") {
        const d = op.data || {};
        const fromDate = String(d.from_date || "");
        const toDate = String(d.to_date || "");
        if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(fromDate) ||
            !/^\\d{4}-\\d{2}-\\d{2}$/.test(toDate) ||
            fromDate > toDate) {
          throw new Error("ช่วงวันที่ไม่ถูกต้อง");
        }
        const where = "status='ACTIVE' AND occurred_at>=? AND occurred_at<? " +
          "AND report_class IN ('INCOME','EXPENSE') " +
          "AND (transaction_type NOT IN ('TRANSFER_OUT','TRANSFER_IN') OR source_app <> 'MANUAL_TRANSFER')";
        const params = [fromDate + "T00:00:00", toDate + "T24:00:00"];
        const totals = rows(
          "SELECT report_class,COUNT(*) AS transaction_count," +
          "COALESCE(SUM(amount_lak),0) AS total_lak " +
          "FROM transactions WHERE " + where + " GROUP BY report_class",
          params
        );
        const monthly = rows(
          "SELECT substr(occurred_at,1,7) AS period,report_class," +
          "COALESCE(SUM(amount_lak),0) AS total_lak,COUNT(*) AS transaction_count " +
          "FROM transactions WHERE " + where +
          " GROUP BY substr(occurred_at,1,7),report_class ORDER BY period",
          params
        );
        const categories = rows(
          "SELECT c.category_name,COALESCE(SUM(t.amount_lak),0) AS total_lak," +
          "COUNT(*) AS transaction_count " +
          "FROM transactions t LEFT JOIN categories c ON c.category_id=t.category_id " +
          "WHERE t.status='ACTIVE' AND t.occurred_at>=? AND t.occurred_at<? " +
          "AND t.report_class='EXPENSE' " +
          "AND (t.transaction_type NOT IN ('TRANSFER_OUT','TRANSFER_IN') OR t.source_app <> 'MANUAL_TRANSFER') " +
          "GROUP BY t.category_id,c.category_name ORDER BY total_lak DESC",
          params
        );
        const byAccount = rows(
          "SELECT a.account_name,a.currency,t.report_class," +
          "COALESCE(SUM(t.amount_lak),0) AS total_lak,COUNT(*) AS transaction_count " +
          "FROM transactions t LEFT JOIN accounts a ON a.account_id=t.account_id " +
          "WHERE t.status='ACTIVE' AND t.occurred_at>=? AND t.occurred_at<? " +
          "AND t.report_class IN ('INCOME','EXPENSE') " +
          "AND (t.transaction_type NOT IN ('TRANSFER_OUT','TRANSFER_IN') OR t.source_app <> 'MANUAL_TRANSFER') " +
          "GROUP BY t.account_id,a.account_name,a.currency,t.report_class " +
          "ORDER BY a.account_name,t.report_class",
          params
        );
        const income = Number((totals.find(x => x.report_class === "INCOME") || {}).total_lak || 0);
        const expense = Number((totals.find(x => x.report_class === "EXPENSE") || {}).total_lak || 0);
        const net = income - expense;
        const savingRate = income > 0 ? (net / income) * 100 : 0;
        send({
          from_date:fromDate, to_date:toDate,
          income_lak:income, expense_lak:expense, net_lak:net, saving_rate:savingRate,
          income_count:Number((totals.find(x => x.report_class === "INCOME") || {}).transaction_count || 0),
          expense_count:Number((totals.find(x => x.report_class === "EXPENSE") || {}).transaction_count || 0),
          monthly, expense_categories:categories, account_breakdown:byAccount
        });
        return;
      }

      // FINANCIAL REPORT EXPORT — BUILD 10.0
      if (op.type === "GET_FINANCIAL_REPORT") {
        const d = op.data || {};
        const fromDate = String(d.from_date || "");
        const toDate = String(d.to_date || "");
        if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(fromDate) ||
            !/^\\d{4}-\\d{2}-\\d{2}$/.test(toDate) ||
            fromDate > toDate) {
          throw new Error("ช่วงวันที่ไม่ถูกต้อง");
        }
        const params = [fromDate + "T00:00:00", toDate + "T24:00:00"];
        const baseWhere = "t.status='ACTIVE' AND t.occurred_at>=? AND t.occurred_at<? " +
          "AND t.report_class IN ('INCOME','EXPENSE') " +
          "AND (t.transaction_type NOT IN ('TRANSFER_OUT','TRANSFER_IN') OR t.source_app <> 'MANUAL_TRANSFER')";
        const totals = rows(
          "SELECT t.report_class,COUNT(*) AS transaction_count," +
          "COALESCE(SUM(t.amount_lak),0) AS total_lak " +
          "FROM transactions t WHERE " + baseWhere + " GROUP BY t.report_class", params
        );
        const monthly = rows(
          "SELECT substr(t.occurred_at,1,7) AS period,t.report_class," +
          "COALESCE(SUM(t.amount_lak),0) AS total_lak,COUNT(*) AS transaction_count " +
          "FROM transactions t WHERE " + baseWhere +
          " GROUP BY substr(t.occurred_at,1,7),t.report_class ORDER BY period", params
        );
        const categories = rows(
          "SELECT COALESCE(c.category_name,'Uncategorized') AS category_name," +
          "COALESCE(SUM(t.amount_lak),0) AS total_lak,COUNT(*) AS transaction_count " +
          "FROM transactions t LEFT JOIN categories c ON c.category_id=t.category_id " +
          "WHERE " + baseWhere + " AND t.report_class='EXPENSE' " +
          "GROUP BY t.category_id,c.category_name ORDER BY total_lak DESC", params
        );
        const accountsReport = rows(
          "SELECT COALESCE(a.account_name,'Unknown') AS account_name," +
          "COALESCE(a.currency,t.currency) AS currency,t.report_class," +
          "COALESCE(SUM(t.amount_lak),0) AS total_lak,COUNT(*) AS transaction_count " +
          "FROM transactions t LEFT JOIN accounts a ON a.account_id=t.account_id " +
          "WHERE " + baseWhere +
          " GROUP BY t.account_id,a.account_name,a.currency,t.currency,t.report_class " +
          "ORDER BY account_name,t.report_class", params
        );
        const detail = rows(
          "SELECT t.transaction_id,t.reference_id,t.occurred_at,t.transaction_type," +
          "t.report_class,t.description,t.amount,t.currency,t.amount_lak," +
          "COALESCE(a.account_name,'') AS account_name," +
          "COALESCE(c.category_name,'Uncategorized') AS category_name " +
          "FROM transactions t LEFT JOIN accounts a ON a.account_id=t.account_id " +
          "LEFT JOIN categories c ON c.category_id=t.category_id " +
          "WHERE " + baseWhere + " ORDER BY t.occurred_at,t.created_at", params
        );
        const income = Number((totals.find(x => x.report_class === "INCOME") || {}).total_lak || 0);
        const expense = Number((totals.find(x => x.report_class === "EXPENSE") || {}).total_lak || 0);
        send({
          from_date:fromDate,to_date:toDate,income_lak:income,expense_lak:expense,
          net_lak:income-expense,
          income_count:Number((totals.find(x => x.report_class === "INCOME") || {}).transaction_count || 0),
          expense_count:Number((totals.find(x => x.report_class === "EXPENSE") || {}).transaction_count || 0),
          monthly,expense_categories:categories,account_breakdown:accountsReport,
          transactions:detail
        });
        return;
      }

      throw new Error("Unknown operation: " + op.type);
    } catch (e) {
      if (db) {
        try { db.close(); } catch (ignore) {}
      }
      completion(JSON.stringify({ok:false, error:String(e)}));
    }
  })();
  "STARTED";
  `;

  const raw = await web.evaluateJavaScript(js, true);

  if (typeof raw !== "string") {
    throw new Error("SQLite bridge returned an unsupported response type");
  }

  return JSON.parse(raw);
}


async function verifyDB(engineSource, base64) {
  const r = await runSQL(
    engineSource,
    base64,
    {type:"STATUS"}
  );

  if (!r.ok) {
    throw new Error(r.error || "Database error");
  }

  const version = Number(r.version);
  const tables = Number(r.tables);

  const validV24 =
    version === 24 && tables === 9;

  const validV25 =
    version === 25 && tables === 11;

  const validV26 =
    version === 26 && tables === 15 &&
    ["transactions","categories","accounts","exchange_rates","audit_logs","budgets","budget_alerts",
     "notification_events","notification_groups","notification_history","notification_settings"].every(x => (r.tableNames || []).includes(x)) &&
    ["idx_notification_events_period","idx_notification_events_cycle",
     "idx_notification_groups_created","idx_notification_groups_delivery",
     "idx_notification_history_created","idx_notification_history_read",
     "idx_notification_history_group","idx_notification_history_type"].every(x => (r.indexNames || []).includes(x));

  const validV27 =
    version === 27 && tables === 16 &&
    ["transactions","categories","accounts","exchange_rates","audit_logs","budgets","budget_alerts",
     "notification_events","notification_groups","notification_history","notification_settings","account_adjustments"].every(x => (r.tableNames || []).includes(x)) &&
    ["idx_notification_events_period","idx_notification_events_cycle",
     "idx_notification_groups_created","idx_notification_groups_delivery",
     "idx_notification_history_created","idx_notification_history_read",
     "idx_notification_history_group","idx_notification_history_type",
     "idx_account_adjustments_account_date","idx_account_adjustments_status"].every(x => (r.indexNames || []).includes(x));

  if (
    r.integrity !== "ok" ||
    (!validV24 && !validV25 && !validV26 && !validV27)
  ) {
    throw new Error(
      "Database verification failed: " +
      JSON.stringify({
        integrity:r.integrity,
        version,
        tables
      })
    );
  }

  return r;
}

async function safeSave(base64, engineSource) {
  const original = fm.read(dbPath);

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");

  const backupName =
  "backup_DEV_build110_" + stamp + ".sqlite";
  const backupPath = fm.joinPath(root, backupName);

  const tempPath = fm.joinPath(
    root,
    "gemin_finance_v24_dev_temp.sqlite"
  );

  // 1. Create backup before modifying the main database.
  fm.write(backupPath, original);

  if (
    !fm.fileExists(backupPath) ||
    !sameData(fm.read(backupPath), original)
  ) {
    throw new Error("Backup verification failed");
  }

  // 2. Write the new database to a temporary file.
  const newData = Data.fromBase64String(base64);

  fm.write(tempPath, newData);

  if (
    !fm.fileExists(tempPath) ||
    !sameData(fm.read(tempPath), newData)
  ) {
    throw new Error("Temporary database verification failed");
  }

  // 3. Verify temporary database before replacing the original.
  await verifyDB(
    engineSource,
    fm.read(tempPath).toBase64String()
  );

  try {
    // 4. Replace main database.
    fm.write(dbPath, fm.read(tempPath));

    if (!sameData(fm.read(dbPath), fm.read(tempPath))) {
      throw new Error("Main database file mismatch");
    }

    // 5. Verify the main database again.
    await verifyDB(
      engineSource,
      fm.read(dbPath).toBase64String()
    );

    return backupName;

  } catch (e) {
    // Restore original database if saving fails.
    fm.write(dbPath, original);

    if (!sameData(fm.read(dbPath), original)) {
      throw new Error("CRITICAL: Original database restore failed");
    }

    throw new Error(
      "Save failed; original database restored. " + e
    );
  }
}

async function executeAction(action, engineSource) {
  const operation = {
    ...action,
    created_at:new Date().toISOString()
  };

  const result = await runSQL(
    engineSource,
    fm.read(dbPath).toBase64String(),
    operation
  );

  if (!result.ok) {
    throw new Error(result.error);
  }

  const backup = await safeSave(
    result.base64,
    engineSource
  );

  return {result, backup};
}


async function migrateV26(engineSource) {
  const currentData = fm.read(dbPath).toBase64String();
  const before = await verifyDB(engineSource, currentData);
  if (before.integrity !== "ok") throw new Error("DEV database integrity check failed. Migration stopped.");
  const version = Number(before.version), tableCount = Number(before.tables);
  if (version !== 25 && version !== 26) {
    throw new Error("V26 migration requires DEV SQLite V25 / 11 tables or V26 for schema revalidation. Found V"+version+" / "+tableCount+" tables.");
  }
  if (version === 25 && tableCount !== 11) {
    throw new Error("V25 table count mismatch. Migration stopped without modifying DEV database.");
  }
  if (version === 26 && tableCount !== 15) {
    throw new Error("V26 table count mismatch. Migration stopped without modifying DEV database.");
  }
  // Run the migration operation even for an existing V26 database so that
  // its columns, indexes, defaults and integrity are revalidated, not just its version.
  const migrated = await runSQL(engineSource,currentData,{type:"MIGRATE_V26",created_at:new Date().toISOString()});
  if (!migrated.ok) throw new Error(migrated.error);
  if (Number(migrated.version)!==26 || Number(migrated.tables)!==15 || migrated.integrity!=="ok") {
    throw new Error("V26 migration output verification failed. Original DEV database remains unchanged.");
  }
  if (migrated.migrated !== true) {
    return {migrated:false,version:26,tables:15,indexes:Number(migrated.indexes)||8,integrity:"ok",backup:null};
  }
  const backup = await safeSave(migrated.base64,engineSource);
  const after = await verifyDB(engineSource,fm.read(dbPath).toBase64String());
  if (Number(after.version)!==26 || Number(after.tables)!==15 || after.integrity!=="ok") {
    throw new Error("Post-save V26 verification failed. Check verified backup: "+backup);
  }
  return {migrated:true,version:26,tables:15,indexes:8,integrity:"ok",backup:backup};
}

async function migrateV27(engineSource) {
  const currentData = fm.read(dbPath).toBase64String();
  const before = await verifyDB(engineSource,currentData);
  if (before.integrity!=="ok") throw new Error("DEV database integrity check failed. V27 migration stopped.");
  if (Number(before.version)!==26 || Number(before.tables)!==15) {
    throw new Error("V27 migration requires SQLite V26 / 15 tables. Found V"+before.version+" / "+before.tables+" tables.");
  }
  const migrated = await runSQL(engineSource,currentData,{type:"MIGRATE_V27",created_at:new Date().toISOString()});
  if (!migrated.ok) throw new Error(migrated.error);
  if (Number(migrated.version)!==27 || Number(migrated.tables)!==16 || migrated.integrity!=="ok") {
    throw new Error("V27 migration output verification failed. Original DEV database remains unchanged.");
  }
  if (migrated.migrated!==true) return {migrated:false,version:27,tables:16,integrity:"ok",backup:null};
  const backup = await safeSave(migrated.base64,engineSource);
  const after = await verifyDB(engineSource,fm.read(dbPath).toBase64String());
  if (Number(after.version)!==27 || Number(after.tables)!==16 || after.integrity!=="ok") {
    throw new Error("Post-save V27 verification failed. Check verified backup: "+backup);
  }
  return {migrated:true,version:27,tables:16,integrity:"ok",moved_adjustments:Number(migrated.moved_adjustments)||0,verified_balance_impact:Number(migrated.verified_balance_impact)||0,backup};
}

async function migrateBudgetV25(engineSource) {

  const currentData = fm.read(dbPath).toBase64String();

  // Verify original database.
  const before = await verifyDB(
    engineSource,
    currentData
  );

  const currentVersion = Number(before.version);
  const currentTables = Number(before.tables);

  // Prevent duplicate migration.
  if (
    before.integrity === "ok" &&
    currentVersion === 25 &&
    currentTables === 11
  ) {
    return {
      backup:null,
      version:25,
      tables:11,
      integrity:"ok",
      migrated:false
    };
  }

  // Only migrate V24 / 9 tables.
  if (
    currentVersion !== 24 ||
    currentTables !== 9 ||
    before.integrity !== "ok"
  ) {
    throw new Error(
      "Migration requires SQLite V24 / 9 tables / integrity OK. " +
      "Found V" + currentVersion +
      " / " + currentTables + " tables."
    );
  }

  // Run migration in memory first.
  const migrated = await runSQL(
    engineSource,
    currentData,
    {
      type:"MIGRATE_BUDGET_V25",
      created_at:new Date().toISOString()
    }
  );

  if (!migrated.ok) {
    throw new Error(migrated.error);
  }

  if (
    Number(migrated.version) !== 25 ||
    Number(migrated.tables) !== 11
  ) {
    throw new Error(
      "Migration output verification failed"
    );
  }

  // Safe Save creates verified V24 backup.
  const backup = await safeSave(
    migrated.base64,
    engineSource
  );

  // Verify final database.
  const after = await verifyDB(
    engineSource,
    fm.read(dbPath).toBase64String()
  );

  if (
    Number(after.version) !== 25 ||
    Number(after.tables) !== 11 ||
    after.integrity !== "ok"
  ) {
    throw new Error(
      "Final migration verification failed"
    );
  }

  return {
    backup,
    version:after.version,
    tables:after.tables,
    integrity:after.integrity,
    migrated:true
  };
}

async function openDashboard(engineSource,previewResult,budgetResult,insightsResult,transactionAuditResult) {
  // Build date-input values from local calendar components, not UTC ISO strings.
  // toISOString() can shift the date backwards in UTC+ time zones.
  const localDateInput = (date) =>
    date.getFullYear() + "-" +
    String(date.getMonth() + 1).padStart(2, "0") + "-" +
    String(date.getDate()).padStart(2, "0");

  // The selected dashboard period belongs to the Dashboard render scope.
  // Keep it out of runSQL(), where insightsResult is not available.
  const initialPeriod = (() => {
    const from = insightsResult && /^\d{4}-\d{2}-\d{2}$/.test(String(insightsResult.from_date || ""))
      ? String(insightsResult.from_date) : localDateInput(new Date());
    const parts = from.split("-").map(Number);
    return { year: parts[0], month: parts[1] };
  })();

  const status = await verifyDB(
    engineSource, fm.read(dbPath).toBase64String()
  );
  const allAccounts = Array.isArray(status.accounts) ? status.accounts : [];
  const accounts = allAccounts.filter(a =>
    String(a.status || "").trim().toUpperCase() === "ACTIVE"
  );
  const totals = Array.isArray(status.totals) ? status.totals : [];
  const transactions = Array.isArray(status.transactions) ? status.transactions : [];
  const expenseCategories = Array.isArray(status.expenseCategories) ? status.expenseCategories : [];
  const web = new WebView();
  let pending = null;
  let bridgeError = null;

  const options = accounts.map(a =>
    '<option value="' + String(a.account_id).replace(/"/g,"&quot;") +
    '">' + String(a.account_name) + " (" + String(a.currency) + ")</option>"
  ).join("");
function escapeHTML(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

  const html = `
<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box}
:root{color-scheme:dark}
html{overflow-anchor:none;scroll-behavior:auto}body{overflow-anchor:none;margin:0;padding:18px 15px calc(112px + env(safe-area-inset-bottom));background:#0b1020;color:#f7f8ff;font-family:-apple-system,BlinkMacSystemFont,sans-serif}
h2{margin:5px 0 16px;font-size:24px;letter-spacing:-.5px;color:#f7f8ff}
h3,h4{color:#f2f4ff;margin:20px 0 12px}
.card{background:linear-gradient(145deg,#192642,#151d33);border:1px solid #354667;border-radius:18px;padding:16px;margin-bottom:13px;box-shadow:0 8px 24px rgba(0,0,0,.22)}
.hero{background:linear-gradient(135deg,#61e3a5 0%,#31bd91 100%);color:#071b19;border-radius:20px;padding:20px;margin-bottom:14px;box-shadow:0 8px 24px rgba(49,189,145,.12)}
.hero .muted{color:#174d40!important}
.hero strong{font-size:30px;letter-spacing:-.6px}
.muted{font-size:13px;color:#929bb8}
button{width:100%;padding:14px;border:1px solid #29314c;border-radius:13px;margin:5px 0;background:#202944;color:#f7f8ff;font-size:15px;font-weight:700}
.green{background:#37c995;border-color:#37c995;color:#071b19}.red{background:#e85d70;border-color:#e85d70;color:#fff}.light{background:#202944;color:#e7ebff}button:disabled{background:#30364a!important;color:#7e879f!important;opacity:.65}
input,select{width:100%;padding:14px;margin:6px 0 14px;border:1px solid #303752;border-radius:12px;font-size:16px;background:#171c30;color:#f7f8ff}
label{font-size:13px;color:#a5aec8}
.balance{padding:12px 0;border-bottom:1px solid #272d43}
.amount{font-size:19px;font-weight:750;color:#f5f7ff}
hr{border-color:#2a3047!important}
#totals .balance,#accountList .balance{background:linear-gradient(120deg,#202f50,#1a2440);border:1px solid #40557d;border-radius:13px;padding:13px;margin:8px 0}
#financialInsights .balance{border-color:#354362;background:#1a2137;border-radius:13px;margin:8px 0;padding:13px}
#financialInsights .balance:nth-child(1){border-left:4px solid #36d6a0;background:linear-gradient(90deg,rgba(54,214,160,.14),#1a2137 58%)}
#financialInsights .balance:nth-child(2){border-left:4px solid #ff7188;background:linear-gradient(90deg,rgba(255,113,136,.14),#1a2137 58%)}
#financialInsights .balance:nth-child(3){border-left:4px solid #62a8ff;background:linear-gradient(90deg,rgba(98,168,255,.14),#1a2137 58%)}
#financialInsights .balance:nth-child(4){border-left:4px solid #b99aff;background:linear-gradient(90deg,rgba(185,154,255,.14),#1a2137 58%)}
#financialInsights h4{font-size:18px;margin-top:24px}

.recent-row-button{width:100%;display:flex;align-items:center;gap:10px;text-align:left;background:transparent;border:0;border-bottom:1px solid #303b57;padding:12px 2px;color:#f4f6ff;cursor:pointer}
.recent-row-button:last-child{border-bottom:0}
.recent-row-button .recent-main{display:flex;flex:1;min-width:0;flex-direction:column;gap:4px}
.recent-row-button .recent-main b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px}
.recent-row-button .recent-main small,.recent-row-button .recent-side small{color:#9aa6c2;font-size:10px}
.recent-row-button .recent-side{display:flex;flex-direction:column;align-items:flex-end;gap:4px;white-space:nowrap}
.recent-row-button .recent-icon.transfer{background:#263a5d;color:#83bfff}
.recent-row-button .recent-icon.in{background:#183c38;color:#55dda9}
.recent-row-button .recent-icon.out{background:#432b3d;color:#ff8da2}
.recent-row-button:active{background:#202b45}
#history{color:#f4f6ff}
#history .balance{border-color:#354362;background:#1b2742;border-radius:12px;padding:12px;margin:8px 0}
#budgetDashboard .card{background:linear-gradient(135deg,#1c2b49,#192039);border-color:#40557d}
#budgetDashboard .balance{border-color:#40557d}
input:focus,select:focus{outline:2px solid #5c9dff;border-color:#5c9dff}
button.green{background:linear-gradient(100deg,#3cdaa5,#35bfe0);border:0;color:#08221f}
button.light{background:linear-gradient(100deg,#26385f,#354b78);border-color:#50699b}
a{color:#79e8c0}
::placeholder{color:#737d9b}

/* BUILD 10.4 mobile-app dashboard */
body{background:#0b1020;padding:14px 14px 94px;color:#f7f8ff}
.app-header{display:flex;align-items:center;justify-content:space-between;margin:4px 2px 16px}
.brand{display:flex;align-items:center;gap:9px}.brand-mark{width:36px;height:36px;border-radius:12px;background:#dfff62;color:#11182c;display:grid;place-items:center;font-weight:900;font-size:19px}
.brand b{display:block;font-size:15px;letter-spacing:1px}.brand small{display:block;color:#8994b1;font-size:9px;letter-spacing:1.3px;margin-top:2px}
.header-actions{display:flex;align-items:center;gap:8px}.period-chip{background:#1c2540;border:1px solid #34415f;border-radius:20px;padding:7px 10px;font-size:10px;color:#c6cee2}
.avatar{width:31px;height:31px;border-radius:50%;background:#7b8cff;color:white;display:grid;place-items:center;font-weight:800}
.balance-hero{background:#eaff72;color:#10172a;border-radius:21px;padding:18px 17px 15px;margin-bottom:18px;box-shadow:0 12px 28px rgba(234,255,114,.08)}
.hero-top{display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700}
.live-dot{font-size:9px;color:#58652a;letter-spacing:.5px}
.hero-value{font-size:29px;font-weight:850;letter-spacing:-1px;margin:9px 0 1px}
.hero-sub{font-size:10px;color:#65703a}
.hero-split{display:grid;grid-template-columns:1fr 1fr;gap:8px;border-top:1px solid rgba(25,34,25,.13);margin-top:14px;padding-top:12px}
.hero-split>div{display:flex;align-items:center;gap:8px}.hero-split small{display:block;font-size:9px;color:#59633b}.hero-split b{display:block;font-size:13px;margin-top:2px}
.income-dot,.expense-dot{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;color:white;font-weight:900}
.income-dot{background:#25bd83}.expense-dot{background:#ee7186}
.section-block{margin:18px 0}.section-heading{display:flex;justify-content:space-between;align-items:center;margin:0 2px 10px}
.section-heading h3{font-size:16px;margin:0;color:#f7f8ff}.section-heading small{display:block;font-size:10px;color:#8994b1;margin-top:3px}
.section-action{font-size:11px;color:#71e2bd;font-weight:700;background:transparent;border:0;padding:5px 0;margin:0;width:auto}
.account-strip{display:flex;gap:9px;overflow-x:auto;padding:2px 1px 8px;scrollbar-width:none}
.account-tile{min-width:132px;max-width:150px;flex:0 0 42%;background:#1b2540;border:1px solid #34415f;border-radius:15px;padding:12px}
.account-tile .bank-icon{width:25px;height:25px;border-radius:8px;background:#2b3b60;display:grid;place-items:center;margin-bottom:10px;color:#82c8ff}
.account-tile{cursor:pointer;text-align:left;color:#edf2ff;font-family:inherit;width:auto;transition:transform .15s,border-color .15s}
.account-tile:active{transform:scale(.98);border-color:#dfff62}
.account-tile:focus{outline:2px solid #dfff62;outline-offset:2px}
.account-detail-panel{display:none;background:#18233d;border:1px solid #3a4b70;border-radius:18px;padding:16px;margin:14px 0 18px}
.account-detail-panel.open{display:block}
.account-detail-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
.account-detail-back{border:1px solid #50658e;background:#293b60;color:#eaf0ff;border-radius:12px;padding:9px 13px;font-weight:700}
.account-detail-balance{font-size:28px;font-weight:850;letter-spacing:-.6px;margin:8px 0 14px}
.account-detail-stats{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin:12px 0}
.account-detail-stat{background:#202d4a;border:1px solid #354666;border-radius:12px;padding:11px}
.account-detail-stat small{display:block;color:#9eabc8;font-size:11px;margin-bottom:5px}
.account-detail-stat b{font-size:14px}
.account-detail-tools{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}
.account-detail-tools select,.account-detail-tools input{min-width:0;flex:1;background:#101a30;color:#edf2ff;border:1px solid #465779;border-radius:10px;padding:10px}
.account-tx-row{background:#202d49;border:1px solid #344665;border-radius:12px;padding:12px;margin:9px 0}
.account-tx-row button{width:100%;text-align:left;background:transparent;border:0;color:inherit;padding:0}
.account-tx-row .tx-meta{color:#9eabc8;font-size:11px;margin-top:4px}
.account-tx-row .tx-amount{font-weight:800;font-size:16px;margin-top:7px}
.account-tx-row .tx-amount.in{color:#55d6a3}
.account-tx-row .tx-amount.out{color:#ff7b91}
.account-tx-row .tx-amount.transfer{color:#82c8ff}

.account-tile small{font-size:9px;color:#9ba7c4;display:block}.account-tile b{font-size:14px;display:block;margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.currency-strip{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}.currency-strip .balance{flex:0 0 auto;background:#151d32;border:1px solid #2a3654;border-radius:10px;padding:7px 10px;margin:0;font-size:10px}
.currency-strip .amount{font-size:11px}
.quick-actions{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin:17px 0 21px}\n/* BUILD 11.8.2: hide the four redundant Ledger quick-action tiles. */\n#ledgerTab .quick-actions{display:none!important}
.quick-action{padding:7px 2px;background:transparent;border:0;margin:0;display:flex;flex-direction:column;align-items:center;gap:6px}
.quick-action small{font-size:9px;color:#c5cce0;font-weight:600;white-space:nowrap}
.quick-icon{width:39px;height:39px;border-radius:14px;display:grid;place-items:center;font-size:22px;font-weight:800}
.expense-icon{background:#39263d;color:#ff8a9a}.income-icon{background:#183c3a;color:#51e0a8}.transfer-icon{background:#243653;color:#79baff}.budget-icon{background:#3a3150;color:#c6a5ff}
.statistics-card{padding:14px;background:linear-gradient(145deg,#1a2542,#141b30)}
.stats-tabs{display:flex;background:#11182b;border-radius:22px;padding:3px;margin-bottom:15px}
.stats-tabs button{flex:1;text-align:center;padding:8px 4px;border-radius:18px;font-size:10px;color:#929db8;background:transparent;border:0;margin:0}
.stats-tabs button.active{background:#2b3859;color:#fff}
.stats-title{font-size:14px}.stats-legend{display:flex;gap:14px;margin:9px 0;color:#a8b2cb;font-size:9px}
.stats-legend i{display:inline-block;width:6px;height:6px;border-radius:50%;margin-right:4px}.legend-income{background:#4cdda5}.legend-expense{background:#ff6f91}
.chart-area{min-height:140px;display:flex;align-items:center;justify-content:center;overflow:hidden}
.chart-area svg{width:100%;height:145px;overflow:visible}
.chart-foot{display:flex;justify-content:space-between;color:#7f8ba9;font-size:9px;margin-top:6px}
.stats-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:9px 0}
.mini-kpi{background:#1a2440;border:1px solid #303e61;border-radius:13px;padding:11px 9px}
.mini-kpi small{font-size:9px;color:#9aa6c4;display:block}.mini-kpi b{font-size:12px;display:block;margin-top:6px;white-space:nowrap}
.kpi-income{color:#55dfa9}.kpi-expense{color:#ff8298}.kpi-saving{color:#c5a4ff}
.spending-card{background:#1a2440}
.donut-wrap{width:154px;height:154px;border-radius:50%;margin:12px auto;display:grid;place-items:center;background:conic-gradient(#34405c 0 100%)}
.donut-wrap:before{content:"";width:112px;height:112px;border-radius:50%;background:#1a2440;grid-area:1/1}
.donut-empty{grid-area:1/1;z-index:1;text-align:center;color:#9ba7c4;font-size:10px}
.donut-center{grid-area:1/1;z-index:1;text-align:center;font-size:18px;font-weight:800}.donut-center small{display:block;font-size:9px;color:#9ba7c4;font-weight:500}
.spending-legend{display:grid;grid-template-columns:1fr 1fr;gap:7px}
.spending-legend div{font-size:9px;color:#c2cbe0;display:flex;align-items:center;gap:5px}
.spending-legend i{width:7px;height:7px;border-radius:3px;display:inline-block;flex:0 0 auto}
.recent-card,.goals-card{background:#1a2440}
.recent-row{display:grid;grid-template-columns:34px 1fr auto;gap:9px;align-items:center;padding:10px 0;border-bottom:1px solid #303a56}
.recent-row:last-child{border-bottom:0}.recent-icon{width:32px;height:32px;border-radius:11px;background:#293653;display:grid;place-items:center}
.recent-row b{font-size:11px;display:block}.recent-row small{font-size:9px;color:#8f9bb9;display:block;margin-top:3px}
.recent-amount{font-size:11px;font-weight:800;white-space:nowrap}.recent-amount.in{color:#52dda6}.recent-amount.out{color:#ff8298}
.period-chip{border:1px solid #3b496c;border-radius:18px;background:#202b47;color:#c8d1e7;padding:9px 12px;font-size:11px;font-weight:700;letter-spacing:.3px;white-space:nowrap}.month-picker-overlay{position:fixed;inset:0;z-index:300;background:rgba(3,7,18,.76);display:flex;align-items:center;justify-content:center;padding:22px}.month-picker-panel{width:100%;max-width:360px;background:#1b2541;border:1px solid #46577d;border-radius:20px;padding:18px;box-shadow:0 20px 60px rgba(0,0,0,.5)}.month-picker-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;font-size:16px}.month-picker-head button{background:#303c5c;color:#eaf0ff;border:0;border-radius:10px;padding:7px 10px}.month-picker-panel label{display:block;color:#aab6d1;font-size:12px;margin:12px 0 6px}.month-picker-panel select,.month-picker-panel input{width:100%;background:#10182d;color:#f4f6ff;border:1px solid #46577d;border-radius:12px;padding:12px;font-size:15px}.current-month-button{width:100%;margin:16px 0 0;padding:11px 12px;border:1px solid #52658e;border-radius:12px;background:#263654;color:#dfff72;font-weight:750;font-size:13px}.month-picker-actions{display:flex;gap:10px;margin-top:12px}.month-picker-actions button{flex:1;padding:12px;border-radius:12px}.month-picker-actions button:first-child{background:#303c5c;color:#eaf0ff;border:1px solid #46577d}.month-picker-actions .green{margin:0}.notification-bell{width:34px;height:34px;padding:0;margin:0;border:1px solid #3b496c;border-radius:12px;background:#202b47;color:#eaff72;font-size:19px}.dashboard-settings-button{width:34px;height:34px;padding:0;margin:0;border:1px solid #3b496c;border-radius:12px;background:#202b47;color:#c9d5f1;font-size:19px}.settings-intro{color:#aab6d1;font-size:12px;line-height:1.5;margin:0 0 12px}.settings-group{background:#111a30;border:1px solid #344666;border-radius:12px;padding:11px 12px;margin:9px 0}.settings-group>b{display:block;color:#f1f4ff;font-size:13px}.settings-group>small{display:block;color:#9eabc8;font-size:11px;line-height:1.45;margin-top:5px}.settings-group label{display:block;color:#aab6d1;font-size:11px;margin:9px 0 5px}.settings-group select{width:100%;background:#202d49;color:#f4f6ff;border:1px solid #465779;border-radius:10px;padding:10px;font-size:13px}.dashboard-settings-panel{max-height:82vh;overflow-y:auto}.section-block,.card{scroll-margin-top:18px} #statisticsSection{scroll-margin-top:24px} #budgetCard{scroll-margin-top:24px} .bottom-nav{position:fixed;z-index:99;left:12px;right:12px;bottom:calc(9px + env(safe-area-inset-bottom));background:rgba(24,32,55,.96);border:1px solid #3b496c;border-radius:22px;padding:8px 10px;display:grid;grid-template-columns:repeat(4,1fr);box-shadow:0 8px 30px rgba(0,0,0,.45);backdrop-filter:blur(15px)}
.bottom-nav button{background:transparent;border:0;margin:0;padding:5px 2px;color:#9ba7c4;font-size:9px;display:flex;flex-direction:column;align-items:center;gap:3px}
.bottom-nav button span{font-size:18px}.bottom-nav button.active{color:#eaff72}
#financialInsights{margin-top:14px}


/* V26 STAGE 7.6 — BLUE & WHITE LEDGER REDESIGN */
:root{color-scheme:light}
html{background:#f5f8ff}
body{background:#f5f8ff!important;color:#14213d!important;padding:0 14px calc(112px + env(safe-area-inset-bottom))!important;font-family:-apple-system,BlinkMacSystemFont,sans-serif}
body h2,body h3,body h4{color:#14213d}
.muted{color:#77849c!important}
.app-header{position:relative;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:13px;margin:0 -14px 14px;padding:calc(18px + env(safe-area-inset-top)) 18px 25px;background:linear-gradient(145deg,#58b5ff 0%,#1675ed 55%,#1458ce 100%);border-radius:0 0 30px 30px;box-shadow:0 12px 28px rgba(24,105,220,.20);color:#fff;overflow:hidden}
.app-header:after{content:"";position:absolute;width:280px;height:180px;right:-75px;bottom:-112px;border-radius:50%;background:rgba(255,255,255,.13);pointer-events:none}
.brand,.header-actions{position:relative;z-index:1}.brand{gap:10px}.brand-mark{width:42px;height:42px;border-radius:13px;background:#fff;color:#1875e8;font-size:23px;box-shadow:0 4px 12px rgba(0,44,120,.12)}.brand b{font-size:18px;color:#fff;letter-spacing:1px}.brand small{color:rgba(255,255,255,.86);font-size:9px;letter-spacing:1.4px}
.header-actions{gap:7px}.header-actions button{width:auto;margin:0}.period-chip,.notification-bell,.dashboard-settings-button{background:rgba(255,255,255,.16)!important;border:1px solid rgba(255,255,255,.28)!important;color:#fff!important;border-radius:13px!important;min-height:36px}.period-chip{padding:8px 10px!important;font-size:10px!important}.notification-bell,.dashboard-settings-button{width:36px!important;font-size:17px!important}.avatar{display:none}
.ledger-selector{display:flex;align-items:center;justify-content:space-between;margin:0 2px 15px;padding:4px 1px}.ledger-selector b{font-size:21px;letter-spacing:-.4px;color:#14213d}.ledger-selector small{display:block;color:#8390a8;font-size:10px;margin-top:3px}.ledger-selector button{width:auto;margin:0;padding:8px 11px;background:#eaf3ff;color:#176bd6;border:1px solid #d6e7ff;border-radius:12px;font-size:11px}
.quick-actions{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0 0 16px}.quick-action{background:#fff;border:1px solid #e6edf8;border-radius:17px;padding:11px 2px 9px;box-shadow:0 5px 15px rgba(31,75,135,.06);gap:7px}.quick-action small{font-size:10px;color:#34445f}.quick-icon{width:39px;height:39px;border-radius:13px;background:#eaf3ff!important;color:#1675e8!important;font-size:22px}.expense-icon,.income-icon,.transfer-icon,.budget-icon{background:#eaf3ff!important;color:#1675e8!important}
.balance-hero{position:relative;overflow:hidden;background:linear-gradient(150deg,#fff 0%,#f4f8ff 100%)!important;color:#14213d!important;border:1px solid #e3ecf9;border-radius:25px;padding:17px 16px 14px;margin:0 0 18px;box-shadow:0 10px 28px rgba(36,81,143,.10)}.balance-hero:after{content:"";position:absolute;right:10px;top:120px;width:120px;height:72px;opacity:.65;background:repeating-linear-gradient(90deg,#dbeaff 0 12px,transparent 12px 23px);clip-path:polygon(0 68%,12% 48%,24% 58%,36% 22%,48% 43%,60% 9%,72% 30%,84% 0,100% 24%,100% 100%,0 100%);pointer-events:none}
.hero-top{font-size:12px;color:#273750}.live-dot{color:#2375dc;font-size:9px}.hero-title-actions{display:flex;align-items:center;gap:9px}.balance-visibility-toggle{width:30px;height:30px;padding:5px;margin:0;border:1px solid #dce8f8;border-radius:9px;background:#f3f7ff;color:#2876e6;display:inline-flex;align-items:center;justify-content:center}.balance-visibility-toggle svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.balance-hero.amounts-hidden .hero-value,.balance-hero.amounts-hidden #totals,.balance-hero.amounts-hidden .hero-split b{filter:blur(7px);user-select:none;pointer-events:none}.hero-value{font-size:27px;color:#13213b;letter-spacing:-.8px;max-width:100%;overflow-wrap:anywhere}.hero-sub{font-size:10px;color:#77849c!important;max-width:78%;line-height:1.45}.hero-split{position:relative;z-index:1;border-top:1px solid #e9eff8;border-color:#e4ebf5!important}.hero-split small{color:#71809a!important;font-size:10px}.hero-split b{font-size:14px;color:#172642}.income-dot{background:#36bd83}.expense-dot{background:#f15d79}
#totals.currency-strip{position:relative;z-index:2;display:flex;gap:6px;overflow-x:auto;margin-top:12px;padding-bottom:2px}.currency-strip .balance{background:#eaf3ff!important;border:1px solid #dbe9fb!important;color:#22518c;flex:0 0 auto;border-radius:10px;padding:7px 10px;margin:0;font-size:10px}.currency-strip .amount{font-size:11px;color:#1c5fb7}
.section-block{margin:18px 0}.section-heading{margin:0 2px 10px}.section-heading h3{font-size:17px;color:#172642}.section-heading small{color:#8290a8;font-size:10px}.section-action{color:#1675e8;font-size:11px}
#recentTransactions{background:#fff;border:1px solid #e6edf7;border-radius:17px;padding:5px 12px;box-shadow:0 5px 18px rgba(36,81,143,.06)}.recent-card{background:transparent!important;border:0!important;box-shadow:none!important;padding:0!important}.recent-row-button{color:#172642!important;border-bottom:1px solid #edf1f7!important;padding:12px 1px!important;background:#fff!important}.recent-row-button:active{background:#f4f8ff!important}.recent-row-button .recent-main b{font-size:12px;color:#172642}.recent-row-button .recent-main small,.recent-row-button .recent-side small{color:#8592a8!important}.recent-icon{background:#eaf3ff!important;color:#1875e8!important;border-radius:12px}.recent-row-button .recent-icon.transfer{background:#eaf3ff!important;color:#1675e8!important}.recent-row-button .recent-icon.in{background:#e6f8ef!important;color:#24a66d!important}.recent-row-button .recent-icon.out{background:#fff0f2!important;color:#e64d69!important}.recent-amount.in{color:#20a466!important}.recent-amount.out{color:#e94d68!important}.recent-amount.transfer{color:#2676d8!important}
.account-strip{padding-bottom:8px}.account-tile{background:#fff!important;border:1px solid #e2eaf5!important;color:#172642!important;border-radius:15px!important;box-shadow:0 5px 15px rgba(31,75,135,.06)}.account-tile .bank-icon{background:#eaf3ff!important;color:#1675e8!important}.account-tile small{color:#8290a8!important}.account-tile .amount{color:#172642}.account-tile:active,.account-tile:focus{border-color:#4d9af0!important;outline-color:#4d9af0!important}
.card,.statistics-card,.spending-card,.recent-card,.goals-card{background:#fff!important;border:1px solid #e4ebf5!important;color:#172642!important;box-shadow:0 7px 20px rgba(36,81,143,.06)!important}.statistics-card{background:#fff!important}.stats-tabs{background:#eef4fc!important}.stats-tabs button{color:#71809a!important}.stats-tabs button.active{background:#dcecff!important;color:#176bd6!important}.stats-title{color:#172642}.stats-legend{color:#73819a}.chart-foot{color:#8390a8}.mini-kpi{background:#fff!important;border:1px solid #e4ebf5!important}.mini-kpi small{color:#7c8aa2!important}.kpi-income{color:#22a66b!important}.kpi-expense{color:#e95770!important}.kpi-saving{color:#8060cb!important}
#financialInsights .balance,#history .balance,#totals .balance,#accountList .balance{background:#f4f8ff!important;border:1px solid #e0eaf8!important;color:#172642!important}.settings-group{background:#f5f8fd!important;border-color:#e0e9f6!important}.settings-group>b{color:#172642!important}.settings-group>small,.settings-group label{color:#71809a!important}.settings-group select{background:#fff!important;color:#172642!important;border-color:#d7e3f2!important}.settings-intro{color:#71809a!important}
.month-picker-panel{background:#fff!important;border-color:#dce7f5!important;color:#172642!important}.month-picker-head{color:#172642}.month-picker-head button{background:#eaf3ff!important;color:#176bd6!important}.month-picker-panel label{color:#71809a!important}.month-picker-panel select,.month-picker-panel input{background:#f7faff!important;color:#172642!important;border-color:#d6e3f3!important}.current-month-button{background:#eaf3ff!important;color:#176bd6!important;border-color:#d6e7ff!important}.month-picker-actions button:first-child{background:#f1f5fb!important;color:#34445f!important;border-color:#dce6f3!important}.month-picker-actions .green{background:linear-gradient(100deg,#2785ee,#1764d4)!important;color:#fff!important}
.account-detail-panel{background:#fff!important;border-color:#e0e9f6!important;color:#172642!important}.account-detail-stat{background:#f4f8ff!important;border-color:#e0e9f6!important}.account-detail-stat small{color:#71809a!important}.account-detail-back{background:#eaf3ff!important;color:#176bd6!important;border-color:#d6e7ff!important}.account-tx-row{background:#f7faff!important;border-color:#e0e9f6!important;color:#172642!important}.account-tx-row .tx-meta{color:#71809a!important}
.bottom-nav{background:rgba(255,255,255,.96)!important;border:1px solid #e2eaf5!important;box-shadow:0 8px 30px rgba(35,75,130,.14)!important;backdrop-filter:blur(16px)}.bottom-nav button{color:#77849c!important;font-size:10px}.bottom-nav button span{font-size:20px}.bottom-nav button.active{color:#176fe0!important;background:#eaf3ff;border-radius:15px}
button{color:#172642}button.green{background:linear-gradient(100deg,#2785ee,#1764d4)!important;color:#fff!important;border:0!important}button.light{background:#eaf3ff!important;color:#176bd6!important;border-color:#d6e7ff!important}input,select{background:#f7faff!important;color:#172642!important;border-color:#d6e3f3!important}label{color:#71809a!important}a{color:#176fe0}
#budgetDashboard .card{background:#fff!important;border-color:#e0e9f6!important}#budgetDashboard .balance{background:#f4f8ff!important;border-color:#e0e9f6!important}
.ledger-selector{display:flex!important}


 

.transaction-day-heading{display:flex;align-items:center;gap:10px;margin:14px 2px 8px;color:#71809a;font-size:12px;font-weight:800;letter-spacing:.35px;text-transform:uppercase}
.transaction-day-heading:first-child{margin-top:4px}
.transaction-day-rule{height:1px;flex:1;background:#e3ebf5}
.transaction-history-row{margin:0 0 9px!important}
.transaction-history-row .amount.in,.transaction-history-row .recent-amount.in{color:#20a466!important}
.transaction-history-row .amount.out{color:#e94d68!important}
.transaction-history-row .amount.transfer{color:#2876e6!important}

.manual-entry-overlay{position:fixed;inset:0;z-index:10060;background:rgba(15,29,51,.48);display:none;align-items:flex-end;justify-content:center;padding:12px;box-sizing:border-box}
.manual-entry-panel{width:100%;max-width:560px;max-height:88vh;overflow:auto;background:#fff;border-radius:22px;padding:14px;box-sizing:border-box;box-shadow:0 18px 60px rgba(0,0,0,.22)}
.manual-entry-header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:4px 3px 12px;color:#172642;font-size:18px}
.manual-entry-header button{width:36px;height:36px;border:0;border-radius:11px;background:#f1f5fa;color:#34445d;font-size:18px}
#manualTransactionCard{margin:0!important;box-shadow:none!important;border:0!important;padding:4px!important}
.ledger-floating-add{position:fixed;right:22px;bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:10040;width:62px;height:62px;border:0;border-radius:50%;background:linear-gradient(145deg,#4da9ff,#1674ef);color:#fff;font-size:38px;font-weight:400;line-height:1;box-shadow:0 8px 22px rgba(32,119,231,.38);display:flex;align-items:center;justify-content:center}
#ledgerTab.active .ledger-floating-add{display:flex}
#manualEntryOverlay .manual-entry-panel label{display:block;margin-top:12px}
.section-heading .ledger-search-trigger{display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border:1px solid #dce8f8;border-radius:12px;background:#fff;color:#2876e6;padding:0}
.ledger-search-icon{display:block;position:relative;width:15px;height:15px;border:2px solid #2876e6;border-radius:50%;box-sizing:border-box}
.ledger-search-icon:after{content:"";position:absolute;width:7px;height:2px;background:#2876e6;right:-5px;bottom:-3px;transform:rotate(45deg);border-radius:2px}
.ledger-account-dropdown{position:relative;z-index:30}
.ledger-account-dropdown>button{width:auto;margin:0;padding:8px 12px;background:#eaf3ff;color:#176bd6;border:1px solid #d6e7ff;border-radius:12px;font-size:11px;font-weight:750}
.ledger-account-menu{position:absolute;right:0;top:calc(100% + 8px);min-width:190px;max-width:min(78vw,300px);max-height:55vh;overflow:auto;background:#fff;border:1px solid #dce7f5;border-radius:15px;box-shadow:0 12px 35px rgba(25,62,112,.18);padding:6px;z-index:10020}
.ledger-account-menu button{display:block;width:100%;text-align:left;margin:0;padding:12px 11px;border:0;border-radius:9px;background:#fff;color:#263956;font-size:13px}
.ledger-account-menu button:active{background:#eaf3ff}
.transaction-search-panel{max-height:85vh;overflow:auto}
.transaction-search-panel input,.transaction-search-panel select{width:100%;box-sizing:border-box;margin-bottom:8px}
.transaction-search-panel .month-picker-actions{position:sticky;bottom:-20px;background:#fff;padding-top:10px}
@media(max-width:380px){.header-actions{gap:5px}.period-chip{font-size:9px!important;padding:7px 8px!important}.hero-value{font-size:23px}.quick-action small{font-size:9px}}


/* V26 Stage 7.7 — true separated dashboard tabs */
.dashboard-tab-panel{display:none;min-height:55vh;padding-bottom:18px}
.dashboard-tab-panel.active{display:block}
.dashboard-tab-title{font-size:21px;font-weight:850;letter-spacing:-.4px;color:#172642;margin:12px 3px 14px}
.dashboard-tab-subtitle{font-size:11px;color:#7b8aa3;margin:-8px 3px 15px}
.tab-section-spacer{height:4px}
.bottom-nav{grid-template-columns:repeat(4,1fr)!important}
.bottom-nav button{min-height:54px;justify-content:center}
.bottom-nav button.active{background:#eaf3ff!important;color:#176fe0!important}
#moreTab .card,#accountsTab .card,#statisticsTab .card,#ledgerTab .card{margin-bottom:13px}



/* BUILD 12.1.1 — FIX WebView localDateInput scope; Recent Transactions: full date groups with daily totals */
#recentTransactions{padding:0!important;overflow:hidden}
.recent-day-group{border-bottom:1px solid #e8eef7}
.recent-day-group:last-child{border-bottom:0}
.recent-day-summary{list-style:none;display:flex;align-items:center;gap:10px;min-height:48px;padding:10px 12px;cursor:pointer;background:#fff;color:#172642}
.recent-day-summary::-webkit-details-marker{display:none}
.recent-day-chevron{width:0;height:0;flex:0 0 auto;border-top:6px solid transparent;border-bottom:6px solid transparent;border-left:7px solid #e65b82;transform:rotate(0deg);transition:transform .16s ease}
.recent-day-group[open]>.recent-day-summary .recent-day-chevron{transform:rotate(90deg)}
.recent-day-label{font-size:12px;font-weight:800;white-space:nowrap;flex:0 0 auto}
.recent-day-totals{margin-left:auto;display:flex;align-items:flex-end;justify-content:flex-end;gap:3px 12px;flex-wrap:wrap;text-align:right;font-size:10px;font-weight:700;line-height:1.35}
.recent-day-income{color:#28a66b}
.recent-day-expense{color:#e6536b}
.recent-day-items{padding:0 12px 5px;background:#fff}
.recent-day-items .recent-row-button:last-child{border-bottom:0!important}
@media(max-width:390px){
 .recent-day-summary{gap:7px;padding:9px 9px}
 .recent-day-label{font-size:11px}
 .recent-day-totals{font-size:9px;gap:2px 7px}
}
</style></head><body>
<header class="app-header" id="homeSection">
  <div class="brand"><span class="brand-mark">G</span><div><b>GEMIN</b><small>PERSONAL FINANCE</small></div></div>
  <div class="header-actions"><button type="button" class="period-chip" id="headerPeriodButton" onclick="openMonthPicker()" aria-label="Change dashboard month">${new Date(initialPeriod.year,initialPeriod.month-1,1).toLocaleDateString("en-US",{month:"short",year:"numeric"}).toUpperCase()}⌄</button><button type="button" class="notification-bell" onclick="sendAction({type:'OPEN_NOTIFICATION_CENTER'})" aria-label="Open notifications">🔔</button><button type="button" class="dashboard-settings-button" onclick="openDashboardSettings()" aria-label="Dashboard settings">⚙</button><span class="avatar">G</span></div>
</header>
<div class="ledger-selector"><div><b>Default Ledger</b><small>Personal finance overview</small></div><div class="ledger-account-dropdown"><button type="button" id="ledgerAccountDropdownButton" aria-expanded="false" onclick="toggleLedgerAccountDropdown()">All Accounts⌄</button><div id="ledgerAccountDropdownMenu" class="ledger-account-menu" style="display:none"><button type="button" data-ledger-account="ALL" onclick="selectLedgerAccount('ALL')">All Accounts</button>${accounts.filter(a=>String(a.status||"").toUpperCase()==="ACTIVE").map(a=>'<button type="button" data-ledger-account="'+escapeHTML(a.account_id)+'" onclick="selectLedgerAccount(&quot;'+escapeHTML(a.account_id)+'&quot;)">'+escapeHTML(a.account_name)+' · '+escapeHTML(a.currency)+'</button>').join("")}</div></div></div>
<div id="monthPickerOverlay" class="month-picker-overlay" style="display:none" role="dialog" aria-modal="true" aria-labelledby="monthPickerTitle">
 <div class="month-picker-panel">
  <div class="month-picker-head"><b id="monthPickerTitle">Select Dashboard Month</b><button type="button" onclick="closeMonthPicker()" aria-label="Close">✕</button></div>
  <label for="dashboardMonthSelect">Month</label>
  <select id="dashboardMonthSelect">
   <option value="1">January</option><option value="2">February</option><option value="3">March</option><option value="4">April</option><option value="5">May</option><option value="6">June</option><option value="7">July</option><option value="8">August</option><option value="9">September</option><option value="10">October</option><option value="11">November</option><option value="12">December</option>
  </select>
  <label for="dashboardYearSelect">Year</label>
  <input id="dashboardYearSelect" type="number" min="2000" max="2100" inputmode="numeric">
  <button type="button" class="current-month-button" onclick="goToCurrentDashboardMonth()">↩ Go to Current Month</button>
  <div class="month-picker-actions"><button type="button" onclick="closeMonthPicker()">Cancel</button><button type="button" class="green" onclick="applyDashboardMonth()">Apply Month</button></div>
 </div>
</div>
<div id="dashboardSettingsOverlay" class="month-picker-overlay" style="display:none" role="dialog" aria-modal="true" aria-labelledby="dashboardSettingsTitle">
 <div class="month-picker-panel dashboard-settings-panel">
  <div class="month-picker-head"><b id="dashboardSettingsTitle">Dashboard Settings</b><button type="button" onclick="closeDashboardSettings()" aria-label="Close">✕</button></div>
  <p class="settings-intro">Manage the display preferences shared across your dashboards.</p>
  <div class="settings-group"><b>Home Dashboard</b><small>Month selection follows the month shown in the header.</small></div>
  <div class="settings-group"><b>Statistics Dashboard</b><label for="defaultStatsView">Default view</label><select id="defaultStatsView"><option value="spending">Monthly Spending</option><option value="cashflow">Cash Flow</option></select><small>Choose which Statistics view opens by default.</small></div>
  <div class="settings-group"><b>Accounts Dashboard</b><small>Account balances and transaction history remain unchanged.</small></div>
  <div class="settings-group"><b>Budget Dashboard</b><small>Budget month follows the selected dashboard month.</small></div>
  <div class="month-picker-actions"><button type="button" onclick="closeDashboardSettings()">Cancel</button><button type="button" class="green" onclick="saveDashboardSettings()">Save Settings</button></div>
 </div>
</div>

<section class="quick-actions">
  <button class="quick-action" type="button" onclick="showDashboardTab('accounts')"><span class="quick-icon transfer-icon">▣</span><small>Accounts</small></button>
  <button class="quick-action" type="button" onclick="showDashboardTab('more');openQuickSection('transferCard')"><span class="quick-icon transfer-icon">⇄</span><small>Transfer</small></button>
  <button class="quick-action" type="button" onclick="showDashboardTab('statistics');openQuickBudget()"><span class="quick-icon budget-icon">◎</span><small>Budget</small></button>
  <button class="quick-action" type="button" onclick="showDashboardTab('statistics');analyzeFromDashboard()"><span class="quick-icon transfer-icon">▥</span><small>Reports</small></button>
</section>
<section class="balance-hero">
  <div class="hero-top"><div class="hero-title-actions"><span>Total Balance</span><button type="button" id="toggleBalanceVisibility" class="balance-visibility-toggle" onclick="toggleBalanceVisibility()" aria-label="Hide balance amounts" title="Show or hide balance amounts"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"></path><circle cx="12" cy="12" r="3"></circle></svg></button></div><span class="live-dot">● OVERVIEW</span></div>
  <div class="hero-value" id="heroBalance">—</div>
  <div class="hero-sub" id="heroBalanceNote">Current balances · shown separately by currency</div>
  <div id="totals" class="currency-strip"></div>
  <div class="hero-split">
    <div><span class="income-dot">↓</span><div><small>Total Income</small><b id="heroIncome">—</b></div></div>
    <div><span class="expense-dot">↑</span><div><small>Total Expenses</small><b id="heroExpense">—</b></div></div>
  </div>
</section>

<section class="section-block">
  <div class="section-heading"><div><h3>Recent Transactions</h3><small>Latest activity · Tap a row for details</small></div><div style="display:flex;align-items:center;gap:14px"><button class="section-action ledger-search-trigger" type="button" aria-label="Search transactions" title="Search transactions" onclick="openTransactionSearch()"><span class="ledger-search-icon" aria-hidden="true"></span></button></div></div>
  <div class="card recent-card"><div id="recentTransactions"><p class="muted">No recent transactions.</p></div></div>
  <button type="button" class="ledger-floating-add" aria-label="Add manual income or expense" onclick="openManualEntry()">+</button>
</section>

<section class="section-block">
  <div class="section-heading"><div><h3>My Accounts</h3><small>Linked accounts and wallets</small></div><span class="section-action" onclick="showDashboardTab('accounts')">View all</span></div>
  <div id="accountCards" class="account-strip"></div>
  <div id="archivedAccounts" class="muted" style="margin-top:10px"></div>
  <div id="accountList" style="display:none"></div>
</section>

<section id="accountDetailPanel" class="account-detail-panel" aria-live="polite">
  <div class="account-detail-head">
    <div><small id="accountDetailSubtitle" class="muted">ACCOUNT DETAILS</small><h3 id="accountDetailName" style="margin:4px 0">Account</h3></div>
    <button type="button" class="account-detail-back" onclick="closeAccountDetail()">← Back</button>
  </div>
  <div id="accountDetailBalance" class="account-detail-balance">—</div>
  <div class="account-manage-actions">
    <button type="button" id="btnEditSelectedAccount">✎ Edit Account</button>
    <button type="button" id="btnAdjustSelectedAccount">± Adjust Balance</button>
    <button type="button" class="danger-action" id="btnArchiveSelectedAccount">Archive / Delete</button>
  </div>
  <div id="accountManageForm" class="card" style="display:none;margin:12px 0">
    <h4 id="accountManageTitle" style="margin:0 0 12px">Account Management</h4>
    <div id="accountManageFields"></div>
    <div style="display:flex;gap:10px;margin-top:14px">
      <button type="button" class="green" id="btnSubmitAccountManageForm" style="flex:1">Continue</button>
      <button type="button" class="light" id="btnCancelAccountManageForm" style="flex:1">Cancel</button>
    </div>
    <div id="accountManageError" class="muted" style="margin-top:8px" aria-live="polite"></div>
  </div>
  <div class="account-detail-stats">
    <div class="account-detail-stat"><small>Opening Balance</small><b id="accountOpeningBalance">—</b></div>
    <div class="account-detail-stat"><small>Current Balance</small><b id="accountCurrentBalance">—</b></div>
    <div class="account-detail-stat"><small>Money In</small><b id="accountMoneyIn">—</b></div>
    <div class="account-detail-stat"><small>Money Out</small><b id="accountMoneyOut">—</b></div>
  </div>
  <div class="account-detail-tools">
    <select id="accountTxType" onchange="renderAccountTransactions()">
      <option value="">All transaction types</option>
      <option value="INCOME">Income</option>
      <option value="EXPENSE">Expense</option>
      <option value="TRANSFER">Transfer</option>
    </select>
    <select id="accountTxStatus" onchange="renderAccountTransactions()">
      <option value="ACTIVE">Active</option>
      <option value="">All statuses</option>
      <option value="CANCELLED">Cancelled</option>
    </select>
  </div>
  <h4 style="margin:12px 0">Transaction History</h4>
  <div id="accountTransactionList"></div>
</section>



<section class="section-block">
  <div class="section-heading" id="statisticsSection"><div><h3>Statistics</h3><small>Cash flow and spending insights</small></div><button class="section-action" type="button" onclick="showDashboardTab('statistics');analyzeFromDashboard()">Analyze</button></div>
  <div class="card statistics-card">
    <div class="stats-tabs" role="tablist">
      <button type="button" id="cashFlowTab" onclick="switchStatsTab('cashflow')">Cash Flow</button>
      <button type="button" class="active" id="monthlySpendingTab" onclick="switchStatsTab('spending')">Monthly Spending</button>
    </div>
    <b class="stats-title">Income vs Expense</b>
    <div class="stats-legend"><span><i class="legend-income"></i>Income</span><span><i class="legend-expense"></i>Expense</span></div>
    <div id="cashFlowChart" class="chart-area"><p class="muted">Choose a period and analyze to view your chart.</p></div>
    <div class="chart-foot"><span>Monthly overview</span><span id="chartPeriod">LAK equivalent</span></div>
  </div>
  <div class="stats-kpis" id="statsKpis">
    <div class="mini-kpi"><small>Income</small><b class="kpi-income">—</b></div>
    <div class="mini-kpi"><small>Expenses</small><b class="kpi-expense">—</b></div>
    <div class="mini-kpi"><small>Saving Rate</small><b class="kpi-saving">—</b></div>
  </div>
  <div class="card spending-card" id="spendingPanel" style="display:none">
    <div class="section-heading"><div><h3>Spending Breakdown</h3><small>By category</small></div></div>
    <div id="spendingDonut" class="donut-wrap"><div class="donut-empty">Analyze<br>financials</div></div>
    <div id="spendingLegend" class="spending-legend"></div>
  </div>
</section>



<section class="section-block">
  <div class="section-heading"><div><h3>Budget & Goals</h3><small>Monthly spending control</small></div><span class="section-action" onclick="document.getElementById('budgetCard').scrollIntoView({behavior:'smooth'})">Manage</span></div>
  <div class="card goals-card"><div id="budgetPreview"><p class="muted">Choose a month and load your budget dashboard below.</p></div></div>
</section>

<div class="card" id="accountBalancesCard">
  <b>Cash Flow Overview · Monthly (LAK)</b>
  <p class="muted">Amounts use stored LAK equivalents. Internal transfers are excluded to avoid double counting.</p>
  <label>From Date</label>
  <input id="insightFrom" type="date" value="${localDateInput(new Date(new Date().getFullYear(),new Date().getMonth(),1))}">
  <label>To Date</label>
  <input id="insightTo" type="date" value="${localDateInput(new Date())}">
  <button class="green" type="button" onclick="loadFinancialInsights()">Analyze Financials</button>
  <div id="financialInsights"><p class="muted">Choose a period and tap Analyze Financials.</p></div>
</div>

<div class="card" id="reportsCard">
  <b>Financial Reports &amp; Export</b>
  <p class="muted">Export a detailed transaction CSV and an Excel-compatible report for the selected period. All report totals are shown in LAK; original transaction currencies are retained in the detail sheet.</p>
  <label>Report From Date</label>
  <input id="reportFrom" type="date" value="${localDateInput(new Date(new Date().getFullYear(),0,1))}">
  <label>Report To Date</label>
  <input id="reportTo" type="date" value="${localDateInput(new Date())}">
  <button class="green" type="button" onclick="exportFinancialReport()">Export CSV + Excel</button>
  <div id="reportStatus" class="muted">Files will be prepared in the DEV reports folder and opened in the iOS share sheet.</div>
</div>

<div class="card" id="budgetCard">
  <b>Budget Dashboard · Monthly</b>
  <p class="muted">Track planned budget, actual spending, remaining amount and category-level utilization. All budget values are shown in LAK.</p>

  <label>Budget Year</label>
  <input id="budgetYear" type="number">

  <label>Budget Month</label>
  <select id="budgetMonth">
    <option value="1">January</option>
    <option value="2">February</option>
    <option value="3">March</option>
    <option value="4">April</option>
    <option value="5">May</option>
    <option value="6">June</option>
    <option value="7">July</option>
    <option value="8">August</option>
    <option value="9">September</option>
    <option value="10">October</option>
    <option value="11">November</option>
    <option value="12">December</option>
  </select>

  <button class="green" type="button" onclick="loadBudget()">
    View Budget Dashboard
  </button>


<hr style="border:0;border-top:1px solid #edf0f5;margin:18px 0">

<b>Create New Budget</b>

<label>Budget Type</label>
<select id="budgetType" onchange="updateBudgetFields()">
  <option value="CATEGORY">CATEGORY BUDGET</option>
</select>

<div id="budgetCategoryField" style="display:none">
  <label>Expense Category</label>
  <select id="budgetCategory">
    ${expenseCategories.map(c =>
      '<option value="' + escapeHTML(c.category_id) + '">' +
      escapeHTML(c.category_name) +
      '</option>'
    ).join("")}
  </select>
</div>

<label>Budget Year</label>
<input id="newBudgetYear" type="number" min="2000" max="2100">

<label>Budget Month</label>
<select id="newBudgetMonth">
  <option value="1">January</option>
  <option value="2">February</option>
  <option value="3">March</option>
  <option value="4">April</option>
  <option value="5">May</option>
  <option value="6">June</option>
  <option value="7">July</option>
  <option value="8">August</option>
  <option value="9">September</option>
  <option value="10">October</option>
  <option value="11">November</option>
  <option value="12">December</option>
</select>

<label>Budget Amount (LAK)</label>
<input id="newBudgetAmount"
  type="number" min="1" step="1"
  placeholder="Enter budget amount">

<button class="green" type="button" onclick="addBudget()">
  + Create Budget
</button>

<hr style="border:0;border-top:1px solid #edf0f5;margin:18px 0">

  <div id="budgetDashboard">
    <p class="muted">Select month to view budget.</p>
  </div>
</div>


<div class="card">
  <b>Account Manager</b>
  <p class="muted">Add a new bank account or e-wallet</p>

  <label>Account Name</label>
  <input id="newAccountName" placeholder="e.g. BCEL THB">

  <label>Bank / Provider</label>
  <input id="newBankName" placeholder="e.g. BCEL">

  <label>Account Role</label>
  <select id="newAccountRole">
    <option value="BANK">BANK</option>
    <option value="CASH">CASH</option>
    <option value="E-WALLET">E-WALLET</option>
    <option value="SAVINGS">SAVINGS</option>
    <option value="OTHER">OTHER</option>
  </select>

  <label>Currency</label>
  <select id="newCurrency">
    <option value="LAK">LAK</option>
    <option value="THB">THB</option>
    <option value="USD">USD</option>
    <option value="CNY">CNY</option>
  </select>

  <label>Opening Balance</label>
  <input id="newOpeningBalance" type="number"
    min="0" step="any" value="0">

<button class="green" type="button" onclick="addAccount()">
  + Add New Account
</button>

</div>


<div id="manualEntryOverlay" class="manual-entry-overlay" style="display:none" role="dialog" aria-modal="true" aria-labelledby="manualEntryTitle">
 <div class="manual-entry-panel">
  <div class="manual-entry-header"><b id="manualEntryTitle">Manual Transaction</b><button type="button" aria-label="Close" onclick="closeManualEntry()">✕</button></div>
  <div class="card" id="manualTransactionCard">
  <b>Manual Income / Expense</b>
  <p class="muted">Record a real income or expense in the selected account currency.</p>
  <label>Transaction Type</label>
  <select id="manualFlow" onchange="updateManualCategories()">
    <option value="INCOME">INCOME</option>
    <option value="EXPENSE">EXPENSE</option>
  </select>
  <label>Account</label>
  <select id="manualAccount">
    ${accounts.map(a =>
      '<option value="' + escapeHTML(a.account_id) + '">' +
      escapeHTML(a.account_name) + ' (' + escapeHTML(a.currency) + ')</option>'
    ).join("")}
  </select>
  <label>Category</label>
  <select id="manualCategory"></select>
  <p class="muted" style="font-size:12px">Expense may be saved as Uncategorized. Income still requires a category.</p>
  <label>Amount</label>
  <input id="manualAmount" type="number" min="0" step="any" placeholder="Enter amount">
  <label>Description</label>
  <input id="manualDescription" placeholder="e.g. Monthly salary / Groceries">
  <label>Date</label>
  <input id="manualDate" type="date" value="${new Date().toISOString().slice(0,10)}">
  <label>Time</label>
  <input id="manualTime" type="time" value="${new Date().toTimeString().slice(0,5)}">
  <button class="green" id="manualSaveButton" type="button" onclick="submitManualTransaction()">Save Income / Expense</button>
  <button class="light" id="manualCancelEdit" type="button" style="display:none" onclick="cancelManualEdit()">Cancel Edit</button>
  <button class="light" type="button" onclick="closeManualEntry()">Close</button>
 </div>
 </div>
</div>

<div class="card" id="transferCard"><b>Transfer Between Accounts</b>
<label>From Account</label><select id="fromAccount">${options}</select>
<label>To Account</label><select id="toAccount">${options}</select>
<label>Transfer Amount</label><input id="fromAmount" type="number" min="0" step="any" placeholder="Amount to send">
<label>Send Currency</label><input id="fromCurrency" disabled>
<label>Receive Currency</label><input id="toCurrency" disabled>
<div class="card" style="background:#f3f6fb;padding:12px">
<b>Automatic Exchange Rate Preview</b>
<div class="muted" id="conversionNote">Enter amount, then tap Preview Rate.</div>
</div>
<label>Description</label><input id="note" placeholder="Optional transfer note">
<label>Date</label><input id="date" type="date" value="${new Date().toISOString().slice(0,10)}">
<label>Time</label><input id="time" type="time" value="${new Date().toTimeString().slice(0,5)}">
<button class="light" onclick="previewTransfer()">
  Preview Exchange Rate
</button>

<button class="green" id="confirmBtn"
  onclick="submitTransfer()" disabled>
  Confirm Transfer
</button>

<button class="light" onclick="clearTransfer()">
  Clear
</button>
</div>

<div id="transactionSearchOverlay" class="month-picker-overlay" style="display:none" role="dialog" aria-modal="true" aria-labelledby="transactionSearchTitle">
 <div class="month-picker-panel transaction-search-panel">
  <div class="month-picker-head"><b id="transactionSearchTitle">Transaction Search &amp; Filter</b><button type="button" onclick="closeTransactionSearch()" aria-label="Close">✕</button></div>
  <label>Search description / reference</label>
  <input id="txSearch" type="search" placeholder="Search transactions..." oninput="renderHistory()">
  <label>From Date</label>
  <input id="txDateFrom" type="date" onchange="renderHistory()">
  <label>To Date</label>
  <input id="txDateTo" type="date" onchange="renderHistory()">
  <label>Minimum Amount</label>
  <input id="txAmountMin" type="number" min="0" step="any" inputmode="decimal" placeholder="No minimum" oninput="renderHistory()">
  <label>Maximum Amount</label>
  <input id="txAmountMax" type="number" min="0" step="any" inputmode="decimal" placeholder="No maximum" oninput="renderHistory()">
  <small class="muted">Amount limits apply to each transaction in its own currency.</small>
  <label>Account</label>
  <select id="txAccount" onchange="renderHistory()">
    <option value="">All Accounts</option>
    ${accounts.map(a => '<option value="' + escapeHTML(a.account_id) + '">' +
      escapeHTML(a.account_name) + ' (' + escapeHTML(a.currency) + ')</option>').join("")}
  </select>
  <label>Transaction Type</label>
  <select id="txType" onchange="renderHistory()">
    <option value="">All Types</option>
    <option value="INCOME">Income</option>
    <option value="EXPENSE">Expense</option>
    <option value="TRANSFER">Transfer</option>
  </select>
  <label>Category</label>
  <select id="txCategory" onchange="renderHistory()">
    <option value="">All Categories</option>
    ${(status.allCategories || []).map(c => '<option value="' + escapeHTML(c.category_id) + '">' +
      escapeHTML(c.category_name) + ' (' + escapeHTML(c.flow_type) + ')</option>').join("")}
  </select>
  <label>Status</label>
  <select id="txStatus" onchange="renderHistory()">
    <option value="ACTIVE">Active</option>
    <option value="CANCELLED">Cancelled</option>
    <option value="">All Statuses</option>
  </select>
  <button class="light" type="button" onclick="resetTransactionFilters()">Reset Filters</button>
  <div id="txResultSummary" class="muted" aria-live="polite"></div>
  <div id="txTotals"></div>
  <div class="month-picker-actions"><button type="button" onclick="closeTransactionSearch()">Close</button><button type="button" class="green" onclick="closeTransactionSearch()">Apply Filters</button></div>
 </div>
</div>
<div class="card" id="fullTransactionHistoryCard" style="display:none"><b>Transaction History</b><div id="history"></div></div>
<div class="card"><b>Database Status</b><div class="muted">
SQLite: ${status.integrity}<br>Version: ${status.version}<br>
Tables: ${status.tables}<br>Transactions: ${status.counts.transactions}
</div></div>

<button class="light" onclick="sendAction({type:'REFRESH'})">
  Refresh Dashboard
</button>
<div class="muted">GEMIN FINANCE V2.4 · BUILD 12.2.0</div>

<script>
// Include the complete account list for archived-account management.
// Serialize the complete native account list into WebView scope.
const allAccounts=${JSON.stringify(allAccounts)};
const accounts=${JSON.stringify(accounts)};
const totals=${JSON.stringify(status.totals)};
const transactions=${JSON.stringify(status.transactions)};
const allCategories=${JSON.stringify(status.allCategories || [])};
const manualIncomeCategories=${JSON.stringify(status.incomeCategories || [])};
const manualExpenseCategories=${JSON.stringify(status.expenseCategories || [])};
const incomingPreview=${JSON.stringify(previewResult || null)};
const incomingBudgetResult =
  ${JSON.stringify(budgetResult || null)};
const incomingInsightsResult =
  ${JSON.stringify(insightsResult || null)};
const dashboardInitialPeriod = ${JSON.stringify(initialPeriod)};
const incomingTransactionAudit = ${JSON.stringify(transactionAuditResult || null)};
function esc(v){
 return String(v??"").replace(/[&<>"']/g,c=>({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
 }[c]));
}
function money(v){
 return Number(v||0).toLocaleString("en-US",{maximumFractionDigits:2});
}
function selectedDashboardMonthPrefix(){
 const from=document.getElementById("insightFrom")?.value||"";
 if(/^\\d{4}-\\d{2}-\\d{2}$/.test(from))return from.slice(0,7);
 const p=dashboardInitialPeriod||{};
 return String(p.year||"")+"-"+String(p.month||"").padStart(2,"0");
}
function isInSelectedDashboardMonth(t){
 return String(t.occurred_at||"").slice(0,7)===selectedDashboardMonthPrefix();
}
function account(id){
 return accounts.find(a=>a.account_id===id);
}
function renderFinancialInsights(data){
 const target=document.getElementById("financialInsights");
 if(!data){target.innerHTML='<p class="muted">Choose a period and tap Analyze Financials.</p>';return;}
 const income=Number(data.income_lak||0), expense=Number(data.expense_lak||0);
 const net=Number(data.net_lak||0), savingRate=Number(data.saving_rate||0);
 const max=Math.max(income,expense,1);
 const netColor=net>=0?'#52dda6':'#ff8298';
 if(selectedLedgerAccountID==="ALL"){
  document.getElementById("heroIncome").textContent=money(income)+" LAK";
  document.getElementById("heroExpense").textContent=money(expense)+" LAK";
 }
 document.querySelector(".kpi-income").textContent=money(income);
 document.querySelector(".kpi-expense").textContent=money(expense);
 document.querySelector(".kpi-saving").textContent=savingRate.toFixed(1)+"%";
 let html='<div class="balance"><div class="muted">TOTAL INCOME</div><div class="amount" style="color:#52dda6">'+money(income)+' LAK</div><div class="muted">'+Number(data.income_count||0)+' transactions</div></div>'+
 '<div class="balance"><div class="muted">TOTAL EXPENSE</div><div class="amount" style="color:#ff8298">'+money(expense)+' LAK</div><div class="muted">'+Number(data.expense_count||0)+' transactions</div></div>'+
 '<div class="balance"><div class="muted">NET CASH FLOW</div><div class="amount" style="color:'+netColor+'">'+(net<0?'-':'')+money(Math.abs(net))+' LAK</div></div>'+
 '<div class="balance"><div class="muted">SAVING RATE</div><div class="amount" style="color:#c5a4ff">'+savingRate.toFixed(1)+'%</div><div class="muted">Net cash flow ÷ total income</div></div>'+
 '<h4>Income vs Expense</h4>'+
 '<div class="muted">Income · '+money(income)+' LAK</div><div style="height:10px;background:#303b57;border-radius:8px;margin:6px 0 10px;overflow:hidden"><div style="height:10px;width:'+(income/max*100)+'%;background:#52dda6"></div></div>'+
 '<div class="muted">Expense · '+money(expense)+' LAK</div><div style="height:10px;background:#303b57;border-radius:8px;margin:6px 0 10px;overflow:hidden"><div style="height:10px;width:'+(expense/max*100)+'%;background:#ff8298"></div></div>'+
 '<h4>Monthly Trend</h4>';
 const months={};
 (data.monthly||[]).forEach(x=>{if(!months[x.period])months[x.period]={INCOME:0,EXPENSE:0};months[x.period][x.report_class]=Number(x.total_lak||0);});
 const periods=Object.keys(months).sort();
 if(periods.length){
  const vals=periods.map(p=>months[p]), maxVal=Math.max(1,...vals.flatMap(m=>[m.INCOME,m.EXPENSE]));
  const w=300,h=130,step=periods.length>1?w/(periods.length-1):w;
  const y=v=>h-(v/maxVal)*(h-18)-8;
  const pathFor=key=>vals.map((m,i)=>(i?'L':'M')+(i*step).toFixed(1)+','+y(m[key]).toFixed(1)).join(' ');
  let svg='<svg viewBox="0 0 300 150" role="img"><defs><linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#52dda6" stop-opacity=".32"/><stop offset="1" stop-color="#52dda6" stop-opacity="0"/></linearGradient></defs>';
  [0,1,2,3].forEach(i=>{const gy=10+i*36;svg+='<line x1="0" y1="'+gy+'" x2="300" y2="'+gy+'" stroke="#34405d" stroke-dasharray="3 4"/>';});
  const incomePath=pathFor('INCOME'),expensePath=pathFor('EXPENSE');
  svg+='<path d="'+incomePath+' L 300,130 L 0,130 Z" fill="url(#incomeFill)"/><path d="'+incomePath+'" fill="none" stroke="#52dda6" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="'+expensePath+'" fill="none" stroke="#ff7188" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';
  vals.forEach((m,i)=>{svg+='<circle cx="'+(i*step)+'" cy="'+y(m.INCOME)+'" r="3" fill="#52dda6"/>';});
  svg+='</svg>';
  document.getElementById("cashFlowChart").innerHTML=svg;
  document.getElementById("chartPeriod").textContent=periods[0]+" – "+periods[periods.length-1];
  periods.forEach(period=>{const m=months[period],scale=Math.max(m.INCOME,m.EXPENSE,1);html+='<div class="balance"><b>'+esc(period)+'</b><div class="muted">Income '+money(m.INCOME)+' · Expense '+money(m.EXPENSE)+'</div><div style="height:7px;background:#303b57;border-radius:8px;margin:6px 0;overflow:hidden"><div style="height:7px;width:'+(m.INCOME/scale*100)+'%;background:#52dda6"></div></div><div style="height:7px;background:#303b57;border-radius:8px;margin:6px 0;overflow:hidden"><div style="height:7px;width:'+(m.EXPENSE/scale*100)+'%;background:#ff7188"></div></div></div>';});
 } else {
  document.getElementById("cashFlowChart").innerHTML='<p class="muted">No monthly activity in this period.</p>';
 }
 html+='<h4>Expense Breakdown by Category</h4>';
 const cats=data.expense_categories||[];
 const palette=['#ffbd5c','#7f8cff','#53d5bd','#e28cff','#ff7188','#55b8ff'];
 if(cats.length&&expense>0){
  let cumulative=0,stops=[];
  cats.forEach((c,i)=>{const pct=Number(c.total_lak||0)/expense*100;stops.push(palette[i%palette.length]+' '+cumulative.toFixed(1)+'% '+(cumulative+pct).toFixed(1)+'%');cumulative+=pct;});
  document.getElementById("spendingDonut").style.background='conic-gradient('+stops.join(',')+')';
  document.getElementById("spendingDonut").innerHTML='<div class="donut-center">'+money(expense)+'<small>LAK spent</small></div>';
  document.getElementById("spendingLegend").innerHTML=cats.map((c,i)=>'<div><i style="background:'+palette[i%palette.length]+'"></i>'+esc(c.category_name||'Other')+' · '+(Number(c.total_lak||0)/expense*100).toFixed(0)+'%</div>').join('');
 } else {
  document.getElementById("spendingDonut").style.background='conic-gradient(#34405c 0 100%)';
  document.getElementById("spendingDonut").innerHTML='<div class="donut-empty">No expenses<br>in this period</div>';
  document.getElementById("spendingLegend").innerHTML='';
 }
 html+=(cats.map(c=>{const amount=Number(c.total_lak||0),pct=expense>0?amount/expense*100:0;return '<div class="balance"><b>'+esc(c.category_name||'Uncategorized')+'</b><div class="amount">'+money(amount)+' LAK</div><div class="muted">'+pct.toFixed(1)+'% · '+Number(c.transaction_count||0)+' transactions</div></div>';}).join(''))||'<p class="muted">No expenses in this period.</p>';
 html+='<h4>Income & Expense by Account</h4>';
 html+=(data.account_breakdown||[]).map(a=>'<div class="balance"><b>'+esc(a.account_name||'Unknown')+' ('+esc(a.currency||'')+')</b><div class="muted">'+esc(a.report_class)+' · '+Number(a.transaction_count||0)+' transactions</div><div class="amount">'+money(a.total_lak)+' LAK</div></div>').join('')||'<p class="muted">No account activity in this period.</p>';
 target.innerHTML=html;
}

function openQuickSection(targetId){
 const target=document.getElementById(targetId);
 if(!target)return;
 target.scrollIntoView({behavior:"smooth",block:"start"});
}
function startQuickTransaction(flow){
 const flowEl=document.getElementById("manualFlow");
 if(!flowEl)return;
 flowEl.value=flow;
 updateManualCategories();
 const card=document.getElementById("manualTransactionCard");
 if(card)card.scrollIntoView({behavior:"smooth",block:"start"});
 const amount=document.getElementById("manualAmount");
 if(amount)setTimeout(()=>amount.focus(),350);
}
function openQuickBudget(){
 showDashboardTab("statistics");
 openQuickSection("budgetCard");
 loadBudget();
}
function analyzeFromDashboard(){
 if(typeof showDashboardTab==="function")showDashboardTab("statistics");
 const from=document.getElementById("insightFrom");
 const to=document.getElementById("insightTo");
 if(from&&to){
  document.getElementById("financialInsightsCard")?.scrollIntoView({behavior:"smooth",block:"start"});
  loadFinancialInsights();
 }
}
function navigateDashboard(targetId,button){
 const target=document.getElementById(targetId);
 if(!target){
  const status=document.getElementById("reportStatus");
  if(status)status.textContent="Navigation target not found: "+targetId;
  return;
 }
 target.scrollIntoView({behavior:"smooth",block:"start"});
 document.querySelectorAll(".bottom-nav button").forEach(b=>b.classList.remove("active"));
 if(button)button.classList.add("active");
}
// Dashboard preference storage is best-effort in Scriptable WebViews.
// Some iOS WebView contexts block localStorage; keep a safe in-memory
// fallback and never emit noisy storage errors into the Scriptable log.
const dashboardPreferenceFallback = Object.create(null);
function readDashboardPreference(key,fallback){
 const storageKey="gemin_dashboard_"+key;
 try{
  if(typeof localStorage!=="undefined"){
   const value=localStorage.getItem(storageKey);
   if(value!==null&&value!=="")return value;
  }
 }catch(e){}
  const cached=dashboardPreferenceFallback[storageKey];
  return cached===undefined?fallback:cached;
}
function writeDashboardPreference(key,value){
 const storageKey="gemin_dashboard_"+key;
 const safeValue=String(value);
 dashboardPreferenceFallback[storageKey]=safeValue;
 try{
  if(typeof localStorage!=="undefined")localStorage.setItem(storageKey,safeValue);
 }catch(e){}
}
function applyBalanceVisibility(){
 const card=document.querySelector(".balance-hero");
 const button=document.getElementById("toggleBalanceVisibility");
 if(!card||!button)return;
 const visible=readDashboardPreference("balance_visible","true")!=="false";
 card.classList.toggle("amounts-hidden",!visible);
 button.setAttribute("aria-label",visible?"Hide balance amounts":"Show balance amounts");
 button.setAttribute("title",visible?"Hide balance amounts":"Show balance amounts");
 button.innerHTML=visible
  ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"></path><circle cx="12" cy="12" r="3"></circle></svg>'
  : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18"></path><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a16 16 0 0 1-3.1 3.8"></path><path d="M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.2 0 2.3-.2 3.3-.6"></path></svg>';
}
function toggleBalanceVisibility(){
 const visible=readDashboardPreference("balance_visible","true")!=="false";
 writeDashboardPreference("balance_visible",visible?"false":"true");
 applyBalanceVisibility();
}
function openDashboardSettings(){
 const overlay=document.getElementById("dashboardSettingsOverlay");
 const select=document.getElementById("defaultStatsView");
 if(select)select.value=readDashboardPreference("default_stats_view","spending");
 if(overlay)overlay.style.display="flex";
}
function closeDashboardSettings(){
 const overlay=document.getElementById("dashboardSettingsOverlay");
 if(overlay)overlay.style.display="none";
}
function saveDashboardSettings(){
 const select=document.getElementById("defaultStatsView");
 const value=select&&select.value==="cashflow"?"cashflow":"spending";
 writeDashboardPreference("default_stats_view",value);
 switchStatsTab(value);
 closeDashboardSettings();
}

function switchStatsTab(tab){
 const cash=document.getElementById("cashFlowChart");
 const spending=document.getElementById("spendingPanel");
 const cashTab=document.getElementById("cashFlowTab");
 const spendingTab=document.getElementById("monthlySpendingTab");
 const title=document.querySelector(".stats-title");
 const legend=document.querySelector(".stats-legend");
 if(!cash||!spending||!cashTab||!spendingTab)return;
 const showSpending=tab==="spending";
 cash.style.display=showSpending?"none":"flex";
 if(title)title.textContent=showSpending?"Monthly Spending by Category":"Income vs Expense";
 if(legend)legend.style.display=showSpending?"none":"flex";
 spending.style.display=showSpending?"block":"none";
 cashTab.classList.toggle("active",!showSpending);
 spendingTab.classList.toggle("active",showSpending);
 if(showSpending)spending.scrollIntoView({behavior:"smooth",block:"nearest"});
}
function loadFinancialInsights(){
 const from_date=document.getElementById("insightFrom").value;
 const to_date=document.getElementById("insightTo").value;
 if(!from_date||!to_date||from_date>to_date){alert("Please select a valid date range.");return;}
 sendAction({type:"GET_FINANCIAL_INSIGHTS",data:{from_date,to_date}});
}
function exportFinancialReport(){
 const from_date=document.getElementById("reportFrom").value;
 const to_date=document.getElementById("reportTo").value;
 if(!from_date||!to_date||from_date>to_date){
  alert("Please select a valid report date range.");return;
 }
 document.getElementById("reportStatus").innerText="Preparing report…";
 sendAction({type:"GET_FINANCIAL_REPORT",data:{from_date,to_date}});
}
function render(){
 const safeTotals=Array.isArray(totals)?totals:[];
 const safeAccounts=Array.isArray(accounts)?accounts:[];
 const safeTransactions=Array.isArray(transactions)?transactions:[];
 const selectedLedgerAccount = selectedLedgerAccountID==="ALL" ? null : safeAccounts.find(a=>String(a.account_id)===String(selectedLedgerAccountID));
 const visibleAccounts = selectedLedgerAccount ? [selectedLedgerAccount] : safeAccounts;
 const visibleTransactions = selectedLedgerAccount ? safeTransactions.filter(t=>String(t.account_id)===String(selectedLedgerAccount.account_id)) : safeTransactions;
 const visibleTotals = selectedLedgerAccount ? [{currency:selectedLedgerAccount.currency,total:Number(selectedLedgerAccount.current_balance||0)}] : safeTotals;
 const currencyText=visibleTotals.map(x=>money(x.total)+" "+esc(x.currency)).join(" · ");

 const totalsEl=document.getElementById("totals");
 if(totalsEl){
  totalsEl.innerHTML=visibleTotals.map(x=>
   '<div class="balance"><b>'+esc(x.currency)+'</b><div class="amount">'+money(x.total)+' '+esc(x.currency)+'</div></div>'
  ).join("")||'<p class="muted">No active account balances.</p>';
 }
 const accountListEl=document.getElementById("accountList");
 if(accountListEl){
  accountListEl.innerHTML=visibleAccounts.map(a=>
   '<div class="balance"><b>'+esc(a.account_name)+'</b><div class="muted">'+esc(a.bank_name||"")+' · '+esc(a.account_role||"")+' · '+esc(a.currency)+'</div><div class="amount">'+money(a.current_balance)+' '+esc(a.currency)+'</div></div>'
  ).join("")||'<p class="muted">No active accounts found. Check Database Status.</p>';
 }
 const cardsEl=document.getElementById("accountCards");
 if(cardsEl){
  cardsEl.innerHTML=visibleAccounts.map(a=>
   '<button type="button" class="account-tile" data-account-id="'+esc(a.account_id)+'" aria-label="View '+esc(a.account_name)+' transactions"><div class="bank-icon">'+(a.account_role==="E-WALLET"?"◈":a.account_role==="CASH"?"◉":"▣")+'</div><small>'+esc(a.bank_name||a.account_role||"ACCOUNT")+' · '+esc(a.currency)+'</small><b>'+esc(a.account_name)+'</b><div class="amount" style="font-size:13px;margin-top:8px">'+money(a.current_balance)+' '+esc(a.currency)+'</div><small style="display:block;margin-top:8px;color:#82c8ff">View transactions ›</small></button>'
  ).join("")||'<div class="muted" style="padding:14px">No active accounts returned from SQLite.</div>';
  cardsEl.querySelectorAll("[data-account-id]").forEach(tile=>{
   tile.addEventListener("click",()=>openAccountDetail(tile.dataset.accountId));
  });
 }
 const archivedEl=document.getElementById("archivedAccounts");
 if(archivedEl){
  const archived=(Array.isArray(allAccounts)?allAccounts:[]).filter(a=>String(a.status||"").toUpperCase()!=="ACTIVE");
  archivedEl.innerHTML=archived.length?'<details><summary>Archived Accounts ('+archived.length+')</summary>'+archived.map(a=>'<div class="balance"><b>'+esc(a.account_name)+'</b> · '+esc(a.currency)+' <button type="button" data-reactivate-account="'+esc(a.account_id)+'" style="width:auto;padding:7px 10px;margin-left:8px">Reactivate</button></div>').join('')+'</details>':'';
  archivedEl.querySelectorAll('[data-reactivate-account]').forEach(b=>b.addEventListener('click',()=>sendAction({type:"REACTIVATE_ACCOUNT",data:{account_id:b.dataset.reactivateAccount}})));
 }
 const heroBalance=document.getElementById("heroBalance");
 const heroNote=document.getElementById("heroBalanceNote");
 if(heroBalance) heroBalance.textContent=selectedLedgerAccount ? money(selectedLedgerAccount.current_balance)+" "+esc(selectedLedgerAccount.currency) : (safeTotals.length===1?currencyText:(safeTotals.length>1?"Multi-currency":"0 active balances"));
 if(heroNote) heroNote.textContent=selectedLedgerAccount ? selectedLedgerAccount.account_name+" · "+esc(selectedLedgerAccount.currency) : (currencyText||"No active account balances");
 const heroIncome=document.getElementById("heroIncome");
 const heroExpense=document.getElementById("heroExpense");
 if(heroIncome && heroExpense){
  // Follow the month selected in the header period picker.
  // Never add LAK, THB, USD, or CNY together when All Accounts is selected.
  const periodTransactions=visibleTransactions.filter(t=>
   String(t.status||"").toUpperCase()==="ACTIVE" &&
   isInSelectedDashboardMonth(t) &&
   String(t.source_app||"")!=="MANUAL_TRANSFER"
  );
  const summarizeByCurrency=(items)=>{
   const sums={};
   items.forEach(t=>{
    const currency=String(t.currency||"").trim().toUpperCase()||"UNKNOWN";
    sums[currency]=(sums[currency]||0)+Number(t.amount||0);
   });
   return Object.keys(sums).sort().map(currency=>money(sums[currency])+" "+currency);
  };
  const incomeItems=periodTransactions.filter(t=>t.direction==="IN"||t.report_class==="INCOME");
  const expenseItems=periodTransactions.filter(t=>t.direction==="OUT"||t.report_class==="EXPENSE");
  const incomeSummary=summarizeByCurrency(incomeItems);
  const expenseSummary=summarizeByCurrency(expenseItems);
  heroIncome.textContent=incomeSummary.length?incomeSummary.join(" · "):"—";
  heroExpense.textContent=expenseSummary.length?expenseSummary.join(" · "):"—";
 }

 const recentEl=document.getElementById("recentTransactions");
 if(recentEl){
  // Show every active transaction in the selected month, respecting the
  // currently selected account. Internal manual-transfer pairs remain visible
  // as ledger rows but are excluded from daily Income/Expense summaries.
  const allRecent=visibleTransactions.filter(t=>
   String(t.status||"").toUpperCase()==="ACTIVE" && isInSelectedDashboardMonth(t)
  );
  const recentGroups=groupTransactionsByDate(allRecent);
  const dailySummary=(items,flow)=>{
   const sums={};
   items.forEach(t=>{
    if(String(t.source_app||"")==="MANUAL_TRANSFER")return;
    const isIncome=t.direction==="IN"||t.report_class==="INCOME";
    const isExpense=t.direction==="OUT"||t.report_class==="EXPENSE";
    if(flow==="INCOME"&&!isIncome)return;
    if(flow==="EXPENSE"&&!isExpense)return;
    const currency=String(t.currency||"").trim().toUpperCase()||"UNKNOWN";
    sums[currency]=(sums[currency]||0)+(Number(t.amount)||0);
   });
   return Object.keys(sums).sort().map(currency=>money(sums[currency])+" "+currency);
  };
  const todayKey=transactionDayKey({occurred_at:localDateInput(new Date())+"T00:00:00"});
  recentEl.innerHTML=recentGroups.map(group=>{
   const income=dailySummary(group.items,"INCOME");
   const expense=dailySummary(group.items,"EXPENSE");
   const isToday=group.key===todayKey;
   const rows=group.items.map(t=>{
    const isIn=t.direction==="IN"||t.report_class==="INCOME";
    const isTransfer=String(t.source_app||"")==="MANUAL_TRANSFER" && String(t.transaction_type||"").startsWith("TRANSFER_");
    const acc=safeAccounts.find(a=>a.account_id===t.account_id);
    const label=isTransfer?"TRANSFER":(isIn?"INCOME":"EXPENSE");
    return '<button type="button" class="recent-row recent-row-button" data-transaction-id="'+esc(t.transaction_id||"")+'"><div class="recent-icon '+(isTransfer?'transfer':(isIn?'in':'out'))+'">'+(isTransfer?'⇄':(isIn?'↙':'↗'))+'</div><div class="recent-main"><b>'+esc(t.description||t.transaction_type||"Transaction")+'</b><small>'+esc(label)+' · '+esc(acc?acc.account_name:"Account")+' · '+esc(String(t.occurred_at||"").slice(11,16))+'</small></div><div class="recent-side"><div class="recent-amount '+(isTransfer?'transfer':(isIn?'in':'out'))+'">'+(isTransfer?'':(isIn?'+':'−'))+money(t.amount)+' '+esc(t.currency||"")+'</div><small>Details ›</small></div></button>';
   }).join("");
   return '<details class="recent-day-group" '+(isToday?'open':'')+'><summary class="recent-day-summary"><span class="recent-day-chevron" aria-hidden="true"></span><span class="recent-day-label">'+esc(group.label)+'</span><span class="recent-day-totals"><span class="recent-day-income">Income: '+(income.length?income.map(esc).join(" · "):"0")+'</span><span class="recent-day-expense">Expense: '+(expense.length?expense.map(esc).join(" · "):"0")+'</span></span></summary><div class="recent-day-items">'+rows+'</div></details>';
  }).join("")||'<p class="muted">No transactions for the selected month.</p>';
  recentEl.querySelectorAll(".recent-row-button").forEach(button=>{
   button.addEventListener("click",()=>{
    const txID=button.dataset.transactionId;
    if(txID) viewTransactionDetails(txID);
    else alert("Transaction ID is missing for this row.");
   });
  });
 }

 try { renderHistory(); }
 catch(e) {
  const history=document.getElementById("history");
  if(history) history.innerHTML='<p class="muted">Transaction history could not be rendered: '+esc(e.message||e)+'</p>';
 }
}

let selectedAccountDetailID = "";

function openAccountDetail(accountID){
 const id=String(accountID||"");
 const a=accounts.find(x=>String(x.account_id)===id);
 if(!a){alert("Account not found.");return;}
 selectedAccountDetailID=id;
 const panel=document.getElementById("accountDetailPanel");
 const set=(key,value)=>{const el=document.getElementById(key);if(el)el.textContent=value;};
 const currency=String(a.currency||"");
 const accountTx=transactions.filter(t=>String(t.account_id)===id);
 const active=accountTx.filter(t=>String(t.status).toUpperCase()==="ACTIVE");
 const moneyIn=active.filter(t=>t.direction==="IN").reduce((s,t)=>s+(Number(t.amount)||0),0);
 const moneyOut=active.filter(t=>t.direction==="OUT").reduce((s,t)=>s+(Number(t.amount)||0),0);
 set("accountDetailSubtitle",(a.bank_name||a.account_role||"ACCOUNT")+" · "+currency);
 set("accountDetailName",a.account_name||"Account");
 set("accountDetailBalance",money(a.current_balance)+" "+currency);
 set("accountOpeningBalance",money(a.opening_balance)+" "+currency);
 set("accountCurrentBalance",money(a.current_balance)+" "+currency);
 set("accountMoneyIn",money(moneyIn)+" "+currency);
 set("accountMoneyOut",money(moneyOut)+" "+currency);
 const type=document.getElementById("accountTxType");
 const status=document.getElementById("accountTxStatus");
 if(type)type.value="";
 if(status)status.value="ACTIVE";
 renderAccountTransactions();
 if(panel)panel.classList.add("open");
 if(panel)panel.scrollIntoView({behavior:"smooth",block:"start"});
}
function closeAccountDetail(){
 const panel=document.getElementById("accountDetailPanel");
 if(panel)panel.classList.remove("open");
 selectedAccountDetailID="";
 const cards=document.getElementById("accountCards");
 if(cards)cards.scrollIntoView({behavior:"smooth",block:"center"});
}
function selectedAccount(){return accounts.find(x=>String(x.account_id)===String(selectedAccountDetailID));}
function localToday(){
 const d=new Date();
 return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
}
function showAccountManageForm(title,html,mode){
 const box=document.getElementById("accountManageForm");
 const heading=document.getElementById("accountManageTitle");
 const fields=document.getElementById("accountManageFields");
 const error=document.getElementById("accountManageError");
 if(!box||!heading||!fields)return;
 heading.textContent=title; fields.innerHTML=html;
 if(error)error.textContent="";
 box.dataset.mode=mode; box.style.display="block";
 box.scrollIntoView({behavior:"smooth",block:"center"});
}
function closeAccountManageForm(){
 const box=document.getElementById("accountManageForm");
 if(box){box.style.display="none";box.dataset.mode="";}
}
function formError(message){const el=document.getElementById("accountManageError");if(el)el.textContent=message;}
function editSelectedAccount(){
 const a=selectedAccount(); if(!a)return;
 const role=String(a.account_role||"BANK").toUpperCase();
 const currency=String(a.currency||"LAK").toUpperCase();
 let html='';
 html+='<label>Account Name</label><input id="amName" type="text" maxlength="80" value="'+esc(a.account_name||'')+'">';
 html+='<label>Bank / Provider</label><input id="amBank" type="text" maxlength="80" value="'+esc(a.bank_name||'')+'">';
 html+='<label>Account Role</label><select id="amRole">';
 ["BANK","CASH","E-WALLET","SAVINGS","OTHER"].forEach(x=>{html+='<option value="'+x+'" '+(x===role?'selected':'')+'>'+x+'</option>';});
 html+='</select><label>Currency</label><select id="amCurrency">';
 ["LAK","THB","USD","CNY"].forEach(x=>{html+='<option value="'+x+'" '+(x===currency?'selected':'')+'>'+x+'</option>';});
 html+='</select><p class="muted">Currency changes are blocked by database validation when opening balance or transaction history exists.</p>';
 showAccountManageForm("Edit Account",html,"EDIT");
}
function adjustSelectedAccount(){
 const a=selectedAccount(); if(!a)return;
 let html='';
 html+='<label>Adjustment Type</label><select id="amDirection"><option value="ADD">Add balance</option><option value="SUBTRACT">Subtract balance</option></select>';
 html+='<label>Amount ('+esc(a.currency)+')</label><input id="amAmount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0.00">';
 html+='<label>Date</label><input id="amDate" type="date" value="'+localToday()+'">';
 html+='<label>Note (optional)</label><input id="amNote" type="text" maxlength="160" placeholder="Reason for adjustment">';
 html+='<p class="muted">Balance adjustment changes account balance only. It does not affect Income / Expense P&amp;L.</p>';
 showAccountManageForm("Adjust Balance",html,"ADJUST");
}
function submitAccountManageForm(){
 const a=selectedAccount(); if(!a){formError("Account not found. Please close and reopen Account Detail.");return;}
 const box=document.getElementById("accountManageForm");
 const mode=box?box.dataset.mode:"";
 if(mode==="EDIT"){
  const data={account_id:a.account_id,account_name:(document.getElementById("amName")||{}).value||"",bank_name:(document.getElementById("amBank")||{}).value||"",account_role:(document.getElementById("amRole")||{}).value||"",currency:(document.getElementById("amCurrency")||{}).value||""};
  if(!data.account_name.trim()){formError("Please enter an account name.");return;}
  closeAccountManageForm(); sendAction({type:"UPDATE_ACCOUNT",data}); return;
 }
 if(mode==="ADJUST"){
  const amount=Number((document.getElementById("amAmount")||{}).value);
  const date=(document.getElementById("amDate")||{}).value||"";
  const direction=(document.getElementById("amDirection")||{}).value||"";
  const note=(document.getElementById("amNote")||{}).value||"";
  if(!Number.isFinite(amount)||amount<=0){formError("Please enter an amount greater than zero.");return;}
  if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(date)){formError("Please select a valid date.");return;}
  const dateParts=date.split("-").map(Number);
  const dateCheck=new Date(dateParts[0],dateParts[1]-1,dateParts[2]);
  if(dateCheck.getFullYear()!==dateParts[0]||dateCheck.getMonth()!==dateParts[1]-1||dateCheck.getDate()!==dateParts[2]){formError("Please select a valid calendar date.");return;}
  // Keep the form visible until the native Scriptable bridge receives the action.
  // This avoids silently losing the user's input if iOS does not intercept navigation.
  const submit=document.getElementById("btnSubmitAccountManageForm");
  if(submit){submit.disabled=true;submit.textContent="Sending…";}
  formError("Sending balance adjustment to Scriptable…");
  try {
   sendAction({type:"BALANCE_ADJUSTMENT",data:{account_id:a.account_id,direction,amount,note,date}});
  } catch(e) {
   if(submit){submit.disabled=false;submit.textContent="Continue";}
   formError("Could not send adjustment: "+String(e && e.message ? e.message : e));
  }
  return;
 }
 formError("Unknown form. Please close and try again.");
}
function archiveSelectedAccount(){
 const a=selectedAccount();
 if(!a){formError("Account selection was lost. Close and reopen Account Detail.");return;}
 sendAction({type:"DELETE_OR_ARCHIVE_ACCOUNT",data:{account_id:a.account_id}});
}

// BUILD 10.8.5: bind account-management controls explicitly for iOS WebView.
// Do not rely on inline onclick/global-name resolution in Scriptable WebView.
function bindAccountManagementControls(){
 const bind=(id,handler,label)=>{
  const el=document.getElementById(id);
  if(!el) return;
  el.addEventListener("click",function(event){
   try{
    event.preventDefault();
    if(typeof handler!=="function") throw new Error(label+" handler is unavailable");
    handler();
   }catch(error){
    const message=label+" failed: "+String(error && error.message ? error.message : error);
    const form=document.getElementById("accountManageForm");
    if(form) form.style.setProperty("display","block","important");
    formError(message);
    const panel=document.getElementById("accountDetailPanel");
    if(panel) panel.classList.add("open");
   }
  },false);
 }
 // Expose explicitly as a second compatibility path for WebKit.
 window.editSelectedAccount=editSelectedAccount;
 window.adjustSelectedAccount=adjustSelectedAccount;
 window.archiveSelectedAccount=archiveSelectedAccount;
 window.submitAccountManageForm=submitAccountManageForm;
 window.closeAccountManageForm=closeAccountManageForm;
 bind("btnEditSelectedAccount",editSelectedAccount,"Edit Account");
 bind("btnAdjustSelectedAccount",adjustSelectedAccount,"Adjust Balance");
 bind("btnArchiveSelectedAccount",archiveSelectedAccount,"Archive / Delete");
 bind("btnSubmitAccountManageForm",submitAccountManageForm,"Save Account");
 bind("btnCancelAccountManageForm",closeAccountManageForm,"Cancel");
}


// BUILD 12.1.1 FIX: this helper must exist inside the Dashboard WebView scope.
// The Scriptable outer scope has its own localDateInput(), which is not visible
// to this embedded HTML JavaScript runtime.
function localDateInput(date){
 const d = date instanceof Date ? date : new Date(date);
 return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
}

function transactionDayKey(t){
 return String(t&&t.occurred_at||"").slice(0,10)||"Unknown";
}
function transactionDayLabel(dayKey){
 if(!dayKey||dayKey==="Unknown")return "Date not recorded";
 const parts=dayKey.split("-").map(Number);
 if(parts.length!==3||!parts.every(Number.isFinite))return dayKey;
 const d=new Date(parts[0],parts[1]-1,parts[2]);
 const today=new Date();today.setHours(0,0,0,0);
 const yesterday=new Date(today);yesterday.setDate(yesterday.getDate()-1);
 const target=new Date(d);target.setHours(0,0,0,0);
 if(target.getTime()===today.getTime())return "Today";
 if(target.getTime()===yesterday.getTime())return "Yesterday";
 return new Intl.DateTimeFormat("en-GB",{day:"2-digit",month:"short",year:"numeric"}).format(d);
}
function groupTransactionsByDate(items){
 const sorted=[...(items||[])].sort((a,b)=>String(b.occurred_at||"").localeCompare(String(a.occurred_at||"")));
 const groups=[];
 const byDay=new Map();
 sorted.forEach(t=>{
  const key=transactionDayKey(t);
  if(!byDay.has(key)){const group={key,label:transactionDayLabel(key),items:[]};byDay.set(key,group);groups.push(group);}
  byDay.get(key).items.push(t);
 });
 return groups;
}
function transactionDayHeader(label){
 return '<div class="transaction-day-heading"><span>'+esc(label)+'</span><span class="transaction-day-rule"></span></div>';
}

function renderAccountTransactions(){
 const list=document.getElementById("accountTransactionList");
 if(!list||!selectedAccountDetailID)return;
 const type=(document.getElementById("accountTxType")||{}).value||"";
 const status=(document.getElementById("accountTxStatus")||{}).value||"";
 const items=transactions.filter(t=>{
  if(String(t.account_id)!==selectedAccountDetailID)return false;
  const isTransfer=String(t.source_app||"")==="MANUAL_TRANSFER" && String(t.transaction_type||"").startsWith("TRANSFER_");
  const flow=isTransfer?"TRANSFER":(t.direction==="IN"?"INCOME":"EXPENSE");
  return (!type||flow===type)&&(!status||String(t.status||"")===status);
 }).sort((a,b)=>String(b.occurred_at||"").localeCompare(String(a.occurred_at||"")));
 if(!items.length){
  list.innerHTML='<p class="muted">No transactions for this account and filter.</p>';
  return;
 }
 list.innerHTML=groupTransactionsByDate(items).map(group=>
  transactionDayHeader(group.label)+group.items.map(t=>{
   const isTransfer=String(t.source_app||"")==="MANUAL_TRANSFER" && String(t.transaction_type||"").startsWith("TRANSFER_");
   const isIn=t.direction==="IN";
   const amountClass=isTransfer?"transfer":(isIn?"in":"out");
   const prefix=isTransfer?"":(isIn?"+":"−");
   const amount=money(t.amount)+" "+esc(t.currency||"");
   const txID=esc(t.transaction_id||"");
   return '<div class="account-tx-row"><button type="button" data-account-tx-id="'+txID+'">'+
    '<b>'+esc(t.description||t.transaction_type||"Transaction")+'</b>'+
    '<div class="tx-meta">'+esc(String(t.occurred_at||"").slice(11,16))+" · "+esc(t.transaction_type||"")+" · "+esc(t.status||"")+'</div>'+
    '<div class="tx-amount '+amountClass+'">'+prefix+amount+'</div>'+
    '<div class="tx-meta">View details & audit history ›</div></button></div>';
  }).join("")
 ).join("");
 list.querySelectorAll("[data-account-tx-id]").forEach(button=>{
  button.addEventListener("click",()=>viewTransactionDetails(button.dataset.accountTxId));
 });
}

function renderHistory(){
 const q=(document.getElementById("txSearch").value||"").trim().toLowerCase();
 const fromDate=document.getElementById("txDateFrom").value;
 const toDate=document.getElementById("txDateTo").value;
 const minAmountRaw=document.getElementById("txAmountMin").value;
 const maxAmountRaw=document.getElementById("txAmountMax").value;
 const minAmount=minAmountRaw===""?null:Number(minAmountRaw);
 const maxAmount=maxAmountRaw===""?null:Number(maxAmountRaw);
 const accountID=document.getElementById("txAccount").value;
 const type=document.getElementById("txType").value;
 const categoryID=document.getElementById("txCategory").value;
 const statusFilter=document.getElementById("txStatus").value;
 const filtered=transactions.filter(t=>{
  const acc=account(t.account_id);
  const cat=allCategories.find(c=>c.category_id===t.category_id);
  const day=String(t.occurred_at||"").slice(0,10);
  const amount=Number(t.amount||0);
  const searchText=[
   t.description,t.transaction_type,t.reference_id,t.transaction_id,
   t.currency,acc&&acc.account_name,cat&&cat.category_name
  ].join(" ").toLowerCase();
  const isTransfer=String(t.source_app||"")==="MANUAL_TRANSFER" && String(t.transaction_type||"").startsWith("TRANSFER_");
  const flow=isTransfer?"TRANSFER":(t.direction==="IN"?"INCOME":"EXPENSE");
  return (!q||searchText.includes(q)) &&
   (!fromDate||day>=fromDate) &&
   (!toDate||day<=toDate) &&
   (minAmount===null||(!Number.isNaN(minAmount)&&amount>=minAmount)) &&
   (maxAmount===null||(!Number.isNaN(maxAmount)&&amount<=maxAmount)) &&
   (!accountID||t.account_id===accountID) &&
   (!type||flow===type) &&
   (!categoryID||t.category_id===categoryID) &&
   (!statusFilter||t.status===statusFilter);
 });
 const active=filtered.filter(t=>t.status==="ACTIVE");
 const totalsByCurrency={};
 active.forEach(t=>{
  const c=t.currency||"";
  if(!totalsByCurrency[c]) totalsByCurrency[c]={in:0,out:0};
  if(t.direction==="IN") totalsByCurrency[c].in+=Number(t.amount)||0;
  if(t.direction==="OUT") totalsByCurrency[c].out+=Number(t.amount)||0;
 });
 const activeCount=filtered.filter(t=>t.status==="ACTIVE").length;
 const cancelledCount=filtered.filter(t=>t.status==="CANCELLED").length;
 document.getElementById("txResultSummary").textContent=
  "Showing "+filtered.length+" of "+transactions.length+
  " transactions · "+activeCount+" active · "+cancelledCount+
  " cancelled · Totals exclude cancelled records";
 document.getElementById("txTotals").innerHTML=
  Object.keys(totalsByCurrency).sort().map(c=>
   '<div class="balance"><b>'+esc(c)+'</b><div class="muted">Money In: '+
   money(totalsByCurrency[c].in)+' · Money Out: '+
   money(totalsByCurrency[c].out)+'</div></div>'
  ).join("")||'<p class="muted">No active totals for this filter</p>';
 const historyGroups=groupTransactionsByDate(filtered);
 document.getElementById("history").innerHTML=historyGroups.map(group=>
  transactionDayHeader(group.label)+group.items.map(t=>{
   const a=account(t.account_id);
   const cat=allCategories.find(c=>c.category_id===t.category_id);
   const isTransfer=String(t.source_app||"")==="MANUAL_TRANSFER" && String(t.transaction_type||"").startsWith("TRANSFER_");
   const isIncome=t.direction==="IN";
   const amountClass=isTransfer?"transfer":(isIncome?"in":"out");
   const prefix=isTransfer?"":(isIncome?"+":"−");
   const actions=
    '<button class="light" onclick="viewTransactionDetails(&quot;'+esc(t.transaction_id)+'&quot;)">View Details &amp; Audit History</button>'+
    (t.source_app==="MANUAL_TRANSFER"&&t.transaction_type==="TRANSFER_OUT"&&t.status==="ACTIVE"?
     '<button class="red" onclick="cancelTransfer(&#39;'+esc(t.reference_id)+'&#39;)">Cancel Transfer</button>':"")+
    (t.source_app==="MANUAL_ENTRY"&&t.status==="ACTIVE"?
     '<button class="light" onclick="editManualTransaction(&quot;'+esc(t.transaction_id)+'&quot;)">Edit Transaction</button>':"")+
    (t.source_app==="MANUAL_ENTRY"&&t.status==="ACTIVE"?
     '<button class="red" onclick="cancelManualTransaction(&quot;'+esc(t.transaction_id)+'&quot;)">Cancel Transaction</button>':"");
   return '<div class="balance transaction-history-row"><b>'+esc(t.description||t.transaction_type)+'</b>'+
    '<div class="muted">'+esc(String(t.occurred_at||"").slice(11,16))+' · '+esc(t.transaction_type||"")+
    ' · '+esc(a?a.account_name:"Unknown account")+(cat?' · '+esc(cat.category_name):"")+'</div>'+
    '<div class="amount '+amountClass+'">'+prefix+money(t.amount)+' '+esc(t.currency||"")+'</div>'+
    '<div class="muted">Status: '+esc(t.status)+'</div>'+actions+'</div>';
  }).join("")
 ).join("")||'<p class="muted">No transactions match these filters</p>';
}
let selectedLedgerAccountID="ALL";
function toggleLedgerAccountDropdown(){
 const menu=document.getElementById("ledgerAccountDropdownMenu");
 const button=document.getElementById("ledgerAccountDropdownButton");
 if(!menu||!button)return;
 const opening=menu.style.display==="none"||!menu.style.display;
 menu.style.display=opening?"block":"none";
 button.setAttribute("aria-expanded",opening?"true":"false");
}
function selectLedgerAccount(accountID){
 selectedLedgerAccountID=String(accountID||"ALL");
 const menu=document.getElementById("ledgerAccountDropdownMenu");
 const button=document.getElementById("ledgerAccountDropdownButton");
 if(menu)menu.style.display="none";
 if(button){
  button.setAttribute("aria-expanded","false");
  const selected=accounts.find(a=>String(a.account_id)===selectedLedgerAccountID);
  button.textContent=selected?selected.account_name+"⌄":"All Accounts⌄";
 }
 const accountFilter=document.getElementById("txAccount");
 if(accountFilter)accountFilter.value=selectedLedgerAccountID==="ALL"?"":selectedLedgerAccountID;
 closeAccountDetail();
 render();
 try{renderHistory();}catch(e){}
 showDashboardTab("ledger");
}
function openTransactionSearch(){
 const overlay=document.getElementById("transactionSearchOverlay");
 if(!overlay)return;
 overlay.style.display="flex";
 renderHistory();
}
function closeTransactionSearch(){
 const overlay=document.getElementById("transactionSearchOverlay");
 if(overlay)overlay.style.display="none";
}
function openTransactionHistory(){
 openTransactionSearch();
 const search=document.getElementById("txSearch");
 if(search)setTimeout(()=>search.focus(),100);
}
// BUILD 11.1 — in-dashboard read-only transaction detail with explicit Edit action.
let activeTransactionDetailID = "";
function closeTransactionDetail(){
 const overlay=document.getElementById("transactionDetailOverlay");
 if(overlay) overlay.remove();
 activeTransactionDetailID="";
}
function viewTransactionDetails(transactionID,auditHistory){
 const txID=String(transactionID||"").trim();
 if(!txID){
  alert("Cannot open transaction details: missing Transaction ID.");
  return;
 }
 const t=transactions.find(x=>String(x.transaction_id||"")===txID);
 if(!t){
  alert("Transaction details are not available in the current dashboard data. Please refresh and try again.");
  return;
 }
 closeTransactionDetail();
 activeTransactionDetailID=txID;
 const acc=account(t.account_id);
 const cat=allCategories.find(c=>c.category_id===t.category_id);
 const isTransfer=String(t.source_app||"")==="MANUAL_TRANSFER" && String(t.transaction_type||"").startsWith("TRANSFER_");
 const isIncome=t.direction==="IN";
 const canEdit=!isTransfer && String(t.status||"").toUpperCase()==="ACTIVE";
 const amount=Number(t.amount||0);
 const balanceImpact=Number(t.balance_impact||0);
 const pnlImpact=isTransfer?0:Number(t.profit_loss_impact||0);
 const escText=value=>esc(value===null||value===undefined||value===""?"-":String(value));
 const row=(label,value)=>'<div class="tx-detail-field"><small>'+label+'</small><b>'+escText(value)+'</b></div>';
 const overlay=document.createElement("div");
 overlay.id="transactionDetailOverlay";
 overlay.style.cssText="position:fixed;inset:0;z-index:10050;background:rgba(15,29,51,.48);display:flex;align-items:flex-end;justify-content:center;padding:12px;box-sizing:border-box";
 overlay.innerHTML=
  '<div role="dialog" aria-modal="true" aria-labelledby="transactionDetailTitle" style="width:100%;max-width:560px;max-height:90vh;overflow:auto;background:#fff;border-radius:22px;padding:20px;box-sizing:border-box;box-shadow:0 18px 60px rgba(0,0,0,.22)">'+
   '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px"><div><small style="color:#7b8aa3;font-weight:800;letter-spacing:.7px">TRANSACTION DETAIL</small><h2 id="transactionDetailTitle" style="margin:4px 0 0;color:#172642;font-size:21px">Details</h2></div><button type="button" data-detail-close style="width:38px;height:38px;border:0;border-radius:12px;background:#f1f5fa;color:#34445d;font-size:18px">✕</button></div>'+
   '<div style="padding:15px;border-radius:16px;background:#f4f8fe;margin-bottom:14px"><small style="color:#71819a">'+(isTransfer?"TRANSFER":(isIncome?"INCOME":"EXPENSE"))+' · '+escText(t.currency)+'</small><div style="font-size:25px;font-weight:850;color:'+(isTransfer?"#2676d8":(isIncome?"#20a466":"#e94d68"))+';margin-top:5px">'+(isTransfer?"":(isIncome?"+":"−"))+money(amount)+' '+escText(t.currency)+'</div><b style="display:block;color:#172642;margin-top:5px">'+escText(t.description||t.transaction_type)+'</b></div>'+
   '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">'+
    row("Date & Time",t.occurred_at)+row("Status",t.status)+
    row("Account",acc?acc.account_name:"Unknown account")+row("Category",cat?cat.category_name:"-")+
    row("Transaction Type",t.transaction_type)+row("Reference ID",t.reference_id)+
    row("Transaction ID",t.transaction_id)+row("Balance Impact",money(balanceImpact)+" "+(t.currency||""))+
    row("P&L Impact (LAK)",money(pnlImpact)+" LAK")+row("FX Rate to LAK",t.exchange_rate_to_lak)+
    row("Created",t.created_at)+row("Last Updated",t.updated_at)+
   '</div>'+
   '<section style="margin-top:18px;padding-top:14px;border-top:1px solid #e5edf7">'+
    '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><b style="color:#172642">Audit History</b><small style="color:#7b8aa3">'+(Array.isArray(auditHistory)?auditHistory.length+" record(s)":"Not loaded")+'</small></div>'+
    (Array.isArray(auditHistory)?
      (auditHistory.length?auditHistory.map((entry,index)=>{
        const pretty=value=>{
          if(!value)return "Not recorded";
          try{return JSON.stringify(JSON.parse(value),null,2);}catch(e){return String(value);}
        };
        return '<div style="margin-top:10px;padding:12px;border-radius:12px;background:#f6f9fd">'+
          '<b style="color:#176fe0">'+(index+1)+". "+escText(entry.action)+'</b>'+
          '<small style="display:block;color:#71819a;margin:4px 0 8px">'+escText(entry.changed_at)+'</small>'+
          '<small style="color:#71819a">Before</small><pre style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px;color:#34445d;margin:3px 0 8px">'+escText(pretty(entry.old_data))+'</pre>'+
          '<small style="color:#71819a">After</small><pre style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px;color:#34445d;margin:3px 0 0">'+escText(pretty(entry.new_data))+'</pre></div>';
      }).join(""):'<p style="font-size:12px;color:#7b8aa3;margin:10px 0 0">No audit records found for this transaction.</p>'):
      '<button type="button" data-detail-audit style="margin-top:10px;width:100%;border:1px solid #d6e7ff;border-radius:12px;padding:11px;background:#eef5ff;color:#176fe0;font-weight:800">Load Audit History</button>')+
   '</section>'+
   '<div style="display:flex;gap:10px;margin-top:18px">'+
    (canEdit?'<button type="button" data-detail-edit style="flex:1;border:0;border-radius:13px;padding:13px;background:#176fe0;color:#fff;font-weight:800">✎ Edit</button>':'')+
    (String(t.status||"").toUpperCase()==="ACTIVE"?'<button type="button" data-detail-delete style="flex:1;border:0;border-radius:13px;padding:13px;background:#b42318;color:#fff;font-weight:800">Delete</button>':'')+
    '<button type="button" data-detail-close style="flex:1;border:1px solid #dce5f0;border-radius:13px;padding:13px;background:#fff;color:#34445d;font-weight:800">'+(canEdit?"Close":"Close")+'</button>'+
   '</div>'+
   (isTransfer?'<p style="font-size:11px;color:#7b8aa3;margin:12px 2px 0">Transfer editing must update both linked accounts together. Delete removes both transfer sides.</p>':(!canEdit?'<p style="font-size:11px;color:#7b8aa3;margin:12px 2px 0">Only active transactions can be edited.</p>':''))+
  '</div>';
 document.body.appendChild(overlay);
 overlay.querySelectorAll("[data-detail-close]").forEach(button=>button.addEventListener("click",closeTransactionDetail));
 const auditButton=overlay.querySelector("[data-detail-audit]");
 if(auditButton) auditButton.addEventListener("click",()=>{
  const id=activeTransactionDetailID;
  if(id)sendAction({type:"GET_TRANSACTION_AUDIT_INLINE",transaction_id:id});
 });
 const editButton=overlay.querySelector("[data-detail-edit]");
 if(editButton) editButton.addEventListener("click",()=>{
  const id=activeTransactionDetailID;
  closeTransactionDetail();
  showDashboardTab("more");
  setTimeout(()=>editManualTransaction(id),100);
 });
 const deleteButton=overlay.querySelector("[data-detail-delete]");
 if(deleteButton) deleteButton.addEventListener("click",()=>{
  const id=activeTransactionDetailID;
  if(!id)return;
  closeTransactionDetail();
  sendAction({type:"HARD_DELETE_TRANSACTION",transaction_id:id});
 });
}

function resetTransactionFilters(){
 ["txSearch","txDateFrom","txDateTo","txAmountMin","txAmountMax","txAccount","txType","txCategory"].forEach(id=>{
  document.getElementById(id).value="";
 });
 document.getElementById("txStatus").value="ACTIVE";
 renderHistory();
}

// ======================================================
// MANUAL INCOME / EXPENSE + BUDGET DASHBOARD UI
// ======================================================

const currentDate = new Date();

document.getElementById("budgetYear").value =
  currentDate.getFullYear();

document.getElementById("budgetMonth").value =
  dashboardInitialPeriod.month;
document.getElementById("budgetYear").value = dashboardInitialPeriod.year;

function openMonthPicker(){
 const overlay=document.getElementById("monthPickerOverlay");
 const from=document.getElementById("insightFrom").value;
 const now=new Date();
 const localToday=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");
 const parts=(from||localToday).split("-").map(Number);
 document.getElementById("dashboardYearSelect").value=parts[0];
 document.getElementById("dashboardMonthSelect").value=String(parts[1]);
 overlay.style.display="flex";
}
function closeMonthPicker(){
 const overlay=document.getElementById("monthPickerOverlay");
 if(overlay)overlay.style.display="none";
}
function goToCurrentDashboardMonth(){
 const now=new Date();
 const year=now.getFullYear();
 const month=now.getMonth()+1;
 const mm=String(month).padStart(2,"0");
 const last=new Date(year,month,0).getDate();
 const firstDate=year+"-"+mm+"-01";
 const lastDate=year+"-"+mm+"-"+String(last).padStart(2,"0");
 document.getElementById("dashboardYearSelect").value=String(year);
 document.getElementById("dashboardMonthSelect").value=String(month);
 document.getElementById("insightFrom").value=firstDate;
 document.getElementById("insightTo").value=lastDate;
 document.getElementById("budgetYear").value=year;
 document.getElementById("budgetMonth").value=String(month);
 const chip=document.getElementById("headerPeriodButton");
 if(chip)chip.textContent=new Date(year,month-1,1).toLocaleDateString("en-US",{month:"short",year:"numeric"}).toUpperCase()+"⌄";
 closeMonthPicker();
 render();
 // Read-only jump to the device's current calendar month.
 loadFinancialInsights();
}
function applyDashboardMonth(){
 const year=Number(document.getElementById("dashboardYearSelect").value);
 const month=Number(document.getElementById("dashboardMonthSelect").value);
 if(!Number.isInteger(year)||year<2000||year>2100||!Number.isInteger(month)||month<1||month>12){alert("Please select a valid month and year.");return;}
 const mm=String(month).padStart(2,"0");
 const last=new Date(year,month,0).getDate();
 const firstDate=year+"-"+mm+"-01";
 const lastDate=year+"-"+mm+"-"+String(last).padStart(2,"0");
 document.getElementById("insightFrom").value=firstDate;
 document.getElementById("insightTo").value=lastDate;
 document.getElementById("budgetYear").value=year;
 document.getElementById("budgetMonth").value=String(month);
 const chip=document.getElementById("headerPeriodButton");
 if(chip)chip.textContent=new Date(year,month-1,1).toLocaleDateString("en-US",{month:"short",year:"numeric"}).toUpperCase()+"⌄";
 closeMonthPicker();
 render();
 // Read-only month refresh. No budget creation, transaction writes or alert generation.
 loadFinancialInsights();
}

function budgetPeriod(){
  return {
    year:Number(document.getElementById("budgetYear").value),
    month:Number(document.getElementById("budgetMonth").value)
  };
}

function updateBudgetFields() {

  const type = "CATEGORY";

  document.getElementById(
    "budgetCategoryField"
  ).style.display =
    type === "CATEGORY" ? "block" : "none";
}

function addBudget() {

  const type =
    document.getElementById("budgetType").value;

  const data = {
    budget_type: type,

    category_id:
      type === "CATEGORY"
        ? document.getElementById("budgetCategory").value
        : "",

    year: Number(
      document.getElementById("newBudgetYear").value
    ),

    month: Number(
      document.getElementById("newBudgetMonth").value
    ),

    amount_lak: Number(
      document.getElementById("newBudgetAmount").value
    )
  };

  if (!Number.isFinite(data.amount_lak) ||
      data.amount_lak <= 0) {
    alert("Please enter a valid budget amount.");
    return;
  }

  sendAction({
    type: "ADD_BUDGET",
    data: data
  });
}

function loadBudget(){
  sendAction({
    type:"BUDGET_OVERVIEW",
    data:budgetPeriod()
  });
}

function checkBudgetAlerts(){
  sendAction({
    type:"BUDGET_CHECK_ALERTS",
    data:budgetPeriod()
  });
}



function renderBudget(data){
 const target=document.getElementById("budgetDashboard");
 if(!target)return;
 if(!data||!Array.isArray(data.budgets)){
  target.innerHTML='<p class="muted">No budget data. Select a month and tap View Budget Dashboard.</p>';return;
 }
 const budgets=data.budgets.filter(b=>b.budget_type==="CATEGORY");
 const planned=Number(data.total_budget_lak||0);
 const actual=Number(data.total_spent_lak||0);
 const remaining=planned-actual;
 const utilization=planned>0?actual/planned*100:0;
 const overCount=Number(data.over_budget_count||0);
 const warningCount=Number(data.warning_count||0);
 const monthNames=["January","February","March","April","May","June","July","August","September","October","November","December"];
 const periodLabel=monthNames[Math.max(0,Math.min(11,Number(data.month)-1))]+" "+data.year;
 const rank={OVER_BUDGET:0,WARNING:1,NORMAL:2};
 const top=budgets.slice().sort((a,b)=>{
  const ar=rank[a.budget_status]??3,br=rank[b.budget_status]??3;
  return ar-br || Number(b.usage_percent||0)-Number(a.usage_percent||0) || Number(b.spent_lak||0)-Number(a.spent_lak||0);
 }).slice(0,4);
 let html='<div class="card" style="background:#f5f7fb;padding:14px;margin:12px 0">'+
 '<b>'+esc(periodLabel)+' · Budget Summary</b>'+ 
 '<div class="balance"><div class="muted">TOTAL CATEGORY BUDGET</div><div class="amount">'+money(planned)+' LAK</div></div>'+ 
 '<div class="balance"><div class="muted">ACTUAL SPENDING — ALL EXPENSES</div><div class="amount" style="color:#ad3426">'+money(actual)+' LAK</div></div>'+ 
 '<div class="balance"><div class="muted">'+(remaining>=0?'REMAINING VS CATEGORY BUDGET':'SPENDING ABOVE CATEGORY BUDGET')+'</div><div class="amount" style="color:'+(remaining>=0?'#287d5b':'#ad3426')+'">'+money(Math.abs(remaining))+' LAK</div></div>'+ 
 '<div class="balance"><div class="muted">OVERALL UTILIZATION</div><div class="amount">'+money(utilization)+'%</div></div>'+ 
 '<div class="muted">'+overCount+' Over Budget · '+warningCount+' Warning</div></div>';
 if(!budgets.length){html+='<p class="muted">No active category budgets for this month. Add your first category budget below.</p>';}
 else{
  html+='<b>Top 4 Category Budgets</b>';
  top.forEach(b=>{
   const usage=Number(b.usage_percent)||0, pct=Math.max(0,Math.min(100,usage));
   const over=b.budget_status==="OVER_BUDGET", warning=b.budget_status==="WARNING";
   const color=over?'#ad3426':warning?'#d28b22':'#287d5b';
   const left=Number(b.remaining_lak||0);
   html+='<div class="balance"><b>'+esc(b.category_name||"Uncategorized")+'</b>'+ 
    '<div class="muted">Actual '+money(b.spent_lak)+' / Budget '+money(b.budget_lak)+' LAK</div>'+ 
    '<div style="height:10px;background:#e7ecf5;border-radius:10px;margin:10px 0;overflow:hidden"><div style="width:'+pct+'%;height:100%;background:'+color+';border-radius:10px"></div></div>'+ 
    '<div class="muted">Used: '+money(usage)+'% · '+(left>=0?'Remaining: '+money(left)+' LAK':'Over by: '+money(Math.abs(left))+' LAK')+'</div>'+ 
    (over?'<div style="color:#ad3426;font-weight:700">OVER BUDGET</div>':warning?'<div style="color:#d28b22;font-weight:700">WARNING · 80%+</div>':'')+'</div>';
  });
 }
 const needs=(data.needs_budget||[]);
 if(needs.length){html+='<b>Needs Budget</b>';needs.forEach(x=>{html+='<div class="balance"><b>'+esc(x.category_name)+'</b><div class="muted">Spending '+money(x.spent_lak)+' LAK · No category budget</div></div>';});}
 if(Number(data.uncategorized_spent_lak||0)>0){html+='<b>Needs Categorization</b><div class="balance"><div class="muted">Uncategorized expenses</div><b>'+money(data.uncategorized_spent_lak)+' LAK</b></div>';}
 target.innerHTML=html;
}

let lastPreview=null;

function updateCurrencies(){
 const f=account(document.getElementById("fromAccount").value);
 const t=account(document.getElementById("toAccount").value);
 if(!f||!t)return;
 document.getElementById("fromCurrency").value=f.currency;
 document.getElementById("toCurrency").value=t.currency;
 invalidatePreview();
}

function invalidatePreview(){
  lastPreview = null;

  const confirmBtn = document.getElementById("confirmBtn");

  if(confirmBtn){
    confirmBtn.disabled = true;
  }

  document.getElementById("conversionNote").innerText =
    "Tap Preview Exchange Rate to calculate.";
}

function transferData(){
 return {
  from_account:document.getElementById("fromAccount").value,
  to_account:document.getElementById("toAccount").value,
  from_amount:document.getElementById("fromAmount").value,
  date:document.getElementById("date").value,
  time:document.getElementById("time").value,
  note:document.getElementById("note").value
 };
}

function previewTransfer(){
 const data=transferData();
 if(!(Number(data.from_amount)>0)){
  alert("Please enter a valid amount");return;
 }
 if(data.from_account===data.to_account){
  alert("Please select two different accounts");return;
 }
 if(!data.date||!data.time){
  alert("Please select date and time");return;
 }
 sendAction({type:"RATE_PREVIEW",data});
}

function submitTransfer(){
 if(!lastPreview){
  alert("Please preview the exchange rate first.");
  return;
 }

 const data=transferData();

 if(JSON.stringify(data)!==JSON.stringify(lastPreview)){
  invalidatePreview();
  alert("Transfer details changed. Please preview the rate again.");
  return;
 }

 // Send directly to Scriptable.
 // Native confirmation will be handled by Scriptable Alert.
 sendAction({
  type:"TRANSFER",
  data:data
 });
}

function clearTransfer(){
 ["fromAmount","note"].forEach(id=>
  document.getElementById(id).value=""
 );
 invalidatePreview();
}

function cancelTransfer(id){
 sendAction({
  type:"CANCEL_TRANSFER",
  transfer_id:id
 });
}
function cancelManualTransaction(id){
 sendAction({type:"CANCEL_MANUAL_TRANSACTION",transaction_id:id});
}
function addAccount(){
  const data = {
    account_name: document.getElementById("newAccountName").value.trim(),
    bank_name: document.getElementById("newBankName").value.trim(),
    account_role: document.getElementById("newAccountRole").value,
    currency: document.getElementById("newCurrency").value,
    opening_balance: document.getElementById("newOpeningBalance").value
  };

  sendAction({
    type:"ADD_ACCOUNT",
    data:data
  });
}


let editingManualTransactionId = null;

function updateManualCategories(){
 const flow=document.getElementById("manualFlow").value;
 const list=flow==="INCOME"?manualIncomeCategories:manualExpenseCategories;
 const uncategorized = flow === "EXPENSE" ? '<option value="">Uncategorized</option>' : '';
 document.getElementById("manualCategory").innerHTML=uncategorized +
  list.map(c=>'<option value="'+esc(c.category_id)+'">'+esc(c.category_name)+'</option>').join("");
}
function openManualEntry(flow){
 const overlay=document.getElementById("manualEntryOverlay");
 if(!overlay)return;
 if(!editingManualTransactionId){
  document.getElementById("manualFlow").value=flow==="EXPENSE"?"EXPENSE":"INCOME";
  updateManualCategories();
  document.getElementById("manualAmount").value="";
  document.getElementById("manualDescription").value="";
  document.getElementById("manualDate").value=new Date().toISOString().slice(0,10);
  document.getElementById("manualTime").value=new Date().toTimeString().slice(0,5);
  document.getElementById("manualSaveButton").textContent="Save Income / Expense";
  document.getElementById("manualCancelEdit").style.display="none";
 }
 document.getElementById("manualEntryTitle").textContent=
  document.getElementById("manualFlow").value==="INCOME"?"Manual Income":"Manual Expense";
 overlay.style.display="flex";
}
function closeManualEntry(){
 const overlay=document.getElementById("manualEntryOverlay");
 if(overlay)overlay.style.display="none";
}
function editManualTransaction(id){
 const t=transactions.find(x=>x.transaction_id===id);
 if(!t||t.status!=="ACTIVE"||String(t.transaction_type||"").startsWith("TRANSFER_")){
  alert("Only active non-transfer transactions can be edited here.");return;
 }
 editingManualTransactionId=id;
 document.getElementById("manualFlow").value=
  t.transaction_type==="MANUAL_INCOME"?"INCOME":"EXPENSE";
 updateManualCategories();
 document.getElementById("manualAccount").value=t.account_id;
 document.getElementById("manualCategory").value=t.category_id;
 document.getElementById("manualAmount").value=t.amount;
 document.getElementById("manualDescription").value=t.description||"";
 document.getElementById("manualDate").value=(t.occurred_at||"").slice(0,10);
 document.getElementById("manualTime").value=(t.occurred_at||"").slice(11,16);
 document.getElementById("manualSaveButton").textContent="Update Transaction";
 document.getElementById("manualCancelEdit").style.display="block";
 openManualEntry();
}
function cancelManualEdit(){
 editingManualTransactionId=null;
 document.getElementById("manualAmount").value="";
 document.getElementById("manualDescription").value="";
 document.getElementById("manualSaveButton").textContent="Save Income / Expense";
 document.getElementById("manualCancelEdit").style.display="none";
 closeManualEntry();
}
function submitManualTransaction(){
 const data={
  transaction_id:editingManualTransactionId,
  flow_type:document.getElementById("manualFlow").value,
  account_id:document.getElementById("manualAccount").value,
  category_id:document.getElementById("manualCategory").value,
  amount:document.getElementById("manualAmount").value,
  description:document.getElementById("manualDescription").value.trim(),
  date:document.getElementById("manualDate").value,
  time:document.getElementById("manualTime").value
 };
 if(!(Number(data.amount)>0)){alert("Please enter a valid amount.");return;}
 if(!data.account_id){alert("Please select an account.");return;}
 if(data.flow_type==="INCOME"&&!data.category_id){alert("Please select an income category.");return;}
 if(!data.description){alert("Please enter a description.");return;}
 if(!data.date||!data.time){alert("Please select date and time.");return;}
 sendAction({type:editingManualTransactionId?"UPDATE_MANUAL_TRANSACTION":"ADD_MANUAL_TRANSACTION",data});
}

function sendAction(action){
 window.location.href=
  "gemin-transfer://submit?data="+encodeURIComponent(JSON.stringify(action));
}

// Render SQLite-backed dashboard sections before optional form initialization.
// A missing/failed form control must never prevent account balances from appearing.
try { bindAccountManagementControls(); }
catch(e){
 const target=document.getElementById("accountManageError");
 if(target) target.textContent="Account controls could not initialize: "+String(e && e.message ? e.message : e);
}
try { render(); }
catch (e) {
  const cards=document.getElementById("accountCards");
  const totalsBox=document.getElementById("totals");
  const message='<p class="muted">Dashboard render error: '+esc(e && e.message ? e.message : e)+'</p>';
  if(cards) cards.innerHTML=message;
  if(totalsBox) totalsBox.innerHTML=message;
}

[
  ["fromAccount","change",updateCurrencies],
  ["toAccount","change",updateCurrencies],
  ["fromAmount","input",invalidatePreview],
  ["date","change",invalidatePreview],
  ["time","change",invalidatePreview],
  ["note","input",invalidatePreview]
].forEach(([id,event,handler])=>{
  const el=document.getElementById(id);
  if(el) el.addEventListener(event,handler);
});

try { updateCurrencies(); } catch(e) { console.error("Currency form init:",e); }
try { updateManualCategories(); } catch(e) { console.error("Manual category init:",e); }
switchStatsTab(readDashboardPreference("default_stats_view","spending"));
if(incomingInsightsResult){
  document.getElementById("insightFrom").value=incomingInsightsResult.from_date;
  document.getElementById("insightTo").value=incomingInsightsResult.to_date;
  renderFinancialInsights(incomingInsightsResult);
}else{
  renderFinancialInsights(null);
  // Load current-month KPIs and charts automatically on first dashboard open.
  // This calls the existing read-only SQLite insights operation; no data is written.
  if (!incomingBudgetResult) {
    setTimeout(() => loadFinancialInsights(), 250);
  }
}
document.getElementById("newBudgetYear").value =
  dashboardInitialPeriod.year;

document.getElementById("newBudgetMonth").value =
  dashboardInitialPeriod.month;

updateBudgetFields();

// RESTORE BUDGET DASHBOARD AFTER REOPEN

if (
  incomingBudgetResult &&
  Array.isArray(incomingBudgetResult.budgets)
) {

  document.getElementById("budgetYear").value =
    incomingBudgetResult.year;

  document.getElementById("budgetMonth").value =
    incomingBudgetResult.month;

  renderBudget(incomingBudgetResult);
} else {
  // Budget overview is loaded on demand from the Budget quick action or tab.
  // This avoids competing WebView bridge requests during initial Dashboard load.
}

if(incomingPreview && incomingPreview.preview_input){
 const p=incomingPreview;
 const input=p.preview_input;

 document.getElementById("fromAccount").value=input.from_account;
 document.getElementById("toAccount").value=input.to_account;
 document.getElementById("fromAmount").value=input.from_amount;
 document.getElementById("date").value=input.date;
 document.getElementById("time").value=input.time;
 document.getElementById("note").value=input.note || "";

 updateCurrencies();

 const d=transferData();

 if(d.from_account===p.from_account_id &&
    d.to_account===p.to_account_id){
  lastPreview=d;
  document.getElementById("confirmBtn").disabled=false;
  document.getElementById("conversionNote").innerText=
   "Estimated receive: "+money(p.to_amount)+" "+p.to_currency+
   "\\nSource rate: "+p.from_rate+" ("+p.from_rate_source+")"+
   "\\nDestination rate: "+p.to_rate+" ("+p.to_rate_source+")";
 }
}

// Stage 7.7: move each existing feature group into a dedicated tab panel.
// Moving existing DOM nodes preserves handlers, form state, and database bindings.
function dashboardTopNode(selector){
 const el=document.querySelector(selector); if(!el)return null;
 let node=el; while(node.parentElement && node.parentElement!==document.body) node=node.parentElement;
 return node.parentElement===document.body?node:null;
}
function initializeDashboardTabs(){
 if(document.getElementById('ledgerTab'))return true;
 const body=document.body;
 const root=document.createElement('div'); root.id='dashboardTabsRoot';
 const definitions=[
  ['ledger','Ledger','Your transactions, monthly balance and add transaction'],
  ['accounts','Accounts','Manage bank accounts and wallets'],
  ['statistics','Statistics','Cash flow, spending and budget dashboards'],
  ['more','More','Transfers, notifications, settings and data management']
 ];
 const panels={};
 definitions.forEach(([id,title,subtitle])=>{
  const panel=document.createElement('main');panel.id=id+'Tab';panel.className='dashboard-tab-panel'+(id==='ledger'?' active':'');
  if(id!=='ledger'){
   const heading=document.createElement('div');heading.className='dashboard-tab-title';heading.textContent=title;
   const sub=document.createElement('div');sub.className='dashboard-tab-subtitle';sub.textContent=subtitle;
   panel.appendChild(heading);panel.appendChild(sub);
  }
  root.appendChild(panel);panels[id]=panel;
 });
 const nav=document.querySelector('.bottom-nav');
 body.insertBefore(root,nav||null);
 const assign=(selector,tab)=>{const node=dashboardTopNode(selector);if(node&&node!==root&&node!==nav&&node.parentElement===body){panels[tab].appendChild(node);return node;}return null;};
 // Ledger: overview, recent transactions, search and full transaction history.
 assign('#homeSection','ledger');
 assign('.ledger-selector','ledger');
 assign('.quick-actions','ledger');
 assign('.balance-hero','ledger');
 assign('#recentTransactions','ledger');
 assign('#txSearch','ledger');
 assign('#history','ledger');
 // Accounts: account cards, detail panel, and account creation form.
 assign('#accountCards','accounts');
 assign('#accountDetailPanel','accounts');
 assign('#newAccountName','accounts');
 // Statistics: all analytics plus the complete Budget Dashboard and editor.
 assign('#statisticsSection','statistics');
 assign('#budgetPreview','statistics');
 assign('#accountBalancesCard','statistics');
 assign('#reportsCard','statistics');
 assign('#budgetCard','statistics');
 // Everything else (manual entry, transfer, database tools, etc.) belongs in More.
 Array.from(body.children).forEach(node=>{
  if(node===root||node===nav||node.tagName==='SCRIPT'||node.id==='monthPickerOverlay'||node.id==='dashboardSettingsOverlay'||node.id==='manualEntryOverlay')return;
  if(node.parentElement===body)panels.more.appendChild(node);
 });
 if(nav){
  nav.innerHTML=''+
   '<button class="active" type="button" onclick="showDashboardTab(\\'ledger\\',this)"><span>▤</span>Ledger</button>'+
   '<button type="button" onclick="showDashboardTab(\\'accounts\\',this)"><span>▣</span>Accounts</button>'+
   '<button type="button" onclick="showDashboardTab(\\'statistics\\',this)"><span>◷</span>Statistics</button>'+
   '<button type="button" onclick="showDashboardTab(\\'more\\',this)"><span>▦</span>More</button>';
 }
 // Always start a fresh Dashboard session at the top of the Ledger.
 // Keep the saved tab preference for future use, but do not restore it on launch.
 showDashboardTab('ledger',null,true);
 return ['ledger','accounts','statistics','more'].every(id=>!!document.getElementById(id+'Tab'));
}
function forceDashboardTop(){
 try{
  // WebKit may restore its previous content offset after the DOM is re-parented
  // into dashboard tabs. Reset the window, document, and any scrollable panel.
  window.scrollTo(0,0);
  document.documentElement.scrollTop=0;
  document.documentElement.scrollLeft=0;
  if(document.body){document.body.scrollTop=0;document.body.scrollLeft=0;}
  const root=document.getElementById('dashboardTabsRoot');
  if(root)root.scrollTop=0;
  document.querySelectorAll('body *').forEach(node=>{
   if(node.scrollTop>0 && node.scrollHeight>node.clientHeight+2)node.scrollTop=0;
  });
 }catch(e){}
}
function scheduleDashboardTopReset(){
 forceDashboardTop();
 [50,150,300,600,1000,1600].forEach(delay=>setTimeout(forceDashboardTop,delay));
 requestAnimationFrame(()=>{forceDashboardTop();requestAnimationFrame(forceDashboardTop);});
}
function showDashboardTab(tab,button,initial){
 const allowed=['ledger','accounts','statistics','more'];if(!allowed.includes(tab))tab='ledger';
 allowed.forEach(id=>{const panel=document.getElementById(id+'Tab');if(panel)panel.classList.toggle('active',id===tab);});
 document.querySelectorAll('.bottom-nav button').forEach((b,i)=>b.classList.toggle('active',allowed[i]===tab));
 writeDashboardPreference('last_tab',tab);
 if(initial){
  scheduleDashboardTopReset();
 }else{
  window.scrollTo({top:0,behavior:'smooth'});
 }
}
try{if('scrollRestoration' in history)history.scrollRestoration='manual';}catch(e){}
window.addEventListener('pageshow',scheduleDashboardTopReset);
window.addEventListener('load',scheduleDashboardTopReset,{once:true});
document.addEventListener('DOMContentLoaded',()=>{ if(!document.getElementById('ledgerTab')) initializeDashboardTabs();scheduleDashboardTopReset(); },{once:true});

// BUILD 11.0.0 DEV V26 STAGE 7.7.8 — SAME-SCOPE CLICK DELEGATION.
// Delegate clicks in the same script scope as dashboard functions because
// Scriptable's iOS WebView did not consistently resolve inline onclick names.
document.addEventListener('click', function geminDelegatedClick(event) {
  let el = event.target;
  while (el && el !== document && !(el.getAttribute && el.hasAttribute('onclick'))) {
    el = el.parentElement;
  }
  if (!el || el === document) return;
  const code = el.getAttribute('onclick');
  if (!code) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  try {
    const invokeInElementContext = function () { return eval(code); };
    invokeInElementContext.call(el);
  } catch (error) {
    const detail = error && (error.stack || error.message) ? (error.stack || error.message) : String(error);
    console.error('GEMIN delegated click failed | source=' + code + ' | error=' + detail);
    const status = document.getElementById('reportStatus');
    if (status) status.textContent = 'Click error: ' + String(error);
  }
}, true);
if(incomingTransactionAudit && incomingTransactionAudit.transaction_id){
 setTimeout(()=>viewTransactionDetails(incomingTransactionAudit.transaction_id,incomingTransactionAudit.audit_history||[]),0);
}
</script>
<nav class="bottom-nav" aria-label="Main navigation">
<button class="active" type="button" onclick="showDashboardTab('ledger',this)"><span>▤</span>Ledger</button>
<button type="button" onclick="showDashboardTab('accounts',this)"><span>▣</span>Accounts</button>
<button type="button" onclick="showDashboardTab('statistics',this)"><span>◷</span>Statistics</button>
<button type="button" onclick="showDashboardTab('more',this)"><span>▦</span>More</button>
</nav>
<script>
// Stage 7.7.2: initialize only after the navigation markup exists.
// Keep DOMContentLoaded as a fallback; initialization is idempotent.
try { initializeDashboardTabs(); } catch (tabInitError) {
  console.error("GEMIN tab initialization failed", tabInitError);
  const status = document.getElementById("reportStatus");
  if (status) status.textContent = "Dashboard navigation error: " + String(tabInitError);
}
try { applyBalanceVisibility(); } catch(balanceVisibilityError) {
 console.error("Balance visibility initialization failed",String(balanceVisibilityError));
}
// BUILD 11.8.2: final reset after all tab DOM moves and layout calculations.
scheduleDashboardTopReset();

// BUILD 11.0.0 DEV V26 STAGE 7.7.8 — RESTORE NATIVE INLINE CLICK HANDLERS.
// Do not wrap inline onclick source with new Function(). That wrapper executes
// in a separate global function scope and cannot reliably resolve functions
// declared in this WebView document (e.g. showDashboardTab). Keep native HTML
// inline handlers intact so WebKit resolves them in the document's own scope.

</script>
</body></html>`;

  
  web.shouldAllowRequest = request => {
    const url = request.url || "";
    const prefix = "gemin-transfer://submit?data=";

    if (url.startsWith(prefix)) {
      try {
        pending = JSON.parse(
          decodeURIComponent(url.slice(prefix.length))
        );
      } catch (e) {
        bridgeError = String(e);
      }

      return false;
    }

    return true;
  };

  
// Give the Dashboard a stable, non-opaque WebKit origin.
// loadHTML without a base URL can create an opaque/about:blank context
// where localStorage is unavailable or not persisted consistently.
const DASHBOARD_STORAGE_ORIGIN = "https://gemin-finance.local/";
await web.loadHTML(html, DASHBOARD_STORAGE_ORIGIN);
await web.present(true);

if (bridgeError) {
  await alertBox("TRANSFER BRIDGE ERROR", bridgeError);
  return;
}

// BUILD 09.5 — NULL PENDING GUARD
if (!pending || typeof pending.type !== "string") {
  return;
}

// BUILD 09.9 — READ-ONLY FINANCIAL INSIGHTS
if (pending.type === "GET_FINANCIAL_INSIGHTS") {
  try {
    const result = await runSQL(
      engineSource, fm.read(dbPath).toBase64String(),
      {...pending, created_at:new Date().toISOString()}
    );
    if (!result.ok) throw new Error(result.error || "Unable to calculate financial insights");
    await openDashboard(engineSource, null, null, result);
  } catch (e) {
    await alertBox("FINANCIAL INSIGHTS ERROR", String(e));
    await openDashboard(engineSource);
  }
  return;
}

// BUILD 10.0.6 — STANDARD XLSX FINANCIAL REPORT EXPORT — SCOPE FIX
if (pending.type === "GET_FINANCIAL_REPORT") {
  try {
    const result = await runSQL(
      engineSource, fm.read(dbPath).toBase64String(),
      {...pending, created_at:new Date().toISOString()}
    );
    if (!result.ok) throw new Error(result.error || "Unable to prepare financial report");

    // The SQL bridge returns the report fields directly on `result`.
    // Keep a local alias and define the shared header row in this handler scope.
    const r = result;
    const transactionHeaders = [
      "Transaction ID", "Reference ID", "Date & Time", "Type", "Report Class",
      "Description", "Account", "Category", "Original Amount", "Currency", "Amount LAK"
    ];

    function csvCell(value) {
      const v = String(value ?? "");
      return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    }
    function xmlEscape(value) {
      return String(value ?? "").replace(/&/g,"&amp;")
        .replace(/</g,"&lt;").replace(/>/g,"&gt;")
        .replace(/"/g,"&quot;").replace(/'/g,"&apos;");
    }
    function utf8Bytes(str) {
      const bin = unescape(encodeURIComponent(String(str)));
      const out = new Uint8Array(bin.length);
      for (let i=0;i<bin.length;i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    function base64FromBytes(bytes) {
      const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
      let out = "";
      for (let i=0;i<bytes.length;i+=3) {
        const a=bytes[i], hasB=i+1<bytes.length, hasC=i+2<bytes.length;
        const b=hasB?bytes[i+1]:0, c=hasC?bytes[i+2]:0;
        out += chars[a>>2] + chars[((a&3)<<4)|(b>>4)] +
          (hasB?chars[((b&15)<<2)|(c>>6)]:"=") + (hasC?chars[c&63]:"=");
      }
      return out;
    }
    function crc32(bytes) {
      let crc = 0xFFFFFFFF;
      for (let i=0;i<bytes.length;i++) {
        crc ^= bytes[i];
        for (let j=0;j<8;j++) crc = (crc>>>1) ^ ((crc&1)?0xEDB88320:0);
      }
      return (crc ^ 0xFFFFFFFF) >>> 0;
    }
    function u16(n) { return [n&255,(n>>>8)&255]; }
    function u32(n) { return [n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255]; }
    function concatBytes(parts) {
      let len=0; for (const p of parts) len += p.length;
      const out=new Uint8Array(len); let at=0;
      for (const p of parts) { out.set(p,at); at+=p.length; }
      return out;
    }
    // Minimal standards-compliant ZIP writer (STORE method) for an OOXML .xlsx package.
    function makeZip(entries) {
      const locals=[], centrals=[]; let offset=0;
      for (const entry of entries) {
        const name=utf8Bytes(entry.name), data=utf8Bytes(entry.data), crc=crc32(data);
        const flags=0x0800, method=0, time=0, date=0x5B7B;
        const local=concatBytes([
          new Uint8Array([0x50,0x4b,0x03,0x04]), new Uint8Array(u16(20)),
          new Uint8Array(u16(flags)), new Uint8Array(u16(method)),
          new Uint8Array(u16(time)), new Uint8Array(u16(date)),
          new Uint8Array(u32(crc)), new Uint8Array(u32(data.length)),
          new Uint8Array(u32(data.length)), new Uint8Array(u16(name.length)),
          new Uint8Array(u16(0)), name, data
        ]);
        locals.push(local);
        const central=concatBytes([
          new Uint8Array([0x50,0x4b,0x01,0x02]), new Uint8Array(u16(20)),
          new Uint8Array(u16(20)), new Uint8Array(u16(flags)),
          new Uint8Array(u16(method)), new Uint8Array(u16(time)),
          new Uint8Array(u16(date)), new Uint8Array(u32(crc)),
          new Uint8Array(u32(data.length)), new Uint8Array(u32(data.length)),
          new Uint8Array(u16(name.length)), new Uint8Array(u16(0)),
          new Uint8Array(u16(0)), new Uint8Array(u16(0)), new Uint8Array(u16(0)),
          new Uint8Array(u32(0)), new Uint8Array(u32(offset)), name
        ]);
        centrals.push(central); offset += local.length;
      }
      let centralSize=0; for (const c of centrals) centralSize+=c.length;
      const end=concatBytes([
        new Uint8Array([0x50,0x4b,0x05,0x06]), new Uint8Array(u16(0)),
        new Uint8Array(u16(0)), new Uint8Array(u16(entries.length)),
        new Uint8Array(u16(entries.length)), new Uint8Array(u32(centralSize)),
        new Uint8Array(u32(offset)), new Uint8Array(u16(0))
      ]);
      return concatBytes([...locals,...centrals,end]);
    }
    function colName(n) {
      let s=""; while(n>0){const r=(n-1)%26;s=String.fromCharCode(65+r)+s;n=Math.floor((n-1)/26);} return s;
    }
    function makeWorksheet(rows) {
      const xmlRows=[];
      for(let ri=0;ri<rows.length;ri++){
        const cells=[];
        for(let ci=0;ci<rows[ri].length;ci++){
          const v=rows[ri][ci], ref=colName(ci+1)+(ri+1);
          if(typeof v==="number" && Number.isFinite(v)) cells.push('<c r="'+ref+'"><v>'+String(v)+'</v></c>');
          else if(v!==null && v!==undefined && String(v)!=="" && Number.isFinite(Number(v)) && typeof v!=="boolean" && /^-?\d+(\.\d+)?$/.test(String(v)))
            cells.push('<c r="'+ref+'"><v>'+String(Number(v))+'</v></c>');
          else cells.push('<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xmlEscape(v)+'</t></is></c>');
        }
        xmlRows.push('<row r="'+(ri+1)+'">'+cells.join("")+'</row>');
      }
      return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData>'+xmlRows.join("")+'</sheetData></worksheet>';
    }
    function makeXlsx(sheetDefs) {
      const contentTypes=['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
        '<Default Extension="xml" ContentType="application/xml"/>',
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'];
      const rels=['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>','</Relationships>'];
      const wb=['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'];
      const wbRels=['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'];
      const entries=[{name:"_rels/.rels",data:rels.join("")}];
      for(let i=0;i<sheetDefs.length;i++){
        const id=i+1, safeName=xmlEscape(sheetDefs[i].name);
        contentTypes.push('<Override PartName="/xl/worksheets/sheet'+id+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>');
        wb.push('<sheet name="'+safeName+'" sheetId="'+id+'" r:id="rId'+id+'"/>');
        wbRels.push('<Relationship Id="rId'+id+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+id+'.xml"/>');
        entries.push({name:'xl/worksheets/sheet'+id+'.xml',data:makeWorksheet(sheetDefs[i].rows)});
      }
      contentTypes.push('</Types>'); wb.push('</sheets></workbook>'); wbRels.push('</Relationships>');
      entries.push({name:"[Content_Types].xml",data:contentTypes.join("")});
      entries.push({name:"xl/workbook.xml",data:wb.join("")});
      entries.push({name:"xl/_rels/workbook.xml.rels",data:wbRels.join("")});
      return makeZip(entries);
    }

    // Standard comma-delimited UTF-8 CSV. The sep directive helps Excel recognize
    // the delimiter in locales whose list separator is not a comma.
    const csvRows = [
      ["sep=,"],
      transactionHeaders
    ];
    for (const t of (r.transactions || [])) {
      csvRows.push([
        t.transaction_id,t.reference_id,t.occurred_at,t.transaction_type,
        t.report_class,t.description,t.account_name,t.category_name,
        t.amount,t.currency,t.amount_lak
      ]);
    }
    const csv = "\uFEFF" + csvRows.map(row => row.map(csvCell).join(",")).join("\r\n");

    const summaryRows = [
      ["Metric","Value","Currency"],
      ["Income",Number(r.income_lak||0),"LAK"],
      ["Expense",Number(r.expense_lak||0),"LAK"],
      ["Net Result",Number(r.net_lak||0),"LAK"],
      ["Income Count",Number(r.income_count||0),"Transactions"],
      ["Expense Count",Number(r.expense_count||0),"Transactions"],
      ["From Date",r.from_date,""],
      ["To Date",r.to_date,""]
    ];
    const monthlyRows = [["Month","Type","Total LAK","Count"]];
    for (const x of (r.monthly || [])) monthlyRows.push([x.period,x.report_class,Number(x.total_lak||0),Number(x.transaction_count||0)]);
    const categoryRows = [["Category","Total LAK","Count"]];
    for (const x of (r.expense_categories || [])) categoryRows.push([x.category_name,Number(x.total_lak||0),Number(x.transaction_count||0)]);
    const accountRows = [["Account","Currency","Type","Total LAK","Count"]];
    for (const x of (r.account_breakdown || [])) accountRows.push([x.account_name,x.currency,x.report_class,Number(x.total_lak||0),Number(x.transaction_count||0)]);
    const transactionData = [transactionHeaders];
    for (const t of (r.transactions || [])) transactionData.push([
      t.transaction_id,t.reference_id,t.occurred_at,t.transaction_type,t.report_class,
      t.description,t.account_name,t.category_name,Number(t.amount||0),t.currency,Number(t.amount_lak||0)
    ]);
    const xlsxBytes = makeXlsx([
      {name:"Summary",rows:summaryRows},
      {name:"Monthly",rows:monthlyRows},
      {name:"By Category",rows:categoryRows},
      {name:"By Account",rows:accountRows},
      {name:"Transactions",rows:transactionData}
    ]);

    const reportDir = fm.joinPath(root,"reports");
    if (!fm.fileExists(reportDir)) fm.createDirectory(reportDir,true);
    if (!fm.fileExists(reportDir)) throw new Error("Cannot create DEV reports folder");
    const stamp = new Date().toISOString().replace(/[:.]/g,"-");
    const base = "GEMIN_FINANCE_REPORT_"+r.from_date+"_to_"+r.to_date+"_"+stamp;
    const csvPath = fm.joinPath(reportDir,base+".csv");
    const xlsxPath = fm.joinPath(reportDir,base+".xlsx");
    fm.writeString(csvPath,csv);
    fm.write(xlsxPath, Data.fromBase64String(base64FromBytes(xlsxBytes)));

    // Verify by reading the actual saved content. This is more reliable
    // across Scriptable/FileManager versions than relying on fileSize().
    if (!fm.fileExists(csvPath)) throw new Error("CSV file was not created");
    if (!fm.fileExists(xlsxPath)) throw new Error("XLSX file was not created");
    const savedCSV = fm.readString(csvPath);
    const savedXlsx = fm.read(xlsxPath).toBase64String();
    if (typeof savedCSV !== "string" || savedCSV.length === 0)
      throw new Error("CSV file is empty after saving");
    if (typeof savedXlsx !== "string" || savedXlsx.length < 100)
      throw new Error("XLSX file is empty or unexpectedly small after saving");
    if (!savedCSV.includes("sep=,") || !savedCSV.includes("Transaction ID") || !savedCSV.includes(","))
      throw new Error("Saved CSV delimiter/content verification failed");
    if (xlsxBytes[0] !== 0x50 || xlsxBytes[1] !== 0x4B || xlsxBytes[2] !== 0x03 || xlsxBytes[3] !== 0x04)
      throw new Error("Saved XLSX ZIP package signature verification failed");
    const a = new Alert();
    a.title = "FINANCIAL REPORT READY";
    a.message = "Both report files were created. The next two screens will let you choose where to save the CSV and standard XLSX workbook in the Files app.";
    a.addAction("Save to Files");
    a.addCancelAction("Later");
    const choice = await a.present();
    if (choice === 0) {
      // Export actual file paths so iOS Document Picker preserves each
      // filename and extension. Do not pass raw Data objects to ShareSheet.
      const csvDestination = await DocumentPicker.export(csvPath);
      const xlsxDestination = await DocumentPicker.export(xlsxPath);
      const done = new Alert();
      done.title = "EXPORT COMPLETE";
      done.message = "CSV and standard XLSX workbook export flows completed. Check the destination folders selected in Files.";
      done.addAction("OK");
      await done.present();
    }
  } catch (e) {
    await alertBox("FINANCIAL REPORT ERROR",String(e));
  }
  await openDashboard(engineSource);
  return;
}

// BUILD 11.5 — INLINE READ-ONLY TRANSACTION AUDIT HISTORY
if (pending.type === "GET_TRANSACTION_AUDIT_INLINE") {
  try {
    const result = await runSQL(
      engineSource, fm.read(dbPath).toBase64String(),
      {...pending, type:"GET_TRANSACTION_AUDIT", created_at:new Date().toISOString()}
    );
    if (!result.ok) throw new Error(result.error || "Unable to load audit history");
    await openDashboard(engineSource, null, null, null, {
      transaction_id: result.transaction.transaction_id,
      audit_history: result.audit_history || []
    });
  } catch (e) {
    await alertBox("AUDIT HISTORY ERROR", String(e));
    await openDashboard(engineSource);
  }
  return;
}

// BUILD 09.8 — READ-ONLY TRANSACTION DETAIL & AUDIT HISTORY
if (pending.type === "GET_TRANSACTION_AUDIT") {
  try {
    const result = await runSQL(
      engineSource, fm.read(dbPath).toBase64String(),
      {...pending, created_at:new Date().toISOString()}
    );
    if (!result.ok) throw new Error(result.error || "Unable to load audit history");
    const t = result.transaction;
    let fxMeta = {};
    try { fxMeta = JSON.parse(t.raw_notification || "{}"); } catch (e) {}
    const rateSource = fxMeta.rate_source || fxMeta.from_rate_source ||
      fxMeta.to_rate_source || "-";
    const a = new Alert();
    a.title = "TRANSACTION DETAILS";
    a.message =
      "Description: " + (t.description || t.transaction_type || "-") +
      "\nTransaction ID: " + t.transaction_id +
      "\nReference ID: " + (t.reference_id || "-") +
      "\nType: " + t.transaction_type +
      "\nStatus: " + t.status +
      "\nDate: " + (t.occurred_at || "-") +
      "\nAccount: " + (t.account_name || "-") +
      "\nCategory: " + (t.category_name || "-") +
      "\nAmount: " + Number(t.amount || 0).toLocaleString() + " " + (t.currency || "") +
      "\nBalance impact: " + Number(t.balance_impact || 0).toLocaleString() +
      "\nP&L impact (LAK): " + Number(t.profit_loss_impact || 0).toLocaleString() +
      "\nFX rate to LAK: " + (t.exchange_rate_to_lak ?? "-") +
      "\nFX rate source: " + rateSource +
      "\nCreated: " + (t.created_at || "-") +
      "\nUpdated: " + (t.updated_at || "-");
    a.addAction("View Audit Timeline (" + result.audit_history.length + ")");
    a.addCancelAction("Close");
    const choice = await a.present();
    if (choice === 0) {
      const history = new Alert();
      history.title = "AUDIT TIMELINE";
      history.message = result.audit_history.length
        ? result.audit_history.map((entry, index) =>
            (index + 1) + ". " + entry.action +
            "\nDate: " + entry.changed_at +
            "\nBefore: " + (entry.old_data || "Not recorded") +
            "\nAfter: " + (entry.new_data || "Not recorded")
          ).join("\n\n")
        : "No audit records found for this transaction.";
      history.addAction("Close");
      await history.present();
    }
  } catch (e) {
    await alertBox("TRANSACTION DETAIL ERROR", String(e));
  }
  await openDashboard(engineSource);
  return;
}

// ======================================================
// ADD BUDGET NATIVE BRIDGE — BUILD 09.5
// ======================================================

if (pending.type === "ADD_BUDGET") {

  try {

    const d = pending.data || {};

    const confirm = new Alert();

    confirm.title = "CONFIRM NEW BUDGET";

    confirm.message =
      "Type: " + d.budget_type +
      "\nYear: " + d.year +
      "\nMonth: " + d.month +
      "\nAmount: " +
      Number(d.amount_lak).toLocaleString() +
      " LAK" +
      (d.budget_type === "CATEGORY"
        ? "\nCategory ID: " + d.category_id
        : "") +
      "\n\nCreate this budget?";

    confirm.addAction("Create Budget");
    confirm.addCancelAction("Cancel");

    const choice = await confirm.present();

    if (choice !== 0) {
      await openDashboard(engineSource);
      return;
    }

    // SAVE WITH VERIFIED BACKUP
    const saved = await executeAction(
      pending,
      engineSource
    );

    // READ UPDATED BUDGET OVERVIEW
    const overview = await runSQL(
      engineSource,
      fm.read(dbPath).toBase64String(),
      {
        type: "BUDGET_OVERVIEW",
        data: {
          year: d.year,
          month: d.month
        },
        created_at: new Date().toISOString()
      }
    );

    if (!overview.ok) {
      throw new Error(overview.error);
    }

    // Pass the complete V26 overview payload to WebView. Do not drop
    // total budget, remaining, utilization, warning/over counts,
    // Needs Budget, or Needs Categorization fields at the native bridge.
    const overviewView = {
      year: overview.year,
      month: overview.month,
      total_budget_lak: overview.total_budget_lak,
      total_spent_lak: overview.total_spent_lak,
      total_remaining_lak: overview.total_remaining_lak,
      budget_utilization_percent: overview.budget_utilization_percent,
      uncategorized_spent_lak: overview.uncategorized_spent_lak,
      needs_categorization: overview.needs_categorization,
      needs_budget: overview.needs_budget,
      warning_count: overview.warning_count,
      over_budget_count: overview.over_budget_count,
      budgets: overview.budgets,
      budget_count: overview.budget_count
    };

    await alertBox(
      "BUDGET CREATED",
      "Budget saved successfully." +
      "\nAmount: " +
      Number(d.amount_lak).toLocaleString() +
      " LAK" +
      "\n\nBackup: " + saved.backup
    );

    await openDashboard(
      engineSource,
      null,
      overviewView
    );

  } catch (e) {

    await alertBox(
      "ADD BUDGET ERROR",
      String(e)
    );

    await openDashboard(engineSource);
  }

  return;
}

// END ADD BUDGET NATIVE BRIDGE

// ======================================================
// BUDGET NATIVE BRIDGE — BUILD 09.5 FIX
// SAFE OVERVIEW + ALERT CHECK + NULL GUARD
// ======================================================

if (!pending || typeof pending.type !== "string") {
  await alertBox(
    "BRIDGE ERROR",
    "No valid action received. Please reopen Dashboard."
  );
  return;
}

// ------------------------------------------------------
// BUDGET OVERVIEW — READ ONLY
// ------------------------------------------------------


if (pending.type === "BUDGET_OVERVIEW") {
  try {
    const result = await runSQL(
      engineSource,
      fm.read(dbPath).toBase64String(),
      {
        type: "BUDGET_OVERVIEW",
        data: pending.data || {},
        created_at: new Date().toISOString()
      }
    );

    if (!result.ok) {
      throw new Error(result.error);
    }

    // Read-only result is rendered directly; no diagnostic interruption.

    // Keep every calculated field when returning the read-only overview.
    const budgetView = {
      year: result.year,
      month: result.month,
      total_budget_lak: result.total_budget_lak,
      total_spent_lak: result.total_spent_lak,
      total_remaining_lak: result.total_remaining_lak,
      budget_utilization_percent: result.budget_utilization_percent,
      uncategorized_spent_lak: result.uncategorized_spent_lak,
      needs_categorization: result.needs_categorization,
      needs_budget: result.needs_budget,
      warning_count: result.warning_count,
      over_budget_count: result.over_budget_count,
      budgets: result.budgets,
      budget_count: result.budget_count
    };

    await openDashboard(
      engineSource,
      null,
      budgetView
    );

  } catch (e) {
    await alertBox(
      "BUDGET OVERVIEW ERROR",
      String(e)
    );
  }

  return;
}

// BUDGET ALERT CHECK — READ-ONLY LEGACY COMPATIBILITY
// V26 Event Engine is not installed in this Stage 2 build yet.
// Do not call executeAction/safeSave for this no-op legacy action.
if (pending.type === "BUDGET_CHECK_ALERTS") {
  try {
    const overview = await runSQL(
      engineSource,
      fm.read(dbPath).toBase64String(),
      {
        type: "BUDGET_OVERVIEW",
        data: pending.data || {},
        created_at: new Date().toISOString()
      }
    );
    if (!overview.ok) throw new Error(overview.error);
    await alertBox(
      "BUDGET ALERTS",
      "Legacy alert generation is disabled. V26 Event Engine handles new alerts during transaction processing.\n\nNo additional alert was generated by this manual check."
    );
    // Never pass runSQL's base64 database payload into WebView HTML.
    // Only forward the small, display-safe Budget overview fields.
    const budgetView = {
      year: overview.year,
      month: overview.month,
      currency: overview.currency,
      total_budget_lak: overview.total_budget_lak,
      total_spent_lak: overview.total_spent_lak,
      total_remaining_lak: overview.total_remaining_lak,
      budget_utilization_percent: overview.budget_utilization_percent,
      uncategorized_spent_lak: overview.uncategorized_spent_lak,
      needs_categorization: overview.needs_categorization,
      needs_budget: overview.needs_budget,
      warning_count: overview.warning_count,
      over_budget_count: overview.over_budget_count,
      budgets: overview.budgets,
      budget_count: overview.budget_count
    };
    await openDashboard(engineSource, null, budgetView);
  } catch (e) {
    await alertBox("BUDGET ERROR", String(e));
    await openDashboard(engineSource);
  }
  return;
}


// ======================================================
// END BUDGET NATIVE BRIDGE — BUILD 09.5
// ======================================================

  // V26 Notification Center — native Scriptable presentation backed by SQLite.
  if (pending.type === "OPEN_NOTIFICATION_CENTER") {
    try {
      const result=await runSQL(engineSource,fm.read(dbPath).toBase64String(),{type:"GET_NOTIFICATION_HISTORY",data:{limit:30,offset:0,filter:"ALL"},created_at:new Date().toISOString()});
      if(!result.ok) throw new Error(result.error);
      const items=Array.isArray(result.items)?result.items:[];
      const menu=new Alert(); menu.title="NOTIFICATION CENTER";
      menu.message="Unread: "+(result.unread||0)+" · Total: "+(result.total||0);
      items.forEach((n,i)=>menu.addAction((n.read_status==="UNREAD"?"● ":"○ ")+(n.title||n.event_type||"Notification").slice(0,55)));
      menu.addAction("Mark All Read"); menu.addAction("Clear History"); menu.addAction("Notification Settings"); menu.addCancelAction("Close");
      const choice=await menu.present();
      if(choice>=0 && choice<items.length){
        const n=items[choice];
        if(n.read_status!=="READ") await executeAction({type:"MARK_NOTIFICATION_READ",data:{notification_id:n.notification_id}},engineSource);
        const detail=new Alert(); detail.title=n.title||"Notification"; detail.message=(n.message||"")+"\n\n"+(n.category_name_snapshot||"")+"\n"+(n.description_snapshot||"")+"\nAmount: "+(n.amount_lak==null?"-":Number(n.amount_lak).toLocaleString()+" LAK")+"\n"+(n.created_at||""); detail.addAction("Back to Notifications"); detail.addCancelAction("Close"); await detail.present();
      } else if(choice===items.length){
        await executeAction({type:"MARK_ALL_NOTIFICATIONS_READ"},engineSource);
      } else if(choice===items.length+1){
        const c=new Alert(); c.title="CLEAR NOTIFICATION HISTORY?"; c.message="This clears in-app notification history and groups. Financial transactions, budgets, audit logs and Event Registry are preserved."; c.addDestructiveAction("Clear History"); c.addCancelAction("Cancel");
        if(await c.present()===0) await executeAction({type:"CLEAR_NOTIFICATION_HISTORY"},engineSource);
      } else if(choice===items.length+2){
        await showNotificationSettings(engineSource);
      }
      await openDashboard(engineSource);
    } catch(e){await alertBox("NOTIFICATION CENTER ERROR",String(e));await openDashboard(engineSource);}
    return;
  }

  async function showNotificationSettings(engineSource){
    const r=await runSQL(engineSource,fm.read(dbPath).toBase64String(),{type:"GET_NOTIFICATION_SETTINGS",created_at:new Date().toISOString()});
    if(!r.ok) throw new Error(r.error);
    const settings={}; (r.settings||[]).forEach(x=>settings[x.setting_key]=x.setting_value);
    const a=new Alert(); a.title="NOTIFICATION SETTINGS"; a.message="Privacy: "+(settings.privacy_mode||"PRIVACY")+"\nPush controls are stored in DEV SQLite.";
    a.addAction("Toggle Budget Warning"); a.addAction("Toggle Over Budget"); a.addAction("Toggle Needs Budget"); a.addAction("Toggle Uncategorized"); a.addAction("Toggle Privacy / Detailed Mode"); a.addCancelAction("Back");
    const c=await a.present();
    const map=["push_budget_warning","push_budget_over","push_no_budget","push_uncategorized","privacy_mode"];
    if(c>=0&&c<map.length){const key=map[c];const old=settings[key]|| (key==="privacy_mode"?"PRIVACY":"true");const value=key==="privacy_mode"?(old==="PRIVACY"?"DETAILED":"PRIVACY"):(String(old).toLowerCase()==="true"?"false":"true");await executeAction({type:"UPDATE_NOTIFICATION_SETTINGS",data:{setting_key:key,setting_value:value}},engineSource);}
  }

  if (pending.type === "REFRESH") {
    await openDashboard(engineSource);
    return;
  }
  

  if (pending.type === "HARD_DELETE_TRANSACTION") {
    try {
      const txID = String(pending.transaction_id || "");
      const target = (status.transactions || []).find(x => String(x.transaction_id) === txID);
      if (!target) throw new Error("Transaction is no longer available.");
      const isTransfer = String(target.transaction_type||"").startsWith("TRANSFER_") ||
        String(target.source_app||"")==="MANUAL_TRANSFER";
      const confirm = new Alert();
      confirm.title = "PERMANENTLY DELETE?";
      confirm.message = (isTransfer
        ? "This permanently deletes BOTH sides of the linked transfer."
        : "This permanently deletes this transaction, its linked audit history and related notification event history.") +
        "\\n\\n" + (target.description || target.transaction_type || "Transaction") +
        "\\nAmount: " + Number(target.amount||0).toLocaleString() + " " + (target.currency||"") +
        "\\n\\nThis cannot be undone.";
      confirm.addDestructiveAction("Delete Permanently");
      confirm.addCancelAction("Cancel");
      if (await confirm.present() !== 0) { await openDashboard(engineSource); return; }
      const saved = await executeAction(pending, engineSource);
      await alertBox("TRANSACTION DELETED",
        "Deleted permanently: " + (saved.result.deleted_count||1) +
        "\\nTransfer pair: " + (saved.result.transfer_pair ? "Both sides deleted" : "Not applicable") +
        "\\n\\nBackup: " + saved.backup);
      await openDashboard(engineSource);
    } catch(e) {
      await alertBox("DELETE TRANSACTION ERROR", String(e));
      await openDashboard(engineSource);
    }
    return;
  }

  if (pending.type === "ADD_MANUAL_TRANSACTION") {
    try {
      const d = pending.data || {};
      const confirm = new Alert();
      confirm.title = "CONFIRM " + String(d.flow_type || "TRANSACTION");
      confirm.message =
        "Type: " + (d.flow_type || "-") +
        "\\nAmount: " + (d.amount || "-") +
        "\\nDescription: " + (d.description || "-") +
        "\\nDate: " + (d.date || "-") + " " + (d.time || "") +
        "\\n\\nSave this transaction to DEVELOPMENT database?";
      confirm.addAction("Confirm & Save");
      confirm.addCancelAction("Cancel");
      const choice = await confirm.present();
      if (choice !== 0) {
        await openDashboard(engineSource);
        return;
      }
      const saved = await executeAction(pending, engineSource);
      const r = saved.result;
      await alertBox(
        r.flow_type + " SAVED",
        r.category_name + "\\n" +
        r.amount.toLocaleString() + " " + r.currency +
        "\\nEquivalent: " + r.amount_lak.toLocaleString() + " LAK" +
        "\\nRate: " + r.exchange_rate + " (" + r.rate_source + ")" +
        "\\n\\nBackup: " + saved.backup
      );
      await openDashboard(engineSource);
    } catch (e) {
      await alertBox("MANUAL TRANSACTION ERROR", String(e));
      await openDashboard(engineSource);
    }
    return;
  }


  if (pending.type === "UPDATE_MANUAL_TRANSACTION") {
    try {
      const d = pending.data || {};
      const confirm = new Alert();
      confirm.title = "CONFIRM TRANSACTION EDIT";
      confirm.message =
        "This directly updates the selected active DEV transaction." +
        "\\n\\nTransaction: " + (d.transaction_id || "-") +
        "\\nType: " + (d.flow_type || "-") +
        "\\nAmount: " + (d.amount || "-") +
        "\\nDescription: " + (d.description || "-") +
        "\\nDate: " + (d.date || "-") + " " + (d.time || "") +
        "\\n\\nTransaction ID is preserved. Audit Log stores before/after values.";
      confirm.addAction("Confirm Update");
      confirm.addCancelAction("Cancel");
      const choice = await confirm.present();
      if (choice !== 0) { await openDashboard(engineSource); return; }
      const saved = await executeAction(pending, engineSource);
      const r = saved.result;
      await alertBox(
        "TRANSACTION UPDATED",
        r.category_name + "\\n" + r.amount.toLocaleString() + " " + r.currency +
        "\\nEquivalent: " + r.amount_lak.toLocaleString() + " LAK" +
        "\\nRate: " + r.exchange_rate_to_lak + " (" + r.rate_source + ")" +
        "\\n\\nTransaction ID preserved.\\nBackup: " + saved.backup
      );
      await openDashboard(engineSource);
    } catch(e) {
      await alertBox("EDIT TRANSACTION ERROR", String(e));
      await openDashboard(engineSource);
    }
    return;
  }

  if (pending.type === "ADD_ACCOUNT") {
    try {
      const d = pending.data || {};

      const confirm = new Alert();
      confirm.title = "CREATE NEW ACCOUNT";
      confirm.message =
        "Account: " + (d.account_name || "(empty)") +
        "\nBank: " + (d.bank_name || "-") +
        "\nRole: " + (d.account_role || "-") +
        "\nCurrency: " + (d.currency || "-") +
        "\nOpening Balance: " + (d.opening_balance || "0");

      confirm.addAction("Confirm");
      confirm.addCancelAction("Cancel");

      const choice = await confirm.present();

      if (choice !== 0) {
        await openDashboard(engineSource);
        return;
      }

      const saved = await executeAction(pending, engineSource);
      const r = saved.result;

      await alertBox(
        "ACCOUNT CREATED",
        "Account: " + r.account_name +
        "\nCurrency: " + r.currency +
        "\nOpening Balance: " +
        r.opening_balance + " " + r.currency +
        "\n\nBackup: " + saved.backup
      );

      await openDashboard(engineSource);

    } catch (e) {
      await alertBox("ADD ACCOUNT ERROR", String(e));
      await openDashboard(engineSource);
    }

    return;
  }

  if (["UPDATE_ACCOUNT","BALANCE_ADJUSTMENT","DELETE_OR_ARCHIVE_ACCOUNT","REACTIVATE_ACCOUNT"].includes(pending.type)) {
    try {
      const d=pending.data||{};
      const confirm=new Alert();
      if(pending.type==="UPDATE_ACCOUNT"){
        confirm.title="UPDATE ACCOUNT";
        confirm.message="Account: "+(d.account_name||"")+"\\nProvider: "+(d.bank_name||"-")+"\\nRole: "+(d.account_role||"")+"\\nCurrency: "+(d.currency||"")+"\\n\\nCurrency cannot change when transactions exist.";
      } else if(pending.type==="BALANCE_ADJUSTMENT"){
        confirm.title="CONFIRM BALANCE ADJUSTMENT";
        confirm.message=(d.direction==="ADD"?"ADD":"SUBTRACT")+"\\nAmount: "+d.amount+"\\nNote: "+(d.note||"-")+"\\n\\nThis changes account balance only. It does NOT affect Income / Expense P&L.";
      } else if(pending.type==="REACTIVATE_ACCOUNT"){
        confirm.title="REACTIVATE ACCOUNT";
        confirm.message="Reactivate this archived account? It will become available for new transactions again.";
      } else {
        confirm.title="CONFIRM ACCOUNT ARCHIVE / DELETE";
        confirm.message="If the account has no transaction history, it will be permanently deleted. If it has history, it will be archived and transactions preserved.";
      }
      confirm.addAction("Confirm"); confirm.addCancelAction("Cancel");
      if(await confirm.present()!==0){await openDashboard(engineSource);return;}
      const saved=await executeAction({...pending,created_at:new Date().toISOString()},engineSource);
      const r=saved.result;
      await alertBox("ACCOUNT MANAGEMENT COMPLETE",(r.message||"Saved")+(r.account_name?"\\n"+r.account_name:"")+(r.new_balance!==undefined?"\\nNew balance: "+r.new_balance+" "+r.currency:"")+(r.archived?"\\nTransaction history preserved: "+r.transaction_count:" ")+"\\n\\nBackup: "+saved.backup);
      await openDashboard(engineSource);
    } catch(e){await alertBox("ACCOUNT MANAGEMENT ERROR",String(e));await openDashboard(engineSource);}
    return;
  }

  if (pending.type === "RATE_PREVIEW") {
    try {
      const preview = await runSQL(
        engineSource,
        fm.read(dbPath).toBase64String(),
        {...pending, created_at:new Date().toISOString()}
      );

      if (!preview.ok) {
        throw new Error(preview.error || "Rate preview failed");
      }

      const a = new Alert();
      a.title = "RATE PREVIEW";
      a.message =
        preview.from_amount + " " + preview.from_currency +
        " → " + preview.to_amount + " " + preview.to_currency +
        "\\n\\nSource: " + preview.from_rate_source +
        " (" + preview.from_rate + " LAK)" +
        "\\nDestination: " + preview.to_rate_source +
        " (" + preview.to_rate + " LAK)" +
        "\\nEffective: " + preview.from_rate_date;

      a.addAction("Use This Preview");
      a.addCancelAction("Close");

      const choice = await a.present();

      if (choice === 0) {
        await openDashboard(engineSource, preview);
      } else {
        await openDashboard(engineSource);
      }
    } catch (e) {
      await alertBox("RATE PREVIEW ERROR", String(e));
      await openDashboard(engineSource);
    }
    return;
  }
  // NATIVE TRANSFER CONFIRMATION
  if (pending.type === "TRANSFER") {
    const d = pending.data || {};

    const from = status.accounts.find(
      a => a.account_id === d.from_account
    );

    const to = status.accounts.find(
      a => a.account_id === d.to_account
    );

    const confirmTransfer = new Alert();

    confirmTransfer.title = "CONFIRM TRANSFER";

    confirmTransfer.message =
      "FROM: " + (from ? from.account_name : "Unknown") +
      "\nAmount: " +
      Number(d.from_amount).toLocaleString() +
      " " + (from ? from.currency : "") +

      "\n\nTO: " + (to ? to.account_name : "Unknown") +

      "\n\nExchange rates will be recalculated " +
      "before saving." +

      "\n\nDo you want to proceed?";

    confirmTransfer.addAction("Confirm Transfer");
    confirmTransfer.addCancelAction("Cancel");

    const choice = await confirmTransfer.present();

    if (choice !== 0) {
      await openDashboard(engineSource);
      return;
    }
  }
    if (pending.type === "CANCEL_MANUAL_TRANSACTION") {
      const confirmCancel = new Alert();
      confirmCancel.title = "CANCEL TRANSACTION";
      confirmCancel.message =
        "This will mark the manual transaction as CANCELLED." +
        "\nThe transaction record and Audit Log will be preserved." +
        "\n\nBalances and reports will exclude this transaction." +
        "\n\nDo you want to continue?";
      confirmCancel.addDestructiveAction("Confirm Cancellation");
      confirmCancel.addCancelAction("Keep Transaction");
      const choice = await confirmCancel.present();
      if (choice !== 0) { await openDashboard(engineSource); return; }
    }
    if (pending.type === "CANCEL_TRANSFER") {
    const confirmCancel = new Alert();

    confirmCancel.title = "CANCEL TRANSFER";
    confirmCancel.message =
      "This will reverse both sides of the transfer." +
      "\n\nDo you want to continue?";

    confirmCancel.addAction("Confirm Cancellation");
    confirmCancel.addCancelAction("Keep Transfer");

    const choice = await confirmCancel.present();

    if (choice !== 0) {
      await openDashboard(engineSource);
      return;
    }
  }
  try {
    const saved = await executeAction(pending, engineSource);
    const r = saved.result;

    if (pending.type === "TRANSFER") {
      await alertBox(
        "TRANSFER SUCCESS",
        "Transfer completed\n\n" +
        r.from_account + ": " +
        Number(r.from_amount).toLocaleString() +
        " " + r.from_currency + "\n\n" +
        r.to_account + ": " +
        Number(r.to_amount).toLocaleString() +
        " " + r.to_currency + "\n\n" +
        "Backup: " + saved.backup
      );
    } else if (pending.type === "CANCEL_MANUAL_TRANSACTION") {
      await alertBox(
        "TRANSACTION CANCELLED",
        r.message + "\nAccount: " + (r.account_name || "-") +
        "\nAmount: " + Number(r.amount || 0).toLocaleString() + " " + (r.currency || "") +
        "\n\nRecord retained; Audit Log updated.\nBackup: " + saved.backup
      );
    } else {
      await alertBox(
        "TRANSFER CANCELLED",
        r.message + "\n\nBackup: " + saved.backup
      );
    }

    await openDashboard(engineSource);

  } catch (e) {
    await alertBox("TRANSFER ERROR", String(e));
  }
}

// GEMIN WEB BRIDGE — BUILD 01 | Reuses the exact BUILD 12.3.0 DEV SQL engine.
// Called from GitHub Pages with:
// scriptable:///run?scriptName=GEMIN_WEB_BRIDGE&geminAction=<encoded JSON>&x-success=<encoded return URL>
//
// Safety: never calls prepareDevelopmentCopy(); never creates or seeds DEV from Stable.
// All writes use the original executeAction() + safeSave() backup/verification flow.

const __webQuery = args.queryParameters || {};
const __webActionRaw = __webQuery.geminAction || "";
const __webReturnURL = __webQuery["x-success"] || "";

function __webClean(value) {
  if (Array.isArray(value)) return value.map(__webClean);
  if (!value || typeof value !== "object") return value;
  const out = {};
  for (const key of Object.keys(value)) {
    if (key === "base64") continue;
    out[key] = __webClean(value[key]);
  }
  return out;
}
async function __webReturn(payload) {
  if (!__webReturnURL) {
    await alertBox("GEMIN WEB BRIDGE", JSON.stringify(payload).slice(0,3000));
    return;
  }
  const sep = __webReturnURL.includes("?") ? "&" : "?";
  const serialized = JSON.stringify(payload);
  const encoded = encodeURIComponent(serialized);
  const url = __webReturnURL + sep + "gemin_result=" + encoded;
  const diagnostic = new Alert();
  diagnostic.title = "GEMIN RETURN CHECK";
  diagnostic.message =
    "Payload characters: " + serialized.length +
    "\\nEncoded result characters: " + encoded.length +
    "\\nFinal URL characters: " + url.length +
    "\\nResponse type: " + String(payload && payload.type || "unknown") +
    "\\nAccounts: " + String(payload && payload.status && payload.status.accounts ? payload.status.accounts.length : "n/a") +
    "\\nTransactions: " + String(payload && payload.status && payload.status.transactions ? payload.status.transactions.length : "n/a");
  diagnostic.addAction("Open Safari");
  diagnostic.addCancelAction("Cancel");
  const choice = await diagnostic.present();
  if (choice === 0) Safari.open(url);
}
async function __webRunAction(action, engineSource) {
  let type = String(action.type || "");
  const now = new Date().toISOString();
  const readOnly = new Set([
    "STATUS","GET_TRANSACTION_AUDIT","RATE_PREVIEW","GET_NOTIFICATION_HISTORY",
    "GET_NOTIFICATION_SETTINGS","BUDGET_OVERVIEW","BUDGET_CHECK_ALERTS",
    "GET_FINANCIAL_INSIGHTS","GET_FINANCIAL_REPORT"
  ]);
  if (type === "STATUS" || type === "REFRESH") {
    const database = fm.read(dbPath).toBase64String();
    const snapshot = await verifyDB(engineSource, database);
    // Minimal Safari callback snapshot. Categories are sent once; income/expense
    // lists are derived by the Dashboard. Omit unused transaction metadata to
    // keep the x-success URL below iOS URL-length limits.
    const dashboardStatus = {
      version:Number(snapshot.version),
      tables:Number(snapshot.tables),
      integrity:String(snapshot.integrity),
      accounts:(snapshot.accounts || []).map(a=>({
        account_id:a.account_id,
        account_name:a.account_name,
        bank_name:a.bank_name,
        account_role:a.account_role,
        currency:a.currency,
        current_balance:a.current_balance,
        status:a.status
      })),
      totals:(snapshot.totals || []).map(t=>({
        currency:t.currency,
        total:t.total
      })),
      allCategories:snapshot.allCategories || [],
      // Explicitly pass the expense-only list used by the Budget category selector.
      // Keep this separate from allCategories so Safari does not depend on client-side flow filtering.
      expenseCategories:(snapshot.expenseCategories || []).map(c=>({
        category_id:c.category_id,
        category_name:c.category_name
      })),
      transactions:(snapshot.transactions || []).slice(0,8).map(t=>({
        transaction_id:t.transaction_id,
        account_id:t.account_id,
        category_id:t.category_id,
        transaction_type:t.transaction_type,
        direction:t.direction,
        report_class:t.report_class,
        pnl_class:t.pnl_class,
        source_app:t.source_app,
        amount:t.amount,
        amount_lak:t.amount_lak,
        profit_loss_impact:t.profit_loss_impact,
        currency:t.currency,
        description:t.description,
        occurred_at:t.occurred_at,
        status:t.status,
        balance_impact:t.balance_impact
      }))
    };
    return {ok:true,type:"STATUS",status:__webClean(dashboardStatus)};
  }
  if (type === "OPEN_NOTIFICATION_CENTER") {
    const db = fm.read(dbPath).toBase64String();
    const history = await runSQL(engineSource,db,{type:"GET_NOTIFICATION_HISTORY",data:{limit:30,offset:0},created_at:now});
    const settings = await runSQL(engineSource,db,{type:"GET_NOTIFICATION_SETTINGS",created_at:now});
    if (!history.ok) throw new Error(history.error || "Unable to read notification history");
    if (!settings.ok) throw new Error(settings.error || "Unable to read notification settings");
    return {ok:true,type,data:{history:__webClean(history),settings:__webClean(settings)}};
  }
  if (type === "GET_TRANSACTION_AUDIT_INLINE") { type = "GET_TRANSACTION_AUDIT"; action.type = type; }
  if (type === "MIGRATE_V26") {
    const result = await migrateV26(engineSource);
    const snapshot = await verifyDB(engineSource,fm.read(dbPath).toBase64String());
    return {ok:true,type,data:__webClean(result),status:__webClean(snapshot)};
  }
  if (type === "MIGRATE_V27") {
    const result = await migrateV27(engineSource);
    const snapshot = await verifyDB(engineSource,fm.read(dbPath).toBase64String());
    return {ok:true,type,data:__webClean(result),status:__webClean(snapshot)};
  }
  if (type === "MIGRATE_BUDGET_V25") {
    const result = await migrateBudgetV25(engineSource);
    const snapshot = await verifyDB(engineSource,fm.read(dbPath).toBase64String());
    return {ok:true,type,data:__webClean(result),status:__webClean(snapshot)};
  }
  if (readOnly.has(type)) {
    const result = await runSQL(engineSource,fm.read(dbPath).toBase64String(),{...action,created_at:now});
    if (!result.ok) throw new Error(result.error || "Database request failed");
    return {ok:true,type,data:__webClean(result)};
  }
  const writeTypes = new Set([
    "TRANSFER","CANCEL_TRANSFER","UPDATE_ACCOUNT","BALANCE_ADJUSTMENT",
    "DELETE_OR_ARCHIVE_ACCOUNT","REACTIVATE_ACCOUNT","ADD_ACCOUNT",
    "ADD_MANUAL_TRANSACTION","IMPORT_CLOUD_NOTIFICATION","UPDATE_MANUAL_TRANSACTION","HARD_DELETE_TRANSACTION",
    "CANCEL_MANUAL_TRANSACTION","MARK_NOTIFICATION_READ","MARK_NOTIFICATION_UNREAD",
    "MARK_ALL_NOTIFICATIONS_READ","CLEAR_NOTIFICATION_HISTORY",
    "UPDATE_NOTIFICATION_SETTINGS","ADD_BUDGET"
  ]);
  if (!writeTypes.has(type)) throw new Error("Unsupported Dashboard action: " + type);
  const saved = await executeAction(action,engineSource);
  let data = __webClean(saved.result);
  data.backup = saved.backup;
  if (type === "ADD_BUDGET") {
    const d=action.data||{};
    const budget=await runSQL(engineSource,fm.read(dbPath).toBase64String(),{
      type:"BUDGET_OVERVIEW",data:{year:d.year,month:d.month},created_at:new Date().toISOString()
    });
    if(!budget.ok)throw new Error(budget.error||"Budget saved but overview could not be loaded");
    data.budget=__webClean(budget);
  }
  const snapshot=await verifyDB(engineSource,fm.read(dbPath).toBase64String());
  return {ok:true,type,data,status:__webClean(snapshot)};
}

try {
  if (!__webActionRaw) {
    await alertBox("GEMIN WEB BRIDGE", "This companion runs from the GEMIN FINANCE GitHub Dashboard. Open the web app and tap Connect DEV Database.");
  } else {
    if (!fm.fileExists(root) || !fm.fileExists(dbPath) || !fm.fileExists(enginePath)) {
      throw new Error("The existing DEV database or SQLite engine was not found. No folder or database was created.");
    }
    const action = typeof __webActionRaw === "string" ? JSON.parse(__webActionRaw) : __webActionRaw;
    if (!action || typeof action.type !== "string") throw new Error("Invalid Dashboard action payload.");
    const engineSource=fm.readString(enginePath);
    const before=await verifyDB(engineSource,fm.read(dbPath).toBase64String());
    const currentVersion=Number(before.version),currentTables=Number(before.tables);
    const knownDB=(currentVersion===24&&currentTables===9)||(currentVersion===25&&currentTables===11)||(currentVersion===26&&currentTables===15)||(currentVersion===27&&currentTables===16);
    if(!knownDB)throw new Error("Unsupported DEV database schema V"+currentVersion+" / "+currentTables+". No migration or write was run.");
    if(action.type==="MIGRATE_V26"){
      if(!((currentVersion===25&&currentTables===11)||(currentVersion===26&&currentTables===15)))throw new Error("V26 migration requires DEV SQLite V25 / 11 tables or V26 / 15 tables.");
    }else if(action.type==="MIGRATE_V27"){
      if(!(currentVersion===26&&currentTables===15))throw new Error("V27 migration requires DEV SQLite V26 / 15 tables.");
    }else if(action.type==="MIGRATE_BUDGET_V25"){
      if(!(currentVersion===24&&currentTables===9))throw new Error("V25 budget migration requires DEV SQLite V24 / 9 tables.");
    }else if(!(currentVersion===27&&currentTables===16)){
      throw new Error("Normal Dashboard actions require DEV SQLite V27 / 16 tables. Found V"+currentVersion+" / "+currentTables+". No write was performed.");
    }
    const result=await __webRunAction(action,engineSource);
    await __webReturn(result);
  }
} catch(e) {
  await __webReturn({ok:false,type:String(__webActionRaw||""),error:String(e)});
}
Script.complete();
}
// END GEMIN WEB BRIDGE BUILD 01 — BASE: GEMIN FINANCE_LEDGER_FINAL(3).js