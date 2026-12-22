package mu.harsh.myt.remote;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

/** The home-screen widget: a picture of the remote with a tap area over each key. */
public class RemoteWidget extends AppWidgetProvider {
    private static final String PRESS = "mu.harsh.myt.remote.PRESS";
    private static final int[] CELLS = { R.id.power, R.id.assist, R.id.red, R.id.blue, R.id.yellow, R.id.green, R.id.back,
            R.id.myt, R.id.up, R.id.left, R.id.ok, R.id.right, R.id.down, R.id.voldown, R.id.home, R.id.volup };   // Art.Key order

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) render(c, m, id, m.getAppWidgetOptions(id));
    }

    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { render(c, m, id, o); }

    private static void render(Context c, AppWidgetManager m, int id, Bundle o) {
        boolean land = c.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        float dp = c.getResources().getDisplayMetrics().density;
        float w = o.getInt(land ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        float h = o.getInt(land ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        if (w <= 0 || h <= 0) { w = 200; h = 451; }
        // Keep the remote's shape: centre it in whatever space the widget has.
        float scale = Math.min(w / Art.W, h / Art.H);
        int px = Math.round((w - Art.W * scale) / 2 * dp), py = Math.round((h - Art.H * scale) / 2 * dp);

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.setViewPadding(R.id.root, px, py, px, py);
        Bitmap art = Art.bitmap(Math.max(1, Math.min(3, scale * dp)));
        v.setImageViewBitmap(R.id.art, art);
        Art.Key[] keys = Art.Key.values();
        for (int i = 0; i < keys.length; i++) {
            Intent press = new Intent(c, RemoteWidget.class).setAction(PRESS).putExtra("key", i).addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
            v.setOnClickPendingIntent(CELLS[i], PendingIntent.getBroadcast(c, i, press,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        m.updateAppWidget(id, v);
    }

    /** A short message at the foot of the remote (0 = none). Android blocks pop-up messages from a widget's app. */
    static void note(Context c, int msg) {
        if (msg == 0 && !Box.prefs(c).getBoolean("note", false)) return;
        Box.prefs(c).edit().putBoolean("note", msg != 0).apply();
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.setViewVisibility(R.id.note, msg == 0 ? View.INVISIBLE : View.VISIBLE);
        if (msg != 0) {
            v.setTextViewText(R.id.note, c.getString(msg));
            v.setOnClickPendingIntent(R.id.note, PendingIntent.getActivity(c, 100, new Intent(c, RemoteActivity.class),
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        m.partiallyUpdateAppWidget(m.getAppWidgetIds(new ComponentName(c, RemoteWidget.class)), v);
    }

    @Override public void onReceive(Context c, Intent i) {
        if (!PRESS.equals(i.getAction())) { super.onReceive(c, i); return; }
        int n = i.getIntExtra("key", -1);
        if (n < 0 || n >= CELLS.length) return;
        PendingResult result = goAsync();              // keep the app awake until the box has the key
        boolean[] finished = { false };
        Context app = c.getApplicationContext();
        Box.get().tap(app, Art.Key.values()[n], s -> {
            int msg = s == Box.NOT_PAIRED ? R.string.w_pair : s == Box.UNREACHABLE ? R.string.w_unreachable
                    : s == Box.NO_ANSWER ? R.string.w_noanswer : 0;
            note(app, msg);
            if (!finished[0]) { finished[0] = true; result.finish(); }
        });
    }
}
