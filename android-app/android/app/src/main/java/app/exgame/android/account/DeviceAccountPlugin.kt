package app.exgame.android.account

import android.provider.Settings
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.security.MessageDigest

/** Returns only a one-way app-scoped key; the raw Android ID never reaches the WebView or server. */
@CapacitorPlugin(name = "DeviceAccount")
class DeviceAccountPlugin : Plugin() {
    @PluginMethod
    fun getKey(call: PluginCall) {
        val androidId = Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID)
        if (androidId.isNullOrBlank()) {
            call.reject("Device login hint is unavailable")
            return
        }
        val bytes = MessageDigest.getInstance("SHA-256")
            .digest("app.exgame.android.login-hint.v1:$androidId".toByteArray(Charsets.UTF_8))
        val key = bytes.joinToString("") { "%02x".format(it.toInt() and 0xff) }
        call.resolve(JSObject().put("key", key))
    }
}
