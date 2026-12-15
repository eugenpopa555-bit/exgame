package app.exgame.android;

import com.getcapacitor.BridgeActivity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.app.ActivityManager;
import android.os.PowerManager;
import com.getcapacitor.JSObject;
import android.provider.MediaStore;
import android.view.Display;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeWebChromeClient;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;

public class MainActivity extends BridgeActivity {
    public static volatile boolean inForeground = false;
    private static final float MAX_REFRESH_HZ = 144f;
    private static final float MAX_REFRESH_HZ_PC = 240f;
    /** True only in the separate computer (BlueStacks) build, see res/values/exgame_build.xml. */
    private boolean pcBuild = false;
    private String performanceMode = "auto";
    private PowerManager powerManager;
    private boolean powerReceiverRegistered;
    private Object thermalListener;
    private int thermalStatus = 0;
    private final BroadcastReceiver powerReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if (inForeground) preferSmoothDisplay();
        }
    };
    private ValueCallback<Uri[]> galleryCallback;
    private ActivityResultLauncher<Intent> galleryLauncher;
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Create before Capacitor can display a foreground notification.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                "exgame_alerts_v3", "EX GAMING", NotificationManager.IMPORTANCE_HIGH);
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[] {0, 250, 150, 250});
            channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PRIVATE);
            channel.setSound(Uri.parse("android.resource://" + getPackageName() + "/raw/exgame_notification"),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null && manager.getNotificationChannel(channel.getId()) == null) manager.createNotificationChannel(channel);
            NotificationChannel calls = new NotificationChannel(
                "exgame_calls_v1", "EX GAMING Calls", NotificationManager.IMPORTANCE_HIGH);
            calls.enableVibration(true);
            calls.setLockscreenVisibility(android.app.Notification.VISIBILITY_PRIVATE);
            calls.setSound(Uri.parse("android.resource://" + getPackageName() + "/raw/exgame_call"),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build());
            if (manager != null && manager.getNotificationChannel(calls.getId()) == null) manager.createNotificationChannel(calls);
        }
        galleryLauncher = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            if (galleryCallback != null) {
                Intent data = result.getData();
                galleryCallback.onReceiveValue(result.getResultCode() == RESULT_OK && data != null && data.getData() != null ? new Uri[] { data.getData() } : null);
                galleryCallback = null;
            }
        });
        registerPlugin(app.exgame.android.calls.NativeCallsPlugin.class);
        registerPlugin(app.exgame.android.sensi.PhoneInfoPlugin.class);
        registerPlugin(app.exgame.android.booster.SensyBoosterPlugin.class);
        registerPlugin(app.exgame.android.account.DeviceAccountPlugin.class);
        registerPlugin(app.exgame.android.cache.AppCachePlugin.class);
        registerPlugin(app.exgame.android.performance.ExPerformancePlugin.class);
        registerPlugin(app.exgame.android.ads.AdsPlugin.class);
        pcBuild = getResources().getBoolean(R.bool.exgame_pc);
        if (pcBuild) {
            // Phone-shaped window on a computer; the site widens it only for sideways games.
            registerPlugin(app.exgame.android.pc.PcScreenPlugin.class);
            try { setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT); }
            catch (RuntimeException ignored) { /* the emulator keeps its own window */ }
        }
        super.onCreate(savedInstanceState);
        // Stable screen: the site scales itself to one phone-sized layout through its
        // viewport tag, which the WebView only honours with a wide viewport. Text zoom is
        // pinned so the system font size cannot push labels out of their buttons.
        WebSettings web = bridge.getWebView().getSettings();
        web.setUseWideViewPort(true);
        web.setLoadWithOverviewMode(true);
        web.setTextZoom(100);
        web.setSupportZoom(false);
        web.setBuiltInZoomControls(false);
        // Keep the launch background stable; avoid extra offscreen raster tiles on mobile.
        bridge.getWebView().setBackgroundColor(0xFF080815);
        bridge.getWebView().setOverScrollMode(android.view.View.OVER_SCROLL_NEVER);
        try {
            web.setOffscreenPreRaster(false);
            if (Build.VERSION.SDK_INT >= 26) bridge.getWebView().setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true);
        } catch (RuntimeException ignored) { /* an old WebView keeps its defaults */ }
        bridge.getWebView().setWebChromeClient(new BridgeWebChromeClient(bridge) {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, WebChromeClient.FileChooserParams params) {
                String accepts = String.join(",", params.getAcceptTypes());
                if (!accepts.contains("image/") || !accepts.contains("video/")) return super.onShowFileChooser(view, callback, params);
                if (galleryCallback != null) galleryCallback.onReceiveValue(null);
                galleryCallback = callback;
                Intent intent;
                if (Build.VERSION.SDK_INT >= 33) {
                    intent = new Intent(MediaStore.ACTION_PICK_IMAGES);
                } else {
                    intent = new Intent(Intent.ACTION_PICK, MediaStore.Images.Media.EXTERNAL_CONTENT_URI);
                    intent.setType("image/* video/*");
                }
                try { galleryLauncher.launch(intent); }
                catch (android.content.ActivityNotFoundException error) {
                    galleryCallback = null;
                    return super.onShowFileChooser(view, callback, params);
                }
                return true;
            }
        });
        powerManager = getSystemService(PowerManager.class);
        hideStatusBar();
        openMusicLink(getIntent());
    }

    /** Display hints only: WebView/game FPS still depends on the actual renderer. */
    private void preferSmoothDisplay() {
        try {
            if (!inForeground || !hasWindowFocus() || "balanced".equals(performanceMode)
                    || (powerManager != null && powerManager.isPowerSaveMode())) {
                setPreferredMode(0);
                return;
            }
            Display display = Build.VERSION.SDK_INT >= 30 ? getDisplay() : getWindowManager().getDefaultDisplay();
            if (display == null) return;
            Display.Mode current = display.getMode();
            float ceiling = pcBuild ? MAX_REFRESH_HZ_PC : MAX_REFRESH_HZ;
            if (thermalStatus >= 3) ceiling = 60f; // SEVERE and above
            else if (thermalStatus >= 2) ceiling = Math.min(ceiling, 90f); // MODERATE
            else if ("auto".equals(performanceMode) && thermalStatus == 1) ceiling = Math.min(ceiling, 120f);
            Display.Mode best = null;
            for (Display.Mode mode : display.getSupportedModes()) {
                if (mode.getPhysicalWidth() != current.getPhysicalWidth() || mode.getPhysicalHeight() != current.getPhysicalHeight()) continue;
                if (mode.getRefreshRate() > ceiling + 0.5f) continue;
                if (best == null || mode.getRefreshRate() > best.getRefreshRate()) best = mode;
            }
            setPreferredMode(best == null ? 0 : best.getModeId());
        } catch (RuntimeException ignored) { /* vendor display restrictions */ }
    }

    private void setPreferredMode(int id) {
        try {
            WindowManager.LayoutParams params = getWindow().getAttributes();
            if (params.preferredDisplayModeId != id) {
                params.preferredDisplayModeId = id;
                getWindow().setAttributes(params);
            }
        } catch (RuntimeException ignored) { /* vendor restrictions or closed window */ }
    }

    private void startPerformanceMonitoring() {
        if (powerManager == null) powerManager = getSystemService(PowerManager.class);
        if (!powerReceiverRegistered) {
            try {
                IntentFilter filter = new IntentFilter(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED);
                if (Build.VERSION.SDK_INT >= 33) registerReceiver(powerReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
                else registerReceiver(powerReceiver, filter);
                powerReceiverRegistered = true;
            } catch (RuntimeException ignored) { /* keep default system limits */ }
        }
        if (Build.VERSION.SDK_INT >= 29 && powerManager != null && thermalListener == null) {
            try {
                thermalStatus = powerManager.getCurrentThermalStatus();
                thermalListener = ThermalApi29.register(this, powerManager);
            } catch (RuntimeException ignored) { thermalListener = null; }
        }
    }

    private void stopPerformanceMonitoring() {
        if (powerReceiverRegistered) {
            try { unregisterReceiver(powerReceiver); } catch (RuntimeException ignored) {}
            powerReceiverRegistered = false;
        }
        if (Build.VERSION.SDK_INT >= 29 && powerManager != null && thermalListener != null) {
            try { ThermalApi29.unregister(powerManager, thermalListener); } catch (RuntimeException ignored) {}
            thermalListener = null;
        }
    }

    @androidx.annotation.RequiresApi(29)
    private static class ThermalApi29 {
        static Object register(MainActivity activity, PowerManager manager) {
            PowerManager.OnThermalStatusChangedListener listener = status -> {
                activity.thermalStatus = status;
                if (inForeground) activity.preferSmoothDisplay();
            };
            manager.addThermalStatusListener(activity.getMainExecutor(), listener);
            return listener;
        }
        static void unregister(PowerManager manager, Object listener) {
            manager.removeThermalStatusListener((PowerManager.OnThermalStatusChangedListener) listener);
        }
    }

    public void setExPerformanceMode(String mode) {
        performanceMode = mode;
        preferSmoothDisplay();
    }

    public JSObject getExPerformanceStatus() {
        Display display = Build.VERSION.SDK_INT >= 30 ? getDisplay() : getWindowManager().getDefaultDisplay();
        ActivityManager manager = getSystemService(ActivityManager.class);
        ActivityManager.MemoryInfo memory = new ActivityManager.MemoryInfo();
        if (manager != null) manager.getMemoryInfo(memory);
        JSObject result = new JSObject();
        result.put("mode", performanceMode);
        result.put("displayHz", display == null ? 0 : display.getRefreshRate());
        result.put("maxRequestedHz", pcBuild ? MAX_REFRESH_HZ_PC : MAX_REFRESH_HZ);
        result.put("powerSave", powerManager != null && powerManager.isPowerSaveMode());
        result.put("thermalStatus", Build.VERSION.SDK_INT >= 29 ? thermalStatus : -1);
        result.put("lowRamDevice", manager != null && manager.isLowRamDevice());
        result.put("lowMemory", manager != null && memory.lowMemory);
        result.put("totalRamMb", memory.totalMem / (1024L * 1024L));
        result.put("availableRamMb", memory.availMem / (1024L * 1024L));
        return result;
    }

    /**
     * Only the app on screen: the clock/signal bar stays hidden everywhere in the app and
     * slides in for a moment when the player swipes down from the top edge, then hides
     * again by itself. The navigation bar is left alone so Back and Home keep working.
     */
    private void hideStatusBar() {
        try {
            WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
            bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsetsCompat.Type.statusBars());
        } catch (RuntimeException ignored) {
            // A vendor build that refuses keeps its normal status bar.
        }
    }

    /** Android shows the bar again after the keyboard, a dialog or another app; hide it on return. */
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) { hideStatusBar(); preferSmoothDisplay(); }
        else setPreferredMode(0);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        openMusicLink(intent);
    }

    private void openMusicLink(Intent intent) {
        Uri uri = intent == null ? null : intent.getData();
        if (uri == null || !"https".equals(uri.getScheme()) || !"exgame.app".equals(uri.getHost()) || uri.getUserInfo() != null) return;
        String path = uri.getPath();
        if (path == null || !(path.equals("/muzica") || path.matches("/piesa/[A-Za-z0-9_-]{11}"))) return;
        if (bridge != null) bridge.getWebView().post(() -> {
            if (!isFinishing() && !isDestroyed() && !uri.toString().equals(bridge.getWebView().getUrl())) {
                bridge.getWebView().loadUrl(uri.toString());
            }
        });
    }

    @Override
    public void onResume() {
        super.onResume();
        inForeground = true;
        startPerformanceMonitoring();
        preferSmoothDisplay();
        hideStatusBar();
    }

    @Override
    public void onPause() {
        inForeground = false;
        stopPerformanceMonitoring();
        setPreferredMode(0);
        super.onPause();
    }

    @Override
    public void onDestroy() {
        stopPerformanceMonitoring();
        if (galleryCallback != null) {
            galleryCallback.onReceiveValue(null);
            galleryCallback = null;
        }
        super.onDestroy();
    }
}
