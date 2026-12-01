// GEMIN FINANCE — WEBVIEW TRANSPORT PROBE
// Read-only transport test. Does NOT open, read, or modify SQLite.
// Run this Scriptable script to test GitHub Pages -> Scriptable WebView navigation interception.

const DASHBOARD_URL = "https://bxm7.github.io/Gemin-finance-web/";
const web = new WebView();
let received = null;
let transportError = null;

web.shouldAllowRequest = request => {
  const url = String(request.url || "");
  const prefix = "gemin-transfer://submit?data=";
  if (url.startsWith(prefix)) {
    try {
      received = JSON.parse(decodeURIComponent(url.slice(prefix.length)));
    } catch (error) {
      transportError = String(error);
    }
    return false;
  }
  return true;
};

try {
  await web.loadURL(DASHBOARD_URL);
  await web.evaluateJavaScript(`
    (() => {
      window.GeminDB = {
        dispatch(action) {
          window.location.href =
            "gemin-transfer://submit?data=" +
            encodeURIComponent(JSON.stringify(action));
          return Promise.resolve({ok:true, type:"TRANSPORT_PROBE"});
        },
        get storageDescription() { return "Scriptable WebView transport probe"; }
      };
      const status = document.getElementById("geminBridgeStatus");
      if (status) status.textContent = "Transport probe active · tap Connect DEV Database";
      return true;
    })()
  `, true);
  await web.present(true);

  const alert = new Alert();
  alert.title = "GEMIN WEBVIEW TRANSPORT";
  if (transportError) {
    alert.message = "URL interception ran, but payload parsing failed:\n" + transportError;
  } else if (received) {
    alert.message =
      "PASS — Scriptable intercepted the Dashboard request.\n\n" +
      "Action: " + String(received.type || "unknown") + "\n" +
      "Payload characters: " + JSON.stringify(received).length + "\n\n" +
      "No SQLite database was opened or changed.";
  } else {
    alert.message =
      "No request was intercepted.\n\n" +
      "Open the Dashboard and tap Connect DEV Database to run the probe.";
  }
  alert.addAction("OK");
  await alert.present();
} catch (error) {
  const alert = new Alert();
  alert.title = "GEMIN WEBVIEW TRANSPORT ERROR";
  alert.message = String(error);
  alert.addAction("OK");
  await alert.present();
}
Script.complete();
