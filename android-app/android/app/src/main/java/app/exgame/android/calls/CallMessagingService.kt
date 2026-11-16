package app.exgame.android.calls

import com.capacitorjs.plugins.pushnotifications.MessagingService
import com.google.firebase.messaging.RemoteMessage
import app.exgame.android.MainActivity

/** Handles data-only call pushes natively; everything else keeps the Capacitor behavior. */
class CallMessagingService : MessagingService() {
    override fun onMessageReceived(message: RemoteMessage) {
        val data = message.data
        if (data["type"] == "call") {
            val callId = data["call_id"] ?: return
            if (MainActivity.inForeground) return // the open app already rings and shows its own screen
            CallNotifier.show(applicationContext, IncomingCall(callId, data["user_id"] ?: "", data["nickname"] ?: "EX",
                data["kind"] == "video", data["sig"] ?: "", data["lang"] ?: "ro"))
            return
        }
        super.onMessageReceived(message)
    }
}
