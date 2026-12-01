// GEMIN FINANCE — ONE-TIME SCRIPTABLE BRIDGE LOADER
// Create a NEW Scriptable script named exactly: GEMIN_WEB_BRIDGE
// The complete bridge logic is maintained in this GitHub repository.

const BRIDGE_SOURCE_URL = "https://raw.githubusercontent.com/BXM7/Gemin-finance-web/main/GEMIN_WEB_BRIDGE_CORE.js?v=9b8e76efdf84a94ed649b0a0ace6494082086d6d";

async function showBridgeLoaderError(message) {
  const a = new Alert();
  a.title = "GEMIN FINANCE BRIDGE";
  a.message = String(message);
  a.addAction("OK");
  await a.present();
}

try {
  const request = new Request(BRIDGE_SOURCE_URL);
  request.timeoutInterval = 30;
  const source = await request.loadString();

  if (!source.includes("GEMIN WEB BRIDGE — BUILD 01") ||
      !source.includes("END GEMIN WEB BRIDGE BUILD 01")) {
    throw new Error("The bridge source could not be verified. No database action was run.");
  }

  const createRunner = new Function(
    "return (async function(){\n" + source + "\n});"
  );
  const runBridge = createRunner();
  await runBridge();

} catch (error) {
  await showBridgeLoaderError(
    "Could not load or run the local DEV bridge.\n\n" +
    String(error) +
    "\n\nNo database migration or transaction was started by this loader."
  );
}
