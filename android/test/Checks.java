package app.gharbook;

import android.app.Dialog;
import android.appwidget.AppWidgetHost;
import android.appwidget.AppWidgetHostView;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.os.Bundle;
import android.util.Base64;
import android.util.SizeF;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import java.io.ByteArrayOutputStream;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.FutureTask;
import org.json.JSONArray;
import org.json.JSONObject;

/** Checks for the widgets and reminders. Only built into the test app (npm run phone -- --test), never into the real one. */
public class Checks {
  private static AppWidgetHost host; private static final Map<String, AppWidgetHostView> placed = new HashMap<>();

  static Object run(MainActivity a, String what, JSONArray x) throws Exception {
    switch (what) {
      case "widgetShot": return on(a, () -> shot(a, x.getString(0), x.getInt(1), x.getInt(2), x.getBoolean(3)));
      case "widgetAct": a.sendBroadcast(new Intent(a, Widgets.Act.class).putExtra("key", x.getString(0))); return null;
      // Reminders at a made-up time, so a week can be checked in a moment. Each step is [what, time, json?].
      case "remind": {
        JSONArray out = new JSONArray(), steps = x.getJSONArray(0); a.getSharedPreferences("remind", 0).edit().remove("morning").remove("evening").commit();
        for (int i = 0; i < steps.length(); i++) {
          JSONArray s = steps.getJSONArray(i); LocalDateTime now = LocalDateTime.parse(s.getString(1)); String w = s.getString(0);
          if (w.equals("save")) { Reminders.save(a, s.getString(2), now); out.put("saved"); }
          else if (w.equals("next")) out.put(String.valueOf(Reminders.next(a, now)));
          else { JSONObject m = Reminders.due(a, w.equals("evening"), now); out.put(m == null ? "nothing" : m.getString("title") + " | " + m.getJSONArray("lines").join(" | ")); }
        }
        return out;
      }
      case "notice": { android.app.Notification n = Reminders.build(a, 9, x.getJSONObject(0)); return new JSONArray().put(n.extras.getCharSequence("android.title")).put(n.extras.getCharSequence("android.text")).put(n.visibility).put(n.publicVersion.extras.getCharSequence("android.title")); }
      case "wake": a.sendBroadcast(new Intent(a, Reminders.Wake.class).setAction(x.getString(0))); return null;
      case "forget": a.getSharedPreferences("remind", 0).edit().putString("morning", x.getString(0)).commit(); return null;
      case "shown": { JSONArray out = new JSONArray(); for (android.service.notification.StatusBarNotification n : a.getSystemService(android.app.NotificationManager.class).getActiveNotifications()) out.put(n.getId() + ": " + n.getNotification().extras.getCharSequence("android.title")); return out; }
      case "sheet": a.startActivity(SheetActivity.to(a, x.getString(0))); return null;
      // Needs: adb shell appwidget grantbind --package app.gharbook.test --user 0
      case "hostPlace": return on(a, () -> place(a, x.getString(0), x.getInt(1), x.getInt(2)));
      case "hostShot": return on(a, () -> { View v = placed.get(x.getString(0)); return picture(v, v.getWidth(), v.getHeight()); });
      case "hostTap": return on(a, () -> { List<View> l = new ArrayList<>(); find(placed.get(x.getString(0)), a.getResources().getIdentifier(x.getString(1), "id", a.getPackageName()), l); return l.size() > x.optInt(2) && l.get(x.optInt(2)).performClick(); });
      case "hostEnd": return on(a, () -> { if (host != null) { host.stopListening(); host.deleteHost(); host = null; placed.clear(); } return null; });
      default: throw new IllegalArgumentException("Unknown request " + what);
    }
  }
  private static <T> T on(MainActivity a, Callable<T> c) throws Exception { FutureTask<T> f = new FutureTask<>(c); a.runOnUiThread(f); return f.get(); }
  private static void find(View v, int id, List<View> out) { if (v.getId() == id && v.getVisibility() == View.VISIBLE) out.add(v); if (v instanceof ViewGroup) for (int i = 0; i < ((ViewGroup) v).getChildCount(); i++) find(((ViewGroup) v).getChildAt(i), id, out); }
  private static String picture(View v, int w, int h) { Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); v.draw(new Canvas(b)); ByteArrayOutputStream o = new ByteArrayOutputStream(); b.compress(Bitmap.CompressFormat.PNG, 100, o); return Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP); }

  /** A picture of one widget at a size in dp. */
  private static String shot(MainActivity a, String name, int w, int h, boolean dark) throws Exception {
    Configuration g = new Configuration(a.getResources().getConfiguration()); g.uiMode = (g.uiMode & ~Configuration.UI_MODE_NIGHT_MASK) | (dark ? Configuration.UI_MODE_NIGHT_YES : Configuration.UI_MODE_NIGHT_NO);
    Context c = a.createConfigurationContext(g); float k = c.getResources().getDisplayMetrics().density; int W = Math.round(w * k), H = Math.round(h * k);
    View v = Widgets.make(Class.forName("app.gharbook.Widgets$" + name)).drawSafely(c, new Widgets.Data(c), w, h).apply(c, new FrameLayout(c));
    v.measure(View.MeasureSpec.makeMeasureSpec(W, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(H, View.MeasureSpec.EXACTLY)); v.layout(0, 0, W, H); return picture(v, W, H);
  }
  /** Places a real widget the way a home screen does, in a window of the test app. */
  private static boolean place(MainActivity a, String name, int w, int h) {
    AppWidgetManager m = AppWidgetManager.getInstance(a); if (host == null) { host = new AppWidgetHost(a, 77); host.startListening(); }
    int id = host.allocateAppWidgetId(); Bundle o = new Bundle(); ArrayList<SizeF> s = new ArrayList<>(); s.add(new SizeF(w, h)); s.add(new SizeF(w * 1.6f, h * .7f)); o.putParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES, s);
    if (!m.bindAppWidgetIdIfAllowed(id, new ComponentName(a, "app.gharbook.Widgets$" + name), o)) return false;
    AppWidgetHostView v = host.createView(a.getApplicationContext(), id, m.getAppWidgetInfo(id)); v.setPadding(0, 0, 0, 0); placed.put(name, v);
    float k = a.getResources().getDisplayMetrics().density; Dialog d = new Dialog(a); FrameLayout f = new FrameLayout(a); f.addView(v, Math.round(w * k), Math.round(h * k)); d.setContentView(f); d.show(); return true;
  }
}
