package app.exgame.android.booster

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.graphics.Canvas
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.PixelFormat
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.util.DisplayMetrics
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.sin

/**
 * Keeps the EX SENSY BOOSTER marker above other apps while the player uses them.
 * Unlocked: the marker can be dragged. Locked: it stays fixed and lets every touch
 * pass through untouched to the app underneath. Nothing here changes another app's input.
 */
class SensyOverlayService : Service() {
    private lateinit var windows: WindowManager
    private lateinit var prefs: SharedPreferences
    private var marker: MarkerView? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        windows = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        prefs = getSharedPreferences(SensyBoosterPlugin.PREFS, Context.MODE_PRIVATE)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> { stopSelf(); return START_NOT_STICKY }
            ACTION_LOCK -> prefs.edit().putBoolean("locked", !prefs.getBoolean("locked", false)).apply()
        }
        startInForeground()
        if (!Settings.canDrawOverlays(this)) { stopSelf(); return START_NOT_STICKY }
        attach()
        running = true
        return START_NOT_STICKY
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        if (marker != null) attach()
    }

    override fun onDestroy() {
        running = false
        marker?.let { runCatching { windows.removeView(it) } }
        marker = null
        super.onDestroy()
    }

    private fun dp(value: Float) = value * resources.displayMetrics.density

    @Suppress("DEPRECATION")
    private fun screen(): DisplayMetrics = DisplayMetrics().also { windows.defaultDisplay.getRealMetrics(it) }

    /** Adds the marker, or re-reads the saved settings and repositions the one already shown. */
    private fun attach() {
        val locked = prefs.getBoolean("locked", false)
        val button = dp(prefs.getFloat("size", 64f))
        val reach = dp(prefs.getFloat("maxDrag", 120f))
        val side = (button + reach * 2).toInt()
        val metrics = screen()
        val params = WindowManager.LayoutParams(
            side, side,
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
                (if (locked) WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE else WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL),
            PixelFormat.TRANSLUCENT
        )
        params.gravity = Gravity.TOP or Gravity.START
        params.x = (prefs.getFloat("x", 0.78f) * metrics.widthPixels - side / 2f).toInt()
        params.y = (prefs.getFloat("y", 0.72f) * metrics.heightPixels - side / 2f).toInt()
        // Android 12+ lets touches through a foreign overlay only when it is at most 80% opaque.
        val opacity = prefs.getFloat("opacity", 60f) / 100f
        params.alpha = if (locked) min(opacity, 0.8f) else opacity

        val view = marker ?: MarkerView(this).also { marker = it }
        view.configure(button, reach, prefs.getFloat("angle", 0f), locked)
        if (view.isAttachedToWindow) windows.updateViewLayout(view, params) else windows.addView(view, params)
        view.onMoved = { centerX, centerY ->
            val now = screen()
            prefs.edit()
                .putFloat("x", (centerX / now.widthPixels).coerceIn(0f, 1f))
                .putFloat("y", (centerY / now.heightPixels).coerceIn(0f, 1f))
                .apply()
        }
        view.windows = windows
        view.params = params
    }

    private fun startInForeground() {
        val russian = prefs.getString("lang", "ro") == "ru"
        val locked = prefs.getBoolean("locked", false)
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager?.createNotificationChannel(NotificationChannel(CHANNEL, "EX SENSY BOOSTER", NotificationManager.IMPORTANCE_LOW))
        }
        fun action(name: String) = PendingIntent.getService(
            this, name.hashCode(), Intent(this, SensyOverlayService::class.java).setAction(name),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val lockLabel = if (locked) (if (russian) "Разблокировать" else "Deblochează") else (if (russian) "Закрепить" else "Blochează")
        val notification: Notification = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(applicationInfo.icon)
            .setContentTitle("EX SENSY BOOSTER PRO")
            .setContentText(
                if (locked) (if (russian) "Кнопка закреплена" else "Butonul este blocat")
                else (if (russian) "Перетащи кнопку и закрепи её" else "Mută butonul, apoi blochează-l")
            )
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .addAction(0, lockLabel, action(ACTION_LOCK))
            .addAction(0, if (russian) "Выключить" else "Oprește", action(ACTION_STOP))
            .build()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    /** Transparent ring with a centre dot and the adjustable maximum-distance line. */
    @SuppressLint("ViewConstructor", "ClickableViewAccessibility")
    private class MarkerView(context: Context) : View(context) {
        var onMoved: ((Float, Float) -> Unit)? = null
        var windows: WindowManager? = null
        var params: WindowManager.LayoutParams? = null
        private var button = 0f
        private var reach = 0f
        private var angle = 0f
        private var locked = false
        private var grabX = 0f
        private var grabY = 0f
        private var dragging = false
        private val density = resources.displayMetrics.density
        private val red = 0xFFFF2B2B.toInt()
        private val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 2.5f * density; color = red }
        private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL; color = 0x33FF2B2B }
        private val dot = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL; color = red }
        private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE; strokeWidth = 2f * density; color = red
            pathEffect = DashPathEffect(floatArrayOf(6f * density, 5f * density), 0f)
        }

        fun configure(button: Float, reach: Float, angle: Float, locked: Boolean) {
            this.button = button; this.reach = reach; this.angle = angle; this.locked = locked
            ring.pathEffect = if (locked) null else DashPathEffect(floatArrayOf(5f * density, 4f * density), 0f)
            invalidate()
        }

        override fun onDraw(canvas: Canvas) {
            val cx = width / 2f
            val cy = height / 2f
            if (reach > 0f) {
                val radians = Math.toRadians(angle.toDouble())
                val endX = cx + (sin(radians) * reach).toFloat()
                val endY = cy - (cos(radians) * reach).toFloat()
                canvas.drawLine(cx, cy, endX, endY, line)
                canvas.drawCircle(endX, endY, 4f * density, dot)
            }
            val radius = button / 2f - ring.strokeWidth
            canvas.drawCircle(cx, cy, radius, fill)
            canvas.drawCircle(cx, cy, radius, ring)
            canvas.drawCircle(cx, cy, 4f * density, dot)
        }

        override fun onTouchEvent(event: MotionEvent): Boolean {
            val layout = params ?: return false
            if (locked) return false
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    // Only the round button itself can be grabbed, not the area around the line.
                    if (hypot(event.x - width / 2f, event.y - height / 2f) > button / 2f + 8f * density) return false
                    dragging = true
                    grabX = event.rawX - layout.x
                    grabY = event.rawY - layout.y
                }
                MotionEvent.ACTION_MOVE -> if (dragging) {
                    layout.x = (event.rawX - grabX).toInt()
                    layout.y = (event.rawY - grabY).toInt()
                    windows?.updateViewLayout(this, layout)
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> if (dragging) {
                    dragging = false
                    onMoved?.invoke(layout.x + width / 2f, layout.y + height / 2f)
                }
            }
            return dragging || event.actionMasked == MotionEvent.ACTION_UP
        }
    }

    companion object {
        const val ACTION_SHOW = "app.exgame.android.booster.SHOW"
        const val ACTION_REFRESH = "app.exgame.android.booster.REFRESH"
        const val ACTION_LOCK = "app.exgame.android.booster.LOCK"
        const val ACTION_STOP = "app.exgame.android.booster.STOP"
        private const val CHANNEL = "exgame_booster_v1"
        private const val NOTIFICATION_ID = 7421

        @Volatile
        var running = false
    }
}
