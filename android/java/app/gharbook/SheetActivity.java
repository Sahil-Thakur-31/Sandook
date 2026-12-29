package app.gharbook;

import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.widget.FrameLayout;

/** The small window a widget opens: one form or one question over the home screen. src/sheet.tsx draws it. */
public class SheetActivity extends MainActivity {
  static Intent to(Context c, String at) { return new Intent(c, SheetActivity.class).setData(Uri.parse("gharbook:sheet?" + Uri.encode(at))).putExtra("at", at).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); }
  private static String at(Intent i) { String s = i.getStringExtra("at"); return s != null && s.length() < 300 ? s : "add"; }

  @Override protected String address() { return "https://" + HOST + "/?sheet=" + Uri.encode(at(getIntent())); }
  @Override protected void show() {
    // The dimmed home screen is there from the first moment. The page adds the form once it is ready.
    FrameLayout f = new FrameLayout(this); f.setBackgroundColor(0x80081210); f.addView(web); setContentView(f);
    web.setBackgroundColor(Color.TRANSPARENT);
  }
  @Override void bars(boolean dark) { }
  /** Another widget was tapped while this window is open. A form that is being filled in stays. */
  @Override protected void onNewIntent(Intent i) {
    if (at(i).equals(at(getIntent()))) return;
    web.evaluateJavascript("!!(window.gharbookBusy && gharbookBusy())", busy -> {
      if ("true".equals(busy)) say("Save or close this form first", false); else { setIntent(i); web.loadUrl(address()); }
    });
  }
  @Override public void onBackPressed() { if (lock.covered()) { finish(); return; } web.evaluateJavascript("!!(window.gharbookBack && gharbookBack())", used -> { if (!"true".equals(used)) finish(); }); }
}
