package app.exgame.android.calls

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.SurfaceView
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import io.agora.rtc2.video.VideoCanvas

/** Native in-call screen: voice and video through Agora. */
class CallActivity : Activity(), CallEvents {
    private lateinit var remoteBox: FrameLayout
    private lateinit var localBox: FrameLayout
    private lateinit var info: LinearLayout
    private lateinit var status: TextView
    private lateinit var timer: TextView
    private var muted = false
    private var speaker = false
    private var camera = false
    private var ru = false
    private val tick = Handler(Looper.getMainLooper())
    private val timeout = Runnable { if (!CallEngine.connected) { Toast.makeText(this, if (ru) "Не удалось подключить звонок" else "Nu s-a putut conecta apelul", Toast.LENGTH_LONG).show(); CallEngine.leave(true) } }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val r = CallEngine.request ?: run { finish(); return }
        ru = r.lang == "ru"; camera = r.video; speaker = r.video
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        CallEngine.screen = this
        build(r)
        val needed = mutableListOf(Manifest.permission.RECORD_AUDIO)
        if (r.video) needed += Manifest.permission.CAMERA
        if (Build.VERSION.SDK_INT >= 31) needed += Manifest.permission.BLUETOOTH_CONNECT
        val missing = needed.filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
        if (missing.isEmpty()) begin() else requestPermissions(missing.toTypedArray(), 41)
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(code, permissions, results)
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) begin()
        else { Toast.makeText(this, if (ru) "Разреши микрофон в настройках" else "Permite microfonul în setări", Toast.LENGTH_LONG).show(); CallEngine.leave(true) }
    }

    private fun begin() {
        val r = CallEngine.request ?: return finish()
        if (camera && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) camera = false
        startForegroundService(Intent(this, CallService::class.java).putExtra("video", camera).putExtra("nickname", r.nickname))
        val engine = try { CallEngine.start(this) } catch (_: Exception) { CallEngine.leave(true); return }
        if (camera) showLocal()
        tick.postDelayed(timeout, 45_000)
        if (CallEngine.connected) onConnected()
    }

    private fun showLocal() {
        val e = CallEngine.engine ?: return
        val view = SurfaceView(this).apply { setZOrderMediaOverlay(true) }
        localBox.removeAllViews(); localBox.addView(view)
        e.setupLocalVideo(VideoCanvas(view, VideoCanvas.RENDER_MODE_HIDDEN, 0))
        e.startPreview()
    }

    private fun build(r: JoinRequest) {
        val root = FrameLayout(this).apply { setBackgroundColor(Ui.BG) }
        remoteBox = FrameLayout(this)
        root.addView(remoteBox, FrameLayout.LayoutParams(-1, -1))
        info = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL; setPadding(0, Ui.dp(context, 96), 0, 0) }
        info.addView(Ui.text(this, "EX GAMING", 14f, Ui.BLUE, true))
        info.addView(Ui.avatar(this, r.nickname), LinearLayout.LayoutParams(Ui.dp(this, 132), Ui.dp(this, 132)).apply { topMargin = Ui.dp(this@CallActivity, 40) })
        info.addView(Ui.text(this, r.nickname, 26f, bold = true).apply { setPadding(0, Ui.dp(context, 20), 0, Ui.dp(context, 6)) })
        status = Ui.text(this, if (ru) "Подключение…" else "Se conectează…", 16f, Ui.BLUE)
        timer = Ui.text(this, "", 22f, bold = true)
        info.addView(status); info.addView(timer)
        root.addView(info, FrameLayout.LayoutParams(-1, -2))
        localBox = FrameLayout(this)
        root.addView(localBox, FrameLayout.LayoutParams(Ui.dp(this, 112), Ui.dp(this, 160), Gravity.END or Gravity.TOP).apply { topMargin = Ui.dp(this@CallActivity, 48); marginEnd = Ui.dp(this@CallActivity, 16) })
        val bar = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL; setPadding(0, 0, 0, Ui.dp(context, 48)) }
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER }
        fun lp() = LinearLayout.LayoutParams(Ui.dp(this, 64), Ui.dp(this, 64)).apply { marginStart = Ui.dp(this@CallActivity, 8); marginEnd = Ui.dp(this@CallActivity, 8) }
        val mic = Ui.round(this, "Mic", Ui.MUTED)
        mic.setOnClickListener { muted = !muted; CallEngine.engine?.muteLocalAudioStream(muted); mic.text = if (muted) "Mic ✕" else "Mic"; mic.background.setTint(if (muted) Ui.VIOLET else Ui.MUTED) }
        val spk = Ui.round(this, if (ru) "Динамик" else "Difuzor", if (speaker) Ui.VIOLET else Ui.MUTED)
        spk.setOnClickListener { speaker = !speaker; CallEngine.engine?.setEnableSpeakerphone(speaker); spk.background.setTint(if (speaker) Ui.VIOLET else Ui.MUTED) }
        val cam = Ui.round(this, if (ru) "Камера" else "Cameră", if (camera) Ui.VIOLET else Ui.MUTED)
        cam.setOnClickListener { toggleCamera(); cam.background.setTint(if (camera) Ui.VIOLET else Ui.MUTED) }
        val flip = Ui.round(this, "⟲", Ui.MUTED)
        flip.setOnClickListener { CallEngine.engine?.switchCamera() }
        row.addView(mic, lp()); row.addView(spk, lp()); row.addView(cam, lp()); row.addView(flip, lp())
        bar.addView(row)
        val end = Ui.round(this, if (ru) "Завершить" else "Închide", Ui.RED, 76)
        end.setOnClickListener { CallEngine.leave(true) }
        bar.addView(end, LinearLayout.LayoutParams(Ui.dp(this, 76), Ui.dp(this, 76)).apply { topMargin = Ui.dp(this@CallActivity, 24) })
        root.addView(bar, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM))
        setContentView(root)
    }

    private fun toggleCamera() {
        val e = CallEngine.engine ?: return
        if (!camera && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { requestPermissions(arrayOf(Manifest.permission.CAMERA), 42); return }
        camera = !camera
        if (camera) { e.enableVideo(); e.enableLocalVideo(true); e.muteLocalVideoStream(false); showLocal() }
        else { e.muteLocalVideoStream(true); e.enableLocalVideo(false); localBox.removeAllViews() }
    }

    private val clock = object : Runnable { override fun run() {
        val s = ((System.currentTimeMillis() - CallEngine.connectedAt) / 1000).toInt()
        timer.text = String.format("%02d:%02d", s / 60, s % 60); tick.postDelayed(this, 1000)
    } }

    override fun onConnected() { tick.removeCallbacks(timeout); status.text = if (ru) "Подключено" else "Conectat"; tick.removeCallbacks(clock); tick.post(clock) }
    override fun onStatus(reconnecting: Boolean) { if (reconnecting) status.text = if (ru) "Переподключение…" else "Se reconectează…" else if (CallEngine.connected) status.text = if (ru) "Подключено" else "Conectat" }
    override fun onRemoteVideo(uid: Int, on: Boolean) {
        remoteBox.removeAllViews()
        info.alpha = if (on) 0.25f else 1f
        if (!on) return
        val view = SurfaceView(this)
        remoteBox.addView(view)
        CallEngine.engine?.setupRemoteVideo(VideoCanvas(view, VideoCanvas.RENDER_MODE_FIT, uid))
    }
    override fun onEnded() { stopService(Intent(this, CallService::class.java)); finish() }
    override fun onBackPressed() { moveTaskToBack(true) } // keep talking while using the app

    override fun onDestroy() {
        tick.removeCallbacksAndMessages(null)
        if (CallEngine.screen === this) CallEngine.screen = null
        if (isFinishing && CallEngine.engine == null) stopService(Intent(this, CallService::class.java))
        super.onDestroy()
    }
}
