package app.gharbook;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.Log;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * One message in the morning, and one the evening before if asked for. The page works out what to say on each of the
 * coming days (shared/reminders.ts) after every change, so nothing here needs the app to be open.
 */
public class Reminders {
  private static final String CHANNEL = "due";
  private static final int MORNING = 1, EVENING = 2, TEST = 3;
  private static final LocalTime EVE = LocalTime.of(19, 0);
  private static final int KEEP = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;

  private static File file(Context c) { return new File(c.getFilesDir(), "reminders.json"); }
  /** "morning" and "evening" hold the last day that is dealt with, so nothing is said twice. */
  private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("remind", Context.MODE_PRIVATE); }
  private static JSONObject read(Context c) { try { return new JSONObject(new String(Files.readAllBytes(file(c).toPath()), "UTF-8")); } catch (IOException | JSONException e) { return null; } }
  private static LocalTime at(JSONObject s) { try { return LocalTime.parse(s.optString("at")); } catch (java.time.format.DateTimeParseException e) { return LocalTime.of(8, 0); } }
  private static JSONObject of(JSONArray a, String day) { for (int i = 0; a != null && i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o != null && day.equals(o.optString("day"))) return o; } return null; }

  /** Called by the page, so the user is looking at the app: what was due before now needs no message. */
  static synchronized void save(Context c, String json, LocalDateTime now) throws Exception {
    JSONObject s = new JSONObject(json), was = read(c); File f = file(c), t = new File(f.getPath() + ".new");
    try (FileOutputStream o = new FileOutputStream(t)) { o.write(json.getBytes("UTF-8")); o.getFD().sync(); }
    Files.move(t.toPath(), f.toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING, java.nio.file.StandardCopyOption.ATOMIC_MOVE);
    // A new time, or turning reminders on, counts from now: today's message still comes if its time is ahead.
    boolean fresh = was == null || !was.optBoolean("on") || !at(was).equals(at(s)) || was.optBoolean("evening") != s.optBoolean("evening");
    settle(c, "morning", now, at(s), fresh); settle(c, "evening", now, EVE, fresh); arm(c, now);
  }
  private static void settle(Context c, String which, LocalDateTime now, LocalTime at, boolean fresh) {
    String today = now.toLocalDate().toString(), before = now.toLocalDate().minusDays(1).toString(), last = prefs(c).getString(which, "");
    String next = !now.toLocalTime().isBefore(at) ? today : fresh || last.compareTo(before) < 0 || last.compareTo(today) > 0 ? before : last;
    if (!next.equals(last)) prefs(c).edit().putString(which, next).apply();
  }

  /** What has to be said by now and has not been said yet, or null. */
  static synchronized JSONObject due(Context c, boolean evening, LocalDateTime now) {
    JSONObject s = read(c); if (s == null || !s.optBoolean("on") || evening && !s.optBoolean("evening")) return null;
    String which = evening ? "evening" : "morning", today = now.toLocalDate().toString(), last = prefs(c).getString(which, "");
    // The clock was set back.
    if (last.compareTo(today) > 0) { last = now.toLocalDate().minusDays(1).toString(); prefs(c).edit().putString(which, last).apply(); }
    if (now.toLocalTime().isBefore(evening ? EVE : at(s)) || last.equals(today)) return null;
    prefs(c).edit().putString(which, today).apply();
    JSONArray days = s.optJSONArray(evening ? "evenings" : "mornings"); JSONObject m = of(days, today); if (evening) return m;
    int missed = 0; for (int i = 0; days != null && i < days.length(); i++) { String d = days.optJSONObject(i).optString("day"); if (!last.isEmpty() && d.compareTo(last) > 0 && d.compareTo(today) < 0) missed++; }
    if (missed == 0) return m;
    // The phone was off on a day with something to say. Those lines count days from then, so they are not repeated.
    try {
      if (m == null) return new JSONObject().put("day", today).put("n", 0).put("title", "Open Gharbook to see what is due").put("lines", new JSONArray().put("The phone was off when a reminder was due."));
      m = new JSONObject(m.toString()); m.getJSONArray("lines").put("The phone was off when an earlier reminder was due. Open Gharbook to see all."); return m;
    } catch (JSONException e) { return m; }
  }
  /** The next moment there is something to say, or null. */
  static LocalDateTime next(Context c, LocalDateTime now) {
    JSONObject s = read(c); if (s == null || !s.optBoolean("on")) return null;
    LocalDateTime a = first(s.optJSONArray("mornings"), at(s), prefs(c).getString("morning", ""), now), b = s.optBoolean("evening") ? first(s.optJSONArray("evenings"), EVE, prefs(c).getString("evening", ""), now) : null;
    return a == null ? b : b == null || a.isBefore(b) ? a : b;
  }
  private static LocalDateTime first(JSONArray days, LocalTime at, String last, LocalDateTime now) {
    for (int i = 0; days != null && i < days.length(); i++) { String d = days.optJSONObject(i).optString("day"); LocalDateTime t = LocalDate.parse(d).atTime(at); if (d.compareTo(last) > 0 && t.isAfter(now)) return t; }
    return null;
  }

  private static PendingIntent wake(Context c, int code, String what) { return PendingIntent.getBroadcast(c, code, new Intent(c, Wake.class).setAction(what), KEEP); }
  /** Two inexact alarms for the same moment, because a phone that lies still holds back the first kind. Whichever comes first does the work. */
  private static void set(Context c, int code, String what, long at) {
    AlarmManager m = c.getSystemService(AlarmManager.class);
    m.setWindow(AlarmManager.RTC_WAKEUP, at, 600000, wake(c, code, what)); m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, wake(c, code + 1, what));
  }
  static void arm(Context c, LocalDateTime now) {
    LocalDateTime t = next(c, now); AlarmManager m = c.getSystemService(AlarmManager.class);
    if (t == null) { m.cancel(wake(c, 10, "due")); m.cancel(wake(c, 11, "due")); return; }
    set(c, 10, "due", t.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli());
  }
  static void test(Context c) { prefs(c).edit().putBoolean("test", true).apply(); set(c, 20, "test", System.currentTimeMillis() + 60000); }

  /** The alarms, and everything that clears or shifts them: a restart, an update, a new clock or time zone. */
  public static class Wake extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
      try {
        LocalDateTime now = LocalDateTime.now();
        if ("test".equals(i.getAction())) {
          if (!prefs(c).getBoolean("test", false)) return;
          prefs(c).edit().putBoolean("test", false).apply(); JSONObject s = read(c), m = s == null ? null : of(s.optJSONArray("mornings"), now.toLocalDate().toString());
          show(c, TEST, m != null ? m : new JSONObject().put("n", 0).put("title", "Reminders are working").put("lines", new JSONArray().put("There is nothing new to say today.")));
          return;
        }
        JSONObject m = due(c, false, now), e = due(c, true, now);
        if (m != null) show(c, MORNING, m); if (e != null) show(c, EVENING, e);
        arm(c, now);
      } catch (Exception x) { Log.e("Gharbook", "Reminder failed", x); }
    }
  }

  static boolean allowed(Context c) {
    NotificationManager m = c.getSystemService(NotificationManager.class); NotificationChannel h = m.getNotificationChannel(CHANNEL);
    return m.areNotificationsEnabled() && (h == null || h.getImportance() != NotificationManager.IMPORTANCE_NONE);
  }
  private static Notification.Builder base(Context c, String title) {
    return new Notification.Builder(c, CHANNEL).setSmallIcon(R.drawable.i_house).setColor(c.getColor(R.color.ink)).setContentTitle(title).setCategory(Notification.CATEGORY_REMINDER);
  }
  static Notification build(Context c, int id, JSONObject m) {
    JSONArray l = m.optJSONArray("lines"); int n = m.optInt("n"); StringBuilder all = new StringBuilder();
    // With a single reminder the title already holds the first part of the line.
    String title = m.optString("title"); for (int i = 0; l != null && i < l.length() && i < 12; i++) { String x = l.optString(i); if (n == 1 && i == 0 && x.startsWith(title)) x = x.substring(title.length()).replaceFirst("^\\. ", ""); if (!x.isEmpty()) all.append(all.length() == 0 ? "" : "\n").append(x); }
    if (l != null && l.length() > 12) all.append("\nand ").append(l.length() - 12).append(" more");
    String text = all.toString();
    // The lock screen only gets a count, unless the phone is set to show everything there.
    Notification open = base(c, n == 0 ? "Gharbook" : n == 1 ? "1 thing to look at" : n + " things to look at").build();
    return base(c, title).setContentText(text.replace("\n", ", ")).setStyle(new Notification.BigTextStyle().bigText(text)).setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(open).setAutoCancel(true)
      .setContentIntent(PendingIntent.getActivity(c, 30 + id, MainActivity.to(c, ""), KEEP)).build();
  }
  private static void show(Context c, int id, JSONObject m) {
    NotificationManager n = c.getSystemService(NotificationManager.class); n.createNotificationChannel(new NotificationChannel(CHANNEL, "What is due", NotificationManager.IMPORTANCE_DEFAULT)); n.notify(id, build(c, id, m));
  }
}
