package app.exgame.android.cache

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/** Cache inspection and deletion run off the UI and bridge threads. No account/storage deletion. */
@CapacitorPlugin(name = "AppCache")
class AppCachePlugin : Plugin() {
    private val worker = Executors.newSingleThreadExecutor()
    private val clearing = AtomicBoolean(false)
    private fun folders(): List<File> = listOfNotNull(context.cacheDir, context.externalCacheDir).distinct()
    private fun linked(file: File): Boolean = try {
        val parent = file.parentFile?.canonicalFile
        file.canonicalFile != File(parent, file.name).absoluteFile
    } catch (_: Exception) { true }
    private fun sizeOf(file: File): Long = try {
        if (linked(file)) 0L
        else if (file.isDirectory) (file.listFiles() ?: emptyArray()).sumOf { sizeOf(it) }
        else file.length()
    } catch (_: Exception) { 0L }
    private fun total(): Long = folders().sumOf { sizeOf(it) }
    private fun deleteTemporary(file: File) {
        try {
            val name = file.name.lowercase()
            if (name.contains("webview") || name.contains("chromium")) return
            if (linked(file)) { file.delete(); return }
            if (file.isDirectory) for (child in file.listFiles() ?: emptyArray()) deleteTemporary(child)
            file.delete()
        } catch (_: Exception) { /* in use or inaccessible */ }
    }
    @PluginMethod
    fun size(call: PluginCall) {
        worker.execute { call.resolve(JSObject().put("bytes", total())) }
    }
    @PluginMethod
    fun clear(call: PluginCall) {
        if (!clearing.compareAndSet(false, true)) { call.reject("Cache cleanup already running"); return }
        worker.execute {
            val before = total()
            activity.runOnUiThread {
                if (activity.isDestroyed || worker.isShutdown) {
                    clearing.set(false); call.reject("Activity closed"); return@runOnUiThread
                }
                try { bridge.webView.clearCache(true) } catch (_: RuntimeException) { }
                worker.execute {
                    try {
                        for (folder in folders()) for (child in folder.listFiles() ?: emptyArray()) deleteTemporary(child)
                        call.resolve(JSObject().put("freed", maxOf(0L, before - total())))
                    } catch (_: Exception) { call.reject("Cache cleanup failed") }
                    finally { clearing.set(false) }
                }
            }
        }
    }
    override fun handleOnDestroy() {
        worker.shutdown()
        super.handleOnDestroy()
    }
}
