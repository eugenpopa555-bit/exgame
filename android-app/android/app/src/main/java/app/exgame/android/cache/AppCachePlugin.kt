package app.exgame.android.cache

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File

/**
 * Temporary files only: the WebView's download cache and the app's cache folders.
 * Sign-in, saved settings and the WebView's own storage are never touched.
 */
@CapacitorPlugin(name = "AppCache")
class AppCachePlugin : Plugin() {
    private fun folders(): List<File> = listOfNotNull(context.cacheDir, context.externalCacheDir)

    private fun sizeOf(file: File): Long = try {
        if (file.isDirectory) (file.listFiles() ?: emptyArray()).sumOf { sizeOf(it) } else file.length()
    } catch (error: RuntimeException) { 0L }

    private fun total(): Long = folders().sumOf { sizeOf(it) }

    @PluginMethod
    fun size(call: PluginCall) {
        call.resolve(JSObject().put("bytes", total()))
    }

    @PluginMethod
    fun clear(call: PluginCall) {
        val before = total()
        activity.runOnUiThread {
            try { bridge.webView.clearCache(true) } catch (error: RuntimeException) { /* the WebView keeps its cache */ }
            Thread {
                for (folder in folders()) for (child in folder.listFiles() ?: emptyArray()) {
                    // The running WebView owns these folders; clearCache above already emptied what is safe.
                    val name = child.name.lowercase()
                    if (name.contains("webview") || name.contains("chromium")) continue
                    try { child.deleteRecursively() } catch (error: RuntimeException) { /* in use, left in place */ }
                }
                call.resolve(JSObject().put("freed", maxOf(0L, before - total())))
            }.start()
        }
    }
}
