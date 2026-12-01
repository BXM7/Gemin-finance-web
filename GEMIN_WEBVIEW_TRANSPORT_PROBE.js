// GEMIN FINANCE — NETWORK ISOLATION TEST
// This test does NOT create a WebView and does NOT access SQLite.
// It checks only whether Scriptable can download the GitHub Pages HTML.

const URL_TO_TEST = "https://bxm7.github.io/Gemin-finance-web/";
const TIMEOUT_SECONDS = 15;

async function showMessage(title, message) {
  const alert = new Alert();
  alert.title = title;
  alert.message = String(message);
  alert.addAction("OK");
  await alert.present();
}

await showMessage(
  "GEMIN NETWORK TEST",
  "Test started. After you tap OK, Scriptable will request the GitHub Pages HTML. No database will be opened."
);

try {
  const request = new Request(URL_TO_TEST);
  request.timeoutInterval = TIMEOUT_SECONDS;
  const html = await request.loadString();

  const statusCode =
    request.response && request.response.statusCode != null
      ? String(request.response.statusCode)
      : "not reported";

  await showMessage(
    "GEMIN NETWORK TEST RESULT",
    "Download completed.\n\nHTTP status: " + statusCode +
    "\nHTML characters: " + String(html || "").length +
    "\nContains GEMIN dashboard: " +
    String(String(html || "").includes("GEMIN")) +
    "\n\nThis test did not open WebView or SQLite."
  );
} catch (error) {
  await showMessage(
    "GEMIN NETWORK TEST FAILED",
    "Scriptable could not download GitHub Pages.\n\n" +
    String(error) +
    "\n\nNo WebView or SQLite was used."
  );
}

Script.complete();
