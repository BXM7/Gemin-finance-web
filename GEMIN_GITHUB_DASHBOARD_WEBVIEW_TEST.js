// GEMIN FINANCE — GITHUB DASHBOARD WEBVIEW TEST V3
// Loads the real Dashboard HTML/CSS but removes all scripts and external modules.
// This isolates WebView rendering from Supabase, SQLite WASM, and app JavaScript.
// Adds a native custom-URL link to test Scriptable interception.
// No SQLite access or writes.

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
  if (!html || html.length < 1000) throw new Error("GitHub Pages returned an empty document.");

  const originalLength = html.length;
  // Remove all inline, external, and module scripts. Keep original Dashboard markup and CSS.
  html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "");
  html = html.replace(/<script\b[^>]*\/\s*>/gi, "");

  const payload = encodeURIComponent(JSON.stringify({
    type: "DASHBOARD_HTML_TRANSPORT_PROBE",
    message: "Script-free GitHub Dashboard HTML"
  }));

  const panel = `
<div style="position:fixed;z-index:2147483647;top:12px;left:12px;right:12px;padding:12px;background:#35c995;color:#061b16;border-radius:14px;font: bold 15px -apple-system;text-align:center;box-shadow:0 4px 18px #0008">
<a style="display:block;color:#061b16;text-decoration:none;padding:8px" href="gemin-transfer://submit?data=${payload}">SCRIPTABLE TRANSPORT TEST — TAP HERE</a>
</div>`;

  const bodyAt = html.toLowerCase().indexOf("<body");
  if (bodyAt < 0) throw new Error("Dashboard body tag was not found.");
  const bodyEnd = html.indexOf(">", bodyAt);
  if (bodyEnd < 0) throw new Error("Dashboard body tag is incomplete.");
  html = html.slice(0, bodyEnd + 1) + panel + html.slice(bodyEnd + 1);

  const web = new WebView();
  web.shouldAllowRequest = navigation => {
    const url = String(navigation.url || "");
    const prefix = "gemin-transfer://submit?data=";
    if (url.startsWith(prefix)) {
      try { received = JSON.parse(decodeURIComponent(url.slice(prefix.length))); }
      catch (error) { parseError = String(error); }
      return false;
    }
    return true;
  };

  await web.loadHTML(html);
  await web.present(true);

  if (parseError) {
    await showResult("GEMIN DASHBOARD TEST V3", "Intercepted, but payload parsing failed:\n" + parseError);
  } else if (received) {
    await showResult(
      "GEMIN DASHBOARD TEST V3",
      "PASS — Scriptable received a native link from the real Dashboard HTML.\n\n" +
      "Action: " + received.type + "\nMessage: " + received.message +
      "\nOriginal HTML: " + originalLength + " characters" +
      "\nAfter removing scripts: " + html.length + " characters" +
      "\n\nNo Dashboard JavaScript or SQLite was run."
    );
  } else {
    await showResult(
      "GEMIN DASHBOARD TEST V3",
      "The HTML view closed without a captured request.\n\n" +
      "Original HTML: " + originalLength + " characters" +
      "\nAfter removing scripts: " + html.length + " characters"
    );
  }
} catch (error) {
  await showResult("GEMIN DASHBOARD TEST V3 ERROR", String(error) + "\n\nNo SQLite database was accessed.");
}

Script.complete();
