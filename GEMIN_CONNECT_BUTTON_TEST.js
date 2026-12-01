// GEMIN FINANCE — CONNECT BUTTON TRANSPORT TEST (COMPATIBILITY FIX)
// Captures the real Dashboard Connect URL and parses it without URLSearchParams.
// Does NOT launch GEMIN_WEB_BRIDGE and does NOT access SQLite.

const DASHBOARD_URL = "https://bxm7.github.io/Gemin-finance-web/";
const TIMEOUT_SECONDS = 25;

async function showResult(title, message) {
  const alert = new Alert();
  alert.title = title;
  alert.message = String(message);
  alert.addAction("OK");
  await alert.present();
}

function getQueryParameter(url, key) {
  const queryStart = url.indexOf("?");
  if (queryStart < 0) return null;
  const query = url.slice(queryStart + 1).split("#")[0];
  const parts = query.split("&");
  for (let i = 0; i < parts.length; i++) {
    const equals = parts[i].indexOf("=");
    const rawKey = equals < 0 ? parts[i] : parts[i].slice(0, equals);
    if (decodeURIComponent(rawKey.replace(/\+/g, " ")) === key) {
      const rawValue = equals < 0 ? "" : parts[i].slice(equals + 1);
      return decodeURIComponent(rawValue.replace(/\+/g, " "));
    }
  }
  return null;
}

let capturedAction = null;
let capturedURL = null;
let parseError = null;

try {
  const request = new Request(DASHBOARD_URL);
  request.timeoutInterval = TIMEOUT_SECONDS;
  const html = await request.loadString();
  if (!html || html.length < 1000) throw new Error("GitHub Pages returned an empty document.");

  const web = new WebView();
  web.shouldAllowRequest = navigation => {
    const url = String(navigation.url || "");
    if (url.startsWith("scriptable:///run?scriptName=GEMIN_WEB_BRIDGE")) {
      capturedURL = url;
      try {
        const raw = getQueryParameter(url, "geminAction");
        if (!raw) throw new Error("geminAction parameter was missing.");
        capturedAction = JSON.parse(raw);
      } catch (error) {
        parseError = String(error);
      }
      return false;
    }
    return true;
  };

  await web.loadHTML(html, DASHBOARD_URL);
  await web.present(true);

  if (parseError) {
    await showResult("GEMIN CONNECT BUTTON TEST", "Connect request was intercepted, but parsing failed:\n" + parseError);
  } else if (capturedAction) {
    await showResult(
      "GEMIN CONNECT BUTTON TEST",
      "PASS — Real Dashboard Connect button request captured.\n\n" +
      "Action type: " + String(capturedAction.type) +
      "\nAction JSON: " + JSON.stringify(capturedAction) +
      "\nCaptured URL characters: " + capturedURL.length +
      "\n\nBridge was NOT launched. SQLite was NOT accessed."
    );
  } else {
    await showResult(
      "GEMIN CONNECT BUTTON TEST",
      "No Connect request was captured. Tap Connect DEV Database once before closing the Dashboard."
    );
  }
} catch (error) {
  await showResult("GEMIN CONNECT BUTTON TEST ERROR", String(error) + "\n\nNo SQLite database was accessed.");
}

Script.complete();
