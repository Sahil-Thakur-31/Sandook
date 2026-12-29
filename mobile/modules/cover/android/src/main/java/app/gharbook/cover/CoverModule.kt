package app.gharbook.cover

import android.os.Build
import android.view.WindowManager
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Hides the page in the list of open apps. Android 13 and newer can do that alone. Older ones can only do it by
 * stopping screenshots too. Nothing here watches for screenshots.
 */
class CoverModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("Cover")
    AsyncFunction("cover") { on: Boolean ->
      val page = appContext.currentActivity ?: return@AsyncFunction false
      if (Build.VERSION.SDK_INT >= 33) page.setRecentsScreenshotEnabled(!on)
      else if (on) page.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
      else page.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
      true
    }.runOnQueue(Queues.MAIN)
  }
}
