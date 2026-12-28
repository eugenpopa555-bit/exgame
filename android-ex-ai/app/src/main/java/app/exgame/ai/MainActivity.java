package app.exgame.ai;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.GeolocationPermissions;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.content.FileProvider;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;

import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.concurrent.Executor;

/**
 * EX AI as its own app: one screen that shows the EX AI page of exgame.app, with its own
 * Google accounts. The chat's + button opens the phone camera, photos and files. Google refuses sign-in inside an app page, so the sign-in opens in the phone
 * browser and returns here through exai://login with a single-use code.
 * The page address is the string "ex_ai_link" in res/values/strings.xml.
 */
public class MainActivity extends Activity {
    private static final int MICROPHONE_REQUEST = 41;
    private static final int FILE_REQUEST = 42;
    private static final int LOCATION_REQUEST = 43;
    private static final String SIGN_IN_PATH = "/api/public/ex-ai-google";
    private static final String APP_AGENT = " EXAIApp/2";

    private WebView web;
    private LinearLayout offline;
    private FrameLayout root;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private PermissionRequest waitingMicrophone;
    private GeolocationPermissions.Callback waitingLocation;
    private String locationOrigin;
    private ValueCallback<Uri[]> waitingFiles;
    private Uri cameraPhoto;
    private File cameraFile;
    private Uri home;
    private boolean failed;
    private boolean signingIn;
    private InAppBrowser browser;
    private OfflineLibrary localLibrary;
    // "Distribuie → EX AI": what another app shared, kept until the signed-in chat takes it.
    private static final long SHARE_VIDEO_MAX = 24L * 1024 * 1024;
    private static final String SHARE_HOST = "exai.share.local";
    private final android.os.Handler shareHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private String shareText;
    private volatile File shareFile;
    private volatile String shareToken;
    private volatile String shareMime;
    private String shareName;
    private int shareTries;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        home = Uri.parse(getString(R.string.ex_ai_link));
        // A voice conversation or a translation must not be cut by the screen turning off.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.WHITE);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        offline = buildOffline();
        root.addView(offline, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        keepClearOfBarsAndKeyboard();
        hideClockBar();
        localLibrary = new OfflineLibrary(this, root);
        // Websites open in their own window over the conversation; that window is a separate page view with no way into the app.
        browser = new InAppBrowser(this, root, new InAppBrowser.Host() {
            @Override
            public boolean ownSite(Uri target) { return target != null && TextUtils.equals(target.getHost(), home.getHost()); }

            @Override
            public void openOutside(Uri target) { MainActivity.this.openOutside(target); }

            @Override
            public void askAi(String title, String url, String text) { askAboutPage(title, url, text); }
        });

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportMultipleWindows(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setTextZoom(100);
        // The page recognises the app by this word and sends Google sign-in through the phone browser.
        settings.setUserAgentString(settings.getUserAgentString() + APP_AGENT);
        android.webkit.CookieManager.getInstance().setAcceptCookie(true);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        // The page keeps its place in memory while the camera or the file picker is in front.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        web.setBackgroundColor(Color.WHITE);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri target = request.getUrl();
                if (startsGoogleSignIn(target)) { signInWithGoogle(target); return true; }
                if (insideExAi(target)) return false;
                // An embedded video or map that moves on by itself stays where it is; only a tap opens a website.
                if (!request.isForMainFrame() && !request.hasGesture()) return false;
                // Websites (sources, videos, shops, searches) open in the window over the conversation;
                // the rest of the EX AI site and non-web links still go to the phone browser.
                if (InAppBrowser.fits(target) && !TextUtils.equals(target.getHost(), home.getHost())) browser.open(target);
                else openOutside(target);
                return true;
            }

            // The one shared video is read by the EX AI page from an address only this app answers; nothing else is served.
            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri target = request.getUrl();
                if (target == null || !SHARE_HOST.equals(target.getHost())) return null;
                File file = shareFile;
                String token = shareToken;
                java.util.Map<String, String> headers = new java.util.HashMap<>();
                headers.put("Access-Control-Allow-Origin", "https://" + home.getHost());
                headers.put("Cache-Control", "no-store");
                try {
                    if (file == null || token == null || !("/" + token).equals(target.getPath()) || !"GET".equals(request.getMethod())) throw new java.io.IOException("no share");
                    java.io.InputStream in = new java.io.FileInputStream(file);
                    shareFile = null;
                    shareToken = null;
                    file.delete(); // The open stream still reads it; the copy leaves the phone's cache at once.
                    return new android.webkit.WebResourceResponse(shareMime == null ? "video/mp4" : shareMime, null, 200, "OK", headers, in);
                } catch (Exception error) {
                    return new android.webkit.WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, new java.io.ByteArrayInputStream(new byte[0]));
                }
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                failed = false;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (!failed) offline.setVisibility(View.GONE);
                if (!failed && insideExAi(Uri.parse(String.valueOf(url)))) {
                    sharePhone();
                    Uri page = Uri.parse(url);
                    if ("/exai".equals(page.getPath())) localLibrary.connect(view, Uri.parse("https://" + home.getHost()));
                }
            }

            // When the phone runs out of memory and stops the page, the screen starts again instead of the app closing.
            @Override
            public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false;
                recreate();
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame()) return;
                failed = true;
                offline.setVisibility(View.VISIBLE);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                Uri source = Uri.parse(origin);
                boolean ours = "https".equals(source.getScheme()) && TextUtils.equals(source.getHost(), home.getHost());
                if (!ours) { callback.invoke(origin, false, false); return; }
                if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                        || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    callback.invoke(origin, true, false);
                    return;
                }
                if (waitingLocation != null) waitingLocation.invoke(locationOrigin, false, false);
                waitingLocation = callback;
                locationOrigin = origin;
                requestPermissions(new String[] { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }, LOCATION_REQUEST);
            }

            @Override
            public void onGeolocationPermissionsHidePrompt() {
                if (waitingLocation != null) waitingLocation.invoke(locationOrigin, false, false);
                waitingLocation = null;
                locationOrigin = null;
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() { answerMicrophone(request); }
                });
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (waitingMicrophone == request) waitingMicrophone = null;
            }

            // The + button of the chat: Camera, Photos and Files.
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                return chooseFiles(callback, params);
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (fullscreenView != null) { callback.onCustomViewHidden(); return; }
                fullscreenView = view;
                fullscreenCallback = callback;
                root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                web.setVisibility(View.GONE);
            }

            @Override
            public void onHideCustomView() { closeFullscreen(); }
        });

        takeShare(getIntent());
        if (finishSignIn(getIntent())) return;
        if (savedInstanceState == null || web.restoreState(savedInstanceState) == null) web.loadUrl(home.toString());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (takeShare(intent)) return;
        finishSignIn(intent);
    }

    /**
     * "Distribuie → EX AI" from another app. A link or words go to the message field; one video file
     * is copied to this app's private cache (at most 24 MB) and handed to the chat as an attachment.
     * Nothing is sent to EX AI until the person presses send.
     */
    private boolean takeShare(final Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return false;
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        final Uri stream = Build.VERSION.SDK_INT >= 33 ? intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class) : (Uri) intent.getParcelableExtra(Intent.EXTRA_STREAM);
        final String type = intent.getType();
        intent.setAction(Intent.ACTION_MAIN);
        intent.removeExtra(Intent.EXTRA_TEXT);
        intent.removeExtra(Intent.EXTRA_STREAM);
        shareText = text == null ? null : text.trim();
        if (shareText != null && shareText.length() > 2000) shareText = shareText.substring(0, 2000);
        if (shareText != null && shareText.isEmpty()) shareText = null;
        shareTries = 0;
        if (stream == null || type == null || !type.startsWith("video/") || !"content".equals(stream.getScheme())) {
            if (shareText == null) return false;
            deliverShare();
            return true;
        }
        final File copy = new File(getCacheDir(), "shared-video");
        new Thread(new Runnable() {
            @Override
            public void run() {
                boolean ok = false;
                try (java.io.InputStream in = getContentResolver().openInputStream(stream); java.io.OutputStream out = new java.io.FileOutputStream(copy)) {
                    byte[] buffer = new byte[65536];
                    long total = 0;
                    int n;
                    ok = in != null;
                    while (ok && (n = in.read(buffer)) > 0) {
                        total += n;
                        if (total > SHARE_VIDEO_MAX) { ok = false; break; }
                        out.write(buffer, 0, n);
                    }
                    ok = ok && total > 0;
                } catch (Exception error) {
                    ok = false;
                }
                final boolean ready = ok;
                if (!ready) copy.delete();
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (!ready) {
                            Toast.makeText(MainActivity.this, InAppBrowser.t("Videoclipul nu a putut fi luat sau are peste 24 MB.", "Не удалось получить видео, или оно больше 24 МБ.", "The video could not be read or is over 24 MB."), Toast.LENGTH_LONG).show();
                            if (shareText != null) deliverShare();
                            return;
                        }
                        byte[] random = new byte[16];
                        new java.security.SecureRandom().nextBytes(random);
                        StringBuilder hex = new StringBuilder();
                        for (byte b : random) hex.append(String.format("%02x", b));
                        shareMime = type.matches("video/[a-z0-9.+-]{1,40}") ? type : "video/mp4";
                        shareName = "video." + ("video/webm".equals(shareMime) ? "webm" : "video/quicktime".equals(shareMime) ? "mov" : "mp4");
                        shareToken = hex.toString();
                        shareFile = copy;
                        deliverShare();
                    }
                });
            }
        }).start();
        return true;
    }

    /** Hands the shared link or video to the open chat; while the page is loading or signed out it tries again for a while. */
    private void deliverShare() {
        shareHandler.removeCallbacksAndMessages(null);
        if (shareText == null && shareToken == null) return;
        final Runnable again = new Runnable() {
            @Override
            public void run() {
                if (++shareTries < 90) { shareHandler.postDelayed(new Runnable() { @Override public void run() { deliverShare(); } }, 1000); return; }
                shareText = null;
                File left = shareFile;
                shareFile = null;
                shareToken = null;
                if (left != null) left.delete();
                Toast.makeText(MainActivity.this, InAppBrowser.t("Conectează-te în EX AI, apoi distribuie din nou.", "Войди в EX AI и поделись ещё раз.", "Sign in to EX AI, then share again."), Toast.LENGTH_LONG).show();
            }
        };
        if (web == null || !insideExAi(Uri.parse(String.valueOf(web.getUrl())))) { again.run(); return; }
        JSONObject shared = new JSONObject();
        try {
            if (shareText != null) shared.put("text", shareText);
            if (shareToken != null) shared.put("file", new JSONObject().put("url", "https://" + SHARE_HOST + "/" + shareToken).put("name", shareName));
        } catch (Exception error) {
            return;
        }
        web.evaluateJavascript("(function(){try{return !!(window.__exaiShare&&window.__exaiShare(" + shared + "))}catch(e){return false}})()", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String taken) {
                if ("true".equals(taken)) { shareText = null; if (browser != null) browser.close(); }
                else again.run();
            }
        });
    }

    /** Takes the single-use code the phone browser returned and lets the site turn it into a sign-in. */
    private boolean finishSignIn(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data == null || !"exai".equals(data.getScheme()) || !"login".equals(data.getHost())) return false;
        String code = data.getQueryParameter("code");
        if (code == null || !code.matches("[0-9a-f]{64}")) return false;
        intent.setData(null);
        web.loadUrl(home.buildUpon().path(SIGN_IN_PATH).clearQuery().appendQueryParameter("code", code).build().toString());
        return true;
    }

    /** The page's "Continue with Google" link, carrying the fingerprint that ties the sign-in to this app's page. */
    private boolean startsGoogleSignIn(Uri target) {
        if (target == null || !"https".equals(target.getScheme()) || !TextUtils.equals(target.getHost(), home.getHost()) || !SIGN_IN_PATH.equals(target.getPath())) return false;
        String proof = target.getQueryParameter("app");
        return target.getQueryParameter("start") != null && proof != null && proof.matches("[0-9a-f]{64}");
    }

    /**
     * Shows Google's account window inside the app. Google signs the page's fingerprint into its answer,
     * so the site accepts the answer only in this app's page. When the phone cannot show the window,
     * sign-in continues in the phone browser as before.
     */
    private void signInWithGoogle(final Uri link) {
        if (signingIn) return;
        final String proof = link.getQueryParameter("app");
        String clientId = getString(R.string.google_web_client_id).trim();
        if (clientId.isEmpty() || proof == null) { openOutside(link); return; }
        signingIn = true;
        final Handler main = new Handler(Looper.getMainLooper());
        Executor onMain = new Executor() {
            @Override
            public void execute(Runnable task) { main.post(task); }
        };
        try {
            GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(clientId).setNonce(proof).build();
            GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
            CredentialManager.create(this).getCredentialAsync(this, request, new CancellationSignal(), onMain,
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse response) {
                        signingIn = false;
                        Credential credential = response.getCredential();
                        if (credential instanceof CustomCredential && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                            try {
                                sendGoogleAnswer(GoogleIdTokenCredential.createFrom(credential.getData()).getIdToken());
                                return;
                            } catch (Exception ignored) {
                                // Falls through to the message below.
                            }
                        }
                        Toast.makeText(MainActivity.this, R.string.sign_in_failed, Toast.LENGTH_LONG).show();
                    }

                    @Override
                    public void onError(GetCredentialException error) {
                        signingIn = false;
                        if (error instanceof GetCredentialCancellationException) return;
                        // The short reason helps to see whether the Android client or its SHA-1 is missing at Google.
                        Toast.makeText(MainActivity.this, getString(R.string.sign_in_failed) + " (" + error.getClass().getSimpleName() + ")", Toast.LENGTH_LONG).show();
                        openOutside(link);
                    }
                });
        } catch (Exception error) {
            signingIn = false;
            openOutside(link);
        }
    }

    /** Hands Google's signed answer to the site from the app's own page, which holds the matching secret. */
    private void sendGoogleAnswer(String idToken) {
        if (!insideExAi(Uri.parse(String.valueOf(web.getUrl())))) return;
        String script = "(function(){var f=document.createElement('form');f.method='POST';f.action=" + org.json.JSONObject.quote(SIGN_IN_PATH)
            + ";var i=document.createElement('input');i.type='hidden';i.name='native_token';i.value=" + org.json.JSONObject.quote(idToken)
            + ";f.appendChild(i);document.body.appendChild(f);f.submit();})()";
        web.evaluateJavascript(script, null);
    }

    /** Games that do not label themselves as games in their own app details. */
    private static final String[] KNOWN_GAMES = {
        "com.dts.freefire", "com.tencent.ig", "com.pubg.", "com.activision.callofduty", "com.garena.game", "com.mojang.minecraftpe",
        "com.roblox.client", "com.supercell.", "com.mobile.legends", "com.ea.gp.", "com.kiloo.subwaysurf", "com.innersloth.spacemafia",
        "com.miHoYo.", "com.riotgames.", "com.epicgames.", "com.king.", "com.gameloft.", "com.rockstargames.", "com.nianticlabs.", "com.blizzard."
    };
    private volatile String phoneNote;

    /**
     * Tells the EX AI page which phone this is and which games are on it, so its start cards fit the phone.
     * The note is written into the app's own page only (never into a video or another embedded page) and nothing is sent anywhere by the app.
     */
    private void sharePhone() {
        if (phoneNote != null) { writePhoneNote(); return; }
        new Thread(new Runnable() {
            @Override
            public void run() {
                phoneNote = readPhone();
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() { writePhoneNote(); }
                });
            }
        }).start();
    }

    private void writePhoneNote() {
        if (web == null || phoneNote == null || !insideExAi(Uri.parse(String.valueOf(web.getUrl())))) return;
        web.evaluateJavascript("window.__exaiPhone=" + phoneNote + ";window.dispatchEvent(new Event('exai-phone'));", null);
    }

    @SuppressWarnings("deprecation")
    private String readPhone() {
        JSONObject note = new JSONObject();
        try {
            note.put("brand", String.valueOf(Build.MANUFACTURER));
            note.put("model", String.valueOf(Build.MODEL));
            note.put("android", String.valueOf(Build.VERSION.RELEASE));
            Set<String> names = new LinkedHashSet<>();
            PackageManager packages = getPackageManager();
            Intent launch = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
            for (ResolveInfo item : packages.queryIntentActivities(launch, 0)) {
                if (item.activityInfo == null || item.activityInfo.applicationInfo == null) continue;
                ApplicationInfo app = item.activityInfo.applicationInfo;
                if (getPackageName().equals(app.packageName)) continue;
                boolean game = (app.flags & ApplicationInfo.FLAG_IS_GAME) != 0
                    || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && app.category == ApplicationInfo.CATEGORY_GAME);
                for (int i = 0; !game && i < KNOWN_GAMES.length; i++) game = app.packageName.startsWith(KNOWN_GAMES[i]);
                if (!game) continue;
                CharSequence label = app.loadLabel(packages);
                if (label != null && label.length() > 0) names.add(label.toString());
                if (names.size() >= 12) break;
            }
            note.put("games", new JSONArray(names));
        } catch (Exception ignored) {
            // Without the list the page simply shows its general cards.
        }
        return note.toString();
    }

    /** Only the EX AI page, its translator and the last step of sign-in stay inside the app. */
    private boolean insideExAi(Uri target) {
        if (target == null || !"https".equals(target.getScheme())) return false;
        if (!TextUtils.equals(target.getHost(), home.getHost())) return false;
        String path = target.getPath();
        if (path == null) return false;
        // Starting a Google sign-in must leave the app; only its return, which carries a code, stays.
        if (path.equals(SIGN_IN_PATH)) return target.getQueryParameter("code") != null;
        return path.equals("/exai") || path.startsWith("/exai/") || path.startsWith("/ex-ai/") || path.startsWith("/traducator/");
    }

    private void openOutside(Uri target) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, target).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception ignored) {
            // No app on the phone can open this address.
        }
    }

    /**
     * "Ask AI about this page": after the person agreed, the page's readable text is given to the EX AI page,
     * which attaches it to the conversation as a text file. The website itself never touches the EX AI page.
     */
    private void askAboutPage(String title, String url, String text) {
        final String failed = InAppBrowser.t("Deschide întâi o conversație EX AI, apoi încearcă din nou.", "Сначала открой разговор EX AI, затем попробуй снова.", "Open an EX AI conversation first, then try again.");
        if (!insideExAi(Uri.parse(String.valueOf(web.getUrl())))) { Toast.makeText(this, failed, Toast.LENGTH_LONG).show(); return; }
        JSONObject page = new JSONObject();
        try {
            page.put("title", title);
            page.put("url", url);
            page.put("text", text);
        } catch (Exception error) {
            Toast.makeText(this, failed, Toast.LENGTH_LONG).show();
            return;
        }
        web.evaluateJavascript("(function(){try{return !!(window.__exaiAskPage&&window.__exaiAskPage(" + page + "))}catch(e){return false}})()", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String taken) {
                if ("true".equals(taken)) browser.close();
                else Toast.makeText(MainActivity.this, failed, Toast.LENGTH_LONG).show();
            }
        });
    }

    /**
     * Opens the phone camera or the file picker for the page. A camera photo is written to this
     * app's own cache through a FileProvider, so no camera or storage permission is asked.
     */
    private boolean chooseFiles(ValueCallback<Uri[]> callback, WebChromeClient.FileChooserParams params) {
        if (waitingFiles != null) waitingFiles.onReceiveValue(null);
        waitingFiles = callback;
        cameraPhoto = null;
        cameraFile = null;
        Intent intent = null;
        if (params.isCaptureEnabled()) {
            try {
                File folder = new File(getCacheDir(), "camera");
                if (!folder.exists() && !folder.mkdirs()) throw new IllegalStateException("camera folder");
                // Photos the page has long since read are cleared, so the cache does not grow.
                File[] old = folder.listFiles();
                if (old != null) for (File stale : old) if (System.currentTimeMillis() - stale.lastModified() > 3600000L) stale.delete();
                cameraFile = new File(folder, "photo-" + System.currentTimeMillis() + ".jpg");
                cameraPhoto = FileProvider.getUriForFile(this, getPackageName() + ".files", cameraFile);
                intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                intent.putExtra(MediaStore.EXTRA_OUTPUT, cameraPhoto);
                intent.setClipData(ClipData.newRawUri("", cameraPhoto));
                intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } catch (RuntimeException e) {
                intent = null;
                cameraPhoto = null;
                cameraFile = null;
            }
        }
        if (intent == null) {
            intent = new Intent(Intent.ACTION_GET_CONTENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            String[] accepted = params.getAcceptTypes();
            boolean onlyPhotos = accepted != null && accepted.length == 1 && accepted[0] != null && accepted[0].startsWith("image/");
            boolean onlyVideo = accepted != null && accepted.length == 1 && accepted[0] != null && accepted[0].startsWith("video/");
            if (onlyPhotos) intent.setType("image/*");
            else if (onlyVideo) intent.setType("video/*");
            else {
                intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[] { "image/*", "application/pdf", "text/*", "application/json" });
            }
            if (params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        }
        try {
            startActivityForResult(intent, FILE_REQUEST);
            return true;
        } catch (ActivityNotFoundException | SecurityException e) {
            waitingFiles = null;
            cameraPhoto = null;
            cameraFile = null;
            Toast.makeText(this, R.string.no_file_app, Toast.LENGTH_LONG).show();
            return false;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != FILE_REQUEST) return;
        ValueCallback<Uri[]> callback = waitingFiles;
        Uri photo = cameraPhoto;
        File file = cameraFile;
        waitingFiles = null;
        cameraPhoto = null;
        cameraFile = null;
        if (callback == null) return;
        Uri[] picked = null;
        if (resultCode == RESULT_OK) {
            if (photo != null) {
                if (file != null && file.length() > 0) picked = new Uri[] { photo };
            } else if (data != null) {
                ClipData clip = data.getClipData();
                if (clip != null && clip.getItemCount() > 0) {
                    picked = new Uri[clip.getItemCount()];
                    for (int i = 0; i < picked.length; i++) picked[i] = clip.getItemAt(i).getUri();
                } else if (data.getData() != null) picked = new Uri[] { data.getData() };
            }
        }
        callback.onReceiveValue(picked);
    }

    private void answerMicrophone(PermissionRequest request) {
        boolean wantsMicrophone = false;
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) wantsMicrophone = true;
        }
        Uri origin = request.getOrigin();
        boolean ours = origin != null && "https".equals(origin.getScheme()) && TextUtils.equals(origin.getHost(), home.getHost());
        if (!wantsMicrophone || !ours) { request.deny(); return; }
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
            return;
        }
        if (waitingMicrophone != null) waitingMicrophone.deny();
        waitingMicrophone = request;
        requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, MICROPHONE_REQUEST);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == LOCATION_REQUEST) {
            boolean allowed = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                    || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
            if (waitingLocation != null) waitingLocation.invoke(locationOrigin, allowed, false);
            waitingLocation = null;
            locationOrigin = null;
            return;
        }
        if (requestCode != MICROPHONE_REQUEST) return;
        PermissionRequest request = waitingMicrophone;
        waitingMicrophone = null;
        boolean allowed = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
        if (!allowed) Toast.makeText(this, R.string.mic_denied, Toast.LENGTH_LONG).show();
        if (request == null) return;
        if (allowed) request.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
        else request.deny();
    }

    private LinearLayout buildOffline() {
        int gap = Math.round(getResources().getDisplayMetrics().density * 16);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(Color.WHITE);
        box.setPadding(gap * 2, gap * 2, gap * 2, gap * 2);
        box.setClickable(true);
        box.setVisibility(View.GONE);

        TextView title = new TextView(this);
        title.setText(R.string.offline_title);
        title.setTextSize(22);
        title.setTextColor(Color.rgb(20, 16, 36));
        title.setGravity(Gravity.CENTER);
        box.addView(title);

        TextView text = new TextView(this);
        text.setText(R.string.offline_text);
        text.setTextSize(16);
        text.setTextColor(Color.rgb(96, 92, 112));
        text.setGravity(Gravity.CENTER);
        text.setPadding(0, gap / 2, 0, gap);
        box.addView(text);

        Button again = new Button(this);
        again.setText(R.string.offline_button);
        again.setAllCaps(false);
        again.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) { web.loadUrl(home.toString()); }
        });
        box.addView(again, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        Button saved = new Button(this);
        saved.setText("Salvate offline / Saved offline");
        saved.setAllCaps(false);
        saved.setOnClickListener(v -> localLibrary.open());
        box.addView(saved);
        return box;
    }

    /** Keeps the page out from under the phone bars and above the keyboard on every Android version. */
    private void keepClearOfBarsAndKeyboard() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override
                public WindowInsets onApplyWindowInsets(View view, WindowInsets insets) {
                    Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                    view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                    return WindowInsets.CONSUMED;
                }
            });
        } else {
            root.setFitsSystemWindows(true);
        }
    }

    /**
     * Hides only the phone's top bar (clock, signal, battery); a swipe down from the top shows it for a moment.
     * Back/Home stay where they are, and the page keeps clear of a camera cutout through the padding above.
     */
    private void hideClockBar() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams params = getWindow().getAttributes();
            params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(params);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars == null) return;
            bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsets.Type.statusBars());
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        // Android brings the bar back after a dialog, the keyboard or a return from the browser.
        if (hasFocus) hideClockBar();
    }

    private void closeFullscreen() {
        if (fullscreenView == null) return;
        root.removeView(fullscreenView);
        fullscreenView = null;
        web.setVisibility(View.VISIBLE);
        if (fullscreenCallback != null) fullscreenCallback.onCustomViewHidden();
        fullscreenCallback = null;
    }

    @Override
    public void onBackPressed() {
        if (localLibrary != null && localLibrary.close()) return;
        if (fullscreenView != null) { closeFullscreen(); return; }
        // An open website goes back a page, then closes; the conversation under it is untouched.
        if (browser != null && browser.back()) return;
        if (offline.getVisibility() == View.VISIBLE) { super.onBackPressed(); return; }
        // The page closes its own open window first (reader, menu, picture); only when nothing is open does Back leave the page.
        web.evaluateJavascript("(function(){try{return !!(window.__exaiBack&&window.__exaiBack())}catch(e){return false}})()", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String closed) {
                if ("true".equals(closed)) return;
                if (web.canGoBack()) web.goBack(); else MainActivity.super.onBackPressed();
            }
        });
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        web.saveState(outState);
    }

    @Override
    protected void onPause() {
        web.onPause();
        if (browser != null) browser.pause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        if (browser != null) browser.resume();
        hideClockBar();
    }

    @Override
    protected void onDestroy() {
        if (waitingMicrophone != null) { waitingMicrophone.deny(); waitingMicrophone = null; }
        if (waitingFiles != null) { waitingFiles.onReceiveValue(null); waitingFiles = null; }
        if (browser != null) browser.destroy();
        if (localLibrary != null) localLibrary.destroy();
        root.removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
