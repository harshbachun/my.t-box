package mu.harsh.myt.mockup;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;
import android.view.View;
import android.widget.FrameLayout;

import java.util.ArrayList;
import java.util.List;

/**
 * The control center: glass tiles in two columns over a blurred picture of the home screen. The picture is made
 * once, when it opens (see Dash.backdrop), so nothing is blurred while something moves.
 * Sizes are the preview's --ctl-* values and .ctl rules in style.css.
 */
final class Ctl extends FrameLayout {
    static final float W = 688, GAP = 28, TILE_H = 270, WIDE_H = 136, RADIUS = 60, TINT = .10f, DIM = .45f;
    static final int BLUR = 5;                    // box radius on the 1/8 size picture: about 44 px of CSS blur
    static final int OFF = 0, ON = 1, BLUE = 2;   // the round icon: dim, white, blue

    private static final int EDGE = 8;            // room around a tile for its focus ring
    private static float s(float v) { return v * Ui.s; }

    static final class Tile extends View {
        private static final Ui.Css NAME = new Ui.Css(Ui.medium, 30, 0, Color.WHITE), SUB = new Ui.Css(Ui.sans, 28, 0, Color.WHITE);
        final String id;
        final boolean wide;
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF r = new RectF();
        private Shader edge;
        private Drawable icon;
        private int iconId, state;
        private float level = -1;
        private String name = "", sub = "";
        private boolean on;

        Tile(Context c, String id, boolean wide) { super(c); this.id = id; this.wide = wide; }

        /** level: 0 to 1 shows a bar (wide tiles), -1 none. */
        void set(int icon, String name, String sub, int state, float level) {
            if (icon == iconId && name.equals(this.name) && sub.equals(this.sub) && state == this.state && level == this.level) return;
            if (icon != iconId) { iconId = icon; this.icon = getContext().getDrawable(icon).mutate(); }
            this.name = name; this.sub = sub; this.state = state; this.level = level;
            setContentDescription(name + ", " + sub);
            invalidate();
        }
        String sub() { return sub; }
        void focus(boolean f) { if (f != on) { on = f; invalidate(); } }

        @Override protected void onDraw(Canvas c) {
            if (icon == null) return;
            float e = s(EDGE), w = getWidth() - 2 * e, h = getHeight() - 2 * e, rad = wide ? h / 2 : s(RADIUS);
            c.translate(e, e);
            r.set(0, 0, w, h);
            p.setColor(Ui.white(on ? TINT + .14f : TINT));
            c.drawRoundRect(r, rad, rad, p);
            if (edge == null) edge = new LinearGradient(0, 0, 0, h, new int[] { Ui.white(.6f), Ui.white(.14f), Ui.white(.1f), Ui.white(.42f) },
                    new float[] { 0, .3f, .7f, 1 }, Shader.TileMode.CLAMP);
            p.setShader(edge);                                    // the lit glass edge
            Ui.border(c, r, rad, 2, Color.WHITE, p);
            p.setShader(null);
            if (on) {
                float d = s(5);
                r.set(-d, -d, w + d, h + d);
                Ui.border(c, r, rad + d, 5, Color.WHITE, p);
            }
            float d = s(88), x = s(wide ? 24 : 28), y = wide ? (h - d) / 2 : s(28);
            p.setColor(state == BLUE ? 0xFF3D8BFF : state == ON ? Color.WHITE : Ui.white(.16f));
            c.drawCircle(x + d / 2, y + d / 2, d / 2, p);
            int n = Ui.px(44), l = Math.round(x + (d - n) / 2), t = Math.round(y + (d - n) / 2);
            icon.setTint(state == ON ? 0xFF14141B : Color.WHITE);
            icon.setBounds(l, t, l + n, t + n);
            icon.draw(c);
            float left = s(wide ? 136 : 32), top = wide ? h / 2 - s(36) : h - s(28 + 72), max = w - left - s(level >= 0 ? 370 : 24);
            NAME.mid(c, NAME.fit(name, max), left, top + s(19), Color.WHITE);
            SUB.mid(c, SUB.fit(sub, max), left, top + s(38 + 17), Ui.white(.78f));
            if (level < 0) return;
            float b = s(310), bx = w - s(44) - b, by = s(61), bh = s(14);
            r.set(bx, by, bx + b, by + bh);
            p.setColor(Ui.white(.18f));
            c.drawRoundRect(r, bh / 2, bh / 2, p);
            if (level == 0) return;
            r.right = bx + Math.max(bh, b * level);
            p.setColor(state == ON ? Color.WHITE : Ui.white(.4f));
            c.drawRoundRect(r, bh / 2, bh / 2, p);
        }
    }

    /** The blurred, dimmed home screen, stretched over everything. */
    private static final class Back extends View {
        private final Paint p = new Paint(Paint.FILTER_BITMAP_FLAG);
        private final Rect all = new Rect();
        private Bitmap b;
        Back(Context c) { super(c); }
        @Override protected void onDraw(Canvas c) {
            if (b == null) return;
            all.set(0, 0, getWidth(), getHeight());
            c.drawBitmap(b, null, all, p);
        }
        @Override public boolean hasOverlappingRendering() { return false; }
    }

    final List<Tile> tiles = new ArrayList<>();
    final FrameLayout panel;
    private final Back back;
    private final List<int[]> rows = new ArrayList<>();
    private int sel, col;

    /** ids: two make a row; one starting with "=" fills a row. */
    Ctl(Context c, String... ids) {
        super(c);
        setClipChildren(false);
        back = Ui.place(this, new Back(c), 0, 0, 1920, 1080);
        float h = -GAP;
        for (int i = 0; i < ids.length; ) {
            boolean wide = ids[i].startsWith("=");
            rows.add(wide ? new int[] { i } : new int[] { i, i + 1 });
            h += (wide ? WIDE_H : TILE_H) + GAP;
            i += wide ? 1 : 2;
        }
        panel = Ui.place(this, Ui.layer(c), 1808 - W - 40, (1080 - h) / 2 - 40, W + 80, h + 80);
        float y = 40, half = (W - GAP) / 2;
        for (int[] row : rows) {
            for (int j = 0; j < row.length; j++) {
                String id = ids[row[j]];
                boolean wide = row.length == 1;
                float th = wide ? WIDE_H : TILE_H;
                tiles.add(Ui.place(panel, new Tile(c, wide ? id.substring(1) : id, wide),
                        40 + j * (half + GAP) - EDGE, y - EDGE, (wide ? W : half) + 2 * EDGE, th + 2 * EDGE));
            }
            y += (row.length == 1 ? WIDE_H : TILE_H) + GAP;
        }
    }

    void backdrop(Bitmap b) { back.b = b; back.invalidate(); }
    View back() { return back; }
    Tile tile(String id) { for (Tile t : tiles) if (t.id.equals(id)) return t; throw new IllegalArgumentException(id); }
    Tile focused() { return tiles.get(sel); }
    void first() { sel = col = 0; }

    /** Up and down keep the column, left and right stay in the row. false: nothing that way. */
    boolean move(int k) {
        int r = 0;
        while (rows.get(r)[rows.get(r).length - 1] < sel) r++;
        int[] row = rows.get(r);
        if (k == Dash.LEFT || k == Dash.RIGHT) {
            int i = sel - row[0] + (k == Dash.LEFT ? -1 : 1);
            if (i < 0 || i >= row.length) return false;
            col = i;
            sel = row[i];
            return true;
        }
        r += k == Dash.UP ? -1 : 1;
        if (r < 0 || r >= rows.size()) return false;
        row = rows.get(r);
        sel = row[Math.min(col, row.length - 1)];
        return true;
    }
}
