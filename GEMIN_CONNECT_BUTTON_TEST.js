// GEMIN FINANCE — REAL CONNECT BUTTON TRANSPORT TEST
// Loads the actual GitHub Pages Dashboard with its existing scripts.
// Intercepts the existing Connect DEV Database Scriptable URL before it launches.
// Parses the STATUS action locally. Does NOT run the bridge or access SQLite.

const DASHBOARD_URL = "https://bxm7.github.io/Gemin-finance-web/";
const TIMEOUT_SECONDS = 25;

async function showResult(title, message) {
  const alert = new Alert();
  alert.title = title;
  alert.message = String(message);
  alert.addAction("OK");
  await alert.present();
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
        const query = url.split("?")[1] || "";
        const params = new URLSearchParams(query);
        const raw = params.get("geminAction");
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
    await showResult("GEMIN CONNECT BUTTON TEST", "The Connect button was intercepted, but its action could not be parsed:\n" + parseError);
  } else if (capturedAction) {
    await showResult(
      "GEMIN CONNECT BUTTON TEST",
      "PASS — The real Dashboard Connect button sent its action to Scriptable.\n\n" +
      "Action type: " + String(capturedAction.type) +
      "\nAction JSON: " + JSON.stringify(capturedAction) +
      "\nCaptured URL characters: " + capturedURL.length +
      "\n\nThe bridge was NOT launched and SQLite was NOT accessed."
    );
  } else {
    await showResult(
      "GEMIN CONNECT BUTTON TEST",
      "No Connect DEV Database request was captured. Close the Dashboard only after tapping its Connect DEV Database button once."
    );
  }
} catch (error) {
  await showResult("GEMIN CONNECT BUTTON TEST ERROR", String(error) + "\n\nNo SQLite database was accessed.");
}

Script.complete();
