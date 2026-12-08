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
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.util.DisplayMetrics
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.sin

/**
 * Keeps the EX SENSY BOOSTER marker above other apps while the player uses them.
 * Unlocked: the marker can be dragged. Locked: it stays fixed and lets every touch
 * pass through untouched to the app underneath. A small round picture button stays
 * touchable beside it: tapping it opens the lock / show / close controls right there, so the
 * player never has to return to EX GAMING. Nothing here changes another app's input.
 */
class SensyOverlayService : Service() {
    private lateinit var windows: WindowManager
    private lateinit var prefs: SharedPreferences
    private var marker: MarkerView? = null
    private var bubble: BubbleView? = null
    private var panel: View? = null
    private var panelClosedAt = 0L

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
        attachBubble()
        if (panel != null) { closePanel(); openPanel() }
        running = true
        return START_NOT_STICKY
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        closePanel()
        attach()
        if (bubble != null) attachBubble()
    }

    override fun onDestroy() {
        running = false
        closePanel()
        marker?.let { runCatching { windows.removeView(it) } }
        marker = null
        bubble?.let { runCatching { windows.removeView(it) } }
        bubble = null
        super.onDestroy()
    }

    private fun dp(value: Float) = value * resources.displayMetrics.density

    @Suppress("DEPRECATION")
    private fun screen(): DisplayMetrics = DisplayMetrics().also { windows.defaultDisplay.getRealMetrics(it) }

    /** Adds the marker, or re-reads the saved settings and repositions the one already shown. */
    private fun attach() {
        if (prefs.getBoolean("hidden", false)) {
            marker?.let { runCatching { windows.removeView(it) } }
            marker = null
            return
        }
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

    private fun overlayType() =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE

    /** The always-touchable round picture button; a tap opens the controls, a drag moves it. */
    private fun attachBubble() {
        val side = dp(BUBBLE_DP).toInt()
        val metrics = screen()
        val params = WindowManager.LayoutParams(
            side, side, overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        )
        params.gravity = Gravity.TOP or Gravity.START
        params.x = (prefs.getFloat("bx", 0.1f) * metrics.widthPixels - side / 2f).toInt().coerceIn(0, maxOf(0, metrics.widthPixels - side))
        params.y = (prefs.getFloat("by", 0.3f) * metrics.heightPixels - side / 2f).toInt().coerceIn(0, maxOf(0, metrics.heightPixels - side))
        val view = bubble ?: BubbleView(this).also { bubble = it }
        view.configure(prefs.getBoolean("locked", false), !prefs.getBoolean("hidden", false))
        view.windows = windows
        view.params = params
        view.onMoved = { centerX, centerY ->
            val now = screen()
            prefs.edit()
                .putFloat("bx", (centerX / now.widthPixels).coerceIn(0f, 1f))
                .putFloat("by", (centerY / now.heightPixels).coerceIn(0f, 1f))
                .apply()
        }
        view.onDragStart = { closePanel() }
        view.onTap = {
            // The tap that closed the panel from outside must not reopen it at once.
            if (panel != null) closePanel()
            else if (System.currentTimeMillis() - panelClosedAt > 250) openPanel()
        }
        if (view.isAttachedToWindow) windows.updateViewLayout(view, params) else windows.addView(view, params)
    }

    private fun closePanel() {
        panel?.let { runCatching { windows.removeView(it) }; panelClosedAt = System.currentTimeMillis() }
        panel = null
    }

    /** Re-reads the saved choices and redraws the marker, the picture button, the panel and the notification. */
    private fun refresh() {
        startInForeground()
        attach()
        attachBubble()
        if (panel != null) { closePanel(); panelClosedAt = 0L; openPanel() }
    }

    /** Small control window beside the picture button: lock, show or hide the marker, open the app, close. */
    @SuppressLint("ClickableViewAccessibility")
    private fun openPanel() {
        val anchor = bubble?.params ?: return
        val russian = prefs.getString("lang", "ro") == "ru"
        val locked = prefs.getBoolean("locked", false)
        val hidden = prefs.getBoolean("hidden", false)
        val pad = dp(10f).toInt()
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
            background = GradientDrawable().apply {
                setColor(0xF20A0A0E.toInt())
                cornerRadius = dp(16f)
                setStroke(dp(1.5f).toInt(), 0xFFFF2B2B.toInt())
            }
        }
        box.addView(TextView(this).apply {
            text = "EX SENSY BOOSTER"
            setTextColor(0xFFFF4D4D.toInt())
            textSize = 12f
            letterSpacing = 0.08f
            setPadding(pad / 2, 0, pad / 2, pad / 2)
        })
        fun row(label: String, accent: Boolean, action: () -> Unit) {
            box.addView(TextView(this).apply {
                text = label
                textSize = 15f
                setTextColor(0xFFFFFFFF.toInt())
                minWidth = dp(190f).toInt()
                setPadding(pad, pad, pad, pad)
                background = GradientDrawable().apply {
                    setColor(if (accent) 0x55FF2B2B else 0x22FFFFFF)
                    cornerRadius = dp(10f)
                }
                setOnClickListener { action() }
            }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(6f).toInt() })
        }
        if (!hidden) {
            row(
                if (locked) (if (russian) "🔓  Разблокировать цель" else "🔓  Deblochează ținta")
                else (if (russian) "🔒  Закрепить цель" else "🔒  Blochează ținta"),
                !locked
            ) { prefs.edit().putBoolean("locked", !locked).apply(); refresh() }
        }
        row(
            if (hidden) (if (russian) "🎯  Включить цель" else "🎯  Activează ținta")
            else (if (russian) "🚫  Выключить цель" else "🚫  Dezactivează ținta"),
            hidden
        ) { prefs.edit().putBoolean("hidden", !hidden).apply(); refresh() }
        row(if (russian) "⚙️  Настройки в EX GAME" else "⚙️  Reglaje în EX GAME", false) {
            closePanel()
            packageManager.getLaunchIntentForPackage(packageName)?.let {
                runCatching { startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            }
        }
        row(if (russian) "✕  Убрать с экрана" else "✕  Scoate de pe ecran", false) { stopSelf() }

        val metrics = screen()
        val side = dp(BUBBLE_DP).toInt()
        val gap = dp(8f).toInt()
        val onLeft = anchor.x + side / 2 < metrics.widthPixels / 2
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT, overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
            PixelFormat.TRANSLUCENT
        )
        params.gravity = Gravity.TOP or (if (onLeft) Gravity.START else Gravity.END)
        params.x = if (onLeft) anchor.x + side + gap else metrics.widthPixels - anchor.x + gap
        params.y = anchor.y.coerceIn(0, maxOf(0, metrics.heightPixels - dp(PANEL_DP).toInt()))
        box.setOnTouchListener { _, event ->
            if (event.actionMasked == MotionEvent.ACTION_OUTSIDE) { closePanel(); true } else false
        }
        closePanel()
        panelClosedAt = 0L
        windows.addView(box, params)
        panel = box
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
                if (russian) "Нажми на круг с черепом на экране: замок и управление" else "Apasă cercul cu craniu de pe ecran: lacăt și comenzi"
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

    /** Round picture button. Shows a small lock badge while the marker is locked, and dims when it is off. */
    @SuppressLint("ViewConstructor", "ClickableViewAccessibility")
    private class BubbleView(context: Context) : View(context) {
        var onMoved: ((Float, Float) -> Unit)? = null
        var onTap: (() -> Unit)? = null
        var onDragStart: (() -> Unit)? = null
        var windows: WindowManager? = null
        var params: WindowManager.LayoutParams? = null
        private var locked = false
        private var active = true
        private var downX = 0f
        private var downY = 0f
        private var grabX = 0f
        private var grabY = 0f
        private var dragging = false
        private val slop = ViewConfiguration.get(context).scaledTouchSlop
        private val density = resources.displayMetrics.density
        private val picture: Bitmap? = runCatching {
            // Looked up by name so a missing picture file can never stop the build.
            val id = resources.getIdentifier("sensy_bubble", "drawable", context.packageName)
            if (id != 0) BitmapFactory.decodeResource(resources, id) else null
        }.getOrNull() ?: SensyBubbleArt.decode()
        private val image = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
        private val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 2f * density }
        private val badge = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL; color = 0xFFFF2B2B.toInt() }
        private val glyph = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFFFFFFF.toInt() }
        private val area = RectF()

        fun configure(locked: Boolean, active: Boolean) {
            this.locked = locked; this.active = active
            image.alpha = if (active) 255 else 130
            ring.color = if (active) 0xFFFF2B2B.toInt() else 0xFF8A8A8A.toInt()
            invalidate()
        }

        override fun onDraw(canvas: Canvas) {
            val inset = ring.strokeWidth
            area.set(inset, inset, width - inset, height - inset)
            picture?.let { canvas.drawBitmap(it, null, area, image) }
            canvas.drawCircle(width / 2f, height / 2f, width / 2f - inset, ring)
            if (locked && active) {
                // Small padlock in the lower right corner.
                val r = 8f * density
                val bx = width - r - inset
                val by = height - r - inset
                canvas.drawCircle(bx, by, r, badge)
                glyph.style = Paint.Style.FILL
                canvas.drawRect(bx - 3.6f * density, by - 0.6f * density, bx + 3.6f * density, by + 4.4f * density, glyph)
                glyph.style = Paint.Style.STROKE
                glyph.strokeWidth = 1.4f * density
                area.set(bx - 2.4f * density, by - 4.6f * density, bx + 2.4f * density, by + 1.6f * density)
                canvas.drawArc(area, 180f, 180f, false, glyph)
            }
        }

        override fun onTouchEvent(event: MotionEvent): Boolean {
            val layout = params ?: return false
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    dragging = false
                    downX = event.rawX; downY = event.rawY
                    grabX = event.rawX - layout.x
                    grabY = event.rawY - layout.y
                }
                MotionEvent.ACTION_MOVE -> {
                    if (!dragging && (abs(event.rawX - downX) > slop || abs(event.rawY - downY) > slop)) {
                        dragging = true
                        onDragStart?.invoke()
                    }
                    if (dragging) {
                        layout.x = (event.rawX - grabX).toInt()
                        layout.y = (event.rawY - grabY).toInt()
                        windows?.updateViewLayout(this, layout)
                    }
                }
                MotionEvent.ACTION_UP -> if (dragging) {
                    dragging = false
                    onMoved?.invoke(layout.x + width / 2f, layout.y + height / 2f)
                } else onTap?.invoke()
                MotionEvent.ACTION_CANCEL -> dragging = false
            }
            return true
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
        private const val BUBBLE_DP = 54f
        private const val PANEL_DP = 260f

        @Volatile
        var running = false
    }
}
