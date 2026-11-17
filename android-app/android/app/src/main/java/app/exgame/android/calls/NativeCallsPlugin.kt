package app.exgame.android.calls

import android.content.Intent
import android.Manifest
import android.net.Uri
import android.provider.Settings
import com.getcapacitor.PermissionState
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/** Bridge between the web call logic (permissions, tokens) and the native call engine. */
@CapacitorPlugin(name = "NativeCalls", permissions = [
    Permission(alias = "microphone", strings = [Manifest.permission.RECORD_AUDIO]),
    Permission(alias = "camera", strings = [Manifest.permission.CAMERA])
])
class NativeCallsPlugin : Plugin(), CallEvents {
    private fun capturePermissions(): JSObject = JSObject()
        .put("microphone", if (getPermissionState("microphone") == PermissionState.GRANTED) "granted" else if (getPermissionState("microphone") == PermissionState.DENIED) "denied" else "prompt")
        .put("camera", if (getPermissionState("camera") == PermissionState.GRANTED) "granted" else if (getPermissionState("camera") == PermissionState.DENIED) "denied" else "prompt")

    @PluginMethod fun checkCapturePermissions(call: PluginCall) { call.resolve(capturePermissions()) }
    @PluginMethod fun requestCapturePermissions(call: PluginCall) {
        val kind = call.getString("kind")
        if (kind != "microphone" && kind != "camera") { call.reject("Invalid permission"); return }
        if (getPermissionState(kind) == PermissionState.GRANTED) call.resolve(capturePermissions())
        else requestPermissionForAlias(kind, call, "capturePermissionResult")
    }
    @PermissionCallback private fun capturePermissionResult(call: PluginCall) { call.resolve(capturePermissions()) }
    @PluginMethod fun openPermissionSettings(call: PluginCall) {
        activity.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}")))
        call.resolve()
    }
    override fun load() {
        CallEngine.bridge = this
        CallNotifier.ensureChannel(context)
        activity?.intent?.let { capture(it) }
    }

    override fun handleOnNewIntent(intent: Intent) { super.handleOnNewIntent(intent); capture(intent)?.let { (a, id) -> notifyListeners("callAction", JSObject().put("action", a).put("callId", id), true); CallStore.takePending(context) } }

    private fun capture(intent: Intent): Pair<String, String>? {
        val action = intent.getStringExtra(CallNotifier.EXTRA_ACTION) ?: return null
        val id = intent.getStringExtra(CallNotifier.EXTRA_CALL) ?: return null
        intent.removeExtra(CallNotifier.EXTRA_ACTION)
        CallNotifier.dismiss(context)
        CallStore.setPending(context, action, id)
        return action to id
    }

    @PluginMethod fun available(call: PluginCall) { call.resolve(JSObject().put("value", true)) }

    @PluginMethod fun getPending(call: PluginCall) {
        val p = CallStore.takePending(context)
        call.resolve(if (p == null) JSObject() else JSObject().put("action", p.first).put("callId", p.second))
    }

    @PluginMethod fun join(call: PluginCall) {
        val appId = call.getString("appId"); val channel = call.getString("channel"); val token = call.getString("token")
        if (appId == null || channel == null || token == null) return call.reject("Missing access")
        CallEngine.leave(false)
        CallEngine.prepare(JoinRequest(appId, channel, token, call.getInt("uid") ?: 0, call.getBoolean("video") ?: false,
            call.getString("nickname") ?: "EX", call.getString("lang") ?: "ro"))
        activity.startActivity(Intent(context, CallActivity::class.java))
        call.resolve()
    }

    @PluginMethod fun renewToken(call: PluginCall) { call.getString("token")?.let { CallEngine.renew(it) }; call.resolve() }
    @PluginMethod fun leave(call: PluginCall) { activity.runOnUiThread { CallEngine.leave(false) }; call.resolve() }
    @PluginMethod fun dismiss(call: PluginCall) {
        val id = call.getString("callId")
        if (id == null || CallStore.incoming(context)?.callId == id) CallNotifier.dismiss(context)
        call.resolve()
    }

    override fun onConnected() = notifyListeners("connected", JSObject())
    override fun onEnded() = notifyListeners("ended", JSObject())
    override fun onTokenWillExpire() = notifyListeners("tokenWillExpire", JSObject())
}
