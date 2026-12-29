package app.gharbook;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONObject;

/** One window showing the Gharbook page from inside the app. Nothing is loaded from the internet. */
public class MainActivity extends Activity {
  /** An address Google reserves for apps, so it never belongs to a real site. */
  static final String HOST = "appassets.androidplatform.net";
  WebView web; volatile boolean keyboard; Lock lock; private Bridge bridge; private volatile long seen = Widgets.changes; private ValueCallback<Uri[]> picking;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
    web = new WebView(this); bridge = new Bridge(this); lock = new Lock(this); show();
    // The page asks for this whenever its height changes, to keep the bottom bar under the keyboard.
    getWindow().getDecorView().setOnApplyWindowInsetsListener((v, i) -> {
      boolean open = i.getInsets(WindowInsets.Type.ime()).bottom > 0;
      if (open != keyboard) { keyboard = open; web.evaluateJavascript("window.gharbookKeyboard && gharbookKeyboard()", null); }
      return v.onApplyWindowInsets(i);
    });
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setSupportMultipleWindows(false);
    web.addJavascriptInterface(bridge, "Android");
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return HOST.equals(r.getUrl().getHost()) ? answer(r.getUrl()) : null; }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (HOST.equals(u.getHost())) return false;
        String scheme = String.valueOf(u.getScheme());
        if (scheme.matches("https?|mailto|tel")) try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { say("No app on this phone opens this link", true); }
        return true;
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
        if (picking != null) picking.onReceiveValue(null);
        picking = done;
        String[] types = p.getAcceptTypes(); String type = types.length > 0 && types[0].contains("/") ? types[0] : "*/*";
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
        try { startActivityForResult(i, 1); } catch (ActivityNotFoundException e) { picking = null; return false; }
        return true;
      }
    });
    web.loadUrl(address());
  }

  /** A widget may name the page to open. Anything that does not look like one of the app's own pages is ignored. */
  static Intent to(Context c, String route) { return new Intent(c, MainActivity.class).setData(Uri.parse("gharbook:app?" + Uri.encode(route))).putExtra("go", route).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); }
  private static String route(Intent i) { String s = i.getStringExtra("go"); return s != null && s.matches("[\\w/-]{0,80}") ? s : null; }
  protected String address() { String go = route(getIntent()); return "https://" + HOST + "/" + (go == null ? "" : "#/" + go); }
  protected void show() { web.setBackgroundColor(getColor(R.color.page)); setContentView(web); }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); String go = route(i); if (go != null) web.evaluateJavascript("location.hash = " + JSONObject.quote("#/" + go), null); }
  @Override protected void onStart() { super.onStart(); lock.start(); }
  @Override protected void onStop() { lock.stop(); super.onStop(); }
  /** Something was saved from a widget while this page was in the background. */
  @Override protected void onResume() { super.onResume(); if (seen != Widgets.changes) { saw(); web.evaluateJavascript("window.gharbookRefresh && gharbookRefresh()", null); } }
  void saw() { seen = Widgets.changes; }

  private WebResourceResponse answer(Uri u) {
    try {
      List<String> p = u.getPathSegments();
      if (p.size() == 2 && p.get(0).equals("files")) {
        String[] m = bridge.mime(p.get(1)).split("; *charset=");
        // As on the computer: only types that cannot run anything are shown.
        if (!m[0].matches("application/pdf|image/(png|jpeg|webp|gif)|text/plain")) return reply(404, "text/plain", null, new ByteArrayInputStream(new byte[0]));
        return reply(200, m[0], m.length > 1 ? m[1] : null, new FileInputStream(bridge.document(p.get(1))));
      }
      if (p.size() == 3 && p.get(0).equals("pdf")) return reply(200, "image/png", null, new ByteArrayInputStream(bridge.pdfPage(p.get(1), Integer.parseInt(p.get(2)))));
      // The photo that was just taken. The page saves it like any other file.
      if (p.size() == 1 && p.get(0).equals("shot.jpg")) return reply(200, "image/jpeg", null, new FileInputStream(photo(this)));
      String path = p.isEmpty() ? "index.html" : String.join("/", p), ext = path.substring(path.lastIndexOf('.') + 1);
      String type = ext.equals("html") ? "text/html" : ext.equals("js") ? "text/javascript" : ext.equals("css") ? "text/css" : ext.equals("svg") ? "image/svg+xml" : ext.equals("woff2") ? "font/woff2" : ext.equals("woff") ? "font/woff" : "application/octet-stream";
      return reply(200, type, type.startsWith("text/") ? "utf-8" : null, getAssets().open("www/" + path));
    } catch (Exception e) { return reply(404, "text/plain", null, new ByteArrayInputStream(new byte[0])); }
  }
  private static WebResourceResponse reply(int status, String type, String charset, InputStream body) {
    Map<String, String> h = new HashMap<>();
    h.put("X-Content-Type-Options", "nosniff"); h.put("Cache-Control", "no-cache");
    if (type.equals("text/html")) h.put("Content-Security-Policy", "default-src 'self'; connect-src 'self' blob:; img-src 'self' blob: data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-src 'self'; object-src 'none'; base-uri 'none'");
    return new WebResourceResponse(type, charset, status, status == 200 ? "OK" : "Not Found", h, body);
  }

  /** Shows a message in the page's own style. */
  void say(String text, boolean bad) { runOnUiThread(() -> web.evaluateJavascript("dispatchEvent(new CustomEvent('gharbook-toast', { detail: { text: " + JSONObject.quote(text) + ", bad: " + bad + " } }))", null)); }
  /** Tells the page something as an event. The detail is JavaScript, so only fixed words and numbers go in. */
  void tell(String event, String detail) { runOnUiThread(() -> web.evaluateJavascript("dispatchEvent(new CustomEvent('" + event + "', { detail: " + detail + " }))", null)); }

  /** The camera app writes the photo to one file in the cache. The answer reaches the page as a gharbook-photo event. */
  static File photo(Context c) { return new File(c.getCacheDir(), "camera/photo.jpg"); }
  void photograph() {
    if (lock.covered()) { lock.then = this::photograph; return; }
    File f = photo(this); f.getParentFile().mkdirs(); f.delete();
    Uri u = new Uri.Builder().scheme("content").authority(getPackageName() + ".files").appendPath("photo.jpg").build();
    Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, u).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION); i.setClipData(ClipData.newRawUri("", u));
    try { startActivityForResult(i, 2); } catch (ActivityNotFoundException e) { say("No camera app was found on this phone", true); tell("gharbook-photo", "false"); }
  }
  void askToNotify() { getSharedPreferences("remind", MODE_PRIVATE).edit().putBoolean("asked", true).apply(); requestPermissions(new String[] { android.Manifest.permission.POST_NOTIFICATIONS }, 3); }
  @Override public void onRequestPermissionsResult(int code, String[] names, int[] got) { super.onRequestPermissionsResult(code, names, got); if (code == 3) tell("gharbook-notify", String.valueOf(Reminders.allowed(this))); }

  void bars(boolean dark) {
    getWindow().setStatusBarColor(dark ? 0xFF0D1412 : 0xFFF3F6F4); getWindow().setNavigationBarColor(dark ? 0xFF141C19 : 0xFFFFFFFF);
    int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
    getWindow().getInsetsController().setSystemBarsAppearance(dark ? 0 : light, light);
  }
  @Override protected void onActivityResult(int code, int result, Intent data) {
    if (code == 2) tell("gharbook-photo", String.valueOf(result == RESULT_OK && photo(this).length() > 0));
    if (code != 1 || picking == null) return;
    Uri[] out = null;
    if (result == RESULT_OK && data != null) {
      if (data.getClipData() != null) { out = new Uri[data.getClipData().getItemCount()]; for (int i = 0; i < out.length; i++) out[i] = data.getClipData().getItemAt(i).getUri(); }
      else if (data.getData() != null) out = new Uri[] { data.getData() };
    }
    picking.onReceiveValue(out); picking = null;
  }
  @Override public void onBackPressed() {
    if (lock.covered()) { moveTaskToBack(true); return; }
    web.evaluateJavascript("!!(window.gharbookBack && gharbookBack())", used -> { if ("true".equals(used)) return; if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); });
  }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
