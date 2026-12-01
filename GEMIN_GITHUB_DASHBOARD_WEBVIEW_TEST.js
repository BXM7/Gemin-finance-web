// GEMIN FINANCE — GITHUB DASHBOARD WEBVIEW TEST V2
// Loads GitHub Pages HTML, injects one native test link before parsing,
// and tests WebView -> Scriptable interception.
// No JavaScript evaluation after page load. No SQLite access.

const DASHBOARD_URL = "https://bxm7.github.io/Gemin-finance-web/";
const TIMEOUT_SECONDS = 20;

async function showResult(title, message) {
  const alert = new Alert();
  alert.title = title;
  alert.message = String(message);
  alert.addAction("OK");
  await alert.present();
}

let received = null;
let parseError = null;

try {
  const request = new Request(DASHBOARD_URL);
  request.timeoutInterval = TIMEOUT_SECONDS;
  let html = await request.loadString();

  if (!html || html.length < 1000) {
    throw new Error("GitHub Pages returned an empty document.");
  }

  const payload = encodeURIComponent(JSON.stringify({
    type: "DASHBOARD_TRANSPORT_PROBE",
    message: "GitHub HTML with native link"
  }));

  const testPanel = `
<div id="gemin-transport-test" style="position:fixed;z-index:2147483647;top:12px;left:12px;right:12px;padding:12px;background:#35c995;color:#061b16;border-radius:14px;font: bold 15px -apple-system;text-align:center;box-shadow:0 4px 18px #0008">
<a style="display:block;color:#061b16;text-decoration:none;padding:8px" href="gemin-transfer://submit?data=${payload}">SCRIPTABLE TRANSPORT TEST — TAP HERE</a>
</div>`;

  const bodyPosition = html.toLowerCase().indexOf("<body");
  if (bodyPosition < 0) throw new Error("Could not locate the Dashboard body tag.");
  const bodyEnd = html.indexOf(">", bodyPosition);
  if (bodyEnd < 0) throw new Error("Dashboard body tag is incomplete.");
  html = html.slice(0, bodyEnd + 1) + testPanel + html.slice(bodyEnd + 1);

  const web = new WebView();
  web.shouldAllowRequest = navigation => {
    const url = String(navigation.url || "");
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
  await web.present(true);

  if (parseError) {
    await showResult("GEMIN DASHBOARD TEST V2", "Intercepted but payload parsing failed:\n" + parseError);
  } else if (received) {
    await showResult(
      "GEMIN DASHBOARD TEST V2",
      "PASS — GitHub Dashboard WebView sent a native link to Scriptable.\n\n" +
      "Action: " + received.type + "\nMessage: " + received.message +
      "\n\nNo SQLite database was accessed."
    );
  } else {
    await showResult(
      "GEMIN DASHBOARD TEST V2",
      "Dashboard closed without a captured request. The test link was not activated."
    );
  }
} catch (error) {
  await showResult("GEMIN DASHBOARD TEST V2 ERROR", String(error) + "\n\nNo SQLite database was accessed.");
}

Script.complete();
