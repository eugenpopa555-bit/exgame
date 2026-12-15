package app.exgame.android.ads

import android.content.pm.ApplicationInfo
import android.os.SystemClock
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.interstitial.InterstitialAd
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Google AdMob for the site: full-screen ads fetched ahead of time and shown only when the
 * site asks. The site decides where and how often; this class never shows an ad by itself.
 * A debug build always uses Google's test ads, so real ads are never clicked while developing.
 * Consent is asked through Google UMP before the ad engine starts.
 */
@CapacitorPlugin(name = "Ads")
class AdsPlugin : Plugin() {
    private companion object {
        const val TEST_INTERSTITIAL = "ca-app-pub-3940256099942544/1033173712"
        const val TEST_REWARDED = "ca-app-pub-3940256099942544/5224354917"
        /** Google keeps a fetched ad valid for one hour. */
        const val FRESH_MS = 55L * 60L * 1000L
        val UNIT = Regex("^ca-app-pub-\\d{16}/\\d{10}$")
    }

    private val started = AtomicBoolean(false)
    private var interstitialUnit = ""
    private var rewardedUnit = ""
    private var interstitial: InterstitialAd? = null
    private var interstitialAt = 0L
    private var interstitialLoading = false
    private val interstitialWaiters = mutableListOf<PluginCall>()
    private var rewarded: RewardedAd? = null
    private var rewardedAt = 0L
    private var rewardedLoading = false
    private val rewardedWaiters = mutableListOf<PluginCall>()
    private var showing = false

    private fun debuggable(): Boolean = (context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
    private fun fresh(at: Long): Boolean = SystemClock.elapsedRealtime() - at < FRESH_MS
    private fun loaded(value: Boolean): JSObject = JSObject().put("loaded", value)
    private fun result(shown: Boolean, earned: Boolean): JSObject = JSObject().put("shown", shown).put("earned", earned)
    private fun unit(value: String?, test: String): String = if (debuggable()) test else if (value != null && UNIT.matches(value)) value else ""

    /** The engine starts off the main thread, once, and only after consent allows ad requests. */
    private fun start() {
        if (!started.compareAndSet(false, true)) return
        val app = context.applicationContext
        Thread { try { MobileAds.initialize(app) {} } catch (error: RuntimeException) { started.set(false) } }.start()
    }

    private fun answer(call: PluginCall, info: ConsentInformation) {
        val can = info.canRequestAds()
        if (can) start()
        call.resolve(JSObject().put("ready", can).put("test", debuggable())
            .put("privacyOptions", info.privacyOptionsRequirementStatus == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED))
    }

    @PluginMethod
    fun configure(call: PluginCall) {
        interstitialUnit = unit(call.getString("interstitialUnit"), TEST_INTERSTITIAL)
        rewardedUnit = unit(call.getString("rewardedUnit"), TEST_REWARDED)
        val info = UserMessagingPlatform.getConsentInformation(context)
        activity.runOnUiThread {
            try {
                info.requestConsentInfoUpdate(activity, ConsentRequestParameters.Builder().build(), {
                    UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity) { _ -> answer(call, info) }
                }, { _ -> answer(call, info) })
            } catch (error: RuntimeException) {
                call.resolve(JSObject().put("ready", false).put("test", debuggable()).put("privacyOptions", false))
            }
        }
    }

    @PluginMethod
    fun preload(call: PluginCall) {
        val kind = call.getString("kind")
        activity.runOnUiThread { if (kind == "rewarded") loadRewarded(call) else loadInterstitial(call) }
    }

    private fun loadInterstitial(call: PluginCall?) {
        if (!started.get() || interstitialUnit.isEmpty()) { call?.resolve(loaded(false)); return }
        if (interstitial != null && fresh(interstitialAt)) { call?.resolve(loaded(true)); return }
        if (call != null) interstitialWaiters.add(call)
        if (interstitialLoading) return
        interstitialLoading = true
        interstitial = null
        try {
            InterstitialAd.load(context, interstitialUnit, AdRequest.Builder().build(), object : InterstitialAdLoadCallback() {
                override fun onAdLoaded(ad: InterstitialAd) {
                    interstitial = ad; interstitialAt = SystemClock.elapsedRealtime(); interstitialLoading = false
                    flush(interstitialWaiters, true)
                }
                override fun onAdFailedToLoad(error: LoadAdError) {
                    interstitial = null; interstitialLoading = false
                    flush(interstitialWaiters, false)
                }
            })
        } catch (error: RuntimeException) { interstitialLoading = false; flush(interstitialWaiters, false) }
    }

    private fun loadRewarded(call: PluginCall?) {
        if (!started.get() || rewardedUnit.isEmpty()) { call?.resolve(loaded(false)); return }
        if (rewarded != null && fresh(rewardedAt)) { call?.resolve(loaded(true)); return }
        if (call != null) rewardedWaiters.add(call)
        if (rewardedLoading) return
        rewardedLoading = true
        rewarded = null
        try {
            RewardedAd.load(context, rewardedUnit, AdRequest.Builder().build(), object : RewardedAdLoadCallback() {
                override fun onAdLoaded(ad: RewardedAd) {
                    rewarded = ad; rewardedAt = SystemClock.elapsedRealtime(); rewardedLoading = false
                    flush(rewardedWaiters, true)
                }
                override fun onAdFailedToLoad(error: LoadAdError) {
                    rewarded = null; rewardedLoading = false
                    flush(rewardedWaiters, false)
                }
            })
        } catch (error: RuntimeException) { rewardedLoading = false; flush(rewardedWaiters, false) }
    }

    private fun flush(waiters: MutableList<PluginCall>, value: Boolean) {
        val calls = waiters.toList()
        waiters.clear()
        for (waiting in calls) waiting.resolve(loaded(value))
    }

    /** Resolves when the ad is closed. No ad ready means shown=false at once, so the player just continues. */
    @PluginMethod
    fun show(call: PluginCall) {
        val kind = call.getString("kind")
        activity.runOnUiThread {
            if (showing) { call.resolve(result(false, false)); return@runOnUiThread }
            try {
                if (kind == "rewarded") showRewarded(call) else showInterstitial(call)
            } catch (error: RuntimeException) { showing = false; call.resolve(result(false, false)) }
        }
    }

    private fun showInterstitial(call: PluginCall) {
        val ad = interstitial
        if (ad == null || !fresh(interstitialAt)) { interstitial = null; call.resolve(result(false, false)); loadInterstitial(null); return }
        interstitial = null
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() { showing = false; call.resolve(result(true, false)); loadInterstitial(null) }
            override fun onAdFailedToShowFullScreenContent(error: AdError) { showing = false; call.resolve(result(false, false)); loadInterstitial(null) }
        }
        showing = true
        ad.show(activity)
    }

    private fun showRewarded(call: PluginCall) {
        val ad = rewarded
        if (ad == null || !fresh(rewardedAt)) { rewarded = null; call.resolve(result(false, false)); return }
        rewarded = null
        var earned = false
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() { showing = false; call.resolve(result(true, earned)); loadRewarded(null) }
            override fun onAdFailedToShowFullScreenContent(error: AdError) { showing = false; call.resolve(result(false, false)) }
        }
        showing = true
        ad.show(activity) { _ -> earned = true }
    }

    /** Lets the player change the advertising consent later, where Google requires that entry. */
    @PluginMethod
    fun privacyOptions(call: PluginCall) {
        activity.runOnUiThread {
            try { UserMessagingPlatform.showPrivacyOptionsForm(activity) { _ -> call.resolve() } }
            catch (error: RuntimeException) { call.resolve() }
        }
    }
}
