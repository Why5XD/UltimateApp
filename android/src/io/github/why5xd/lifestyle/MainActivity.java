package io.github.why5xd.lifestyle;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.view.View;
import android.view.Window;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * The LifeStyle Android app: a full-screen WebView showing the LifeStyle web app (so screen updates arrive
 * automatically from the website), plus a small bridge ("LifeStyleNative") the page uses to:
 * - send its numbers to the home-screen widgets,
 * - colour the phone's status bar and bottom button bar to match light/dark,
 * - save backup files to Downloads.
 * Widget buttons open this activity with an "action" (e.g. add-food) that is passed on to the page.
 */
public class MainActivity extends Activity {
    static final String BASE = "https://why5xd.github.io/UltimateApp/";
    private static final int PICK_FILE = 41;

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private boolean pageReady = false;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.page_bg));
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        if (Build.VERSION.SDK_INT >= 33) s.setAlgorithmicDarkeningAllowed(false); // the page has its own dark mode

        web.addJavascriptInterface(new Bridge(), "LifeStyleNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if ("why5xd.github.io".equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/UltimateApp")) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true; // other websites open in the browser
            }

            @Override
            public void onPageFinished(WebView view, String url) { pageReady = true; }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) {
                    view.loadDataWithBaseURL(null,
                        "<html><body style='font-family:sans-serif;padding:32px;background:#f2f3f7;color:#16181d'>" +
                        "<h2>LifeStyle needs the internet once</h2><p>Connect to Wi-Fi or mobile data and open the app again. " +
                        "After the first start it works offline.</p></body></html>", "text/html", "utf-8", null);
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                try {
                    startActivityForResult(params.createIntent(), PICK_FILE);
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });

        if (saved != null) web.restoreState(saved);
        else web.loadUrl(BASE + actionHash(getIntent()));
    }

    private static String actionHash(Intent i) {
        String a = i == null ? null : i.getStringExtra("action");
        return a == null ? "" : "#action=" + a;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String a = intent.getStringExtra("action");
        if (a == null) return;
        if (pageReady) web.evaluateJavascript("window.lifestyleAction && window.lifestyleAction(" + jsString(a) + ")", null);
        else web.loadUrl(BASE + "#action=" + a);
    }

    private static String jsString(String s) { return "'" + s.replaceAll("[^a-z0-9-]", "") + "'"; }

    @Override
    protected void onActivityResult(int req, int result, Intent data) {
        super.onActivityResult(req, result, data);
        if (req == PICK_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCallback = null;
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        // The page keeps a history entry while a sheet is open, so "back" closes sheets first.
        if (web.canGoBack()) web.goBack();
        else moveTaskToBack(true);
    }

    @Override
    protected void onPause() {
        super.onPause();
        Widgets.updateAll(this); // keep widgets fresh when leaving the app
    }

    /** Methods the web page can call as window.LifeStyleNative.xxx(...). They run on a background thread. */
    class Bridge {
        @JavascriptInterface
        public int version() { return 1; }

        @JavascriptInterface
        public void updateWidgets(String json) {
            Widgets.save(MainActivity.this, json);
            Widgets.updateAll(MainActivity.this);
        }

        @JavascriptInterface
        public void setBars(final boolean dark, final String hex) {
            runOnUiThread(new Runnable() { @Override public void run() { applyBars(dark, hex); } });
        }

        @JavascriptInterface
        public String saveFile(String name, String text) {
            try {
                String safe = name.replaceAll("[^A-Za-z0-9._-]", "_");
                byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, safe);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (uri == null) return "";
                    OutputStream os = getContentResolver().openOutputStream(uri);
                    try { os.write(bytes); } finally { os.close(); }
                    return "Downloads/" + safe;
                } else {
                    File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    File f = new File(dir, safe);
                    FileOutputStream os = new FileOutputStream(f);
                    try { os.write(bytes); } finally { os.close(); }
                    return f.getAbsolutePath();
                }
            } catch (Exception e) {
                runOnUiThread(new Runnable() { @Override public void run() { Toast.makeText(MainActivity.this, "Could not save the file", Toast.LENGTH_LONG).show(); } });
                return "";
            }
        }
    }

    @SuppressWarnings("deprecation")
    private void applyBars(boolean dark, String hex) {
        int c;
        try { c = Color.parseColor(hex); } catch (Exception e) { c = getColor(R.color.page_bg); }
        Window w = getWindow();
        w.setStatusBarColor(c);
        w.setNavigationBarColor(c);
        web.setBackgroundColor(c);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController ic = w.getInsetsController();
            if (ic != null) {
                int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                ic.setSystemBarsAppearance(dark ? 0 : light, light);
            }
        } else {
            View d = w.getDecorView();
            int f = d.getSystemUiVisibility();
            int light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            d.setSystemUiVisibility(dark ? (f & ~light) : (f | light));
        }
    }
}
