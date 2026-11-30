// GEMIN FINANCE — LOCAL BRIDGE READ-ONLY PROBE
// BUILD 01 | iPhone / Scriptable | DEV ONLY
// Reads SQLite V27 from GEMIN_FINANCE_V24_DEV.
// NEVER creates, migrates, writes, backs up, or modifies any database.
// Invocation:
// scriptable:///run?scriptName=GEMIN_LOCAL_BRIDGE_READONLY&operation=STATUS&x-success=<encoded callback URL>
//
// The callback receives gemin_result=<URL-encoded JSON>.
// Keep the callback payload compact; this probe returns at most 10 transactions.

const qp = args.queryParameters || {};
const operation = String(qp.operation || "STATUS").toUpperCase();
const callback = String(qp["x-success"] || "");

function encodeQueryValue(value) {
  return encodeURIComponent(String(value));
}

async function returnToDashboard(payload) {
  if (!callback) {
    const a = new Alert();
    a.title = "GEMIN LOCAL BRIDGE";
    a.message = JSON.stringify(payload, null, 2).slice(0, 3500);
    a.addAction("OK");
    await a.present();
    return;
  }
  const separator = callback.includes("?") ? "&" : "?";
  const url = callback + separator + "gemin_result=" + encodeQueryValue(JSON.stringify(payload));
  Safari.open(url);
}

async function runReadOnly(engineSource, dbBase64) {
  const web = new WebView();
  await web.loadHTML("<!doctype html><html><body><script>" + engineSource + "</script></body></html>");
  const js = `
  void (async function(){
    let db=null;
    try{
      const SQL=await initSqlJs();
      const raw=atob(${JSON.stringify(dbBase64)});
      const bytes=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
      db=new SQL.Database(bytes);
      const rows=(sql,params=[])=>{
        const st=db.prepare(sql);st.bind(params);const out=[];
        while(st.step())out.push(st.getAsObject());
        st.free();return out;
      };
      const integrity=rows("PRAGMA integrity_check")[0]?.integrity_check||"unknown";
      const version=Number(rows("PRAGMA user_version")[0]?.user_version||0);
      const tables=rows("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").map(x=>x.name);
      if(integrity!=="ok")throw new Error("SQLite integrity check failed: "+integrity);
      if(version!==27)throw new Error("Expected SQLite V27, found V"+version);
      const required=["accounts","transactions","categories","account_adjustments","audit_logs","budgets","budget_alerts","notification_events","notification_groups","notification_history","notification_settings","exchange_rates"];
      const missing=required.filter(x=>!tables.includes(x));
      if(missing.length)throw new Error("Missing V27 tables: "+missing.join(", "));
      const accounts=rows(
        "SELECT a.account_id,a.account_name,a.bank_name,a.account_role,a.currency,a.status,"+
        "a.opening_balance+COALESCE((SELECT SUM(z.balance_impact) FROM ("+
        "SELECT t.balance_impact FROM transactions t WHERE t.account_id=a.account_id AND t.status='ACTIVE' "+
        "UNION ALL SELECT aa.balance_impact FROM account_adjustments aa WHERE aa.account_id=a.account_id AND aa.status='ACTIVE'"+
        ") z),0) AS current_balance "+
        "FROM accounts a ORDER BY a.created_at"
      );
      const totals=rows(
        "SELECT a.currency,SUM(a.opening_balance+COALESCE((SELECT SUM(z.balance_impact) FROM ("+
        "SELECT t.balance_impact FROM transactions t WHERE t.account_id=a.account_id AND t.status='ACTIVE' "+
        "UNION ALL SELECT aa.balance_impact FROM account_adjustments aa WHERE aa.account_id=a.account_id AND aa.status='ACTIVE'"+
        ") z),0)) AS total "+
        "FROM accounts a WHERE a.status='ACTIVE' GROUP BY a.currency"
      );
      const recent=rows(
        "SELECT t.transaction_id,t.occurred_at,t.transaction_type,t.report_class,t.description,t.amount,t.currency,t.status,"+
        "a.account_name,c.category_name FROM transactions t "+
        "LEFT JOIN accounts a ON a.account_id=t.account_id "+
        "LEFT JOIN categories c ON c.category_id=t.category_id "+
        "ORDER BY t.occurred_at DESC,t.created_at DESC LIMIT 10"
      );
      const counts=rows("SELECT (SELECT COUNT(*) FROM transactions) AS transactions,(SELECT COUNT(*) FROM accounts) AS accounts")[0];
      const payload={ok:true,mode:"READ_ONLY",database:"GEMIN_FINANCE_V24_DEV/gemin_finance_v24_dev.sqlite",integrity,version,tables:tables.length,counts,accounts,totals,recent};
      db.close();db=null;
      completion(JSON.stringify(payload));
    }catch(e){
      if(db){try{db.close()}catch(_){}}
      completion(JSON.stringify({ok:false,mode:"READ_ONLY",error:String(e)}));
    }
  })();
  "STARTED";
  `;
  const rawResult=await web.evaluateJavaScript(js,true);
  if(typeof rawResult!=="string")throw new Error("Unsupported SQL bridge response");
  return JSON.parse(rawResult);
}

try {
  if(operation!=="STATUS") throw new Error("This first bridge build only supports operation=STATUS.");
  const fm=FileManager.local();
  const docs=fm.documentsDirectory();
  const root=fm.joinPath(docs,"GEMIN_FINANCE_V24_DEV");
  const dbPath=fm.joinPath(root,"gemin_finance_v24_dev.sqlite");
  const enginePath=fm.joinPath(root,"sql-wasm-inline.js");
  if(!fm.fileExists(root))throw new Error("DEV folder not found. Open the original GEMIN FINANCE DEV script once first.");
  if(!fm.fileExists(dbPath))throw new Error("DEV SQLite database not found. No file was created.");
  if(!fm.fileExists(enginePath))throw new Error("DEV SQLite engine not found. No file was created.");
  const engineSource=fm.readString(enginePath);
  const dbBase64=fm.read(dbPath).toBase64String();
  const result=await runReadOnly(engineSource,dbBase64);
  await returnToDashboard(result);
} catch(e) {
  await returnToDashboard({ok:false,mode:"READ_ONLY",error:String(e)});
}
