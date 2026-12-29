package app.gharbook;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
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
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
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
 * The home screen widgets. The page hands over what they show (shared/widgets.ts) after every change, dates included,
 * so they stay right from day to day without the app being open. A tap that changes a record is kept in a file and shown
 * at once; the page applies it the next time any part of the app opens (src/phone/backend.ts).
 */
public class Widgets {
  /** Goes up with every change to the records, so a page in the background knows it is out of date. */
  static volatile long changes;
  private static final Object LOCK = new Object();
  private static final Class<?>[] ALL = { Next.class, Today.class, Month.class, Add.class, Study.class, Revise.class, Jobs.class };

  // Files ------------------------------------------------------------------------------------------
  private static File snapFile(Context c) { return new File(c.getFilesDir(), "widgets.json"); }
  private static File tapFile(Context c) { return new File(c.getFilesDir(), "taps.json"); }
  private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("widgets", Context.MODE_PRIVATE); }
  private static void put(File f, String text) throws IOException {
    File t = new File(f.getPath() + ".new");
    try (FileOutputStream o = new FileOutputStream(t)) { o.write(text.getBytes("UTF-8")); o.getFD().sync(); }
    if (!t.renameTo(f)) throw new IOException("Could not save the widgets");
  }
  static void save(Context c, String json) throws Exception { new JSONObject(json); synchronized (LOCK) { put(snapFile(c), json); } all(c); }
  static JSONArray taps(Context c) { synchronized (LOCK) { try { return new JSONArray(new String(Files.readAllBytes(tapFile(c).toPath()), "UTF-8")); } catch (IOException | JSONException e) { return new JSONArray(); } } }
  static void tapsDone(Context c, int n) throws Exception { synchronized (LOCK) { JSONArray a = taps(c); for (int i = 0; i < n && a.length() > 0; i++) a.remove(0); put(tapFile(c), a.toString()); } }
  static void studySaved(Context c) { prefs(c).edit().remove("kept").apply(); update(c, Study.class); }
  static boolean pin(Context c, String name) {
    AppWidgetManager m = AppWidgetManager.getInstance(c);
    for (Class<?> k : ALL) if (k.getSimpleName().equalsIgnoreCase(name)) return m.isRequestPinAppWidgetSupported() && m.requestPinAppWidget(new ComponentName(c, k), null, null);
    return false;
  }

  /** What there is to show, with the taps that are still waiting already counted in. */
  static final class Data {
    final JSONObject s; final JSONArray taps; final LocalDate day = LocalDate.now(); final String today = day.toString();
    final Set<String> ticked = new HashSet<>(), graded = new HashSet<>();
    Data(Context c) {
      JSONObject o = null; synchronized (LOCK) { try { o = new JSONObject(new String(Files.readAllBytes(snapFile(c).toPath()), "UTF-8")); } catch (IOException | JSONException e) { /* the app has not been opened yet */ } }
      s = o; taps = taps(c);
      for (JSONObject t : each(taps)) if (t.has("grade")) graded.add(t.optString("id")); else ticked.add(t.optString("key"));
    }
    List<JSONObject> list(String k) { return each(s.optJSONArray(k)); }
    /** The same rules as calState in shared/logic.ts. */
    int state(JSONObject d) {
      if (d.optBoolean("done") || ticked.contains(d.optString("key"))) return DONE;
      String on = str(d, "on"), end = str(d, "end");
      if ((end == null ? on : end).compareTo(today) < 0) return d.optBoolean("passes") ? DONE : LATE;
      return on.compareTo(today) <= 0 ? NOW : d.optBoolean("maybe") ? MAYBE : NEXT;
    }
  }
  private static List<JSONObject> each(JSONArray a) { List<JSONObject> l = new ArrayList<>(); for (int i = 0; a != null && i < a.length(); i++) l.add(a.optJSONObject(i)); return l; }
  private static String str(JSONObject o, String k) { return o.isNull(k) ? null : o.optString(k); }

  // Words and colours ------------------------------------------------------------------------------
  static final int LATE = 0, NOW = 1, NEXT = 2, MAYBE = 3, DONE = 4;
  private static final String[] SAID = { "Overdue", "Today", "Upcoming", "Tentative", "Done" };
  private static final int[] TEXT = { R.color.t_late, R.color.t_now, R.color.t_next, R.color.t_maybe, R.color.t_done };
  private static final int[] TILE = { R.drawable.d_late, R.drawable.d_now, R.drawable.d_next, R.drawable.d_maybe, R.drawable.d_done };
  private static final int[] PALE = { R.drawable.p_late, R.drawable.p_now, R.drawable.p_next, R.drawable.p_maybe, R.drawable.p_done };
  private static final int[] BADGE = { R.drawable.c_late, R.drawable.c_now, R.drawable.c_next, R.drawable.c_maybe, R.drawable.c_done };
  private static final int[] MIXED = { R.drawable.m_late, R.drawable.m_now, R.drawable.m_next, R.drawable.m_maybe, R.drawable.m_done };
  private static final int[] ON = { R.color.on_s, R.color.on_now, R.color.on_s, R.color.t_maybe, R.color.t_done };
  private static String date(LocalDate d, String as) { return d.format(DateTimeFormatter.ofPattern(as, Locale.ENGLISH)); }
  private static String date(String d, String as) { return date(LocalDate.parse(d), as); }
  private static String time(String t) { int h = Integer.parseInt(t.substring(0, 2)); return (h % 12 == 0 ? 12 : h % 12) + ":" + t.substring(3, 5) + (h < 12 ? " am" : " pm"); }
  private static String minutes(long m) { return m < 60 ? m + " min" : m / 60 + " h" + (m % 60 == 0 ? "" : " " + m % 60 + " min"); }

  // Building blocks --------------------------------------------------------------------------------
  private static final int KEEP = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
  private static PendingIntent sheet(Context c, String at) { return PendingIntent.getActivity(c, 0, SheetActivity.to(c, at), KEEP); }
  private static PendingIntent open(Context c, String route) { return PendingIntent.getActivity(c, 0, MainActivity.to(c, route), KEEP); }
  /** Something that is done here and now, without opening anything. */
  private static PendingIntent act(Context c, String what, String arg, int id) { return PendingIntent.getBroadcast(c, 0, new Intent(c, Act.class).setData(Uri.parse("gharbook:" + what + "?" + id + "&" + Uri.encode(arg))).putExtra("do", what).putExtra("arg", arg).putExtra("id", id), KEEP); }
  private static RemoteViews view(Context c, int layout) { return new RemoteViews(c.getPackageName(), layout); }
  private static void text(RemoteViews v, int id, String s) { v.setTextViewText(id, s); v.setViewVisibility(id, s == null || s.isEmpty() ? View.GONE : View.VISIBLE); }
  private static void size(RemoteViews v, int id, float sp) { v.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_SP, sp); }
  private static void color(RemoteViews v, int id, int color) { v.setColor(id, "setTextColor", color); }
  private static void back(RemoteViews v, int id, int drawable) { v.setInt(id, "setBackgroundResource", drawable); }
  private static void show(RemoteViews v, int id, boolean on) { v.setViewVisibility(id, on ? View.VISIBLE : View.GONE); }
  private static void tall(RemoteViews v, int id, float dp) { v.setViewLayoutHeight(id, dp, TypedValue.COMPLEX_UNIT_DIP); }
  private static RemoteViews none(Context c, String title, String line, PendingIntent go) {
    RemoteViews v = view(c, R.layout.w_none); text(v, R.id.title, title); text(v, R.id.line, line); v.setOnClickPendingIntent(android.R.id.background, go); return v;
  }

  // Drawing and refreshing -------------------------------------------------------------------------
  abstract static class W extends AppWidgetProvider {
    abstract RemoteViews draw(Context c, Data d, int id, float w, float h) throws Exception;
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { Data d = new Data(c); for (int id : ids) place(c, m, d, id); Clock.arm(c); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { place(c, m, new Data(c), id); }
    @Override public void onDeleted(Context c, int[] ids) { SharedPreferences.Editor e = prefs(c).edit(); for (int id : ids) e.remove("month" + id); e.apply(); }

    RemoteViews drawSafely(Context c, Data d, int id, float w, float h) {
      try { return d.s == null ? none(c, "Gharbook", "Open the app once to fill this in", open(c, "")) : draw(c, d, id, w, h); }
      catch (Exception e) { Log.e("Gharbook", "Widget failed", e); return none(c, "Gharbook", "Tap to open", open(c, "")); }
    }
    /** One drawing for each size the home screen may give it, so turning the phone needs no new drawing. */
    void place(Context c, AppWidgetManager m, Data d, int id) {
      Bundle o = m.getAppWidgetOptions(id); List<SizeF> sizes = o.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES, SizeF.class);
      if (sizes == null || sizes.isEmpty()) {
        sizes = new ArrayList<>(); int w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT), W = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH), H = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
        if (w > 0 && h > 0) sizes.add(new SizeF(w, h)); if (W > 0 && H > 0 && (W != w || H != h)) sizes.add(new SizeF(W, H)); if (sizes.isEmpty()) sizes.add(new SizeF(250, 150));
      }
      Map<SizeF, RemoteViews> all = new HashMap<>(); for (SizeF s : sizes) if (all.size() < 6) all.put(s, drawSafely(c, d, id, s.getWidth(), s.getHeight()));
      m.updateAppWidget(id, all.size() == 1 ? all.values().iterator().next() : new RemoteViews(all));
    }
  }
  static W make(Class<?> k) { try { return (W) k.getDeclaredConstructor().newInstance(); } catch (ReflectiveOperationException e) { throw new IllegalStateException(e); } }
  private static void update(Context c, Class<?> k) { AppWidgetManager m = AppWidgetManager.getInstance(c); int[] ids = m.getAppWidgetIds(new ComponentName(c, k)); if (ids.length == 0) return; W w = make(k); Data d = new Data(c); for (int id : ids) w.place(c, m, d, id); }
  static void all(Context c) { for (Class<?> k : ALL) update(c, k); }

  /** Days left change at midnight, so everything is drawn again then, and when the clock or language is changed. */
  public static class Clock extends BroadcastReceiver {
    /** A sleeping phone is not woken for this: it happens as soon as the phone is next used. */
    static void arm(Context c) {
      long at = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli() + 3000;
      c.getSystemService(AlarmManager.class).setWindow(AlarmManager.RTC, at, 600000, PendingIntent.getBroadcast(c, 0, new Intent(c, Clock.class), KEEP));
    }
    @Override public void onReceive(Context c, Intent i) { all(c); AppWidgetManager m = AppWidgetManager.getInstance(c); for (Class<?> k : ALL) if (m.getAppWidgetIds(new ComponentName(c, k)).length > 0) { arm(c); return; } }
  }

  /** A tap that is answered on the home screen itself. */
  public static class Act extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
      String what = i.getStringExtra("do"), arg = i.getStringExtra("arg"); int id = i.getIntExtra("id", 0); if (what == null || arg == null) return;
      SharedPreferences p = prefs(c);
      try {
        switch (what) {
          case "tick": tick(c, arg); break;
          case "grade": { String[] a = arg.split("\\|"); add(c, new JSONObject().put("id", a[0]).put("grade", a[1]).put("day", LocalDate.now().toString()).put("title", a.length > 2 ? a[2] : "")); break; }
          case "ungrade": synchronized (LOCK) { JSONArray t = taps(c); for (int n = t.length() - 1; n >= 0; n--) if (t.getJSONObject(n).has("grade")) { t.remove(n); break; } put(tapFile(c), t.toString()); } break;
          case "month": p.edit().putInt("month" + id, arg.equals("0") ? 0 : p.getInt("month" + id, 0) + Integer.parseInt(arg)).putString("monthOn", LocalDate.now().toString()).apply(); update(c, Month.class); return;
          case "start": p.edit().putLong("began", System.currentTimeMillis()).remove("kept").apply(); update(c, Study.class); return;
          case "stop": { long b = p.getLong("began", 0); if (b > 0) p.edit().remove("began").putInt("kept", (int) Math.max(1, Math.min(1440, Math.round((System.currentTimeMillis() - b) / 60000.0)))).apply(); update(c, Study.class); return; }
          case "drop": p.edit().remove("kept").apply(); update(c, Study.class); return;
          default: return;
        }
        changes++;
      } catch (Exception e) { Log.e("Gharbook", "Tap failed", e); }
      all(c);
    }
    private static void add(Context c, JSONObject t) throws Exception { synchronized (LOCK) { put(tapFile(c), taps(c).put(t).toString()); } }
    /** Ticks a date off, or takes the tick back while it is still waiting. */
    private static void tick(Context c, String key) throws Exception {
      synchronized (LOCK) {
        JSONArray t = taps(c); for (int n = 0; n < t.length(); n++) if (key.equals(t.getJSONObject(n).optString("key"))) { t.remove(n); put(tapFile(c), t.toString()); return; }
        for (JSONObject x : new Data(c).list("dates")) if (key.equals(x.optString("key")) && !x.isNull("act")) { add(c, new JSONObject().put("id", x.getString("id")).put("data", x.getJSONObject("act").getJSONObject("do")).put("key", key)); return; }
      }
    }
  }

  // Lists: Today and Job search ----------------------------------------------------------------------
  private static RemoteViews row(Context c, Data d, JSONObject x, float w, float h, boolean check, PendingIntent go) {
    RemoteViews v = view(c, R.layout.w_row); int s = d.state(x); String on = str(x, "on"), at = str(x, "at");
    tall(v, R.id.row, h); back(v, R.id.date, TILE[s]); text(v, R.id.d, date(on, "d")); text(v, R.id.m, date(on, "MMM")); color(v, R.id.d, TEXT[s]); color(v, R.id.m, TEXT[s]);
    text(v, R.id.label, x.optString("label")); text(v, R.id.what, (at == null ? "" : time(at) + ", ") + x.optString("title"));
    boolean ticked = d.ticked.contains(x.optString("key")), can = check && !x.isNull("act") && (ticked || s != DONE);
    if (s == DONE) color(v, R.id.label, R.color.w_soft);
    // The colour of the date says the same, so the word is the first thing to go when there is little room.
    show(v, R.id.state, w >= 270); text(v, R.id.state, w >= 270 ? SAID[s] : ""); back(v, R.id.state, PALE[s]); color(v, R.id.state, TEXT[s]);
    // A row without a tick box keeps its place, so everything lines up.
    v.setViewVisibility(R.id.check, can ? View.VISIBLE : check ? View.INVISIBLE : View.GONE);
    if (can) {
      back(v, R.id.tick, ticked ? R.drawable.w_check_on : R.drawable.w_check); v.setImageViewResource(R.id.tick, ticked ? R.drawable.i_check : 0);
      v.setContentDescription(R.id.check, (ticked ? "Undo: " : x.optJSONObject("act").optString("label") + ": ") + x.optString("label")); v.setOnClickPendingIntent(R.id.check, act(c, "tick", x.optString("key"), 0));
    }
    v.setOnClickPendingIntent(R.id.row, go); return v;
  }
  private static RemoteViews list(Context c, Data d, List<JSONObject> items, float w, float h, String title, String sub, String foot, boolean check, String home, String plus, String[] empty) {
    RemoteViews v = view(c, R.layout.w_list); boolean head = h >= 160 || items.isEmpty(); float room = h - 20 - (head ? 44 : 0);
    v.removeAllViews(R.id.rows);
    show(v, R.id.header, head); text(v, R.id.title, title); text(v, R.id.sub, sub); v.setOnClickPendingIntent(R.id.head, open(c, home)); v.setOnClickPendingIntent(R.id.plus, sheet(c, plus)); v.setContentDescription(R.id.plus, "Add");
    int n = Math.max(1, (int) (room / 46)); boolean more = items.size() > n || foot != null;
    if (more && head && room >= 70) { room -= 22; n = Math.max(1, (int) (room / 46)); } else more = false;
    n = Math.min(n, items.size()); int left = items.size() - n;
    show(v, R.id.rows, n > 0); show(v, R.id.empty, n == 0); text(v, R.id.empty_text, n == 0 ? empty[0] : ""); if (n == 0) v.setOnClickPendingIntent(R.id.empty, sheet(c, empty[1]));
    text(v, R.id.more, more ? foot != null ? foot : left > 0 ? "+" + left + " more" : "" : ""); if (more) v.setOnClickPendingIntent(R.id.more, open(c, home));
    for (int i = 0; i < n; i++) { JSONObject x = items.get(i); v.addView(R.id.rows, row(c, d, x, w, Math.min(58, room / n), check, check ? sheet(c, "date/" + x.optString("id") + "/" + x.optString("label")) : open(c, "r/" + x.optString("id")))); }
    return v;
  }
  /** What needs doing: today first, then what is overdue, then what comes next. */
  public static class Today extends W {
    @Override RemoteViews draw(Context c, Data d, int id, float w, float h) {
      List<JSONObject> now = new ArrayList<>(), late = new ArrayList<>(), next = new ArrayList<>(); String far = d.day.plusDays(60).toString();
      for (JSONObject x : d.list("dates")) {
        int s = d.state(x); boolean ticked = d.ticked.contains(x.optString("key")); String on = str(x, "on"), end = str(x, "end"), last = end == null ? on : end;
        if (on.compareTo(d.today) <= 0 && last.compareTo(d.today) >= 0) now.add(x); else if (s == LATE || (ticked && last.compareTo(d.today) < 0)) late.add(x); else if ((s == NEXT || s == MAYBE || ticked) && on.compareTo(d.today) > 0 && on.compareTo(far) <= 0) next.add(x);
      }
      java.util.Collections.reverse(late);
      List<JSONObject> all = new ArrayList<>(now); all.addAll(late); all.addAll(next);
      int over = 0; for (JSONObject x : late) if (d.state(x) == LATE) over++;
      return list(c, d, all, w, h, "Today", date(d.day, "EEE, d MMM") + (over > 0 && w >= 220 ? ", " + over + " overdue" : ""), null, true, "calendar", "day/" + d.today, new String[] { "Nothing due in the next 60 days.\nTap to add something.", "add" });
    }
  }
  public static class Jobs extends W {
    @Override RemoteViews draw(Context c, Data d, int id, float w, float h) throws Exception {
      JSONObject j = d.s.getJSONObject("jobs"); if (j.optInt("total") == 0) return none(c, "No job applications yet", "Tap to add one", sheet(c, "add/application"));
      List<JSONObject> up = new ArrayList<>(); for (JSONObject x : each(j.optJSONArray("next"))) up.add(x);
      List<String> in = new ArrayList<>(); for (JSONObject x : each(j.optJSONArray("stages"))) if (x.optInt("n") > 0) in.add(x.optString("label") + " " + x.optInt("n"));
      return list(c, d, up, w, h, "Job search", j.optInt("play") + " in play", in.isEmpty() ? null : String.join("  ·  ", in), false, "list/application", "add/application", new String[] { "No follow-ups or interviews coming up.\nTap to add an application.", "add/application" });
    }
  }

  // Next exam ----------------------------------------------------------------------------------------
  public static class Next extends W {
    @Override RemoteViews draw(Context c, Data d, int id, float w, float h) {
      List<JSONObject> up = new ArrayList<>(); for (JSONObject x : d.list("exams")) if (str(x, "on").compareTo(d.today) >= 0) up.add(x);
      if (up.isEmpty()) return none(c, "No exam coming up", "Tap to add one", sheet(c, "add/exam"));
      JSONObject x = up.get(0); long n = ChronoUnit.DAYS.between(d.day, LocalDate.parse(str(x, "on"))); boolean small = h < 100, wide = !small && w >= 210;
      String first = str(x, "report") != null ? str(x, "report") : str(x, "start"), at = first == null ? "" : time(first), on = str(x, "on");
      RemoteViews v = view(c, small ? R.layout.w_next_s : wide ? R.layout.w_next_l : R.layout.w_next_m);
      v.setOnClickPendingIntent(android.R.id.background, open(c, "r/" + x.optString("id")));
      text(v, R.id.n, n == 0 ? "Today" : String.valueOf(n)); text(v, R.id.title, x.optString("title"));
      String unit = n == 0 ? "" : n == 1 ? "day to go" : "days to go", card = str(x, "card");
      if (small) { size(v, R.id.n, n == 0 ? 19 : 30); text(v, R.id.line, n == 0 ? at.isEmpty() ? date(on, "EEE, d MMM") : at : (n == 1 ? "day left, " : "days left, ") + date(on, "d MMM")); return v; }
      text(v, R.id.unit, unit);
      if (!wide) {
        boolean tight = h < 140; size(v, R.id.n, n == 0 ? 26 : tight ? 38 : 46); v.setInt(R.id.title, "setMaxLines", tight ? 1 : 2);
        text(v, R.id.line, date(on, "EEE, d MMM") + (at.isEmpty() || w < 150 ? "" : ", " + at)); show(v, R.id.card, card != null && h >= 185); if (card != null) v.setOnClickPendingIntent(R.id.card, sheet(c, "doc/" + card)); return v;
      }
      size(v, R.id.n, n == 0 ? 25 : 36);
      List<String[]> facts = new ArrayList<>(); if (str(x, "report") != null) facts.add(new String[] { "Report by", time(str(x, "report")) }); if (str(x, "gate") != null) facts.add(new String[] { "Gate closes", time(str(x, "gate")) }); if (str(x, "start") != null) facts.add(new String[] { "Starts", time(str(x, "start")) });
      float room = h - 28 - 56; boolean times = !facts.isEmpty() && room >= 44; if (times) room -= 44;
      String note = d.s.optBoolean("numbers") && str(x, "roll") != null ? "Roll no. " + str(x, "roll") : x.optInt("topics") > 0 ? x.optInt("learnt") + " of " + x.optInt("topics") + " topics learnt" : "";
      boolean foot = (card != null || !note.isEmpty()) && room >= (card != null ? 40 : 26); if (foot) room -= card != null ? 40 : 26;
      boolean place = str(x, "centre") != null && room >= 26; if (place) room -= room >= 44 ? 42 : 26; else if (foot && !d.s.optBoolean("numbers") && str(x, "centre") != null) note = str(x, "centre");
      text(v, R.id.line, date(on, "EEE, d MMM yyyy") + (times || at.isEmpty() ? "" : ", " + at)); show(v, R.id.facts, times);
      int[] F = { R.id.f1, R.id.f2, R.id.f3 }, K = { R.id.k1, R.id.k2, R.id.k3 }, V = { R.id.v1, R.id.v2, R.id.v3 };
      for (int i = 0; i < 3; i++) { show(v, F[i], i < facts.size()); if (i < facts.size()) { text(v, K[i], facts.get(i)[0]); text(v, V[i], facts.get(i)[1]); } }
      text(v, R.id.centre, place ? str(x, "centre") : ""); show(v, R.id.foot, foot); text(v, R.id.note, foot ? note : ""); show(v, R.id.card, foot && card != null); if (card != null) v.setOnClickPendingIntent(R.id.card, sheet(c, "doc/" + card));
      v.removeAllViews(R.id.after);
      for (int i = 1; i < up.size() && room >= 38; i++, room -= 34) { JSONObject y = up.get(i); RemoteViews r = view(c, R.layout.w_after); text(r, R.id.label, y.optString("title")); text(r, R.id.what, date(str(y, "on"), "d MMM") + ", " + ChronoUnit.DAYS.between(d.day, LocalDate.parse(str(y, "on"))) + " days"); r.setOnClickPendingIntent(R.id.row, open(c, "r/" + y.optString("id"))); v.addView(R.id.after, r); }
      return v;
    }
  }

  // Calendar -----------------------------------------------------------------------------------------
  public static class Month extends W {
    @Override RemoteViews draw(Context c, Data d, int id, float w, float h) {
      SharedPreferences p = prefs(c); int off = d.today.equals(p.getString("monthOn", "")) ? p.getInt("month" + id, 0) : 0;
      LocalDate first = d.day.withDayOfMonth(1).plusMonths(off), last = first.plusMonths(1).minusDays(1); int lead = first.getDayOfWeek().getValue() - 1, weeks = (lead + last.getDayOfMonth() + 6) / 7;
      int[][] n = new int[32][5]; String a = first.toString(), z = last.toString();
      for (JSONObject x : d.list("dates")) {
        String on = str(x, "on"), end = str(x, "end") == null ? on : str(x, "end"); if (on.compareTo(z) > 0 || end.compareTo(a) < 0) continue;
        int s = d.state(x), from = on.compareTo(a) < 0 ? 1 : LocalDate.parse(on).getDayOfMonth(), to = end.compareTo(z) > 0 ? last.getDayOfMonth() : LocalDate.parse(end).getDayOfMonth(); for (int i = from; i <= to; i++) n[i][s]++;
      }
      RemoteViews v = view(c, R.layout.w_month); text(v, R.id.title, date(first, w < 250 ? "MMM yyyy" : "MMMM yyyy"));
      v.setOnClickPendingIntent(R.id.title, off == 0 ? open(c, "calendar") : act(c, "month", "0", id)); v.setOnClickPendingIntent(R.id.prev, act(c, "month", "-1", id)); v.setOnClickPendingIntent(R.id.later, act(c, "month", "1", id)); v.setOnClickPendingIntent(R.id.plus, sheet(c, "add"));
      v.setContentDescription(R.id.prev, "Previous month"); v.setContentDescription(R.id.later, "Next month"); v.setContentDescription(R.id.plus, "Add");
      v.removeAllViews(R.id.dow); for (String s : new String[] { "M", "T", "W", "T", "F", "S", "S" }) { RemoteViews x = view(c, R.layout.w_dow); text(x, R.id.d, s); v.addView(R.id.dow, x); }
      v.removeAllViews(R.id.weeks); boolean tall = (h - 74) / weeks >= 46;
      for (int k = 0; k < weeks; k++) {
        RemoteViews week = view(c, R.layout.w_week); week.removeAllViews(R.id.week);
        for (int i = 0; i < 7; i++) {
          LocalDate day = first.plusDays(k * 7 + i - lead); boolean in = day.getMonthValue() == first.getMonthValue(), now = day.equals(d.day); int total = 0, kinds = 0, worst = DONE;
          if (in) for (int s = 4; s >= 0; s--) if (n[day.getDayOfMonth()][s] > 0) { total += n[day.getDayOfMonth()][s]; kinds++; worst = s; }
          RemoteViews x = view(c, tall ? R.layout.w_day : R.layout.w_day_flat); text(x, R.id.d, String.valueOf(day.getDayOfMonth()));
          color(x, R.id.d, now ? R.color.w_on_pen : in ? R.color.w_ink : R.color.w_far); if (now) back(x, R.id.d, R.drawable.w_day_now);
          if (total > 0) { x.setTextViewText(R.id.c, total > 9 ? "9+" : String.valueOf(total)); x.setViewVisibility(R.id.c, View.VISIBLE); back(x, R.id.c, kinds > 1 ? MIXED[worst] : BADGE[worst]); color(x, R.id.c, kinds > 1 ? R.color.w_ink : ON[worst]); }
          x.setContentDescription(R.id.cell, date(day, "d MMMM") + (total == 0 ? "" : total == 1 ? ", 1 event" : ", " + total + " events")); x.setOnClickPendingIntent(R.id.cell, sheet(c, "day/" + day)); week.addView(R.id.week, x);
        }
        v.addView(R.id.weeks, week);
      }
      return v;
    }
  }

  // Quick add ----------------------------------------------------------------------------------------
  public static class Add extends W {
    private static final Object[][] FORMS = {
      { "add/session", "Study", R.drawable.i_timer, 1 }, { "add/expense", "Expense", R.drawable.i_indian_rupee, 3 }, { "add/mock", "Mock test", R.drawable.i_target, 0 }, { "add/keydate", "Deadline", R.drawable.i_calendar_clock, 0 }, { "add/document", "Document", R.drawable.i_file_text, 3 },
      { "find", "Search", R.drawable.i_search, 4 }, { "add/application", "Job", R.drawable.i_briefcase, 2 }, { "add/exam", "Exam", R.drawable.i_ticket, 0 }, { "add/journal", "Journal", R.drawable.i_notebook_pen, 2 }, { "add/goal", "Goal", R.drawable.i_goal, 1 }, { "add/course", "Course", R.drawable.i_book_marked, 1 },
      { "add/certification", "Certificate", R.drawable.i_award, 1 }, { "add/skill", "Skill", R.drawable.i_sparkles, 1 }, { "add/project", "Project", R.drawable.i_folder_kanban, 2 }, { "add/achievement", "Award", R.drawable.i_trophy, 2 }, { "add/contact", "Contact", R.drawable.i_user_round, 2 }, { "add/admission", "Admission", R.drawable.i_school, 0 }, { "add/programme", "Education", R.drawable.i_graduation_cap, 1 }, { "add/job", "Work", R.drawable.i_building_2, 2 }, { "add/pack", "Pack", R.drawable.i_folder_check, 3 } };
    private static final Object[] EVERY = { "add", "All forms", R.drawable.i_layout_grid, 4 };
    private static final int[] TILES = { R.drawable.t_exams, R.drawable.t_learning, R.drawable.t_career, R.drawable.t_vault, R.drawable.t_home }, TINT = { R.color.a_exams, R.color.a_learning, R.color.a_career, R.color.a_vault, R.color.w_accent };
    @Override RemoteViews draw(Context c, Data d, int id, float w, float h) {
      int cols = Math.max(2, Math.min(7, (int) ((w - 16) / 58))), rows = Math.max(1, Math.min(5, (int) ((h - 16) / 66))); boolean words = (h - 16) / rows >= 60; int all = Math.min(cols * rows, FORMS.length + 1);
      RemoteViews v = view(c, R.layout.w_add); v.removeAllViews(R.id.rows);
      for (int r = 0, i = 0; r < rows && i < all; r++) {
        RemoteViews line = view(c, R.layout.w_add_row); line.removeAllViews(R.id.line);
        for (int k = 0; k < cols; k++, i++) {
          RemoteViews x = view(c, R.layout.w_add_one); if (i >= all) { x.setViewVisibility(R.id.one, View.INVISIBLE); line.addView(R.id.line, x); continue; }
          Object[] f = i == all - 1 ? EVERY : FORMS[i]; int area = (Integer) f[3];
          x.setImageViewResource(R.id.pic, (Integer) f[2]); back(x, R.id.pic, TILES[area]); x.setColorStateList(R.id.pic, "setImageTintList", TINT[area]); text(x, R.id.label, words ? (String) f[1] : "");
          x.setContentDescription(R.id.one, f[0].equals("find") || f == EVERY ? (String) f[1] : "Add: " + f[1]); x.setOnClickPendingIntent(R.id.one, sheet(c, (String) f[0])); line.addView(R.id.line, x);
        }
        v.addView(R.id.rows, line);
      }
      return v;
    }
  }

  // Study timer ----------------------------------------------------------------------------------------
  public static class Study extends W {
    @Override RemoteViews draw(Context c, Data d, int id, float w, float h) {
      SharedPreferences p = prefs(c); long began = p.getLong("began", 0); int kept = p.getInt("kept", 0); boolean on = began > 0, ask = !on && kept > 0;
      JSONObject s = d.s.optJSONObject("study"); int[] day = new int[7]; int sum = 0, top = 1; for (int i = 0; i < 7; i++) { day[i] = s == null ? 0 : s.optInt(d.day.plusDays(i - 6).toString()); sum += day[i]; top = Math.max(top, day[i]); }
      RemoteViews v = view(c, R.layout.w_study); boolean thin = w < 215;
      show(v, R.id.clock, on); show(v, R.id.title, !on); show(v, R.id.go, !ask); show(v, R.id.keep, ask);
      if (on) { v.setChronometer(R.id.clock, SystemClock.elapsedRealtime() - (System.currentTimeMillis() - began), null, true); LocalDateTime t = LocalDateTime.ofInstant(java.time.Instant.ofEpochMilli(began), ZoneId.systemDefault()); text(v, R.id.sub, "Since " + time(String.format(Locale.ENGLISH, "%02d:%02d", t.getHour(), t.getMinute()))); size(v, R.id.clock, thin ? 20 : 24); }
      else { text(v, R.id.title, minutes(ask ? kept : sum)); size(v, R.id.title, thin ? 17 : 21); text(v, R.id.sub, ask ? "Not saved yet" : thin ? "Last 7 days" : "Studied in the last 7 days"); }
      v.setImageViewResource(R.id.go, on ? R.drawable.i_square : R.drawable.i_play); v.setContentDescription(R.id.go, on ? "Stop the timer" : "Start the timer"); v.setOnClickPendingIntent(R.id.go, act(c, on ? "stop" : "start", "", 0)); v.setOnClickPendingIntent(R.id.head, open(c, "list/session"));
      if (ask) { v.setOnClickPendingIntent(R.id.save, sheet(c, "study/" + kept)); v.setOnClickPendingIntent(R.id.drop, act(c, "drop", "", 0)); if (thin) { size(v, R.id.save, 12.5f); size(v, R.id.drop, 12.5f); } }
      float room = h - 26 - 48 - 8 - (ask ? 48 : 0) - 18; boolean bars = room >= 16; show(v, R.id.bars, bars); v.removeAllViews(R.id.bars);
      if (bars) for (int i = 0; i < 7; i++) { RemoteViews b = view(c, R.layout.w_study_bar); LocalDate x = d.day.plusDays(i - 6); text(b, R.id.d, date(x, "EEEEE")); if (i == 6) color(b, R.id.d, R.color.w_ink); tall(b, R.id.bar, day[i] == 0 ? 3 : Math.max(5, room * day[i] / top)); v.setContentDescription(R.id.bars, "Study time on each of the last 7 days"); back(b, R.id.bar, day[i] == 0 ? R.drawable.w_bar_dim : R.drawable.w_bar); v.addView(R.id.bars, b); }
      return v;
    }
  }

  // Revision -------------------------------------------------------------------------------------------
  public static class Revise extends W {
    @Override RemoteViews draw(Context c, Data d, int id, float w, float h) {
      List<JSONObject> due = new ArrayList<>(); JSONObject later = null; for (JSONObject x : d.list("revise")) if (!d.graded.contains(x.optString("id"))) { if (str(x, "due").compareTo(d.today) <= 0) due.add(x); else if (later == null) later = x; }
      JSONObject back = null; for (JSONObject t : each(d.taps)) if (t.has("grade")) back = t;
      String undo = back == null ? "" : "Undo: " + back.optString("title") + ", " + back.optString("grade");
      if (due.isEmpty()) return back != null ? none(c, "All revised for today", undo, act(c, "ungrade", back.optString("id"), 0)) : none(c, "Nothing to revise today", later == null ? "Mark a topic as learnt and it comes back here" : "Next: " + later.optString("title") + ", " + date(str(later, "due"), "d MMM"), open(c, "list/topic"));
      JSONObject x = due.get(0); RemoteViews v = view(c, w >= 230 ? R.layout.w_revise : R.layout.w_revise_2);
      text(v, R.id.sub, due.size() == 1 ? "Last one to revise" : due.size() + " to revise"); text(v, R.id.title, x.optString("title")); v.setInt(R.id.title, "setMaxLines", h >= 170 ? 2 : 1); text(v, R.id.line, h < 125 ? "" : back != null ? undo : x.optString("sub"));
      if (back != null) v.setOnClickPendingIntent(R.id.line, act(c, "ungrade", back.optString("id"), 0)); v.setOnClickPendingIntent(R.id.head, open(c, "r/" + x.optString("id")));
      int[] G = { R.id.again, R.id.hard, R.id.good, R.id.easy }; String[] S = { "again", "hard", "good", "easy" };
      for (int i = 0; i < 4; i++) v.setOnClickPendingIntent(G[i], act(c, "grade", x.optString("id") + "|" + S[i] + "|" + x.optString("title").replace("|", "/"), 0));
      return v;
    }
  }
}
