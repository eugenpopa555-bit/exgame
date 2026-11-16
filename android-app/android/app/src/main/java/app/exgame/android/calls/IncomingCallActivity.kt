package app.exgame.android.calls

import android.app.Activity
import android.app.KeyguardManager
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.WindowManager
import android.view.animation.Animation
import android.view.animation.ScaleAnimation
import android.widget.LinearLayout
import java.lang.ref.WeakReference

/** Full-screen ringing screen shown over the lock screen. */
class IncomingCallActivity : Activity() {
    companion object {
        private var current: WeakReference<IncomingCallActivity>? = null
        fun closeAll() { current?.get()?.finish(); current = null }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) }
        else @Suppress("DEPRECATION") window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val call = CallStore.incoming(this) ?: run { finish(); return }
        current = WeakReference(this)
        val ru = call.lang == "ru"
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL; setBackgroundColor(Ui.BG)
            setPadding(Ui.dp(context, 24), Ui.dp(context, 72), Ui.dp(context, 24), Ui.dp(context, 56))
        }
        root.addView(Ui.text(this, "EX GAMING", 14f, Ui.BLUE, true))
        val avatar = Ui.avatar(this, call.nickname)
        root.addView(avatar, LinearLayout.LayoutParams(Ui.dp(this, 140), Ui.dp(this, 140)).apply { topMargin = Ui.dp(this@IncomingCallActivity, 64) })
        avatar.startAnimation(ScaleAnimation(1f, 1.08f, 1f, 1.08f, Animation.RELATIVE_TO_SELF, .5f, Animation.RELATIVE_TO_SELF, .5f).apply { duration = 700; repeatMode = Animation.REVERSE; repeatCount = Animation.INFINITE })
        root.addView(Ui.text(this, call.nickname, 28f, bold = true).apply { setPadding(0, Ui.dp(context, 24), 0, Ui.dp(context, 8)) })
        root.addView(Ui.text(this, if (call.video) (if (ru) "Входящий видеозвонок" else "Apel video primit") else (if (ru) "Входящий звонок" else "Apel audio primit"), 16f, Ui.BLUE))
        root.addView(LinearLayout(this), LinearLayout.LayoutParams(1, 0, 1f))
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER }
        val decline = Ui.round(this, if (ru) "Отклонить" else "Refuză", Ui.RED, 76)
        val accept = Ui.round(this, if (ru) "Ответить" else "Răspunde", Ui.GREEN, 76)
        row.addView(decline, LinearLayout.LayoutParams(Ui.dp(this, 76), Ui.dp(this, 76)).apply { marginEnd = Ui.dp(this@IncomingCallActivity, 80) })
        row.addView(accept, LinearLayout.LayoutParams(Ui.dp(this, 76), Ui.dp(this, 76)))
        root.addView(row)
        setContentView(root)
        decline.setOnClickListener {
            sendBroadcast(android.content.Intent(this, CallActionReceiver::class.java).putExtra(CallNotifier.EXTRA_CALL, call.callId))
            finish()
        }
        accept.setOnClickListener {
            if (Build.VERSION.SDK_INT >= 26) getSystemService(KeyguardManager::class.java)?.requestDismissKeyguard(this, null)
            startActivity(CallNotifier.acceptIntent(this, call.callId))
            finish()
        }
    }

    override fun onDestroy() { if (current?.get() === this) current = null; super.onDestroy() }
}
