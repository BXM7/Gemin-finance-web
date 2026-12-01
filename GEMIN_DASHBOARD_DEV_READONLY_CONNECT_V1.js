// GEMIN FINANCE — GITHUB DASHBOARD DEV READ-ONLY CONNECT V1
// Loads the real GitHub Dashboard in Scriptable WebView.
// Intercepts its real Connect DEV Database request, reads the EXISTING local DEV SQLite,
// then reopens the Dashboard with the verified status snapshot injected.
// READ ONLY: no database writes, migration, folder creation, Stable access, or cloud sync.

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

function queryParameter(url, key) {
  const q = url.indexOf("?");
  if (q < 0) return null;
  const parts = url.slice(q + 1).split("#")[0].split("&");
  for (let i = 0; i < parts.length; i++) {
    const at = parts[i].indexOf("=");
    const k = at < 0 ? parts[i] : parts[i].slice(0, at);
    if (k === key) {
      const value = at < 0 ? "" : parts[i].slice(at + 1);
      return decodeURIComponent(value.replace(/\+/g, " "));
    }
  }
  return null;
}

async function readStatus(engineSource, base64) {
  const sqlWeb = new WebView();
  await sqlWeb.loadHTML("<!doctype html><html><body><script>" + engineSource + "</script></body></html>");
  const js = `
  void (async function(){
    let db=null;
    try{
      const SQL=await initSqlJs();
      const raw=atob(${JSON.stringify(base64)});
      const bytes=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
      db=new SQL.Database(bytes);
      function rows(sql){
        const st=db.prepare(sql),out=[];
        while(st.step())out.push(st.getAsObject());
        st.free();return out;
      }
      const integrity=rows("PRAGMA integrity_check")[0].integrity_check;
      const version=Number(rows("PRAGMA user_version")[0].user_version);
      const tableNames=rows("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").map(x=>x.name);
      const counts={};
      for(const name of tableNames){
        const safe=name.replace(/"/g,'""');
        counts[name]=Number(rows('SELECT COUNT(*) AS n FROM "'+safe+'"')[0].n);
      }
      const accounts=rows(
        "SELECT a.account_id,a.account_name,a.bank_name,a.account_role,a.currency,a.status,"+
        "a.opening_balance+COALESCE((SELECT SUM(x.balance_impact) FROM ("+
        "SELECT t.balance_impact FROM transactions t WHERE t.account_id=a.account_id AND t.status='ACTIVE' "+
        "UNION ALL SELECT aa.balance_impact FROM account_adjustments aa WHERE aa.account_id=a.account_id AND aa.status='ACTIVE') x),0) AS current_balance "+
        "FROM accounts a ORDER BY a.created_at"
      );
      const totals=rows(
        "SELECT a.currency,SUM(a.opening_balance+COALESCE((SELECT SUM(x.balance_impact) FROM ("+
        "SELECT t.balance_impact FROM transactions t WHERE t.account_id=a.account_id AND t.status='ACTIVE' "+
        "UNION ALL SELECT aa.balance_impact FROM account_adjustments aa WHERE aa.account_id=a.account_id AND aa.status='ACTIVE') x),0)) AS total "+
        "FROM accounts a WHERE a.status='ACTIVE' GROUP BY a.currency"
      );
      const allCategories=rows("SELECT category_id,category_name,flow_type FROM categories ORDER BY flow_type,category_name");
      const incomeCategories=rows("SELECT category_id,category_name FROM categories WHERE flow_type='INCOME' ORDER BY category_name");
      const expenseCategories=rows("SELECT category_id,category_name FROM categories WHERE flow_type='EXPENSE' ORDER BY category_name");
      const transactions=rows(
        "SELECT transaction_id,account_id,category_id,transaction_type,direction,report_class,amount,currency,description,reference_id,occurred_at,status,source_app,balance_impact "+
        "FROM transactions ORDER BY occurred_at DESC LIMIT 8"
      );
      db.close();db=null;
      completion(JSON.stringify({ok:true,integrity,version,tables:tableNames.length,counts,accounts,totals,allCategories,incomeCategories,expenseCategories,transactions}));
    }catch(e){
      if(db){try{db.close();}catch(_){}}
      completion(JSON.stringify({ok:false,error:String(e)}));
    }
  })();
  "STARTED";
  `;
  const result=await sqlWeb.evaluateJavaScript(js,true);
  if(typeof result!=="string")throw new Error("SQL.js returned unsupported response: "+typeof result);
  return JSON.parse(result);
}

function injectStatus(html, snapshot) {
  const safe = JSON.stringify(snapshot).replace(/</g,"\\u003c").replace(/>/g,"\\u003e").replace(/&/g,"\\u0026");
  const script = "<script>window.__GEMIN_DEV_STATUS__=" + safe + ";" +
    "document.addEventListener('DOMContentLoaded',function(){" +
    "try{if(typeof applyGeminStatus==='function'){applyGeminStatus(window.__GEMIN_DEV_STATUS__);}" +
    "else{console.error('applyGeminStatus is unavailable');}}" +
    "catch(e){console.error('DEV status render failed',e);}" +
    "},{once:true});</script>";
  const at = html.toLowerCase().lastIndexOf("</body>");
  if(at<0)throw new Error("Dashboard closing body tag not found.");
  return html.slice(0,at)+script+html.slice(at);
}

let action=null;
let captureError=null;

try {
  const request=new Request(DASHBOARD_URL);
  request.timeoutInterval=TIMEOUT_SECONDS;
  const html=await request.loadString();
  if(!html||html.length<1000)throw new Error("GitHub Pages returned an empty Dashboard.");

  const web=new WebView();
  web.shouldAllowRequest=navigation=>{
    const url=String(navigation.url||"");
    const prefix="scriptable:///run?scriptName=GEMIN_WEB_BRIDGE";
    if(url.indexOf(prefix)===0){
      try{
        const raw=queryParameter(url,"geminAction");
        if(!raw)throw new Error("Connect request did not include geminAction.");
        action=JSON.parse(raw);
      }catch(e){captureError=String(e);}
      return false;
    }
    return true;
  };

  await web.loadHTML(html,DASHBOARD_URL);
  await web.present(true);

  if(captureError)throw new Error("Dashboard request parsing failed: "+captureError);
  if(!action)throw new Error("No Connect request was received. Run this script and tap Connect DEV Database.");

  if(action.type!=="STATUS")throw new Error("This first Dashboard connection supports STATUS only.");

  const fm=FileManager.local();
  const root=fm.joinPath(fm.documentsDirectory(),DEV_FOLDER);
  const dbPath=fm.joinPath(root,DEV_DB);
  const enginePath=fm.joinPath(root,ENGINE_FILE);
  if(!fm.fileExists(root))throw new Error("Existing DEV folder not found. Nothing was created.");
  if(!fm.fileExists(dbPath))throw new Error("Existing DEV SQLite not found. Nothing was created.");
  if(!fm.fileExists(enginePath))throw new Error("Existing DEV SQL.js engine not found. Nothing was copied.");

  const snapshot=await readStatus(fm.readString(enginePath),fm.read(dbPath).toBase64String());
  if(!snapshot.ok)throw new Error(snapshot.error);
  if(snapshot.integrity!=="ok")throw new Error("SQLite integrity_check failed.");
  if(snapshot.version!==27||snapshot.tables!==16)throw new Error("Expected DEV V27 / 16 tables; found V"+snapshot.version+" / "+snapshot.tables+".");

  const dashboardStatus={
    version:snapshot.version,tables:snapshot.tables,integrity:snapshot.integrity,
    counts:snapshot.counts,accounts:snapshot.accounts,totals:snapshot.totals,
    allCategories:snapshot.allCategories,incomeCategories:snapshot.incomeCategories,
    expenseCategories:snapshot.expenseCategories,transactions:snapshot.transactions
  };

  const refreshedHTML=injectStatus(html,dashboardStatus);
  const dashboard=new WebView();
  await dashboard.loadHTML(refreshedHTML,DASHBOARD_URL);
  await dashboard.present(true);

  await showResult(
    "GEMIN DASHBOARD — DEV CONNECT",
    "Read-only DEV status was injected into the real GitHub Dashboard.\n\n"+
    "SQLite V"+snapshot.version+" · "+snapshot.tables+" tables · integrity "+snapshot.integrity+
    "\nAccounts: "+snapshot.accounts.length+
    "\nTransactions in database: "+(snapshot.counts.transactions||0)+
    "\n\nNo SQLite data was changed. Stable was not accessed."
  );
} catch(error) {
  await showResult("GEMIN DASHBOARD DEV CONNECT ERROR",String(error)+"\n\nNo SQLite writes or migrations were performed.");
}

Script.complete();
