package app.exgame.android.calls

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/** Decline straight from the notification, even when the app is closed. */
class CallActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val callId = intent.getStringExtra(CallNotifier.EXTRA_CALL) ?: return
        val call = CallStore.incoming(context)
        CallNotifier.dismiss(context)
        if (call == null || call.callId != callId) return
        CallStore.setPending(context, "decline", callId)
        val pending = goAsync()
        thread {
            try {
                val conn = URL("https://exgame.app/api/public/calls/decline").openConnection() as HttpURLConnection
                conn.requestMethod = "POST"; conn.doOutput = true; conn.connectTimeout = 8000; conn.readTimeout = 8000
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(JSONObject().put("call", call.callId).put("user", call.userId).put("sig", call.sig).toString().toByteArray()) }
                conn.responseCode; conn.disconnect()
            } catch (_: Exception) { /* app retries the decline on next open */ }
            finally { pending.finish() }
        }
    }
}
