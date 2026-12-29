package app.gharbook;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;

/** Hands out stored documents, read only, and only to an app that was granted that one address. */
public class FilesProvider extends ContentProvider {
  private File find(Uri uri) throws FileNotFoundException {
    if ("/calendar.ics".equals(uri.getPath())) return Bridge.calendarFile(getContext());
    try {
      File base = new File(Bridge.root(getContext()), "files").getCanonicalFile(), f = new File(base, uri.getPath()).getCanonicalFile();
      if (!f.getPath().startsWith(base.getPath() + "/") || !f.isFile()) throw new FileNotFoundException();
      return f;
    } catch (IOException e) { throw new FileNotFoundException(); }
  }
  @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
    if (!"r".equals(mode)) throw new FileNotFoundException("Read only");
    return ParcelFileDescriptor.open(find(uri), ParcelFileDescriptor.MODE_READ_ONLY);
  }
  @Override public String getType(Uri uri) {
    String p = uri.getPath(), m = p.endsWith(".ics") ? "text/calendar" : MimeTypeMap.getSingleton().getMimeTypeFromExtension(p.substring(p.lastIndexOf('.') + 1).toLowerCase());
    return m == null ? "application/octet-stream" : m;
  }
  @Override public Cursor query(Uri uri, String[] cols, String s, String[] a, String o) {
    if (cols == null) cols = new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE };
    MatrixCursor c = new MatrixCursor(cols);
    try {
      File f = find(uri); Object[] row = new Object[cols.length];
      for (int i = 0; i < cols.length; i++) row[i] = OpenableColumns.DISPLAY_NAME.equals(cols[i]) ? f.getName() : OpenableColumns.SIZE.equals(cols[i]) ? (Object) f.length() : null;
      c.addRow(row);
    } catch (FileNotFoundException e) { /* no row */ }
    return c;
  }
  @Override public boolean onCreate() { return true; }
  @Override public Uri insert(Uri u, ContentValues v) { return null; }
  @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
  @Override public int delete(Uri u, String s, String[] a) { return 0; }
}
