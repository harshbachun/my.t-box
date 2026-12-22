package mu.harsh.myt.mockup;

import android.content.Context;
import android.content.res.AssetManager;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.text.TextPaint;
import android.text.TextUtils;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.Interpolator;
import android.view.animation.PathInterpolator;
import android.widget.FrameLayout;

/**
 * Shared drawing helpers. Every size in the app is a design unit: the browser preview's 1920 x 1080 canvas
 * (Projects/mockup/style.css), turned into screen pixels here.
 */
final class Ui {
    private Ui() { }

    /** Screen pixels per design unit (1 on the box). */
    static float s = 1f;
    static Typeface sans, medium, bold, outfit, clock, mono;

    // The preview's CSS timing curves.
    static final Interpolator EASE_OUT = new PathInterpolator(0f, 0f, .58f, 1f);
    static final Interpolator EASE = new PathInterpolator(.25f, .1f, .25f, 1f);
    static final Interpolator SLIDE = new PathInterpolator(.2f, .8f, .2f, 1f);
    static final Interpolator DOCK = new PathInterpolator(.3f, .7f, .2f, 1f);
    static final Interpolator SPRING = new PathInterpolator(.3f, 1.45f, .55f, 1f);   // overshoots a little

    static void init(Context c, int widthPx) {
        s = widthPx / 1920f;
        AssetManager am = c.getAssets();
        sans = Typeface.create("sans-serif", Typeface.NORMAL);
        medium = Typeface.create("sans-serif-medium", Typeface.NORMAL);
        bold = Typeface.create("sans-serif", Typeface.BOLD);
        outfit = font(am, "fonts/Outfit-wght.ttf", 400, sans);
        clock = font(am, "fonts/Outfit-wght.ttf", 500, sans);
        mono = font(am, "fonts/JetBrainsMono-wght.ttf", 400, Typeface.MONOSPACE);
    }

    private static Typeface font(AssetManager am, String file, int weight, Typeface fallback) {
        try {
            Typeface t = new Typeface.Builder(am, file).setFontVariationSettings("'wght' " + weight).build();
            return t == null ? fallback : t;
        } catch (RuntimeException e) { return fallback; }
    }

    static int px(float v) { return Math.round(v * s); }

    static int white(float alpha) { return (Math.round(alpha * 255) << 24) | 0xFFFFFF; }
    static int black(float alpha) { return Math.round(alpha * 255) << 24; }

    /** Adds a child at a fixed place and size, in design units. */
    static <V extends View> V place(ViewGroup parent, V v, float x, float y, float w, float h) {
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(px(w), px(h));
        lp.leftMargin = px(x);
        lp.topMargin = px(y);
        parent.addView(v, lp);
        return v;
    }

    /** Moves or resizes a child added with place(); lays out again only if something changed. */
    static void replace(View v, float x, float y, float w, float h) {
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) v.getLayoutParams();
        int l = px(x), t = px(y), pw = px(w), ph = px(h);
        if (lp.leftMargin == l && lp.topMargin == t && lp.width == pw && lp.height == ph) return;
        lp.leftMargin = l; lp.topMargin = t; lp.width = pw; lp.height = ph;
        v.setLayoutParams(lp);
    }

    /** A full-size layer whose children may draw outside their own bounds (lifted cards, rings). */
    static FrameLayout layer(Context c) {
        FrameLayout f = new FrameLayout(c);
        f.setClipChildren(false);
        f.setClipToPadding(false);
        return f;
    }

    /** A window onto something longer: nothing shows outside w x h. */
    static <V extends View> V window(V v, float w, float h) { v.setClipBounds(new Rect(0, 0, px(w), px(h))); return v; }

    /** CSS-style border: drawn inside the box. */
    static void border(Canvas c, RectF r, float radius, float width, int color, Paint p) {
        float w = width * s, i = w / 2;
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(w);
        p.setColor(color);
        float rad = Math.max(0, radius - i);
        c.drawRoundRect(r.left + i, r.top + i, r.right - i, r.bottom - i, rad, rad, p);
        p.setStyle(Paint.Style.FILL);
    }

    /** One text style, measured and placed the way the browser does (line box from the font's own metrics). */
    static final class Css {
        final TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
        final float ascent, line;                 // pixels
        private final float track;                // letter spacing, pixels

        Css(Typeface face, float size, float trackEm, int color) {
            p.setTypeface(face);
            p.setTextSize(size * s);
            p.setColor(color);
            Paint.FontMetrics m = p.getFontMetrics();
            ascent = Math.round(-m.ascent / s) * s;
            line = ascent + Math.round(m.descent / s) * s;
            track = trackEm * size * s;
        }

        Css shadow(float dy, float cssBlur, int color) {
            // CSS blur = 2 sigma; Android sigma = .57735 r + .5
            float r = Math.max(.1f, (cssBlur * s / 2 - .5f) / .57735f);
            p.setShadowLayer(r, 0, dy * s, color);
            return this;
        }

        float width(String t) { return p.measureText(t) + t.length() * track; }

        String fit(String t, float max) {
            return width(t) <= max ? t : TextUtils.ellipsize(t, p, max, TextUtils.TruncateAt.END).toString();
        }

        void draw(Canvas c, String t, float x, float top) {
            if (track == 0) { c.drawText(t, x, top + ascent, p); return; }
            // Letter by letter: Android versions disagree on where Paint's own letter spacing goes.
            float[] w = new float[t.length()];
            p.getTextWidths(t, w);
            for (int i = 0; i < w.length; x += w[i++] + track) c.drawText(t, i, i + 1, x, top + ascent, p);
        }
        void draw(Canvas c, String t, float x, float top, int color) { p.setColor(color); draw(c, t, x, top); }
        /** Vertically centred on cy. */
        void mid(Canvas c, String t, float x, float cy, int color) { draw(c, t, x, cy - line / 2, color); }
    }

    /** A single line of text: left-aligned, or centred in its width. */
    static final class Label extends View {
        private final Css css;
        private final boolean centred;
        private int color;
        private String text = "";
        Label(Context c, Css css, boolean centred) {
            super(c);
            this.css = css; this.centred = centred; color = css.p.getColor();
        }
        Label text(String t) {
            if (!t.equals(text)) { text = t; invalidate(); }
            return this;
        }
        String text() { return text; }
        void color(int c) { if (c != color) { color = c; invalidate(); } }
        @Override protected void onDraw(Canvas c) {
            String t = css.fit(text, getWidth());
            css.draw(c, t, centred ? (getWidth() - css.width(t)) / 2 : 0, 0, color);
        }
        @Override public boolean hasOverlappingRendering() { return false; }
    }

    /** The small "more below" arrow: a square's right and bottom edges, turned 45 degrees. */
    static void chevron(Canvas c, float cx, float cy, float size, int color, Paint p) {
        float h = size * s / 2, w = 3 * s;
        c.save();
        c.rotate(45, cx, cy);
        p.setColor(color);
        c.drawRect(cx + h - w, cy - h, cx + h, cy + h, p);
        c.drawRect(cx - h, cy + h - w, cx + h - w, cy + h, p);
        c.restore();
    }
}
