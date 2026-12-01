// GEMIN FINANCE — WEBVIEW TRANSPORT PROBE (LOAD-TIMEOUT BUILD)
// Read-only transport test. Does NOT open, read, or modify SQLite.
// Uses Request with a timeout before creating the WebView, so a network stall
// produces a visible error instead of leaving Scriptable's spinner running.

const DASHBOARD_URL = "https://bxm7.github.io/Gemin-finance-web/";
const LOAD_TIMEOUT_SECONDS = 25;

async function showResult(title, message) {
  const alert = new Alert();
  alert.title = title;
  alert.message = String(message);
  alert.addAction("OK");
  await alert.present();
}

try {
  const request = new Request(DASHBOARD_URL);
  request.timeoutInterval = LOAD_TIMEOUT_SECONDS;
  const html = await request.loadString();

  if (!html || html.length < 1000 || !/<html[\s>]/i.test(html)) {
    throw new Error("GitHub Pages returned an empty or invalid HTML document.");
  }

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

  await web.loadHTML(html, DASHBOARD_URL);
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

  if (transportError) {
    await showResult("GEMIN WEBVIEW TRANSPORT", "Intercepted navigation, but payload parsing failed:\n" + transportError);
  } else if (received) {
    await showResult(
      "GEMIN WEBVIEW TRANSPORT",
      "PASS — Scriptable intercepted the Dashboard request.\n\nAction: " +
      String(received.type || "unknown") + "\nPayload characters: " +
      JSON.stringify(received).length + "\n\nNo SQLite database was opened or changed."
    );
  } else {
    await showResult(
      "GEMIN WEBVIEW TRANSPORT",
      "The Dashboard opened, but no request was intercepted. Tap Connect DEV Database once inside the page."
    );
  }
} catch (error) {
  await showResult(
    "GEMIN WEBVIEW PROBE ERROR",
    "The probe stopped instead of waiting indefinitely.\n\n" +
    String(error) + "\n\nIf this is a timeout, GitHub Pages did not respond within " +
    LOAD_TIMEOUT_SECONDS + " seconds."
  );
}

Script.complete();
