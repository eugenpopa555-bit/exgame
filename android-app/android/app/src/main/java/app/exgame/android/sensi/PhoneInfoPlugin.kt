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
            .put("brand", Build.MANUFACTURER?.trim().orEmpty())
            .put("model", Build.MODEL?.trim().orEmpty())
            .put("os", "android")
            .put("osVersion", Build.VERSION.RELEASE?.trim().orEmpty())
            .put("resolution", "${maxOf(metrics.widthPixels, metrics.heightPixels)}×${minOf(metrics.widthPixels, metrics.heightPixels)}")
            .put("dpi", metrics.densityDpi.toString())

        val refresh = display.refreshRate.roundToInt()
        if (refresh > 0) result.put("hz", refresh.toString())

        val memoryManager = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val memory = ActivityManager.MemoryInfo()
        memoryManager.getMemoryInfo(memory)
        if (memory.totalMem > 0) result.put("ram", decimal(memory.totalMem / 1073741824.0))

        if (metrics.xdpi > 0 && metrics.ydpi > 0) {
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
