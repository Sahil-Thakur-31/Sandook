package app.gharbook;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.CancellationSignal;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;

/**
 * The app lock: fingerprint, face or the phone's own PIN. It keeps someone who is handed an unlocked phone out of the
 * records. The choice stays on this phone and is never part of a backup.
 */
class Lock {
  private static final long AWAY = 60000;
  /** Shared by the app and the small widget window, so opening one after the other asks once. */
  private static boolean open; private static long left; private static int visible;
  private final MainActivity app; private View cover; private boolean asking;
  /** What was asked for while the app was still locked. */
  Runnable then;

  Lock(MainActivity app) { this.app = app; }
  private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("lock", Context.MODE_PRIVATE); }
  static boolean on(Context c) { return prefs(c).getBoolean("on", false); }
  static boolean ready(Context c) { return c.getSystemService(KeyguardManager.class).isDeviceSecure(); }

  void start() {
    // The phone's own PIN screen covers the app and gives it back. The answer decides, not this.
    if (visible++ == 0 && asking) return;
    if (visible == 1 && SystemClock.elapsedRealtime() - left > AWAY) open = false;
    app.setRecentsScreenshotEnabled(!on(app));
    if (!on(app) || open) { uncover(); return; }
    // The phone has no screen lock any more. Removing that needs its PIN, so this gives nothing away, and nothing else could open the app.
    if (!ready(app)) { prefs(app).edit().putBoolean("on", false).apply(); uncover(); app.say("App lock is off, because this phone no longer has a screen lock", true); return; }
    cover(); if (!asking) ask("Open Gharbook", () -> { open = true; uncover(); }, null);
  }
  void stop() { visible = Math.max(0, visible - 1); if (visible == 0 && !asking) left = SystemClock.elapsedRealtime(); }

  /** Turning it on or off both need the lock itself, so it is known to work before it is relied on. */
  void set(boolean to) {
    if (to == on(app)) return;
    ask(to ? "Turn on the app lock" : "Turn off the app lock", () -> { prefs(app).edit().putBoolean("on", to).apply(); open = true; app.setRecentsScreenshotEnabled(!to); app.tell("gharbook-lock", String.valueOf(to)); }, () -> app.tell("gharbook-lock", String.valueOf(!to)));
  }
  private void ask(String title, Runnable yes, Runnable no) {
    asking = true;
    new BiometricPrompt.Builder(app).setTitle(title).setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL).build()
      .authenticate(new CancellationSignal(), app.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
        @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { asking = false; left = SystemClock.elapsedRealtime(); yes.run(); }
        @Override public void onAuthenticationError(int code, CharSequence why) { asking = false; if (visible == 0) left = SystemClock.elapsedRealtime(); if (no != null) no.run(); }
      });
  }
  /** Hides the page from the eye, from touch and from screen readers. */
  private void cover() {
    app.web.setVisibility(View.INVISIBLE); if (cover != null) return;
    cover = app.getLayoutInflater().inflate(R.layout.lock, null); cover.findViewById(R.id.open).setOnClickListener(v -> { if (!asking) ask("Open Gharbook", () -> { open = true; uncover(); }, null); });
    app.addContentView(cover, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
  }
  private void uncover() { if (cover != null) { ((ViewGroup) cover.getParent()).removeView(cover); cover = null; } app.web.setVisibility(View.VISIBLE); Runnable r = then; then = null; if (r != null) r.run(); }
  boolean covered() { return cover != null; }
}
