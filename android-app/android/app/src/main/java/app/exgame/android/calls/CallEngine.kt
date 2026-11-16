package app.exgame.android.calls

import android.content.Context
import android.os.Handler
import android.os.Looper
import io.agora.rtc2.ChannelMediaOptions
import io.agora.rtc2.Constants
import io.agora.rtc2.IRtcEngineEventHandler
import io.agora.rtc2.RtcEngine
import io.agora.rtc2.RtcEngineConfig

data class JoinRequest(val appId: String, val channel: String, val token: String, val uid: Int, val video: Boolean, val nickname: String, val lang: String)

interface CallEvents {
    fun onConnected() {}
    fun onEnded() {}
    fun onTokenWillExpire() {}
    fun onRemoteVideo(uid: Int, on: Boolean) {}
    fun onStatus(reconnecting: Boolean) {}
}

/** Single native Agora session; only one call at a time. */
object CallEngine {
    var request: JoinRequest? = null; private set
    var engine: RtcEngine? = null; private set
    var connected = false; private set
    var connectedAt = 0L; private set
    var bridge: CallEvents? = null      // web layer (plugin)
    var screen: CallEvents? = null      // CallActivity
    private val main = Handler(Looper.getMainLooper())
    private var joined = false
    private var remote = false

    fun prepare(r: JoinRequest) { request = r }

    fun start(context: Context): RtcEngine {
        engine?.let { return it }
        val r = request ?: error("No call")
        val config = RtcEngineConfig().apply {
            mContext = context.applicationContext; mAppId = r.appId
            mChannelProfile = Constants.CHANNEL_PROFILE_COMMUNICATION
            mEventHandler = handler
        }
        val e = RtcEngine.create(config)
        engine = e
        e.enableAudio()
        e.setAudioProfile(Constants.AUDIO_PROFILE_SPEECH_STANDARD, Constants.AUDIO_SCENARIO_CHATROOM)
        if (r.video) { e.enableVideo(); e.setEnableSpeakerphone(true) } else e.setDefaultAudioRoutetoSpeakerphone(false)
        val options = ChannelMediaOptions().apply {
            clientRoleType = Constants.CLIENT_ROLE_BROADCASTER
            channelProfile = Constants.CHANNEL_PROFILE_COMMUNICATION
            publishMicrophoneTrack = true
            publishCameraTrack = r.video
            autoSubscribeAudio = true
            autoSubscribeVideo = true
        }
        e.joinChannel(r.token, r.channel, r.uid, options)
        return e
    }

    fun renew(token: String) { engine?.renewToken(token) }

    /** Called by either side; closes microphone/camera immediately. */
    fun leave(notify: Boolean) {
        val e = engine
        engine = null; request = null; joined = false; remote = false; connected = false; connectedAt = 0
        if (e != null) { try { e.stopPreview(); e.leaveChannel() } catch (_: Exception) {}; main.post { RtcEngine.destroy() } }
        if (notify) { bridge?.onEnded() }
        screen?.onEnded()
    }

    private fun check() {
        if (joined && remote && !connected) {
            connected = true; connectedAt = System.currentTimeMillis()
            bridge?.onConnected(); screen?.onConnected()
        }
    }

    private val handler = object : IRtcEngineEventHandler() {
        override fun onJoinChannelSuccess(channel: String?, uid: Int, elapsed: Int) = main.post { joined = true; check() }.let {}
        override fun onUserJoined(uid: Int, elapsed: Int) = main.post { remote = true; check() }.let {}
        override fun onRemoteAudioStateChanged(uid: Int, state: Int, reason: Int, elapsed: Int) {
            if (state == Constants.REMOTE_AUDIO_STATE_DECODING) main.post { remote = true; check() }
        }
        override fun onRemoteVideoStateChanged(uid: Int, state: Int, reason: Int, elapsed: Int) {
            main.post {
                if (state == Constants.REMOTE_VIDEO_STATE_DECODING) screen?.onRemoteVideo(uid, true)
                if (state == Constants.REMOTE_VIDEO_STATE_STOPPED) screen?.onRemoteVideo(uid, false)
            }
        }
        override fun onUserOffline(uid: Int, reason: Int) {
            main.post {
                if (reason == Constants.USER_OFFLINE_QUIT) leave(true)
                else { remote = false; screen?.onStatus(true) }
            }
        }
        override fun onConnectionStateChanged(state: Int, reason: Int) {
            main.post {
                when (state) {
                    Constants.CONNECTION_STATE_RECONNECTING -> screen?.onStatus(true)
                    Constants.CONNECTION_STATE_CONNECTED -> screen?.onStatus(false)
                    Constants.CONNECTION_STATE_FAILED -> leave(true)
                }
            }
        }
        override fun onTokenPrivilegeWillExpire(token: String?) = main.post { bridge?.onTokenWillExpire() }.let {}
        override fun onRequestToken() = main.post { bridge?.onTokenWillExpire() }.let {}
    }
}
