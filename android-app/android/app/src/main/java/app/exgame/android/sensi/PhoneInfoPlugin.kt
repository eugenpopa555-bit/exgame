package app.exgame.android.sensi

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.util.DisplayMetrics
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.util.Locale
import kotlin.math.hypot
import kotlin.math.roundToInt
import kotlin.math.sqrt

/** Local, permission-free hardware facts for FF SENSI. No storage, account or other-app access. */
@CapacitorPlugin(name = "PhoneInfo")
class PhoneInfoPlugin : Plugin() {
    @PluginMethod
    fun detect(call: PluginCall) {
        try {
            call.resolve(readPhone())
        } catch (error: Exception) {
            call.reject("Phone information is unavailable", error)
        }
    }

    @Suppress("DEPRECATION")
    private fun readPhone(): JSObject {
        val windowManager = context.getSystemService(Context.WINDOW_SERVICE) as android.view.WindowManager
        val display = windowManager.defaultDisplay
        val metrics = DisplayMetrics()
        display.getRealMetrics(metrics)
        val result = JSObject()
            .put("readerVersion", 2)
            .put("brand", Build.MANUFACTURER?.trim().orEmpty())
            .put("model", Build.MODEL?.trim().orEmpty())
            .put("os", "android")
            .put("osVersion", Build.VERSION.RELEASE?.trim().orEmpty())
            .put("resolution", "${maxOf(metrics.widthPixels, metrics.heightPixels)}×${minOf(metrics.widthPixels, metrics.heightPixels)}")

        // Maximum hardware mode, not a temporary 60 Hz setting or the current app frame rate.
        val refresh = display.supportedModes.maxOfOrNull { it.refreshRate.toDouble() }
        if (refresh != null && refresh.isFinite() && refresh in 30.0..360.0) result.put("hz", refresh.roundToInt().toString())

        val memoryManager = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val memory = ActivityManager.MemoryInfo()
        memoryManager.getMemoryInfo(memory)
        // Decimal GB matches the field unit; Android may report less than the marketed RAM variant.
        if (memory.totalMem > 0) result.put("ram", decimal(memory.totalMem / 1_000_000_000.0))

        // densityDpi is Android's logical UI scaling and must never be presented as physical DPI.
        if (metrics.xdpi in 50.0..2000.0 && metrics.ydpi in 50.0..2000.0) {
            val physicalDpi = sqrt(metrics.xdpi.toDouble() * metrics.ydpi.toDouble())
            if (physicalDpi.isFinite()) result.put("dpi", physicalDpi.roundToInt().toString())
            val inches = hypot(metrics.widthPixels.toDouble() / metrics.xdpi, metrics.heightPixels.toDouble() / metrics.ydpi)
            if (inches.isFinite() && inches in 3.0..20.0) result.put("screen", decimal(inches))
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val soc = Build.SOC_MODEL?.trim().orEmpty()
            if (soc.isNotEmpty()) result.put("cpu", soc)
        }
        // Android exposes neither Free Fire's FPS setting nor the touch-panel sampling rate.
        return result
    }

    private fun decimal(value: Double): String {
        val rounded = value.roundToInt()
        return if (kotlin.math.abs(value - rounded) < 0.05) rounded.toString()
        else String.format(Locale.US, "%.1f", value)
    }
}
