package mu.harsh.myt.mockup;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Point;
import android.graphics.drawable.BitmapDrawable;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewTreeObserver;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONTokener;

import java.io.File;
import java.io.FileDescriptor;
import java.io.PrintWriter;

/**
 * my.t Dashboard 3: a native Android TV dashboard. This class is the shell around Dash: keys, the Home rules,
 * opening apps, and the rescue that opens Google TV if the dashboard can't.
 *
 * Home: the HOME entry is the separate alias .HomeEntry, shipped switched off. Only it carries the HOME category, and
 * its name must never change: "Always" for Home is remembered by package and name. Google TV stays installed.
 * Keys: only the arrows, OK and Back are used. Home, my.t, volume and the rest go to the system.
 */
public class MainActivity extends Activity {
    private static final String TAG = "MytDash";
    private static final ComponentName HOME_ENTRY = new ComponentName("mu.harsh.myt.mockup", "mu.harsh.myt.mockup.HomeEntry");
    private static final ComponentName GOOGLE_TV =
            new ComponentName("com.google.android.tvlauncher", "com.google.android.tvlauncher.MainActivity");
    private static final long WATCHDOG_MS = 8000, IMPORT_MS = 5000;

    private Dash dash;
    private Prefs prefs;
    private Sounds sounds;
    private volatile boolean ready, inFront = true;
    private boolean goHome;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (isHomeLaunch()) watchdog();
        try {
            fullScreen();
            Point p = new Point();
            getWindowManager().getDefaultDisplay().getRealSize(p);
            Ui.init(this, Math.min(p.x, p.y * 1920 / 1080));
            prefs = new Prefs(this);
            sounds = new Sounds(this);
            dash = new Dash(this, prefs, new Apps(this), sounds);
            setContentView(dash);
            dash.getViewTreeObserver().addOnPreDrawListener(new ViewTreeObserver.OnPreDrawListener() {
                @Override public boolean onPreDraw() {                 // the first picture is on its way: all is well
                    dash.getViewTreeObserver().removeOnPreDrawListener(this);
                    ready = true;
                    return true;
                }
            });
            oldSettings();
        } catch (RuntimeException | LinkageError | OutOfMemoryError e) {
            Log.e(TAG, "could not start", e);
            if (!isHomeLaunch()) throw e;
            rescue("could not start");
            finish();
        }
    }

    private void fullScreen() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    /** The wallpaper is the window's background: one opaque picture under everything. */
    void wallpaper(Bitmap b) {
        if (b == null) return;
        BitmapDrawable d = new BitmapDrawable(getResources(), b);
        d.setGravity(Gravity.FILL);
        getWindow().setBackgroundDrawable(d);
    }

    // ---- keys and lifecycle ----------------------------------------------------------------------------

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int k = Dash.key(e.getKeyCode());
        if (k == 0 || dash == null) return super.dispatchKeyEvent(e);
        if (dash.getVisibility() == View.VISIBLE && e.getAction() != KeyEvent.ACTION_MULTIPLE)
            dash.onKey(k, e.getAction() == KeyEvent.ACTION_DOWN, e.getRepeatCount());
        return true;
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        goHome = i != null && i.hasCategory(Intent.CATEGORY_HOME);      // Home pressed: done in onResume, once in front
    }

    @Override
    protected void onResume() {
        super.onResume();
        inFront = true;
        if (dash == null) return;
        dash.resume();
        if (goHome) dash.home();
        goHome = false;
    }

    @Override
    protected void onPause() {
        inFront = false;
        if (dash != null) dash.pause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (dash != null) dash.close();
        if (sounds != null) sounds.release();
        super.onDestroy();
    }

    @Override
    public void dump(String prefix, FileDescriptor fd, PrintWriter w, String[] args) {
        w.println(dash == null ? "MYT not started" : dash.state());
        super.dump(prefix, fd, w, args);
    }

    /** Opens another app or a settings screen; false if it isn't there. */
    boolean open(Intent i) {
        if (i == null) return false;
        try {
            startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return true;
        } catch (android.content.ActivityNotFoundException | SecurityException e) { return false; }
    }

    // ---- Home --------------------------------------------------------------------------------------------------

    /** Opened by the Home button, not from the apps row. */
    boolean isHomeLaunch() {
        Intent i = getIntent();
        return i != null && i.hasCategory(Intent.CATEGORY_HOME);
    }

    boolean homeEntryEnabled() {
        return getPackageManager().getComponentEnabledSetting(HOME_ENTRY) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
    }

    /** Switches only this app's own Home entry. Off also forgets "Always", so Google TV is Home again. */
    boolean setHomeEntryEnabled(boolean on) {
        PackageManager pm = getPackageManager();
        pm.setComponentEnabledSetting(HOME_ENTRY, on ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                : PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
        if (!on) pm.clearPackagePreferredActivities(getPackageName());
        return homeEntryEnabled();
    }

    // ---- rescue: as Home, never leave a dead screen ----------------------------------------------------------------
    // (A crash needs nothing here: Android then forgets "Always" for this app and asks which Home to use.)

    private void rescue(String why) {
        Log.w(TAG, "opening Google TV: " + why);
        try {
            startActivity(new Intent(Intent.ACTION_MAIN).setComponent(GOOGLE_TV).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (RuntimeException e) { Log.e(TAG, "Google TV isn't available", e); }
    }

    /** Runs beside the main thread, so it still works if that one is stuck. */
    private void watchdog() {
        Thread t = new Thread(() -> {
            SystemClock.sleep(WATCHDOG_MS);
            if (!ready && inFront) rescue("nothing on screen after " + WATCHDOG_MS / 1000 + " s");
        }, "home-watchdog");
        t.setDaemon(true);
        t.start();
    }

    // ---- once, after updating from 2.x: take over its settings -----------------------------------------------------------

    private WebView old;
    private boolean oldDone;

    /** 2.x kept its settings inside its web page. Read them once through an off-screen page; after that the app has no web part. */
    private void oldSettings() {
        if (!prefs.needsImport()) return;
        if (!new File(getDataDir(), "app_webview").isDirectory()) { prefs.skipImport(); return; }
        prefs.importStarted();
        dash.setVisibility(View.INVISIBLE);
        dash.postDelayed(() -> oldSettingsDone(null), IMPORT_MS);
        try {
            old = new WebView(this);
            old.getSettings().setJavaScriptEnabled(true);
            old.getSettings().setDomStorageEnabled(true);
            old.getSettings().setBlockNetworkLoads(true);
            old.setWebViewClient(new WebViewClient() {
                @Override public void onPageFinished(WebView v, String url) {
                    v.evaluateJavascript("JSON.stringify(localStorage)", MainActivity.this::oldSettingsDone);
                }
                @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { oldSettingsDone(null); return true; }
            });
            old.loadUrl("file:///android_asset/import.html");
        } catch (RuntimeException e) { oldSettingsDone(null); }
    }

    private void oldSettingsDone(String json) {
        if (oldDone) return;
        oldDone = true;
        try {
            Object store = json == null ? null : new JSONTokener(json).nextValue();
            if (store instanceof String) { prefs.importWeb((String) store); dash.start(); Log.i(TAG, "settings carried over from 2.x"); }
        } catch (org.json.JSONException | RuntimeException e) { Log.w(TAG, "old settings not readable", e); }
        dash.setVisibility(View.VISIBLE);
        WebView w = old;
        old = null;
        if (w != null) dash.post(w::destroy);
    }
}
