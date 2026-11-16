package app.exgame.android.calls

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.app.Person
import app.exgame.android.MainActivity
import app.exgame.android.R

/** Incoming-call notification with full-screen lock-screen UI and Accept/Decline actions. */
object CallNotifier {
    const val CHANNEL = "exgame_calls_v2"
    const val NOTIFICATION_ID = 7701
    const val EXTRA_ACTION = "exg_call_action"
    const val EXTRA_CALL = "exg_call_id"

    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        val channel = NotificationChannel(CHANNEL, "EX GAMING Apeluri", NotificationManager.IMPORTANCE_HIGH).apply {
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 800, 600, 800)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setSound(Uri.parse("android.resource://${context.packageName}/raw/exgame_call"),
                AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
        }
        manager.createNotificationChannel(channel)
    }

    fun show(context: Context, call: IncomingCall) {
        ensureChannel(context)
        CallStore.saveIncoming(context, call)
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val full = PendingIntent.getActivity(context, 1,
            Intent(context, IncomingCallActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_USER_ACTION), flags)
        val accept = PendingIntent.getActivity(context, 2, acceptIntent(context, call.callId), flags)
        val decline = PendingIntent.getBroadcast(context, 3,
            Intent(context, CallActionReceiver::class.java).putExtra(EXTRA_CALL, call.callId), flags)
        val ru = call.lang == "ru"
        val caller = Person.Builder().setName(call.nickname).setImportant(true).build()
        val builder = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(call.nickname)
            .setContentText(if (call.video) (if (ru) "Видеозвонок" else "Apel video EX GAMING") else (if (ru) "Аудиозвонок" else "Apel audio EX GAMING"))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setTimeoutAfter(45_000)
            .setFullScreenIntent(full, true)
            .setContentIntent(full)
            .setStyle(NotificationCompat.CallStyle.forIncomingCall(caller, decline, accept))
        val notification = builder.build()
        notification.flags = notification.flags or Notification.FLAG_INSISTENT
        context.getSystemService(NotificationManager::class.java)?.notify(NOTIFICATION_ID, notification)
        // Drop the ringing state when the call can no longer be answered.
        Handler(Looper.getMainLooper()).postDelayed({ if (CallStore.incoming(context)?.callId == call.callId) dismiss(context) }, 45_000)
    }

    fun acceptIntent(context: Context, callId: String): Intent =
        Intent(context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(EXTRA_ACTION, "accept").putExtra(EXTRA_CALL, callId)

    fun dismiss(context: Context) {
        context.getSystemService(NotificationManager::class.java)?.cancel(NOTIFICATION_ID)
        CallStore.clearIncoming(context)
        IncomingCallActivity.closeAll()
    }
}
