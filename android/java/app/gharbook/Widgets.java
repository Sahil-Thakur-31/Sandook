package app.gharbook;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.util.SizeF;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The two home screen widgets. The page hands over what is due (shared/widgets.ts) after every change, dates included,
 * so the list stays right from day to day without the app being open. A tick is kept in a file and shown at once; the
 * page applies it the next time any part of the app opens (src/phone/backend.ts).
 */
public class Widgets {
  /** Goes up with every change to the records, so a page in the background knows it is out of date. */
  static volatile long changes;
  private static final Object LOCK = new Object();
  private static final Class<?>[] ALL = { Due.class, Add.class };

  // Files ------------------------------------------------------------------------------------------
  private static File snapFile(Context c) { return new File(c.getFilesDir(), "widgets.json"); }
  private static File tapFile(Context c) { return new File(c.getFilesDir(), "taps.json"); }
  private static String text(File f) throws IOException { return new String(Files.readAllBytes(f.toPath()), "UTF-8"); }
  private static void put(File f, String text) throws IOException {
    File t = new File(f.getPath() + ".new");
    try (FileOutputStream o = new FileOutputStream(t)) { o.write(text.getBytes("UTF-8")); o.getFD().sync(); }
    if (!t.renameTo(f)) throw new IOException("Could not save the widgets");
  }
  static void save(Context c, String json) throws Exception { new JSONObject(json); synchronized (LOCK) { put(snapFile(c), json); } all(c); }
  static JSONArray taps(Context c) { synchronized (LOCK) { try { return new JSONArray(text(tapFile(c))); } catch (IOException | JSONException e) { return new JSONArray(); } } }
  static void tapsDone(Context c, int n) throws Exception { synchronized (LOCK) { JSONArray a = taps(c); for (int i = 0; i < n && a.length() > 0; i++) a.remove(0); put(tapFile(c), a.toString()); } }
  static boolean pin(Context c, String name) {
    AppWidgetManager m = AppWidgetManager.getInstance(c);
    for (Class<?> k : ALL) if (k.getSimpleName().equalsIgnoreCase(name)) return m.isRequestPinAppWidgetSupported() && m.requestPinAppWidget(new ComponentName(c, k), null, null);
    return false;
  }

  /** What there is to show, with the ticks that are still waiting already counted in. */
  static final class Data {
    final JSONObject s; final LocalDate day = LocalDate.now(); final String today = day.toString(); final Set<String> ticked = new HashSet<>();
    Data(Context c) {
      JSONObject o = null; synchronized (LOCK) { try { o = new JSONObject(text(snapFile(c))); } catch (IOException | JSONException e) { /* the app has not been opened yet */ } }
      s = o; for (JSONObject t : each(taps(c))) ticked.add(t.optString("key"));
    }
    List<JSONObject> due() { return each(s.optJSONArray("due")); }
    /** The same rules as calState in shared/logic.ts. */
    int state(JSONObject d) {
      if (ticked.contains(d.optString("key"))) return DONE;
      int n = d.optString("on").compareTo(today); return n < 0 ? d.optBoolean("passes") ? DONE : LATE : n == 0 ? NOW : NEXT;
    }
  }
  private static List<JSONObject> each(JSONArray a) { List<JSONObject> l = new ArrayList<>(); for (int i = 0; a != null && i < a.length(); i++) if (a.optJSONObject(i) != null) l.add(a.optJSONObject(i)); return l; }

  // Building blocks --------------------------------------------------------------------------------
  static final int LATE = 0, NOW = 1, NEXT = 2, DONE = 3;
  private static final String[] SAID = { "Late", "Today", "", "Done" };
  private static final int[] TEXT = { R.color.t_late, R.color.t_now, R.color.t_next, R.color.t_done };
  private static final int[] TILE = { R.drawable.d_late, R.drawable.d_now, R.drawable.d_next, R.drawable.d_done };
  private static final int[] PALE = { R.drawable.p_late, R.drawable.p_now, R.drawable.p_next, R.drawable.p_done };
  private static String date(String d, String as) { return LocalDate.parse(d).format(DateTimeFormatter.ofPattern(as, Locale.ENGLISH)); }
  private static final int KEEP = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
  private static PendingIntent sheet(Context c, String at) { return PendingIntent.getActivity(c, 0, SheetActivity.to(c, at), KEEP); }
  private static PendingIntent open(Context c, String route) { return PendingIntent.getActivity(c, 0, MainActivity.to(c, route), KEEP); }
  /** Something that is done here and now, without opening anything. */
  private static PendingIntent tick(Context c, String key) { return PendingIntent.getBroadcast(c, 0, new Intent(c, Act.class).setData(Uri.parse("gharbook:tick?" + Uri.encode(key))).putExtra("key", key), KEEP); }
  private static RemoteViews view(Context c, int layout) { return new RemoteViews(c.getPackageName(), layout); }
  private static void text(RemoteViews v, int id, String s) { v.setTextViewText(id, s); v.setViewVisibility(id, s == null || s.isEmpty() ? View.GONE : View.VISIBLE); }
  private static void color(RemoteViews v, int id, int color) { v.setColor(id, "setTextColor", color); }
  private static void back(RemoteViews v, int id, int drawable) { v.setInt(id, "setBackgroundResource", drawable); }
  private static void show(RemoteViews v, int id, boolean on) { v.setViewVisibility(id, on ? View.VISIBLE : View.GONE); }
  private static RemoteViews none(Context c, String title, String line, PendingIntent go) {
    RemoteViews v = view(c, R.layout.w_none); text(v, R.id.title, title); text(v, R.id.line, line); v.setOnClickPendingIntent(android.R.id.background, go); return v;
  }

  // Drawing and refreshing -------------------------------------------------------------------------
  abstract static class W extends AppWidgetProvider {
    abstract RemoteViews draw(Context c, Data d, float w, float h) throws Exception;
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { Data d = new Data(c); for (int id : ids) place(c, m, d, id); Clock.arm(c); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { place(c, m, new Data(c), id); }

    RemoteViews drawSafely(Context c, Data d, float w, float h) {
      try { return d.s == null ? none(c, "Gharbook", "Open the app once to fill this in", open(c, "")) : draw(c, d, w, h); }
      catch (Exception e) { Log.e("Gharbook", "Widget failed", e); return none(c, "Gharbook", "Tap to open", open(c, "")); }
    }
    /** One drawing for each size the home screen may give it, so turning the phone needs no new drawing. */
    void place(Context c, AppWidgetManager m, Data d, int id) {
      Bundle o = m.getAppWidgetOptions(id); List<SizeF> sizes = o.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES, SizeF.class);
      if (sizes == null || sizes.isEmpty()) {
        sizes = new ArrayList<>(); int w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT), W = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH), H = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
        if (w > 0 && h > 0) sizes.add(new SizeF(w, h)); if (W > 0 && H > 0 && (W != w || H != h)) sizes.add(new SizeF(W, H)); if (sizes.isEmpty()) sizes.add(new SizeF(250, 150));
      }
      Map<SizeF, RemoteViews> all = new HashMap<>(); for (SizeF s : sizes) if (all.size() < 6) all.put(s, drawSafely(c, d, s.getWidth(), s.getHeight()));
      m.updateAppWidget(id, all.size() == 1 ? all.values().iterator().next() : new RemoteViews(all));
    }
  }
  static W make(Class<?> k) { try { return (W) k.getDeclaredConstructor().newInstance(); } catch (ReflectiveOperationException e) { throw new IllegalStateException(e); } }
  private static int[] ids(Context c, Class<?> k) { return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, k)); }
  static void all(Context c) { Data d = null; for (Class<?> k : ALL) { int[] ids = ids(c, k); if (ids.length == 0) continue; if (d == null) d = new Data(c); W w = make(k); for (int id : ids) w.place(c, AppWidgetManager.getInstance(c), d, id); } }

  /** What is late changes at midnight, so everything is drawn again then, and when the clock or language is changed. */
  public static class Clock extends BroadcastReceiver {
    /** A sleeping phone is not woken for this: it happens as soon as the phone is next used. */
    static void arm(Context c) {
      long at = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli() + 3000;
      c.getSystemService(AlarmManager.class).setWindow(AlarmManager.RTC, at, 600000, PendingIntent.getBroadcast(c, 0, new Intent(c, Clock.class), KEEP));
    }
    @Override public void onReceive(Context c, Intent i) { all(c); for (Class<?> k : ALL) if (ids(c, k).length > 0) { arm(c); return; } }
  }

  /** Ticks a date off on the home screen itself, or takes the tick back while it is still waiting. */
  public static class Act extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
      String key = i.getStringExtra("key"); if (key == null) return;
      try { synchronized (LOCK) { put(tapFile(c), toggled(c, key).toString()); } changes++; } catch (Exception e) { Log.e("Gharbook", "Tap failed", e); }
      all(c);
    }
    private static JSONArray toggled(Context c, String key) throws JSONException {
      JSONArray t = taps(c); for (int n = 0; n < t.length(); n++) if (key.equals(t.getJSONObject(n).optString("key"))) { t.remove(n); return t; }
      for (JSONObject x : new Data(c).due()) if (key.equals(x.optString("key")) && !x.isNull("act") && !x.getJSONObject("act").optBoolean("ask")) return t.put(new JSONObject().put("key", key).put("day", LocalDate.now().toString()));
      return t;
    }
  }

  // What is due --------------------------------------------------------------------------------------
  private static RemoteViews row(Context c, Data d, JSONObject x, float w, float h) {
    RemoteViews v = view(c, R.layout.w_row); int s = d.state(x); String on = x.optString("on"), key = x.optString("key"), title = x.optString("title"); JSONObject act = x.optJSONObject("act");
    v.setViewLayoutHeight(R.id.row, h, TypedValue.COMPLEX_UNIT_DIP); back(v, R.id.date, TILE[s]); text(v, R.id.d, date(on, "d")); text(v, R.id.m, date(on, "MMM")); color(v, R.id.d, TEXT[s]); color(v, R.id.m, TEXT[s]);
    text(v, R.id.label, title); text(v, R.id.what, x.optString("label")); if (s == DONE) color(v, R.id.label, R.color.w_soft);
    // The colour of the date says the same, so the word is the first thing to go when there is little room.
    text(v, R.id.state, w >= 250 ? SAID[s] : ""); back(v, R.id.state, PALE[s]); color(v, R.id.state, TEXT[s]);
    // A row without a tick box keeps its place, so everything lines up.
    v.setViewVisibility(R.id.check, act != null ? View.VISIBLE : View.INVISIBLE);
    if (act != null) {
      boolean ticked = s == DONE, ask = act.optBoolean("ask");
      back(v, R.id.tick, ticked ? R.drawable.w_check_on : R.drawable.w_check); v.setImageViewResource(R.id.tick, ticked ? R.drawable.i_check : 0);
      v.setContentDescription(R.id.check, (ticked ? "Undo: " : act.optString("label") + ": ") + title);
      // Something still has to be filled in, such as the amount, so a small window opens for it.
      v.setOnClickPendingIntent(R.id.check, ask ? sheet(c, "do/" + x.optString("id") + "/" + act.optString("key")) : tick(c, key));
    }
    v.setOnClickPendingIntent(R.id.row, open(c, "r/" + x.optString("id"))); return v;
  }
  /** Late first, then today, then what comes next. */
  public static class Due extends W {
    @Override RemoteViews draw(Context c, Data d, float w, float h) {
      List<JSONObject> items = new ArrayList<>(); int late = 0, now = 0; for (JSONObject x : d.due()) { int s = d.state(x); if (s == DONE && !d.ticked.contains(x.optString("key"))) continue; if (s == LATE) late++; if (s == NOW) now++; items.add(x); }
      RemoteViews v = view(c, R.layout.w_list); boolean head = h >= 150 || items.isEmpty(); float room = h - 20 - (head ? 44 : 0); v.removeAllViews(R.id.rows);
      show(v, R.id.header, head); text(v, R.id.title, "Due"); text(v, R.id.sub, late > 0 ? late + " late" : now > 0 ? now + " today" : ""); color(v, R.id.sub, late > 0 ? R.color.t_late : R.color.w_soft);
      v.setOnClickPendingIntent(R.id.head, open(c, "")); v.setOnClickPendingIntent(R.id.plus, sheet(c, "add")); v.setContentDescription(R.id.plus, "Add");
      int n = Math.max(1, (int) (room / 44)); boolean more = items.size() > n && head && room >= 70; if (more) { room -= 22; n = Math.max(1, (int) (room / 44)); }
      n = Math.min(n, items.size()); show(v, R.id.rows, n > 0); show(v, R.id.empty, n == 0); text(v, R.id.empty_text, n == 0 ? "Nothing is due. Tap to add a bill, a policy or a warranty." : ""); if (n == 0) v.setOnClickPendingIntent(R.id.empty, sheet(c, "add"));
      text(v, R.id.more, more ? "+" + (items.size() - n) + " more" : ""); if (more) v.setOnClickPendingIntent(R.id.more, open(c, "calendar"));
      for (int i = 0; i < n; i++) v.addView(R.id.rows, row(c, d, items.get(i), w, Math.min(58, room / n)));
      return v;
    }
  }

  // Quick add ----------------------------------------------------------------------------------------
  public static class Add extends W {
    private static final int HOME = 0, MONEY = 1, PEOPLE = 2, VAULT = 3, APP = 4;
    private static final Object[][] FORMS = {
      { "snap", "Photo", R.drawable.i_camera, VAULT, "Photograph a bill or paper" }, { "add/pay", "Paid", R.drawable.i_indian_rupee, MONEY, "I paid a bill" }, { "add/serve", "Repair", R.drawable.i_wrench, HOME, "Something was repaired or serviced" }, { "find", "Search", R.drawable.i_search, APP, "Search" },
      { "add/thing", "Thing", R.drawable.i_washing_machine, HOME, "Add: Thing" }, { "add/bill", "Bill", R.drawable.i_receipt, MONEY, "Add: Bill" }, { "add/medicine", "Medicine", R.drawable.i_pill, PEOPLE, "Add: Medicine" }, { "add/health", "Health", R.drawable.i_heart_pulse, PEOPLE, "Add: Health record" },
      { "add/contact", "Contact", R.drawable.i_phone, PEOPLE, "Add: Contact" }, { "add/policy", "Policy", R.drawable.i_shield_check, MONEY, "Add: Policy" }, { "add/vehicle", "Vehicle", R.drawable.i_car, HOME, "Add: Vehicle" } };
    private static final Object[] EVERY = { "add", "All", R.drawable.i_layout_grid, APP, "All forms" };
    private static final int[] TILES = { R.drawable.t_home, R.drawable.t_money, R.drawable.t_people, R.drawable.t_vault, R.drawable.t_app }, TINT = { R.color.a_home, R.color.a_money, R.color.a_people, R.color.a_vault, R.color.w_accent };
    @Override RemoteViews draw(Context c, Data d, float w, float h) {
      int cols = Math.max(2, Math.min(6, (int) ((w - 16) / 58))), rows = Math.max(1, Math.min(4, (int) ((h - 16) / 66))); boolean words = (h - 16) / rows >= 60; int all = Math.min(cols * rows, FORMS.length + 1);
      RemoteViews v = view(c, R.layout.w_add); v.removeAllViews(R.id.rows);
      for (int r = 0, i = 0; r < rows && i < all; r++) {
        RemoteViews line = view(c, R.layout.w_add_row); line.removeAllViews(R.id.line);
        for (int k = 0; k < cols; k++, i++) {
          RemoteViews x = view(c, R.layout.w_add_one); if (i >= all) { x.setViewVisibility(R.id.one, View.INVISIBLE); line.addView(R.id.line, x); continue; }
          Object[] f = i == all - 1 ? EVERY : FORMS[i]; int area = (Integer) f[3];
          x.setImageViewResource(R.id.pic, (Integer) f[2]); back(x, R.id.pic, TILES[area]); x.setColorStateList(R.id.pic, "setImageTintList", TINT[area]); text(x, R.id.label, words ? (String) f[1] : "");
          x.setContentDescription(R.id.one, (String) f[4]); x.setOnClickPendingIntent(R.id.one, sheet(c, (String) f[0])); line.addView(R.id.line, x);
        }
        v.addView(R.id.rows, line);
      }
      return v;
    }
  }
}
