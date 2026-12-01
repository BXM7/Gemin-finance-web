// GEMIN FINANCE — FULL DASHBOARD CONNECT TRANSPORT TEST
// Loads the real GitHub Dashboard with its original scripts.
// Captures the real Connect DEV Database navigation before Scriptable bridge launch.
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
let pageLoadError = null;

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
    const statusAction =
      capturedActionRaw.indexOf("STATUS") >= 0 &&
      capturedActionRaw.indexOf("type") >= 0;
    await showResult(
      "GEMIN FULL DASHBOARD TEST",
      "PASS — Full Dashboard with original JavaScript loaded and Connect navigation was captured.\n\n" +
      "Action: " + (statusAction ? "STATUS" : capturedActionRaw) +
      "\nEncoded action: " + capturedActionRaw +
      "\nURL length: " + capturedURL.length +
      "\n\nBridge was NOT launched. SQLite was NOT accessed."
    );
  } else {
    await showResult(
      "GEMIN FULL DASHBOARD TEST",
      "Dashboard closed without a captured Connect request.\n\n" +
      "If the page opened, tap Connect DEV Database once."
    );
  }
} catch (error) {
  await showResult(
    "GEMIN FULL DASHBOARD TEST ERROR",
    String(error) + "\n\nThe test did not launch the bridge or access SQLite."
  );
}

Script.complete();
