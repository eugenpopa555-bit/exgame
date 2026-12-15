package app.exgame.android;

import com.getcapacitor.BridgeActivity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.content.Intent;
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
            if (manager != null) manager.createNotificationChannel(channel);
            NotificationChannel calls = new NotificationChannel(
                "exgame_calls_v1", "EX GAMING Calls", NotificationManager.IMPORTANCE_HIGH);
            calls.enableVibration(true);
            calls.setLockscreenVisibility(android.app.Notification.VISIBILITY_PRIVATE);
            calls.setSound(Uri.parse("android.resource://" + getPackageName() + "/raw/exgame_call"),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build());
            if (manager != null) manager.createNotificationChannel(calls);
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
        // Fast entry: no white flash before the site draws, pages drawn ahead of the screen
        // and the page process kept at full priority while the app is in front.
        bridge.getWebView().setBackgroundColor(0xFF080815);
        bridge.getWebView().setOverScrollMode(android.view.View.OVER_SCROLL_NEVER);
        try {
            web.setOffscreenPreRaster(true);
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
        preferSmoothDisplay();
        hideStatusBar();
        openMusicLink(getIntent());
    }

    /**
     * Games draw once per screen refresh, so ask Android for the fastest mode of this screen,
     * at the current resolution and never above 144 Hz (240 Hz in the computer build). Phones without such a mode, battery
     * saver and the system's own limits keep their say; nothing is forced.
     */
    private void preferSmoothDisplay() {
        try {
            Display display = Build.VERSION.SDK_INT >= 30 ? getDisplay() : getWindowManager().getDefaultDisplay();
            if (display == null) return;
            Display.Mode current = display.getMode();
            Display.Mode best = null;
            float ceiling = pcBuild ? MAX_REFRESH_HZ_PC : MAX_REFRESH_HZ;
            for (Display.Mode mode : display.getSupportedModes()) {
                if (mode.getPhysicalWidth() != current.getPhysicalWidth() || mode.getPhysicalHeight() != current.getPhysicalHeight()) continue;
                float hz = mode.getRefreshRate();
                if (hz > ceiling + 0.5f) continue;
                if (best == null || hz > best.getRefreshRate()) best = mode;
            }
            if (best == null || best.getRefreshRate() < 61f) return;
            WindowManager.LayoutParams params = getWindow().getAttributes();
            params.preferredDisplayModeId = best.getModeId();
            getWindow().setAttributes(params);
        } catch (RuntimeException ignored) {
            // Some vendor builds restrict display modes; the default refresh rate stays.
        }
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
        if (hasFocus) hideStatusBar();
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
        if (bridge != null) bridge.getWebView().post(() -> bridge.getWebView().loadUrl(uri.toString()));
    }

    @Override
    public void onResume() { super.onResume(); inForeground = true; preferSmoothDisplay(); hideStatusBar(); }

    @Override
    public void onPause() { inForeground = false; super.onPause(); }

    @Override
    public void onDestroy() {
        if (galleryCallback != null) {
            galleryCallback.onReceiveValue(null);
            galleryCallback = null;
        }
        super.onDestroy();
    }
}
