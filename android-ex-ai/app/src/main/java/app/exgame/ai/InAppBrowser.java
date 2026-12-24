package app.exgame.ai;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.Outline;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Environment;
import android.text.InputType;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.Menu;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.view.animation.DecelerateInterpolator;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.PopupMenu;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * The window that shows other websites over the EX AI conversation: sources, videos, shops, searches.
 * It is a second page view that is separate from the EX AI page. It has no bridge to the app, is never
 * given the microphone, the camera or the location, cannot read files, and never shows the EX AI site
 * itself, so a website opened here cannot reach the conversations or the sign-in.
 */
final class InAppBrowser {
    interface Host {
        /** True for addresses of the EX AI site, which this window must not show. */
        boolean ownSite(Uri target);
        /** Opens an address in the phone browser or in the app that handles it. */
        void openOutside(Uri target);
        /** Hands the readable text of the open page to the EX AI conversation. */
        void askAi(String title, String url, String text);
    }

    private static final int PAGE_TEXT_MAX = 12000;
    private static final int FAVORITES_MAX = 100;
    private static final int ASK = 1, TRANSLATE = 2, SEARCH = 3, SAVE = 4, SAVED = 5, COPY = 6, SHARE = 7, OUTSIDE = 8;

    private final Activity activity;
    private final FrameLayout root;
    private final Host host;
    private final SharedPreferences saved;
    private final float density;
    private final Set<Long> openWhenDone = new HashSet<>();

    private FrameLayout panel;
    private LinearLayout sheet;
    private LinearLayout bar;
    private FrameLayout holder;
    private LinearLayout problem;
    private TextView problemText;
    private TextView domain;
    private ImageButton closeButton, backButton, forwardButton, reloadButton, menuButton;
    private ProgressBar progress;
    private WebView web;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private BroadcastReceiver downloads;
    private boolean pageShown;
    private boolean closing;

    InAppBrowser(Activity activity, FrameLayout root, Host host) {
        this.activity = activity;
        this.root = root;
        this.host = host;
        this.saved = activity.getSharedPreferences("browser", Context.MODE_PRIVATE);
        this.density = activity.getResources().getDisplayMetrics().density;
    }

    /** The phone's language: Romanian, Russian, otherwise English. */
    static String t(String ro, String ru, String en) {
        String language = Locale.getDefault().getLanguage();
        return "ro".equals(language) || "mo".equals(language) ? ro : "ru".equals(language) ? ru : en;
    }

    /** Only web addresses are shown here. */
    static boolean fits(Uri target) {
        if (target == null || TextUtils.isEmpty(target.getHost())) return false;
        return "https".equals(target.getScheme()) || "http".equals(target.getScheme());
    }

    boolean isOpen() { return panel != null && panel.getVisibility() == View.VISIBLE && !closing; }

    void open(Uri target) {
        Uri link = secure(target);
        if (link == null) return;
        if (host.ownSite(link)) { host.openOutside(link); return; }
        if (panel == null) build();
        paint();
        if (web == null) createWeb();
        showProblem(null);
        if (panel.getVisibility() != View.VISIBLE || closing) {
            closing = false;
            pageShown = false;
            panel.animate().cancel();
            sheet.animate().cancel();
            panel.setVisibility(View.VISIBLE);
            panel.setAlpha(0f);
            panel.animate().alpha(1f).setDuration(160).setListener(null).start();
            sheet.setTranslationY(root.getHeight() * 0.25f);
            sheet.animate().translationY(0f).setDuration(240).setInterpolator(new DecelerateInterpolator()).setListener(null).start();
        }
        showAddress(link.toString());
        web.loadUrl(link.toString());
    }

    /** Back on the phone: leaves a full-screen video, then goes back a page, then closes the window. */
    boolean back() {
        if (!isOpen()) return false;
        if (fullscreenView != null) { closeFullscreen(); return true; }
        if (web != null && web.canGoBack()) { showProblem(null); web.goBack(); return true; }
        close();
        return true;
    }

    void close() {
        if (panel == null || panel.getVisibility() != View.VISIBLE || closing) return;
        closing = true;
        closeFullscreen();
        panel.animate().alpha(0f).setDuration(140).setListener(new AnimatorListenerAdapter() {
            @Override
            public void onAnimationEnd(Animator animation) {
                if (!closing) return;
                closing = false;
                panel.setVisibility(View.GONE);
                dropWeb();
            }
        }).start();
    }

    void pause() { if (web != null) web.onPause(); }

    void resume() { if (web != null) web.onResume(); }

    void destroy() {
        closeFullscreen();
        dropWeb();
        if (downloads != null) {
            try { activity.unregisterReceiver(downloads); } catch (RuntimeException ignored) { /* Already gone. */ }
            downloads = null;
        }
    }

    /** The page view lives only while the window is open, so a closed window holds no memory. */
    private void dropWeb() {
        if (web == null) return;
        WebView old = web;
        web = null;
        old.stopLoading();
        old.setWebChromeClient(null);
        old.setDownloadListener(null);
        holder.removeView(old);
        old.destroy();
    }

    private int dp(float value) { return Math.round(value * density); }

    private boolean dark() {
        return (activity.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    private void toast(String text) { Toast.makeText(activity, text, Toast.LENGTH_LONG).show(); }

    private static Uri secure(Uri target) {
        if (!fits(target)) return null;
        // The app never loads unprotected pages; an http address is tried over https.
        return "http".equals(target.getScheme()) ? target.buildUpon().scheme("https").build() : target;
    }

    private void build() {
        panel = new FrameLayout(activity);
        panel.setClickable(true);
        panel.setVisibility(View.GONE);
        panel.setOnClickListener(v -> close());

        sheet = new LinearLayout(activity);
        sheet.setOrientation(LinearLayout.VERTICAL);
        sheet.setClickable(true);
        final int radius = dp(22);
        sheet.setOutlineProvider(new ViewOutlineProvider() {
            @Override
            public void getOutline(View view, Outline outline) {
                // Rounded at the top only: the rounded rectangle continues below the screen.
                outline.setRoundRect(0, 0, view.getWidth(), view.getHeight() + radius, radius);
            }
        });
        sheet.setClipToOutline(true);
        FrameLayout.LayoutParams place = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        place.topMargin = dp(8);
        panel.addView(sheet, place);

        bar = new LinearLayout(activity);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(6), 0, dp(6), 0);
        closeButton = button(Icon.CLOSE, t("Închide", "Закрыть", "Close"));
        closeButton.setOnClickListener(v -> close());
        backButton = button(Icon.BACK, t("Înapoi", "Назад", "Back"));
        backButton.setOnClickListener(v -> { if (web != null && web.canGoBack()) { showProblem(null); web.goBack(); } });
        forwardButton = button(Icon.FORWARD, t("Înainte", "Вперёд", "Forward"));
        forwardButton.setOnClickListener(v -> { if (web != null && web.canGoForward()) { showProblem(null); web.goForward(); } });
        reloadButton = button(Icon.RELOAD, t("Reîncarcă", "Обновить", "Reload"));
        reloadButton.setOnClickListener(v -> { if (web != null) { showProblem(null); web.reload(); } });
        menuButton = button(Icon.MENU, t("Meniu", "Меню", "Menu"));
        menuButton.setOnClickListener(v -> showMenu());

        domain = new TextView(activity);
        domain.setSingleLine(true);
        domain.setEllipsize(TextUtils.TruncateAt.END);
        domain.setGravity(Gravity.CENTER);
        domain.setTextSize(14);
        domain.setPadding(dp(14), 0, dp(14), 0);
        domain.setContentDescription(t("Caută sau scrie o adresă", "Поиск или адрес", "Search or type an address"));
        domain.setOnClickListener(v -> askAddress());

        bar.addView(closeButton, square());
        bar.addView(backButton, square());
        bar.addView(forwardButton, square());
        LinearLayout.LayoutParams wide = new LinearLayout.LayoutParams(0, dp(36), 1f);
        wide.leftMargin = dp(4);
        wide.rightMargin = dp(4);
        bar.addView(domain, wide);
        bar.addView(reloadButton, square());
        bar.addView(menuButton, square());
        sheet.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));

        progress = new ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setIndeterminate(false);
        progress.setVisibility(View.INVISIBLE);
        sheet.addView(progress, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(2)));

        holder = new FrameLayout(activity);
        sheet.addView(holder, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        problem = new LinearLayout(activity);
        problem.setOrientation(LinearLayout.VERTICAL);
        problem.setGravity(Gravity.CENTER);
        problem.setPadding(dp(32), dp(32), dp(32), dp(32));
        problem.setClickable(true);
        problem.setVisibility(View.GONE);
        problemText = new TextView(activity);
        problemText.setTextSize(16);
        problemText.setGravity(Gravity.CENTER);
        problemText.setPadding(0, 0, 0, dp(16));
        problem.addView(problemText);
        Button again = new Button(activity);
        again.setAllCaps(false);
        again.setText(t("Încearcă din nou", "Попробовать снова", "Try again"));
        again.setOnClickListener(v -> { if (web != null) { showProblem(null); web.reload(); } });
        problem.addView(again, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        holder.addView(problem, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        root.addView(panel, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    /** Light or dark, after the phone's setting, read each time the window opens. */
    private void paint() {
        boolean night = dark();
        int ink = night ? Color.rgb(242, 242, 247) : Color.rgb(28, 28, 30);
        panel.setBackgroundColor(Color.argb(night ? 150 : 90, 0, 0, 0));
        sheet.setBackgroundColor(night ? Color.argb(236, 28, 28, 30) : Color.argb(232, 250, 250, 252));
        holder.setBackgroundColor(night ? Color.rgb(18, 18, 18) : Color.WHITE);
        problem.setBackgroundColor(night ? Color.rgb(18, 18, 18) : Color.WHITE);
        problemText.setTextColor(ink);
        domain.setTextColor(ink);
        GradientDrawable pill = new GradientDrawable();
        pill.setCornerRadius(dp(18));
        pill.setColor(night ? Color.argb(40, 255, 255, 255) : Color.argb(18, 0, 0, 0));
        domain.setBackground(pill);
        progress.setProgressTintList(ColorStateList.valueOf(Color.rgb(10, 132, 255)));
        progress.setProgressBackgroundTintList(ColorStateList.valueOf(Color.TRANSPARENT));
        ImageButton[] buttons = { closeButton, backButton, forwardButton, reloadButton, menuButton };
        for (ImageButton one : buttons) {
            ((Icon) one.getDrawable()).setColor(ink);
            GradientDrawable mask = new GradientDrawable();
            mask.setShape(GradientDrawable.OVAL);
            mask.setColor(Color.WHITE);
            one.setBackground(new RippleDrawable(ColorStateList.valueOf(night ? Color.argb(50, 255, 255, 255) : Color.argb(30, 0, 0, 0)), null, mask));
        }
    }

    private ImageButton button(int kind, String label) {
        ImageButton one = new ImageButton(activity);
        one.setImageDrawable(new Icon(kind, density));
        one.setContentDescription(label);
        one.setPadding(0, 0, 0, 0);
        return one;
    }

    private LinearLayout.LayoutParams square() { return new LinearLayout.LayoutParams(dp(40), dp(40)); }

    @SuppressLint("SetJavaScriptEnabled")
    private void createWeb() {
        web = new WebView(activity);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setGeolocationEnabled(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        // The usual browser name of the phone, without the word that marks the EX AI page.
        web.setBackgroundColor(dark() ? Color.rgb(18, 18, 18) : Color.WHITE);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return leaves(request.getUrl(), request.isForMainFrame(), request.hasGesture());
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                showProblem(null);
                showAddress(url);
                progress.setProgress(5);
                progress.setVisibility(View.VISIBLE);
            }

            @Override
            public void onPageCommitVisible(WebView view, String url) { pageShown = true; }

            @Override
            public void onPageFinished(WebView view, String url) {
                progress.setVisibility(View.INVISIBLE);
                showAddress(url);
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) { showAddress(url); }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame()) return;
                progress.setVisibility(View.INVISIBLE);
                showProblem(t("Pagina nu s-a deschis. Verifică internetul și încearcă din nou.", "Страница не открылась. Проверь интернет и попробуй снова.", "The page did not open. Check your internet connection and try again."));
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                // A page whose certificate cannot be trusted is never shown.
                handler.cancel();
                if (error != null && view.getUrl() != null && !TextUtils.equals(Uri.parse(error.getUrl()).getHost(), Uri.parse(view.getUrl()).getHost())) return;
                progress.setVisibility(View.INVISIBLE);
                showProblem(t("Conexiunea cu acest site nu este sigură, așa că pagina nu a fost deschisă.", "Соединение с этим сайтом небезопасно, поэтому страница не открыта.", "The connection to this site is not secure, so the page was not opened."));
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // The phone ran out of memory: only this window closes, the app stays.
                if (view == web) {
                    closing = false;
                    closeFullscreen();
                    if (panel != null) { panel.animate().cancel(); panel.setVisibility(View.GONE); }
                    dropWeb();
                }
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int value) {
                progress.setProgress(Math.max(5, value));
                if (value >= 100) progress.setVisibility(View.INVISIBLE);
            }

            // Websites opened here never get the microphone, the camera or the location.
            @Override
            public void onPermissionRequest(PermissionRequest request) { request.deny(); }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) { callback.invoke(origin, false, false); }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (fullscreenView != null) { callback.onCustomViewHidden(); return; }
                fullscreenView = view;
                fullscreenCallback = callback;
                view.setBackgroundColor(Color.BLACK);
                root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                // A full-screen video may turn with the phone; the app itself stays upright.
                activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR);
            }

            @Override
            public void onHideCustomView() { closeFullscreen(); }
        });

        web.setDownloadListener((url, userAgent, disposition, mime, length) -> {
            download(url, userAgent, disposition, mime);
            // A link that was only a file leaves no page behind, so the empty window closes.
            if (!pageShown) close();
        });

        web.setOnLongClickListener(v -> {
            if (web == null) return false;
            WebView.HitTestResult hit = web.getHitTestResult();
            final String target = hit.getExtra();
            if (TextUtils.isEmpty(target)) return false;
            int type = hit.getType();
            if (type == WebView.HitTestResult.IMAGE_TYPE || type == WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE) {
                String[] choices = { t("Descarcă imaginea", "Скачать изображение", "Download the image"), t("Copiază adresa imaginii", "Копировать адрес изображения", "Copy the image address") };
                new AlertDialog.Builder(activity).setItems(choices, (dialog, which) -> {
                    if (which == 0) download(target, web == null ? null : web.getSettings().getUserAgentString(), null, null);
                    else copy(target);
                }).show();
                return true;
            }
            if (type == WebView.HitTestResult.SRC_ANCHOR_TYPE) {
                String[] choices = { t("Copiază linkul", "Копировать ссылку", "Copy the link") };
                new AlertDialog.Builder(activity).setItems(choices, (dialog, which) -> copy(target)).show();
                return true;
            }
            return false;
        });

        holder.addView(web, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    /** Decides what a tapped link does. True means the page view must not load it. */
    private boolean leaves(Uri target, boolean mainFrame, boolean gesture) {
        if (target == null) return true;
        String scheme = String.valueOf(target.getScheme()).toLowerCase(Locale.ROOT);
        if ("https".equals(scheme)) {
            if (!mainFrame) return false;
            // The EX AI site itself is never shown in this window.
            if (host.ownSite(target)) { if (gesture) confirmLeave(target.toString()); return true; }
            // Google refuses to sign people in inside an app page, so its sign-in continues in the phone browser.
            if ("accounts.google.com".equals(target.getHost())) { confirmLeave(target.toString()); return true; }
            return false;
        }
        if ("http".equals(scheme)) {
            if (mainFrame && web != null) web.loadUrl(target.buildUpon().scheme("https").build().toString());
            return true;
        }
        if ("about".equals(scheme) || "data".equals(scheme) || "blob".equals(scheme)) return false;
        if ("file".equals(scheme) || "content".equals(scheme) || "javascript".equals(scheme)) return true;
        // Phone, e-mail, shop and app links belong to other apps: the person is asked first, and only after a tap.
        if (gesture) confirmLeave(target.toString());
        return true;
    }

    private void confirmLeave(final String address) {
        new AlertDialog.Builder(activity)
            .setMessage(t("Această pagină se deschide în afara EX AI, în browserul telefonului sau în aplicația ei. Continui?", "Эта страница откроется вне EX AI — в браузере телефона или в своём приложении. Продолжить?", "This page opens outside EX AI, in the phone browser or in its own app. Continue?"))
            .setPositiveButton(t("Deschide", "Открыть", "Open"), (dialog, which) -> startOutside(address))
            .setNegativeButton(t("Rămân aici", "Остаться", "Stay here"), null)
            .show();
    }

    private void startOutside(String address) {
        try {
            if (address.startsWith("http")) { host.openOutside(Uri.parse(address)); return; }
            Intent intent;
            if (address.startsWith("intent:")) {
                intent = Intent.parseUri(address, Intent.URI_INTENT_SCHEME);
                // A website may only start what any browser link may start.
                intent.addCategory(Intent.CATEGORY_BROWSABLE);
                intent.setComponent(null);
                intent.setSelector(null);
            } else intent = new Intent(Intent.ACTION_VIEW, Uri.parse(address));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(intent);
        } catch (Exception error) {
            toast(t("Nicio aplicație de pe telefon nu poate deschide acest link.", "Ни одно приложение на телефоне не может открыть эту ссылку.", "No app on this phone can open this link."));
        }
    }

    private void showAddress(String url) {
        if (domain == null) return;
        Uri at = url == null ? null : Uri.parse(url);
        String name = at == null ? null : at.getHost();
        if (name != null && name.startsWith("www.")) name = name.substring(4);
        domain.setText(TextUtils.isEmpty(name) ? "" : name);
        boolean canBack = web != null && web.canGoBack();
        boolean canForward = web != null && web.canGoForward();
        backButton.setEnabled(canBack);
        backButton.setAlpha(canBack ? 1f : 0.3f);
        forwardButton.setEnabled(canForward);
        forwardButton.setAlpha(canForward ? 1f : 0.3f);
    }

    private void showProblem(String text) {
        if (problem == null) return;
        if (text == null) { problem.setVisibility(View.GONE); return; }
        problemText.setText(text);
        problem.setVisibility(View.VISIBLE);
        problem.bringToFront();
    }

    private void closeFullscreen() {
        if (fullscreenView == null) return;
        root.removeView(fullscreenView);
        fullscreenView = null;
        activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        if (fullscreenCallback != null) fullscreenCallback.onCustomViewHidden();
        fullscreenCallback = null;
    }

    private String address() { return web == null ? null : web.getUrl(); }

    private void showMenu() {
        final String url = address();
        if (url == null) return;
        PopupMenu menu = new PopupMenu(activity, menuButton);
        Menu items = menu.getMenu();
        items.add(Menu.NONE, ASK, 1, t("Întreabă AI despre această pagină", "Спросить ИИ об этой странице", "Ask AI about this page"));
        items.add(Menu.NONE, TRANSLATE, 2, t("Tradu pagina", "Перевести страницу", "Translate the page"));
        items.add(Menu.NONE, SEARCH, 3, t("Caută pe Google", "Искать в Google", "Search Google"));
        items.add(Menu.NONE, SAVE, 4, favoriteAt(url) >= 0 ? t("Scoate din favorite", "Убрать из избранного", "Remove from favourites") : t("Salvează la favorite", "Сохранить в избранное", "Save to favourites"));
        items.add(Menu.NONE, SAVED, 5, t("Favorite", "Избранное", "Favourites"));
        items.add(Menu.NONE, COPY, 6, t("Copiază linkul", "Копировать ссылку", "Copy the link"));
        items.add(Menu.NONE, SHARE, 7, t("Distribuie", "Поделиться", "Share"));
        items.add(Menu.NONE, OUTSIDE, 8, t("Deschide în browserul telefonului", "Открыть в браузере телефона", "Open in the phone browser"));
        menu.setOnMenuItemClickListener(item -> {
            switch (item.getItemId()) {
                case ASK: askAi(); break;
                case TRANSLATE: translate(url); break;
                case SEARCH: askAddress(); break;
                case SAVE: toggleFavorite(url); break;
                case SAVED: showFavorites(); break;
                case COPY: copy(url); break;
                case SHARE: share(url); break;
                case OUTSIDE: host.openOutside(Uri.parse(url)); break;
                default: return false;
            }
            return true;
        });
        menu.show();
    }

    /** With the person's agreement, the readable text of the page is attached to the EX AI conversation. */
    private void askAi() {
        new AlertDialog.Builder(activity)
            .setTitle(t("Întreabă AI despre această pagină", "Спросить ИИ об этой странице", "Ask AI about this page"))
            .setMessage(t("Textul care se poate citi pe această pagină (cel mult 12.000 de caractere) și adresa ei vor fi atașate în conversația ta EX AI. Nu trimite pagini cu date personale sau parole. Continui?",
                "Читаемый текст этой страницы (не более 12 000 символов) и её адрес будут прикреплены к твоему разговору с EX AI. Не отправляй страницы с личными данными или паролями. Продолжить?",
                "The readable text of this page (at most 12,000 characters) and its address will be attached to your EX AI conversation. Do not send pages with personal data or passwords. Continue?"))
            .setPositiveButton(t("Trimite", "Отправить", "Send"), (dialog, which) -> readPage())
            .setNegativeButton(t("Renunță", "Отмена", "Cancel"), null)
            .show();
    }

    private void readPage() {
        if (web == null) return;
        final String url = web.getUrl();
        final String nothing = t("Nu am găsit text de citit pe această pagină.", "На этой странице нет текста для чтения.", "There is no readable text on this page.");
        web.evaluateJavascript("(function(){try{return JSON.stringify({t:String(document.title||''),x:String(document.body?document.body.innerText:'').slice(0," + PAGE_TEXT_MAX + ")})}catch(e){return ''}})()", value -> {
            try {
                JSONObject page = new JSONObject(String.valueOf(new JSONTokener(value).nextValue()));
                String text = page.optString("x").trim();
                if (text.isEmpty() || url == null) { toast(nothing); return; }
                host.askAi(page.optString("t"), url, text);
            } catch (Exception error) {
                toast(nothing);
            }
        });
    }

    private void translate(String url) {
        Uri at = Uri.parse(url);
        if (String.valueOf(at.getHost()).endsWith(".translate.goog") || "translate.google.com".equals(at.getHost())) {
            toast(t("Pagina este deja tradusă.", "Страница уже переведена.", "The page is already translated."));
            return;
        }
        String language = Locale.getDefault().getLanguage();
        if (TextUtils.isEmpty(language)) language = "en";
        web.loadUrl("https://translate.google.com/translate?sl=auto&tl=" + Uri.encode(language) + "&u=" + Uri.encode(url));
    }

    /** A tap on the site name: type an address or words to search on Google. */
    private void askAddress() {
        final EditText field = new EditText(activity);
        field.setSingleLine(true);
        field.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        field.setHint(t("Caută pe Google sau scrie o adresă", "Поиск в Google или адрес", "Search Google or type an address"));
        String now = address();
        if (now != null) { field.setText(now); field.setSelectAllOnFocus(true); }
        FrameLayout box = new FrameLayout(activity);
        box.setPadding(dp(20), dp(8), dp(20), 0);
        box.addView(field);
        new AlertDialog.Builder(activity)
            .setView(box)
            .setPositiveButton(t("Deschide", "Открыть", "Open"), (dialog, which) -> {
                String typed = field.getText().toString().trim();
                if (typed.isEmpty() || web == null) return;
                String target;
                if (typed.matches("(?i)^https?://\\S+$")) target = typed;
                else if (typed.matches("^[^\\s/]+\\.[^\\s]{2,}$")) target = "https://" + typed;
                else target = "https://www.google.com/search?q=" + Uri.encode(typed);
                open(Uri.parse(target));
            })
            .setNegativeButton(t("Renunță", "Отмена", "Cancel"), null)
            .show();
    }

    private JSONArray favorites() {
        try { return new JSONArray(saved.getString("favorites", "[]")); } catch (Exception error) { return new JSONArray(); }
    }

    private int favoriteAt(String url) {
        JSONArray list = favorites();
        for (int i = 0; i < list.length(); i++) {
            JSONObject one = list.optJSONObject(i);
            if (one != null && url.equals(one.optString("u"))) return i;
        }
        return -1;
    }

    private void toggleFavorite(String url) {
        try {
            JSONArray list = favorites();
            int at = favoriteAt(url);
            if (at >= 0) {
                list.remove(at);
                toast(t("Scoasă din favorite.", "Убрано из избранного.", "Removed from favourites."));
            } else {
                if (list.length() >= FAVORITES_MAX) { toast(t("Ai deja 100 de pagini favorite. Scoate una ca să adaugi alta.", "У тебя уже 100 избранных страниц. Убери одну, чтобы добавить новую.", "You already have 100 favourite pages. Remove one to add another.")); return; }
                String title = web == null ? null : web.getTitle();
                JSONObject one = new JSONObject();
                one.put("u", url);
                one.put("t", TextUtils.isEmpty(title) ? String.valueOf(Uri.parse(url).getHost()) : title);
                list.put(one);
                toast(t("Salvată la favorite.", "Сохранено в избранное.", "Saved to favourites."));
            }
            saved.edit().putString("favorites", list.toString()).apply();
        } catch (Exception error) {
            toast(t("Nu a reușit. Încearcă din nou.", "Не получилось. Попробуй снова.", "That did not work. Try again."));
        }
    }

    private void showFavorites() {
        final JSONArray list = favorites();
        if (list.length() == 0) { toast(t("Nu ai încă pagini favorite. Deschide o pagină și alege „Salvează la favorite”.", "Избранных страниц пока нет. Открой страницу и выбери «Сохранить в избранное».", "No favourite pages yet. Open a page and choose “Save to favourites”.")); return; }
        String[] names = new String[list.length()];
        for (int i = 0; i < names.length; i++) {
            JSONObject one = list.optJSONObject(i);
            names[i] = one == null ? "" : one.optString("t");
        }
        new AlertDialog.Builder(activity)
            .setTitle(t("Favorite", "Избранное", "Favourites"))
            .setItems(names, (dialog, which) -> {
                JSONObject one = list.optJSONObject(which);
                if (one != null) open(Uri.parse(one.optString("u")));
            })
            .setNegativeButton(t("Închide", "Закрыть", "Close"), null)
            .show();
    }

    private void copy(String text) {
        ClipboardManager board = (ClipboardManager) activity.getSystemService(Context.CLIPBOARD_SERVICE);
        if (board == null) return;
        board.setPrimaryClip(ClipData.newPlainText("link", text));
        // Newer phones show their own "copied" note.
        if (Build.VERSION.SDK_INT < 33) toast(t("Link copiat.", "Ссылка скопирована.", "Link copied."));
    }

    private void share(String url) {
        try {
            Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, url);
            activity.startActivity(Intent.createChooser(send, null));
        } catch (Exception error) {
            toast(t("Nu a reușit. Încearcă din nou.", "Не получилось. Попробуй снова.", "That did not work. Try again."));
        }
    }

    /** Saves a file through the phone's download service; a PDF opens when it is ready. */
    private void download(String url, String userAgent, String disposition, String mime) {
        String failed = t("Acest fișier nu poate fi descărcat aici. Încearcă „Deschide în browserul telefonului”.", "Этот файл нельзя скачать здесь. Попробуй «Открыть в браузере телефона».", "This file cannot be downloaded here. Try “Open in the phone browser”.");
        Uri source = url == null ? null : Uri.parse(url);
        if (source == null || !"https".equals(source.getScheme())) { toast(failed); return; }
        // Files of the EX AI site are handled by the phone browser, as before; its sign-in is never sent from here.
        if (host.ownSite(source)) { host.openOutside(source); return; }
        try {
            String name = URLUtil.guessFileName(url, disposition, mime);
            boolean pdf = "application/pdf".equalsIgnoreCase(mime) || name.toLowerCase(Locale.ROOT).endsWith(".pdf");
            DownloadManager.Request request = new DownloadManager.Request(source);
            if (!TextUtils.isEmpty(mime)) request.setMimeType(mime);
            String cookies = CookieManager.getInstance().getCookie(url);
            if (!TextUtils.isEmpty(cookies)) request.addRequestHeader("Cookie", cookies);
            if (!TextUtils.isEmpty(userAgent)) request.addRequestHeader("User-Agent", userAgent);
            request.setTitle(name);
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            // Older phones would need a storage permission for the shared folder, so the file goes to the app's own Download folder there.
            if (Build.VERSION.SDK_INT >= 29) request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
            else request.setDestinationInExternalFilesDir(activity, Environment.DIRECTORY_DOWNLOADS, name);
            DownloadManager service = (DownloadManager) activity.getSystemService(Context.DOWNLOAD_SERVICE);
            if (service == null) { toast(failed); return; }
            long id = service.enqueue(request);
            if (pdf) { watchDownloads(); openWhenDone.add(id); }
            toast(t("Se descarcă: ", "Скачивается: ", "Downloading: ") + name);
        } catch (Exception error) {
            toast(failed);
        }
    }

    private void watchDownloads() {
        if (downloads != null) return;
        downloads = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                if (!openWhenDone.remove(id)) return;
                try {
                    DownloadManager service = (DownloadManager) activity.getSystemService(Context.DOWNLOAD_SERVICE);
                    Uri file = service == null ? null : service.getUriForDownloadedFile(id);
                    if (file == null) return;
                    activity.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(file, "application/pdf").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                } catch (Exception error) {
                    toast(t("PDF-ul este salvat în Descărcări.", "PDF сохранён в Загрузках.", "The PDF is saved in Downloads."));
                }
            }
        };
        IntentFilter done = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) activity.registerReceiver(downloads, done, Context.RECEIVER_EXPORTED);
        else activity.registerReceiver(downloads, done);
    }

    /** The five symbols of the bar, drawn as thin lines so they stay sharp on every screen. */
    private static final class Icon extends Drawable {
        static final int CLOSE = 0, BACK = 1, FORWARD = 2, RELOAD = 3, MENU = 4;
        private final int kind;
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final float size;

        Icon(int kind, float density) {
            this.kind = kind;
            this.size = 20 * density;
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(1.9f * density);
            paint.setStrokeCap(Paint.Cap.ROUND);
            paint.setStrokeJoin(Paint.Join.ROUND);
        }

        void setColor(int color) { paint.setColor(color); invalidateSelf(); }

        @Override
        public void draw(Canvas canvas) {
            float left = getBounds().exactCenterX() - size / 2, top = getBounds().exactCenterY() - size / 2, s = size;
            if (kind == CLOSE) {
                canvas.drawLine(left + s * 0.24f, top + s * 0.24f, left + s * 0.76f, top + s * 0.76f, paint);
                canvas.drawLine(left + s * 0.76f, top + s * 0.24f, left + s * 0.24f, top + s * 0.76f, paint);
            } else if (kind == BACK || kind == FORWARD) {
                float tip = kind == BACK ? 0.36f : 0.64f, tail = kind == BACK ? 0.62f : 0.38f;
                canvas.drawLine(left + s * tail, top + s * 0.2f, left + s * tip, top + s * 0.5f, paint);
                canvas.drawLine(left + s * tip, top + s * 0.5f, left + s * tail, top + s * 0.8f, paint);
            } else if (kind == RELOAD) {
                float r = s * 0.34f, cx = left + s / 2, cy = top + s / 2;
                canvas.drawArc(new RectF(cx - r, cy - r, cx + r, cy + r), 40, 280, false, paint);
                float ex = cx + r * (float) Math.cos(Math.toRadians(-40)), ey = cy + r * (float) Math.sin(Math.toRadians(-40));
                canvas.drawLine(ex, ey, ex, ey - s * 0.2f, paint);
                canvas.drawLine(ex, ey, ex - s * 0.2f, ey, paint);
            } else {
                paint.setStyle(Paint.Style.FILL);
                for (int i = 0; i < 3; i++) canvas.drawCircle(left + s / 2, top + s * (0.2f + 0.3f * i), s * 0.065f, paint);
                paint.setStyle(Paint.Style.STROKE);
            }
        }

        @Override
        public void setAlpha(int alpha) { paint.setAlpha(alpha); }

        @Override
        public void setColorFilter(ColorFilter filter) { paint.setColorFilter(filter); }

        @Override
        public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    }
}
