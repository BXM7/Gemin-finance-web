// GEMIN FINANCE — CONNECT BUTTON TRANSPORT TEST V2
// Captures the real Dashboard Connect URL.
// Avoids URLSearchParams and avoids decoding the encoded action.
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

let capturedActionRaw = null;
let capturedURL = null;

try {
  const request = new Request(DASHBOARD_URL);
  request.timeoutInterval = TIMEOUT_SECONDS;
  const html = await request.loadString();
  if (!html || html.length < 1000) throw new Error("GitHub Pages returned an empty document.");

  const web = new WebView();
  web.shouldAllowRequest = navigation => {
    const url = String(navigation.url || "");
    const prefix = "scriptable:///run?scriptName=GEMIN_WEB_BRIDGE";
    if (url.indexOf(prefix) === 0) {
      capturedURL = url;
      const marker = "geminAction=";
      const start = url.indexOf(marker);
      if (start >= 0) {
        const valueStart = start + marker.length;
        const end = url.indexOf("&", valueStart);
        capturedActionRaw = url.slice(valueStart, end < 0 ? url.length : end);
      }
      return false;
    }
    return true;
  };

  await web.loadHTML(html, DASHBOARD_URL);
  await web.present(true);

  if (capturedURL && capturedActionRaw !== null) {
    const looksLikeStatus =
      capturedActionRaw.indexOf("STATUS") >= 0 &&
      capturedActionRaw.indexOf("type") >= 0;
    await showResult(
      "GEMIN CONNECT BUTTON TEST V2",
      "PASS — Connect URL captured by Scriptable.\n\n" +
      "Action parameter found: YES" +
      "\nLooks like STATUS action: " + (looksLikeStatus ? "YES" : "CHECK RAW VALUE") +
      "\nEncoded action: " + capturedActionRaw +
      "\nURL length: " + capturedURL.length +
      "\n\nBridge was NOT launched. SQLite was NOT accessed."
    );
  } else if (capturedURL) {
    await showResult(
      "GEMIN CONNECT BUTTON TEST V2",
      "Connect URL intercepted, but geminAction was absent.\n\nURL: " + capturedURL
    );
  } else {
    await showResult(
      "GEMIN CONNECT BUTTON TEST V2",
      "No Connect request was captured. Tap Connect DEV Database once before closing the Dashboard."
    );
  }
} catch (error) {
  await showResult("GEMIN CONNECT BUTTON TEST V2 ERROR", String(error) + "\n\nNo SQLite database was accessed.");
}

Script.complete();
