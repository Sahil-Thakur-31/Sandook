package app.gharbook;

import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.security.MessageDigest;
import org.json.JSONArray;
import org.json.JSONObject;

/** What the page may ask Android to do. src/phone/node.ts is the other end. */
public class Bridge {
  private final MainActivity app;
  private final File root;
  private final java.util.List<SQLiteDatabase> dbs = new java.util.ArrayList<>();
  private MessageDigest sha;
  private OutputStream saving; private Uri savingTo; private String savingType, savingName;
  private File sending; private OutputStream sendingTo;

  Bridge(MainActivity app) { this.app = app; root = root(app); }
  static File root(Context c) { return new File(c.getFilesDir(), "data"); }

  @JavascriptInterface public String root() { return root.getPath(); }
  @JavascriptInterface public String hash(String b64, boolean first, boolean last) throws Exception {
    if (first) sha = MessageDigest.getInstance("SHA-256");
    sha.update(Base64.decode(b64, Base64.DEFAULT));
    if (!last) return "";
    StringBuilder s = new StringBuilder(); for (byte b : sha.digest()) s.append(String.format("%02x", b)); return s.toString();
  }
  @JavascriptInterface public String call(String name, String args) {
    try {
      Object v = run(name, new JSONArray(args));
      return new JSONObject().put("value", v == null ? JSONObject.NULL : v).toString();
    } catch (Exception e) {
      try { return new JSONObject().put("error", e.getMessage() == null ? e.toString() : e.getMessage()).toString(); } catch (Exception x) { return "{\"error\":\"Unknown error\"}"; }
    }
  }

  /** Every path must stay inside the app's own data folder. */
  private File file(String p) throws IOException {
    File f = new File(p).getCanonicalFile(), r = root.getCanonicalFile();
    if (!f.equals(r) && !f.getPath().startsWith(r.getPath() + "/")) throw new IOException("Path outside the data folder");
    return f;
  }
  private Object run(String name, JSONArray a) throws Exception {
    switch (name) {
      case "exists": return file(a.getString(0)).exists();
      case "mkdir": { File f = file(a.getString(0)); if (!f.isDirectory() && !f.mkdirs()) throw new IOException("Could not create a folder"); return null; }
      case "list": { JSONArray out = new JSONArray(); String[] l = file(a.getString(0)).list(); if (l != null) for (String s : l) out.put(s); return out; }
      case "remove": { File f = file(a.getString(0)); if (f.isDirectory()) throw new IOException("Not a file"); if (f.exists() && !f.delete()) throw new IOException("Could not delete the file"); return null; }
      case "rename": if (!file(a.getString(0)).renameTo(file(a.getString(1)))) throw new IOException("Could not rename the file"); return null;
      case "stat": { File f = file(a.getString(0)); if (!f.exists()) throw new IOException("File not found"); return new JSONObject().put("size", f.length()).put("mtime", f.lastModified()); }
      case "write": try (FileOutputStream o = new FileOutputStream(file(a.getString(0)), a.getBoolean(2))) { o.write(Base64.decode(a.getString(1), Base64.DEFAULT)); if (a.getBoolean(3)) o.getFD().sync(); } return null;
      case "read": try (RandomAccessFile f = new RandomAccessFile(file(a.getString(0)), "r")) {
        f.seek(a.getLong(1)); byte[] b = new byte[(int) Math.max(0, Math.min(a.getInt(2), f.length() - a.getLong(1)))]; f.readFully(b); return Base64.encodeToString(b, Base64.NO_WRAP);
      }
      case "dbOpen": {
        SQLiteDatabase.OpenParams.Builder o = new SQLiteDatabase.OpenParams.Builder();
        o.addOpenFlags(a.getBoolean(1) ? SQLiteDatabase.OPEN_READONLY : SQLiteDatabase.CREATE_IF_NECESSARY);
        // The default handler deletes a damaged database. Leave the file alone, so it can be rescued.
        o.setErrorHandler(db -> { });
        if (!a.getBoolean(1)) o.setJournalMode("TRUNCATE").setSynchronousMode("FULL");
        dbs.add(SQLiteDatabase.openDatabase(file(a.getString(0)), o.build())); return dbs.size() - 1;
      }
      case "dbClose": dbs.get(a.getInt(0)).close(); return null;
      case "sql": return sql(dbs.get(a.getInt(0)), a.getString(1), a.getJSONArray(2));
      case "pdfPages": try (PdfRenderer r = new PdfRenderer(ParcelFileDescriptor.open(stored(a.getString(0)), ParcelFileDescriptor.MODE_READ_ONLY))) { return r.getPageCount(); }
      case "open": open(a.getString(0)); return null;
      case "print": app.runOnUiThread(() -> { String t = a.optString(0, "Gharbook"); ((PrintManager) app.getSystemService(Context.PRINT_SERVICE)).print(t, app.web.createPrintDocumentAdapter(t), null); }); return null;
      case "bars": app.runOnUiThread(() -> app.bars(a.optBoolean(0))); return null;
      case "keyboard": return app.keyboard;
      case "widgets": Widgets.save(app, a.getString(0)); return null;
      case "widgetTaps": return Widgets.taps(app);
      case "widgetTapsDone": Widgets.tapsDone(app, a.getInt(0)); return null;
      case "reminders": Reminders.save(app, a.getString(0), java.time.LocalDateTime.now()); return null;
      case "remindTest": Reminders.test(app); return null;
      case "notifyState": {
        boolean given = app.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED, asked = app.getSharedPreferences("remind", Context.MODE_PRIVATE).getBoolean("asked", false);
        return new JSONObject().put("allowed", Reminders.allowed(app)).put("canAsk", !given && (!asked || app.shouldShowRequestPermissionRationale(android.Manifest.permission.POST_NOTIFICATIONS)));
      }
      case "notifyAsk": app.runOnUiThread(app::askToNotify); return null;
      case "notifySettings": app.startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, app.getPackageName())); return null;
      case "lockState": return new JSONObject().put("on", Lock.on(app)).put("ready", Lock.ready(app));
      case "lockSet": app.runOnUiThread(() -> app.lock.set(a.optBoolean(0))); return null;
      case "photo": app.runOnUiThread(app::photograph); return null;
      case "pinWidget": return Widgets.pin(app, a.getString(0));
      case "sheetReady": return null;
      case "sheetClose": app.runOnUiThread(app::finish); return null;
      case "sheetOpenApp": app.runOnUiThread(() -> { app.startActivity(MainActivity.to(app, a.optString(0))); app.finish(); }); return null;
      case "calendar": calendar(a.getString(0)); return null;
      case "saveStart": {
        savingName = a.getString(0); savingType = a.getString(1);
        ContentValues v = new ContentValues();
        v.put(MediaStore.Downloads.DISPLAY_NAME, savingName); v.put(MediaStore.Downloads.MIME_TYPE, savingType);
        v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Gharbook"); v.put(MediaStore.Downloads.IS_PENDING, 1);
        savingTo = app.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        if (savingTo == null) throw new IOException("Could not write to Downloads");
        saving = app.getContentResolver().openOutputStream(savingTo); return null;
      }
      case "saveChunk": saving.write(Base64.decode(a.getString(0), Base64.DEFAULT)); return null;
      case "saveEnd": {
        saving.close();
        if (!a.getBoolean(0)) { app.getContentResolver().delete(savingTo, null, null); return null; }
        ContentValues v = new ContentValues(); v.put(MediaStore.Downloads.IS_PENDING, 0); app.getContentResolver().update(savingTo, v, null, null);
        app.say("Saved in Downloads/Gharbook: " + savingName, false);
        return null;
      }
      case "sendStart": {
        File dir = sendFolder(app), f = new File(dir, a.getString(0)); dir.mkdirs();
        if (!f.getCanonicalFile().getParentFile().equals(dir.getCanonicalFile())) throw new IOException("Not a file name");
        File[] old = dir.listFiles(); if (old != null) for (File x : old) x.delete();
        sending = f; sendingTo = new FileOutputStream(f); return null;
      }
      case "sendChunk": sendingTo.write(Base64.decode(a.getString(0), Base64.DEFAULT)); return null;
      case "sendEnd": sendingTo.close(); send(sending); return null;
      default: throw new IllegalArgumentException("Unknown request " + name);
    }
  }
  private Object sql(SQLiteDatabase db, String q, JSONArray a) throws Exception {
    String head = q.trim().toUpperCase();
    if (!head.startsWith("SELECT") && !head.startsWith("WITH")) {
      Object[] v = new Object[a.length()]; for (int i = 0; i < v.length; i++) v[i] = a.isNull(i) ? null : a.get(i);
      db.execSQL(q, v); Widgets.changes++; app.saw(); return null;
    }
    String[] v = new String[a.length()]; for (int i = 0; i < v.length; i++) v[i] = a.getString(i);
    JSONArray rows = new JSONArray();
    try (Cursor c = db.rawQuery(q, v)) {
      while (c.moveToNext()) {
        JSONObject r = new JSONObject();
        for (int i = 0; i < c.getColumnCount(); i++) switch (c.getType(i)) {
          case Cursor.FIELD_TYPE_NULL: r.put(c.getColumnName(i), JSONObject.NULL); break;
          case Cursor.FIELD_TYPE_INTEGER: r.put(c.getColumnName(i), c.getLong(i)); break;
          case Cursor.FIELD_TYPE_FLOAT: r.put(c.getColumnName(i), c.getDouble(i)); break;
          default: r.put(c.getColumnName(i), c.getString(i));
        }
        rows.put(r);
      }
    }
    return rows;
  }

  private JSONObject meta(String id) throws Exception {
    if (dbs.isEmpty()) throw new IOException("Not ready");
    try (Cursor c = dbs.get(0).rawQuery("SELECT data FROM records WHERE id = ?", new String[] { id })) {
      if (!c.moveToNext()) throw new IOException("That file is missing");
      return new JSONObject(c.getString(0)).getJSONObject("file");
    }
  }
  private File stored(String id) throws Exception { File f = file(root + "/files/" + meta(id).getString("path")); if (!f.isFile()) throw new IOException("That file is missing"); return f; }
  String mime(String id) throws Exception { return meta(id).getString("mime"); }
  File document(String id) throws Exception { return stored(id); }
  byte[] pdfPage(String id, int n) throws Exception {
    try (PdfRenderer r = new PdfRenderer(ParcelFileDescriptor.open(stored(id), ParcelFileDescriptor.MODE_READ_ONLY)); PdfRenderer.Page p = r.openPage(n)) {
      int w = 1400, h = Math.min(6000, Math.max(1, w * p.getHeight() / Math.max(1, p.getWidth())));
      Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); b.eraseColor(Color.WHITE);
      p.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
      ByteArrayOutputStream o = new ByteArrayOutputStream(); b.compress(Bitmap.CompressFormat.PNG, 100, o); b.recycle(); return o.toByteArray();
    }
  }
  private void open(String id) throws Exception {
    File f = stored(id), base = new File(root, "files").getCanonicalFile();
    Uri.Builder u = new Uri.Builder().scheme("content").authority(app.getPackageName() + ".files");
    for (String s : f.getPath().substring(base.getPath().length() + 1).split("/")) u.appendPath(s);
    try { view(u.build(), mime(id).split(";")[0]); } catch (ActivityNotFoundException e) { throw new IOException("No app on this phone opens this type of file"); }
  }
  /** Shows the dates in the phone's calendar app, which asks before adding them. The file stays in the app's cache, not in Downloads. */
  private void calendar(String ics) throws Exception {
    File f = calendarFile(app); f.getParentFile().mkdirs();
    try (FileOutputStream o = new FileOutputStream(f)) { o.write(ics.getBytes("UTF-8")); }
    Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(new Uri.Builder().scheme("content").authority(app.getPackageName() + ".files").appendPath("calendar.ics").build(), "text/calendar").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    // Other apps also claim to open calendar files, so go straight to a calendar when there is one.
    for (ResolveInfo r : app.getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_APP_CALENDAR), 0))
      try { app.startActivity(new Intent(i).setPackage(r.activityInfo.packageName)); return; } catch (ActivityNotFoundException e) { /* this one cannot open files */ }
    try { app.startActivity(i); } catch (ActivityNotFoundException e) { throw new IOException("No calendar app was found on this phone"); }
  }
  static File calendarFile(Context c) { return new File(c.getCacheDir(), "calendar/gharbook.ics"); }
  static File sendFolder(Context c) { return new File(c.getCacheDir(), "send"); }
  /** Opens Android's list of apps to send a file with. The copy stays in the cache until the next one is sent. */
  private void send(File f) {
    Uri u = new Uri.Builder().scheme("content").authority(app.getPackageName() + ".files").appendPath("send").appendPath(f.getName()).build();
    Intent i = new Intent(Intent.ACTION_SEND).setType("application/octet-stream").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); i.setClipData(android.content.ClipData.newRawUri(f.getName(), u));
    app.runOnUiThread(() -> app.startActivity(Intent.createChooser(i, null)));
  }
  private void view(Uri u, String type) { app.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)); }
}
