// GEMIN FINANCE — MINIMAL WEBVIEW TRANSPORT TEST
// Tests only Scriptable WebView + custom URL interception.
// No internet request. No GitHub page. No SQLite access.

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

const html = `
<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
body{font-family:-apple-system;padding:24px;background:#10182b;color:white}
button{width:100%;padding:18px;border:0;border-radius:12px;background:#35c995;color:#061b16;font-size:17px;font-weight:bold}
p{line-height:1.5;color:#cbd5e1}
</style>
</head>
<body>
<h2>GEMIN WebView Test</h2>
<p>Tap the button once. This sends a harmless test message to Scriptable.</p>
<button onclick="location.href='gemin-transfer://submit?data='+encodeURIComponent(JSON.stringify({type:'TRANSPORT_PROBE',message:'hello from WebView'}))">SEND TEST MESSAGE</button>
</body>
</html>
`;

try {
  await web.loadHTML(html);
  await web.present(true);

  const alert = new Alert();
  alert.title = "GEMIN WEBVIEW TEST";
  if (parseError) {
    alert.message = "FAIL — URL intercepted but parsing failed:\n" + parseError;
  } else if (received) {
    alert.message =
      "PASS — WebView sent a message to Scriptable.\n\n" +
      "Type: " + received.type + "\n" +
      "Message: " + received.message + "\n\n" +
      "No database was accessed.";
  } else {
    alert.message =
      "No message was received. The WebView closed without a test request.";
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
