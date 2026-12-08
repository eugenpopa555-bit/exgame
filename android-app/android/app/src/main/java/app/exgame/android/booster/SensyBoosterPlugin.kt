package app.exgame.android.booster

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * EX SENSY BOOSTER PRO bridge. Shows a movable, lockable marker above other apps.
 * It is display-only: it never reads, injects or alters touches of another app.
 */
@CapacitorPlugin(name = "SensyBooster")
class SensyBoosterPlugin : Plugin() {
    @PluginMethod
    fun status(call: PluginCall) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        call.resolve(
            JSObject()
                .put("permission", Settings.canDrawOverlays(context))
                .put("running", SensyOverlayService.running)
                .put("x", prefs.getFloat("x", 0.78f).toDouble())
                .put("y", prefs.getFloat("y", 0.72f).toDouble())
                .put("locked", prefs.getBoolean("locked", false))
        )
    }

    @PluginMethod
    fun requestPermission(call: PluginCall) {
        val intent = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        call.resolve()
    }

    @PluginMethod
    fun show(call: PluginCall) {
        if (!Settings.canDrawOverlays(context)) {
            call.reject("Overlay permission is missing")
            return
        }
        save(call)
        // Switching on from the app always shows the marker again, even if it was turned off from the on-screen button.
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("hidden", false).apply()
        ContextCompat.startForegroundService(context, Intent(context, SensyOverlayService::class.java).setAction(SensyOverlayService.ACTION_SHOW))
        call.resolve()
    }

    @PluginMethod
    fun update(call: PluginCall) {
        save(call)
        if (SensyOverlayService.running) {
            context.startService(Intent(context, SensyOverlayService::class.java).setAction(SensyOverlayService.ACTION_REFRESH))
        }
        call.resolve()
    }

    @PluginMethod
    fun hide(call: PluginCall) {
        context.stopService(Intent(context, SensyOverlayService::class.java))
        call.resolve()
    }

    private fun save(call: PluginCall) {
        fun number(key: String, low: Double, high: Double, fallback: Double) =
            (call.getDouble(key) ?: fallback).coerceIn(low, high).toFloat()
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putFloat("x", number("x", 0.0, 1.0, 0.78))
            .putFloat("y", number("y", 0.0, 1.0, 0.72))
            .putFloat("size", number("size", 36.0, 120.0, 64.0))
            .putFloat("opacity", number("opacity", 10.0, 100.0, 60.0))
            .putFloat("maxDrag", number("maxDrag", 0.0, 300.0, 120.0))
            .putFloat("angle", number("angle", -45.0, 45.0, 0.0))
            .putBoolean("locked", call.getBoolean("locked") ?: false)
            .putString("lang", if (call.getString("lang") == "ru") "ru" else "ro")
            .apply()
    }

    companion object {
        const val PREFS = "sensy_booster"
    }
}
