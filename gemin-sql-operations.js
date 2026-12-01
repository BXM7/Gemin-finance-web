/* Exact GEMIN FINANCE V27 SQL operation logic extracted from the approved source file. */
window.runSourceOperation = async function runSourceOperation(base64, operation) {

  return new Promise(async (resolve, reject) => {
    let db = null;
    try {
      const SQL = window.GeminSQL;
      if (!SQL) throw new Error("SQL.js engine is not initialized by the local database adapter.");
      const raw = atob(base64);
      const bytes = new Uint8Array(raw.length);

      for (let i = 0; i < raw.length; i++) {
        bytes[i] = raw.charCodeAt(i);
      }

      db = new SQL.Database(bytes);

      const op = operation;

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

        resolve({ ok:true, base64:btoa(binary), ...(extra || {}) });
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
            "SELECT transaction_id,account_id,category_id,transaction_type,direction,report_class," +
            "amount,currency,description,reference_id,occurred_at,status,source_app,balance_impact " +
            "FROM transactions ORDER BY occurred_at DESC LIMIT 20",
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
          "WHERE t.transaction_id=?", [txID]
        )[0];
        if (!transaction) throw new Error("ไม่พบรายการธุรกรรม");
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
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("วันที่ไม่ถูกต้อง");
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
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
            !/^\d{2}:\d{2}$/.test(time))
          throw new Error("วันที่หรือเวลาไม่ถูกต้อง · date="+JSON.stringify(date)+" · time="+JSON.stringify(time)+" · dateLength="+date.length+" · timeLength="+time.length);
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
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time))
          throw new Error("วันที่หรือเวลาไม่ถูกต้อง · date="+JSON.stringify(date)+" · time="+JSON.stringify(time)+" · dateLength="+date.length+" · timeLength="+time.length);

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
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) ||
            !/^\d{4}-\d{2}-\d{2}$/.test(toDate) ||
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
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) ||
            !/^\d{4}-\d{2}-\d{2}$/.test(toDate) ||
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
      reject(new Error(String(e)));
    }
  });
}
