package io.github.why5xd.lifestyle;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.view.View;
import android.view.Window;
import android.view.WindowInsetsController;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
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
 * The page may also use the camera (barcode scanner); Android asks the user once.
 * Widget buttons open this activity with an "action" (e.g. add-food) that is passed on to the page.
 */
public class MainActivity extends Activity {
    static final String BASE = "https://why5xd.github.io/UltimateApp/";
    private static final int PICK_FILE = 41;
    private static final int ASK_CAMERA = 42;
    private PermissionRequest cameraRequest; // the page's camera request, waiting for the user's answer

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
            public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                // Android stopped the page in the background to free memory: start the screen again instead of crashing
                recreate();
                return true;
            }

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

            @Override
            public void onPermissionRequest(final PermissionRequest req) {
                runOnUiThread(new Runnable() { @Override public void run() { handleCamera(req); } });
            }
        });
        // Links to files (e.g. a new version of this app) open in the phone's browser, which can download them.
        web.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String ua, String disposition, String mime, long length) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) { }
            }
        });

        if (saved != null) web.restoreState(saved);
        else web.loadUrl(BASE + actionHash(getIntent()));
    }

    /** Only our own page may use the camera, and only for video (the barcode scanner). */
    private void handleCamera(PermissionRequest req) {
        Uri origin = req.getOrigin();
        boolean ours = origin != null && "why5xd.github.io".equals(origin.getHost());
        boolean video = false;
        for (String r : req.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) video = true;
        if (!ours || !video) { req.deny(); return; }
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            req.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
        } else {
            if (cameraRequest != null) cameraRequest.deny();
            cameraRequest = req;
            requestPermissions(new String[] { Manifest.permission.CAMERA }, ASK_CAMERA);
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code != ASK_CAMERA || cameraRequest == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) cameraRequest.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
        else cameraRequest.deny();
        cameraRequest = null;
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
        public int version() { return 9; } // keep in sync with NATIVE_LATEST in js/native.js (and versionCode)

        /** Taps made on the water & supplements widget since the app last asked ({date:{id:change}}); clears them. */
        @JavascriptInterface
        public String takeHabitTaps() { return Widgets.takeTaps(MainActivity.this); }

        /** Taps made on the widget that the app has not saved yet ({date:{id:change}}); does not clear them. */
        @JavascriptInterface
        public String peekHabitTaps() { return Widgets.peekTaps(MainActivity.this); }

        /** The app has saved this change from the widget. */
        @JavascriptInterface
        public void ackHabitTaps(String date, String id, int change) { Widgets.ackTap(MainActivity.this, date, id, change); }

        @JavascriptInterface
        public void updateWidgets(String json) {
            Widgets.save(MainActivity.this, json);
            Widgets.updateAll(MainActivity.this);
        }

        @JavascriptInterface
        public void setBars(final boolean dark, final String hex) {
            runOnUiThread(new Runnable() { @Override public void run() { applyBars(dark, hex); } });
        }

        // Automatic weekly backup (app 1.6, page 0.15.0): Downloads/LifeStyle/LifeStyle-auto-YYYY-MM-DD.json, same day =
        // overwritten, only the newest KEEP files are kept (older automatic ones made by this app are deleted).
        // Returns where it was saved, or "" on failure. Runs on the WebView's background thread (file work is fine here).
        @JavascriptInterface
        public String saveAutoBackup(String date, String text) {
            final int KEEP = 4;
            try {
                if (date == null || !date.matches("\\d{4}-\\d{2}-\\d{2}")) return "";
                String name = "LifeStyle-auto-" + date + ".json";
                byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
                if (Build.VERSION.SDK_INT >= 29) {
                    String rel = Environment.DIRECTORY_DOWNLOADS + "/LifeStyle/";
                    Uri base = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                    android.content.ContentResolver cr = getContentResolver();
                    String[] cols = new String[] { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME };
                    String sel = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + " LIKE ?";
                    // today's file already there: overwrite it
                    Uri uri = null;
                    android.database.Cursor c = cr.query(base, cols, sel, new String[] { rel, name }, null);
                    if (c != null) { try { if (c.moveToFirst()) uri = android.content.ContentUris.withAppendedId(base, c.getLong(0)); } finally { c.close(); } }
                    if (uri == null) {
                        ContentValues v = new ContentValues();
                        v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                        v.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                        v.put(MediaStore.MediaColumns.RELATIVE_PATH, rel);
                        uri = cr.insert(base, v);
                    }
                    if (uri == null) return "";
                    OutputStream os = cr.openOutputStream(uri, "wt");
                    try { os.write(bytes); } finally { os.close(); }
                    // keep the newest KEEP automatic backups (names sort by date)
                    c = cr.query(base, cols, sel, new String[] { rel, "LifeStyle-auto-%" }, MediaStore.MediaColumns.DISPLAY_NAME + " DESC");
                    if (c != null) {
                        try { int i = 0; while (c.moveToNext()) { if (i++ >= KEEP) cr.delete(android.content.ContentUris.withAppendedId(base, c.getLong(0)), null, null); } }
                        finally { c.close(); }
                    }
                    return "Downloads/LifeStyle/" + name;
                } else {
                    File dir = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "LifeStyle");
                    if (!dir.exists() && !dir.mkdirs()) return "";
                    File f = new File(dir, name);
                    FileOutputStream os = new FileOutputStream(f);
                    try { os.write(bytes); } finally { os.close(); }
                    File[] all = dir.listFiles();
                    if (all != null) {
                        java.util.List<String> names = new java.util.ArrayList<String>();
                        for (File x : all) if (x.getName().startsWith("LifeStyle-auto-")) names.add(x.getName());
                        java.util.Collections.sort(names, java.util.Collections.reverseOrder());
                        for (int i = KEEP; i < names.size(); i++) new File(dir, names.get(i)).delete();
                    }
                    return f.getAbsolutePath();
                }
            } catch (Exception e) {
                return "";
            }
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
