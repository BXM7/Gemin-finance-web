// GEMIN FINANCE — DEV LEDGER DATA AUDIT
// Read-only diagnostic for the existing local DEV SQLite V27.
// Shows actual transaction dates, classifications, account balances and monthly totals.
// Does NOT open the Dashboard, write SQLite, migrate, import, or access Stable.

const DEV_FOLDER = "GEMIN_FINANCE_V24_DEV";
const DEV_DB = "gemin_finance_v24_dev.sqlite";
const ENGINE_FILE = "sql-wasm-inline.js";

async function show(title, message) {
  const a = new Alert();
  a.title = title;
  a.message = String(message);
  a.addAction("OK");
  await a.present();
}

async function inspectDatabase(engineSource, base64) {
  const web = new WebView();
  await web.loadHTML("<!doctype html><html><body><script>" + engineSource + "</script></body></html>");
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
      const schema=Number(rows("PRAGMA user_version")[0].user_version);
      const integrity=rows("PRAGMA integrity_check")[0].integrity_check;
      const tx=rows(
        "SELECT transaction_id,account_id,category_id,transaction_type,direction,report_class,"+
        "amount,currency,description,occurred_at,status,source_app,balance_impact "+
        "FROM transactions ORDER BY occurred_at DESC"
      );
      const accounts=rows(
        "SELECT a.account_id,a.account_name,a.currency,a.status,a.opening_balance,"+
        "a.opening_balance+COALESCE((SELECT SUM(x.balance_impact) FROM ("+
        "SELECT t.balance_impact FROM transactions t WHERE t.account_id=a.account_id AND t.status='ACTIVE' "+
        "UNION ALL SELECT aa.balance_impact FROM account_adjustments aa WHERE aa.account_id=a.account_id AND aa.status='ACTIVE') x),0) AS current_balance "+
        "FROM accounts a ORDER BY a.created_at"
      );
      const monthly={};
      for(const t of tx){
        const month=String(t.occurred_at||"").slice(0,7)||"(missing date)";
        if(!monthly[month])monthly[month]={count:0,income:0,expense:0,other:0};
        monthly[month].count++;
        const cls=String(t.report_class||"").toUpperCase();
        if(cls==="INCOME")monthly[month].income+=Number(t.amount||0);
        else if(cls==="EXPENSE")monthly[month].expense+=Number(t.amount||0);
        else monthly[month].other++;
      }
      db.close();db=null;
      completion(JSON.stringify({ok:true,schema,integrity,accounts,transactions:tx,monthly}));
    }catch(e){
      if(db){try{db.close();}catch(_){}}
      completion(JSON.stringify({ok:false,error:String(e)}));
    }
  })();
  "STARTED";
  `;
  const result=await web.evaluateJavaScript(js,true);
  if(typeof result!=="string")throw new Error("SQL.js diagnostic returned "+typeof result);
  return JSON.parse(result);
}

try{
  const fm=FileManager.local();
  const root=fm.joinPath(fm.documentsDirectory(),DEV_FOLDER);
  const dbPath=fm.joinPath(root,DEV_DB);
  const enginePath=fm.joinPath(root,ENGINE_FILE);
  if(!fm.fileExists(root)||!fm.fileExists(dbPath)||!fm.fileExists(enginePath))
    throw new Error("Existing DEV folder, SQLite, or SQL.js engine is missing. Nothing was created.");
  const result=await inspectDatabase(fm.readString(enginePath),fm.read(dbPath).toBase64String());
  if(!result.ok)throw new Error(result.error);
  if(result.schema!==27||result.integrity!=="ok")
    throw new Error("Unexpected DEV database: V"+result.schema+", integrity "+result.integrity);

  const lines=[];
  lines.push("SQLite V"+result.schema+" · Integrity "+result.integrity);
  lines.push("Accounts: "+result.accounts.length+" · Transactions: "+result.transactions.length);
  lines.push("");
  lines.push("MONTHLY TRANSACTION SUMMARY");
  Object.keys(result.monthly).sort().forEach(month=>{
    const m=result.monthly[month];
    lines.push(month+": "+m.count+" tx · Income "+m.income.toLocaleString()+" · Expense "+m.expense.toLocaleString()+" · Other "+m.other);
  });
  lines.push("");
  lines.push("ACCOUNTS");
  result.accounts.forEach(a=>{
    lines.push(a.account_name+" ("+a.currency+") · "+a.status+" · Balance "+Number(a.current_balance||0).toLocaleString());
  });
  lines.push("");
  lines.push("TRANSACTIONS");
  result.transactions.forEach((t,i)=>{
    lines.push((i+1)+". "+String(t.occurred_at||"NO DATE")+" · "+t.transaction_type+
      " · "+t.report_class+" · "+Number(t.amount||0).toLocaleString()+" "+t.currency+
      " · "+t.description+" · "+t.status);
  });
  await show("GEMIN DEV LEDGER AUDIT",lines.join("\n"));
}catch(error){
  await show("GEMIN DEV LEDGER AUDIT ERROR",String(error)+"\n\nNo SQLite writes or migrations were performed.");
}
Script.complete();
