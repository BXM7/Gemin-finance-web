// GEMIN FINANCE — MINIMAL WEBVIEW TRANSPORT TEST V2
// Tests native link navigation interception instead of JavaScript location.href.
// No internet request. No SQLite access.

const web = new WebView();
let received = null;
let parseError = null;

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

const payload = encodeURIComponent(JSON.stringify({
  type: "TRANSPORT_PROBE",
  message: "hello from native link"
}));
const html = `
<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
body{font-family:-apple-system;padding:24px;background:#10182b;color:white}
a{display:block;text-align:center;text-decoration:none;padding:20px;border-radius:14px;background:#35c995;color:#061b16;font-size:17px;font-weight:bold}
p{line-height:1.5;color:#cbd5e1}
#state{margin-top:18px;color:#ffd479}
</style></head><body>
<h2>GEMIN WebView Test V2</h2>
<p>Tap the green link once. This uses a native link, not JavaScript navigation.</p>
<a href="gemin-transfer://submit?data=${payload}">SEND TEST MESSAGE</a>
<p id="state">Waiting for link tap…</p>
</body></html>
`;

try {
  await web.loadHTML(html);
  await web.present(true);

  const alert = new Alert();
  alert.title = "GEMIN WEBVIEW TEST V2";
  if (parseError) {
    alert.message = "INTERCEPTED, BUT PARSE FAILED:\n" + parseError;
  } else if (received) {
    alert.message =
      "PASS — Scriptable intercepted the native link.\n\n" +
      "Type: " + received.type + "\nMessage: " + received.message +
      "\n\nNo database was accessed.";
  } else {
    alert.message =
      "No custom URL was intercepted. The WebView was closed without a captured request.";
  }
  alert.addAction("OK");
  await alert.present();
} catch (error) {
  const alert = new Alert();
  alert.title = "GEMIN WEBVIEW TEST ERROR";
  alert.message = String(error);
  alert.addAction("OK");
  await alert.present();
}

Script.complete();
