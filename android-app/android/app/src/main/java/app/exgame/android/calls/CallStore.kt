package app.exgame.android.calls

import android.content.Context

data class IncomingCall(val callId: String, val userId: String, val nickname: String, val video: Boolean, val sig: String, val lang: String)

/** Small private store for the ringing call and actions taken before the web layer loaded. */
object CallStore {
    private const val PREFS = "exg_calls"
    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun saveIncoming(c: Context, call: IncomingCall) = prefs(c).edit()
        .putString("id", call.callId).putString("user", call.userId).putString("nick", call.nickname)
        .putBoolean("video", call.video).putString("sig", call.sig).putString("lang", call.lang)
        .putLong("at", System.currentTimeMillis()).apply()

    fun incoming(c: Context): IncomingCall? {
        val p = prefs(c)
        val id = p.getString("id", null) ?: return null
        if (System.currentTimeMillis() - p.getLong("at", 0) > 60_000) return null
        return IncomingCall(id, p.getString("user", "") ?: "", p.getString("nick", "EX") ?: "EX",
            p.getBoolean("video", false), p.getString("sig", "") ?: "", p.getString("lang", "ro") ?: "ro")
    }

    fun clearIncoming(c: Context) = prefs(c).edit().remove("id").apply()

    fun setPending(c: Context, action: String, callId: String) = prefs(c).edit()
        .putString("pa", action).putString("pc", callId).putLong("pt", System.currentTimeMillis()).apply()

    fun takePending(c: Context): Pair<String, String>? {
        val p = prefs(c)
        val a = p.getString("pa", null) ?: return null
        val id = p.getString("pc", null) ?: return null
        val fresh = System.currentTimeMillis() - p.getLong("pt", 0) < 90_000
        p.edit().remove("pa").remove("pc").apply()
        return if (fresh) a to id else null
    }
}
