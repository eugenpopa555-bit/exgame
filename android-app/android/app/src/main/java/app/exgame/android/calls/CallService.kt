package app.exgame.android.calls

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import app.exgame.android.R

/** Keeps the call alive with the screen off or the app in background. */
class CallService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val video = intent?.getBooleanExtra("video", false) ?: false
        val name = intent?.getStringExtra("nickname") ?: "EX"
        if (Build.VERSION.SDK_INT >= 26) getSystemService(NotificationManager::class.java)?.createNotificationChannel(
            NotificationChannel("exgame_ongoing_call", "Apel în curs", NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(this, 9, Intent(this, CallActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)
        val n = NotificationCompat.Builder(this, "exgame_ongoing_call")
            .setSmallIcon(R.mipmap.ic_launcher).setContentTitle(name).setContentText("EX GAMING · apel în curs")
            .setOngoing(true).setContentIntent(open).setCategory(NotificationCompat.CATEGORY_CALL).build()
        var type = 0
        if (Build.VERSION.SDK_INT >= 30) {
            type = ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            if (video) type = type or ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA
        }
        try { ServiceCompat.startForeground(this, 7702, n, type) } catch (_: Exception) { stopSelf() }
        return START_NOT_STICKY
    }
}
