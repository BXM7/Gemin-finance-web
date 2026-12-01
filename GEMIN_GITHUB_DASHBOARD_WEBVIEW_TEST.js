// GEMIN FINANCE — GITHUB DASHBOARD WEBVIEW TRANSPORT TEST
// Opens the real GitHub Pages dashboard inside Scriptable WebView.
// Overrides only the browser transport. Does NOT open or modify SQLite.
// Connect DEV Database sends a harmless STATUS probe and is intercepted locally.

const DASHBOARD_URL = "https://bxm7.github.io/Gemin-finance-web/";
const TIMEOUT_SECONDS = 25;

async function showResult(title, message) {
  const alert = new Alert();
  alert.title = title;
  alert.message = String(message);
  alert.addAction("OK");
  await alert.present();
}

let web;
let received = null;
let parseError = null;

try {
  const request = new Request(DASHBOARD_URL);
  request.timeoutInterval = TIMEOUT_SECONDS;
  const html = await request.loadString();

  if (!html || html.length < 1000) {
    throw new Error("GitHub Pages returned an empty document.");
  }

  web = new WebView();
  web.shouldAllowRequest = request => {
    const url = String(request.url || "");
    const prefix = "gemin-transfer://submit?data=";
    if (url.startsWith(prefix)) {
      try {
        received = JSON.parse(decodeURIComponent(url.slice(prefix.length)));
      } catch (error) {
        parseError = String(error);
      }
      return false;
    }
    return true;
  };

  await web.loadHTML(html, DASHBOARD_URL);

  const injected = await web.evaluateJavaScript(`
    (() => {
      window.GeminDB = {
        dispatch(action) {
          window.location.href =
            "gemin-transfer://submit?data=" +
            encodeURIComponent(JSON.stringify(action));
          return Promise.resolve({ok:true, type:"DASHBOARD_TRANSPORT_PROBE"});
        },
        get storageDescription() { return "Scriptable transport test — no database"; }
      };
      window.connectGeminDatabase = function() {
        window.sendAction
          ? window.sendAction({type:"STATUS"})
          : window.GeminDB.dispatch({type:"STATUS"});
      };
      return {
        title: document.title,
        hasConnect: typeof window.connectGeminDatabase === "function",
        hasSendAction: typeof window.sendAction === "function",
        hasStatusElement: !!document.getElementById("geminBridgeStatus")
      };
    })()
  `, true);

  await web.present(true);

  if (parseError) {
    await showResult("GEMIN DASHBOARD WEBVIEW TEST", "URL intercepted but JSON parsing failed:\n" + parseError);
  } else if (received) {
    await showResult(
      "GEMIN DASHBOARD WEBVIEW TEST",
      "PASS — Real GitHub Dashboard sent a request to Scriptable.\n\n" +
      "Action: " + String(received.type || "unknown") +
      "\nPayload: " + JSON.stringify(received).length + " characters" +
      "\nDashboard injection: " + JSON.stringify(injected) +
      "\n\nNo SQLite database was accessed."
    );
  } else {
    await showResult(
      "GEMIN DASHBOARD WEBVIEW TEST",
      "Dashboard was closed without a captured request.\n\n" +
      "Injection: " + JSON.stringify(injected) +
      "\n\nNo SQLite database was accessed."
    );
  }
} catch (error) {
  await showResult(
    "GEMIN DASHBOARD WEBVIEW TEST ERROR",
    String(error) + "\n\nNo SQLite database was accessed."
  );
}

Script.complete();
