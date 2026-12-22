package mu.harsh.myt.remote;

import android.app.Activity;
import android.app.AlertDialog;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.graphics.Canvas;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The full-screen remote. Opening it also pairs the phone with the box (the TV asks once). */
public class RemoteActivity extends Activity implements Box.Listener {
    private TextView status;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setBackgroundColor(0xff121214);
        root.setFitsSystemWindows(true);
        int d = Math.round(getResources().getDisplayMetrics().density);

        status = new TextView(this);
        status.setTextColor(0xffececf0);
        status.setTextSize(16);
        status.setGravity(Gravity.CENTER);
        status.setPadding(20 * d, 16 * d, 20 * d, 8 * d);
        status.setLines(3);                            // fixed height, so the remote never moves under a finger
        status.setOnClickListener(v -> Box.get().connect(this, true));       // tap to try again
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        root.addView(status, new LinearLayout.LayoutParams(-1, -2));

        root.addView(new RemoteView(this), new LinearLayout.LayoutParams(-1, 0, 1));

        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER);
        bar.setPadding(12 * d, 8 * d, 12 * d, 12 * d);
        bar.addView(button(R.string.address, this::editAddress));
        AppWidgetManager m = getSystemService(AppWidgetManager.class);
        if (m != null && m.isRequestPinAppWidgetSupported())
            bar.addView(button(R.string.add_widget, () -> m.requestPinAppWidget(new ComponentName(this, RemoteWidget.class), null, null)));
        root.addView(bar);
        setContentView(root);
    }

    private Button button(int text, Runnable r) {
        Button b = new Button(this, null, android.R.attr.borderlessButtonStyle);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextColor(0xffc8c8d0);
        b.setOnClickListener(v -> r.run());
        return b;
    }

    @Override protected void onStart() { super.onStart(); Box.get().listen(this); Box.get().connect(this, true); }
    @Override protected void onStop() { Box.get().listen(null); super.onStop(); }

    @Override public void onBox(int s) {
        if (s == Box.READY) RemoteWidget.note(this, 0);
        int text = s == Box.READY ? R.string.s_ready : s == Box.APPROVE ? R.string.s_approve : s == Box.UNREACHABLE ? R.string.s_unreachable
                : s == Box.NOT_PAIRED ? R.string.s_notpaired : s == Box.NO_ANSWER ? R.string.s_noanswer : R.string.s_connecting;
        runOnUiThread(() -> status.setText(getString(text, Box.host(this))));
    }

    private void editAddress() {
        EditText e = new EditText(this);
        e.setSingleLine();
        e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        e.setText(Box.host(this));
        e.setSelection(e.length());
        int pad = Math.round(20 * getResources().getDisplayMetrics().density);
        FrameLayout box = new FrameLayout(this);
        box.setPadding(pad, 0, pad, 0);
        box.addView(e);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle(R.string.address).setMessage(R.string.address_help).setView(box)
                .setPositiveButton(android.R.string.ok, (x, y) -> {
                    String h = e.getText().toString().trim();
                    if (!h.matches("[A-Za-z0-9.-]+(:\\d{1,5})?")) h = Box.DEFAULT_HOST;
                    Box.prefs(this).edit().putString("host", h).apply();
                    Box.get().disconnect();
                    Box.get().connect(this, true);
                })
                .setNegativeButton(android.R.string.cancel, null).create();
        dialog.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE);
        dialog.show();
        e.requestFocus();
    }

    /** The drawn remote. A key goes down when touched and up when let go, like a real one. */
    private static final class RemoteView extends View {
        private Art.Key down;
        private float scale = 1, ox, oy;
        RemoteView(Context c) { super(c); setContentDescription(c.getString(R.string.app_name)); setHapticFeedbackEnabled(true); }

        @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
            scale = Math.min(w / (Art.W + 24), h / (Art.H + 8));
            ox = (w - Art.W * scale) / 2;
            oy = (h - Art.H * scale) / 2;
        }

        @Override protected void onDraw(Canvas c) {
            c.translate(ox, oy);
            c.scale(scale, scale);
            Art.draw(c, down);
        }

        private void letGo() {
            if (down == null) return;
            Box.get().release();
            down = null;
            invalidate();
        }

        @Override public void onWindowFocusChanged(boolean has) { super.onWindowFocusChanged(has); if (!has) letGo(); }

        @Override public boolean onTouchEvent(MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    down = Art.at((e.getX() - ox) / scale, (e.getY() - oy) / scale);
                    if (down == null) return false;
                    performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                    Box.get().hold(getContext(), down);
                    invalidate();
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    letGo();
                    return true;
            }
            return true;
        }
    }
}
