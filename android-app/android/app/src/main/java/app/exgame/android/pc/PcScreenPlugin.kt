package app.exgame.android.pc

import android.content.pm.ActivityInfo
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Computer (emulator) build only: the window stays upright like a phone and the site asks
 * for a wide window just for the games that are played sideways. Changes nothing else.
 */
@CapacitorPlugin(name = "PcScreen")
class PcScreenPlugin : Plugin() {
    @PluginMethod
    fun landscape(call: PluginCall) {
        val on = call.getBoolean("on", false) == true
        activity.runOnUiThread {
            try {
                activity.requestedOrientation =
                    if (on) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                    else ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
            } catch (ignored: RuntimeException) {
                // An emulator that refuses keeps its current window.
            }
        }
        call.resolve()
    }
}
