package mu.harsh.myt.mockup;

import android.text.StaticLayout;
import android.text.TextPaint;
import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;
import android.view.View;
import android.widget.FrameLayout;

import java.util.ArrayList;
import java.util.List;

/** The dashboard's building blocks. Sizes and colours are the ones in the preview's style.css. */
final class Views {
    private Views() { }

    static final int PLATE = 0x8C0E0E14;          // rgba(14,14,20,.55), the plain dark glass
    static final int SOLID = 0xFF14141B;          // menu and messages: they sit on top of cards and text
    static final int RED = 0xFFB0101A;

    private static float s(float v) { return v * Ui.s; }

    /** Anything drawn on a dark plate: plain, or frosted. */
    abstract static class Plate extends View {
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        final RectF r = new RectF();
        private float scrolled;
        Plate(Context c) { super(c); }
        void scrolled(float px) { if (px != scrolled) { scrolled = px; if (Wall.frosted()) invalidate(); } }

        void plate(Canvas c, float radius, int plain) {
            if (Wall.frosted()) {
                c.drawRoundRect(r, radius, radius, Wall.frost(this, scrolled));
                p.setColor(plain == SOLID ? 0x8C14141B : Ui.white(.08f));   // on top of cards: darker, so text stays clear
            } else p.setColor(plain);
            c.drawRoundRect(r, radius, radius, p);
        }
        void fill(Canvas c, float radius, int color) { p.setColor(color); c.drawRoundRect(r, radius, radius, p); }
    }

    // ---- main screen ---------------------------------------------------------------------------------

    /** Greeting, clock, date and the optional stats line. */
    static final class Head extends View {
        private final Ui.Css hello = new Ui.Css(Ui.outfit, 28, .25f, Ui.white(.9f)), big = new Ui.Css(Ui.clock, 92, 0, Color.WHITE),
                ap = new Ui.Css(Ui.outfit, 30, 0, Color.WHITE), day = new Ui.Css(Ui.outfit, 28, .15f, Color.WHITE),
                stat = new Ui.Css(Ui.outfit, 28, .06f, Ui.white(.9f));
        private final Paint p = new Paint();
        private String greeting = "", clock = "", ampm = "", date = "";
        private Drawable[] icons = { };
        private String[] stats = { };

        Head(Context c) { super(c); }

        void time(String greeting, String clock, String ampm, String date) {
            if (greeting.equals(this.greeting) && clock.equals(this.clock) && ampm.equals(this.ampm) && date.equals(this.date)) return;
            this.greeting = greeting; this.clock = clock; this.ampm = ampm; this.date = date;
            invalidate();
        }
        void stats(Drawable[] icons, String[] stats) {
            if (java.util.Arrays.equals(stats, this.stats)) return;
            this.icons = icons; this.stats = stats;
            invalidate();
        }

        @Override protected void onDraw(Canvas c) {
            hello.draw(c, greeting, 0, 0);
            float y = hello.line + s(10), mid = y + s(46);       // the clock line is 92 high, its parts centred in it
            big.draw(c, clock, 0, mid - big.line / 2);
            float x = big.width(clock) + s(12);
            if (!ampm.isEmpty()) { ap.draw(c, ampm, x, mid + s(10) - ap.line / 2); x += ap.width(ampm); }
            x += s(28);
            p.setColor(Ui.white(.4f));
            c.drawRect(Math.round(x), mid - s(18), Math.round(x) + s(2), mid + s(34), p);
            day.draw(c, date, x + s(30), mid + s(8) - day.line / 2);
            y += s(92 + 16);
            x = 0;
            for (int i = 0; i < stats.length; i++) {
                int l = Math.round(x), t = Math.round(y + stat.line / 2 - s(16)), n = Ui.px(32);
                icons[i].setBounds(l, t, l + n, t + n);
                icons[i].draw(c);
                stat.draw(c, stats[i], x + s(40), y);
                x += s(40 + 30) + stat.width(stats[i]);
            }
        }
    }

    /** A round button: network, Settings, and Continue with its app. */
    static final class Pill extends Plate {
        private final Ui.Css css;
        private Drawable lead;                            // a picture before the text: the network
        private int leadId;
        private String text, name = "";
        private Bitmap art;
        private Drawable icon;                            // a round button with only a picture
        boolean on;

        Pill(Context c, String text, float size) {
            super(c);
            this.text = text;
            css = new Ui.Css(Ui.sans, size, 0, Color.WHITE);
        }
        boolean text(String t) { if (t.equals(text)) return false; text = t; invalidate(); return true; }
        void app(Bitmap art, String name) { this.art = art; this.name = css.fit(name, s(520)); invalidate(); }

        void lead(int res) { if (res != leadId) { leadId = res; lead = getContext().getDrawable(res).mutate(); invalidate(); } }
        Pill icon(int res) { icon = getContext().getDrawable(res).mutate(); return this; }

        /** Width it wants, in design units. */
        float wide() {
            if (icon != null) return high();
            float w = css.width(text) / Ui.s;
            if (art != null) return 2 + 24 + 101 + 22 + w + 22 + css.width(name) / Ui.s + 40 + 2;
            return (lead != null ? 46 : 0) + w + 76;
        }
        float high() { return art != null ? 101 : css.line / Ui.s + 32; }

        void focus(boolean f) { if (on != f) { on = f; invalidate(); } }

        @Override protected void onDraw(Canvas c) {
            r.set(0, 0, getWidth(), getHeight());
            float rad = Math.min(s(art != null ? 999 : 40), r.height() / 2), cy = r.height() / 2;
            if (on) fill(c, rad, Color.WHITE);
            else { plate(c, rad, PLATE); Ui.border(c, r, rad, 2, Ui.white(.4f), p); }
            int ink = on ? Color.BLACK : Color.WHITE;
            if (icon != null) {
                int n = Ui.px(38), l = Math.round((r.width() - n) / 2), t = Math.round((r.height() - n) / 2);
                icon.setTint(ink);
                icon.setBounds(l, t, l + n, t + n);
                icon.draw(c);
                return;
            }
            if (art != null) {
                float x = s(26);
                r.set(x - 1, cy - s(28.5f) - 1, x + s(100.8f) + 1, cy + s(28.5f) + 1);
                p.setColor(Color.WHITE);
                p.setFilterBitmap(true);
                c.drawBitmap(art, null, r, p);
                x += s(101 + 22);
                css.mid(c, text, x, cy, ink);
                css.mid(c, name, x + css.width(text) + s(22), cy, ink & 0xA6FFFFFF);
                return;
            }
            float x = s(38);
            if (lead != null) {
                int n = Ui.px(36), l = Math.round(x), t = Math.round(cy - n / 2f);
                lead.setTint(ink);
                lead.setBounds(l, t, l + n, t + n);
                lead.draw(c);
                x += s(46);
            }
            css.mid(c, text, x, cy, ink);
        }
    }

    /** The dark tray behind the main row. */
    static final class Tray extends Plate {
        Tray(Context c) { super(c); }
        @Override protected void onDraw(Canvas c) {
            r.set(0, 0, getWidth(), getHeight());
            plate(c, s(48), PLATE);
            Ui.border(c, r, s(48), 2, Ui.white(.2f), p);
        }
    }

    /** One app picture: a ready-made bitmap, so moving and scaling it is as cheap as it gets. */
    static final class Card extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        private final RectF r = new RectF();
        private Bitmap art;
        private float zoom = 1, faded = 1;
        private boolean ring;
        float ringWidth = 6;

        Card(Context c) { super(c); }
        void art(Bitmap b, float zoom) { if (b != art) { art = b; this.zoom = zoom; invalidate(); } }
        void faded(float a) { if (a != faded) { faded = a; invalidate(); } }
        void ring(boolean on) { if (on != ring) { ring = on; invalidate(); } }

        @Override protected void onDraw(Canvas c) {
            if (art == null) return;
            float w = getWidth(), h = getHeight(), mx = w / (art.getWidth() - 2), my = h / (art.getHeight() - 2);
            r.set(-mx, -my, w + mx, h + my);
            p.setAlpha(Math.round(faded * 255));
            c.drawBitmap(art, null, r, p);
            if (!ring) return;
            float d = s(ringWidth);
            r.set(-d, -d, w + d, h + d);
            Ui.border(c, r, s(Art.RADIUS * zoom) + d, ringWidth, Color.WHITE, p);
        }
        @Override public boolean hasOverlappingRendering() { return false; }
    }

    /** The glass highlight: drawn once, at its focused size, into its own GPU layer; then only ever moved. */
    static final class Glass extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF r = new RectF();
        float w, h;                                       // the card it's made for, design units
        private float k = 1;                              // how much that card grows when selected

        Glass(Context c) { super(c); setLayerType(LAYER_TYPE_HARDWARE, null); }

        /** Outer size for a card, including 2 spare units for the thin dark outline. */
        static float outer(float card, float scale) { return (card + 20) * scale + 4; }

        void fit(float cardW, float cardH, float scale) {
            if (cardW == w && cardH == h && getWidth() > 0) return;
            w = cardW; h = cardH; k = scale;
            Ui.replace(this, 0, 0, outer(w, scale), outer(h, scale));
            invalidate();
        }

        @Override protected void onDraw(Canvas c) {
            float in = s(2), rad = s((Art.RADIUS * w / Art.W + 10) * k), b = 3 * k;   // the card's own corner + the gap: parallel curves
            r.set(in, in, getWidth() - in, getHeight() - in);
            float cx = r.centerX(), cy = r.centerY(), d = (r.width() + r.height()) / 4;     // 135 degrees, corner to corner
            p.setColor(Color.WHITE);
            p.setShader(new LinearGradient(cx - d, cy - d, cx + d, cy + d,
                    new int[] { Ui.white(.22f), Ui.white(.055f), Ui.white(0) }, new float[] { 0, .45f, .7f }, Shader.TileMode.CLAMP));
            c.drawRoundRect(r, rad, rad, p);
            p.setShader(null);
            Ui.border(c, r, rad, b, Ui.white(.85f), p);
            float e = s(b), ir = rad - e;                 // light catching the inner top edge
            Path inner = new Path(), lower = new Path();
            inner.addRoundRect(r.left + e, r.top + e, r.right - e, r.bottom - e, ir, ir, Path.Direction.CW);
            inner.offset(0, s(k), lower);
            inner.op(lower, Path.Op.DIFFERENCE);
            p.setColor(Ui.white(.5f));
            c.drawPath(inner, p);
            float o = s(k);                               // thin dark line outside, for light backgrounds
            r.inset(-o, -o);
            Ui.border(c, r, rad + o, k, Ui.black(.25f), p);
        }
    }

    /** The selected app's name: two lines of text that swap places with a short cross-fade. */
    static final class Name extends FrameLayout {
        static final float W = 900, H = 60;
        private final Ui.Label[] line = new Ui.Label[2];
        private int cur;

        Name(Context c) {
            super(c);
            setClipChildren(false);
            Ui.Css css = new Ui.Css(Ui.mono, 30, 0, Color.WHITE).shadow(2, 10, Ui.black(.6f));
            for (int i = 0; i < 2; i++) {
                line[i] = Ui.place(this, new Ui.Label(c, css, true), 0, 0, W, H);
                line[i].setLayerType(LAYER_TYPE_HARDWARE, null);        // soft shadow: draw it once, then only fade it
                line[i].setAlpha(0);
            }
        }
        void show(String t, long ms) {
            if (line[cur].text().equals(t) && line[cur].getAlpha() > 0) return;
            Ui.Label old = line[cur], now = line[cur ^= 1];
            now.text(t);
            old.animate().alpha(0).translationY(s(8)).setDuration(ms).setInterpolator(Ui.EASE).start();
            now.animate().cancel();
            now.setTranslationY(s(8));
            now.animate().alpha(1).translationY(0).setDuration(ms).setInterpolator(Ui.EASE).start();
        }
        @Override public boolean hasOverlappingRendering() { return false; }
    }

    /** The "more below" arrow: All apps under the main screen, and more settings. */
    static final class More extends View {
        private final Drawable down;
        More(Context c, float alpha) { super(c); down = c.getDrawable(R.drawable.ms_down).mutate(); down.setTint(Ui.white(alpha)); }
        @Override protected void onDraw(Canvas c) { down.setBounds(0, 0, getWidth(), getHeight()); down.draw(c); }
    }

    // ---- All apps and the App library -------------------------------------------------------------------

    /** A page of app tiles. The focused row is always kept in view. */
    static final class Grid extends FrameLayout {
        static final float LEFT = 112, TOP = 186, GAP = 40, PAD = 20;
        private final boolean library;
        private final float high;                         // of the window onto the tiles
        private final FrameLayout content;
        private final Ui.Css label = new Ui.Css(Ui.mono, 26, 0, Color.WHITE), state = new Ui.Css(Ui.sans, 22, .04f, Color.WHITE);
        final List<Card> cards = new ArrayList<>();
        private final List<Ui.Label> states = new ArrayList<>();
        int cols = 4;
        float zoom = 1, scroll;

        Grid(Context c, boolean library, float high) {
            super(c);
            this.library = library; this.high = high;
            Ui.window(this, 1736, high);
            content = Ui.layer(c);
            addView(content, new LayoutParams(LayoutParams.MATCH_PARENT, 1));
        }

        static float zoomFor(int cols) { return Math.min(1, (1696 - (cols - 1) * GAP) / cols / Art.W); }

        private float tileHigh() { return Art.H * zoom + 24 + label.line / Ui.s + (library ? 24 - 16 + state.line / Ui.s : 0); }
        private float step() { return tileHigh() + GAP; }
        float cx(int i) { return LEFT + i % cols * (Art.W * zoom + GAP) + Art.W * zoom / 2; }
        float cy(int i) { return TOP + i / cols * step() + Art.H * zoom / 2 - scroll; }

        void build(List<Apps.App> apps, int cols) {
            this.cols = cols;
            zoom = zoomFor(cols);
            content.removeAllViews();
            cards.clear(); states.clear();
            float w = Art.W * zoom, h = Art.H * zoom;
            for (int i = 0; i < apps.size(); i++) {
                Apps.App a = apps.get(i);
                float x = PAD + i % cols * (w + GAP), y = PAD + i / cols * step();
                Card k = Ui.place(content, new Card(getContext()), x, y, w, h);
                k.art(a.art.card(zoom, true), zoom);
                cards.add(k);
                Ui.place(content, new Ui.Label(getContext(), label, true), x, y + h + 24, w, label.line / Ui.s + 4).text(a.name);
                if (library) states.add(Ui.place(content, new Ui.Label(getContext(), state, true),
                        x, y + h + 24 + label.line / Ui.s + 8, w, state.line / Ui.s + 4));
            }
            int rows = (apps.size() + cols - 1) / cols;
            LayoutParams lp = (LayoutParams) content.getLayoutParams();
            lp.height = Ui.px(rows * step() + PAD * 2);
            content.setLayoutParams(lp);
        }

        /** App library: is this app in All apps? */
        void removed(int i, boolean gone) {
            cards.get(i).faded(gone ? .4f : 1);
            states.get(i).text(gone ? "REMOVED · OK ADDS BACK" : "IN ALL APPS");
            states.get(i).color(gone ? 0xFFFFD27A : Ui.white(.8f));
        }

        void reveal(int i) {
            float t = i / cols * step(), b = t + tileHigh() + PAD * 2;
            if (t < scroll) scroll = t;
            else if (b > scroll + high) scroll = b - high;
            content.setTranslationY(-Ui.px(scroll));
        }
    }

    // ---- settings ------------------------------------------------------------------------------------------

    /** One settings row. The view is 6 units larger on every side than the row, for the focus ring. */
    /** One card of the Material 3 settings list. Cards in a group join up: small corners between them, big ones outside. */
    static final class Setting extends View {
        static final float W = 1048, H = 112, GAP = 4, HEAD = 60, FOOT = 20, RADIUS = 36, CARD = .9f;
        static final int PLAIN = 0, SWITCH = 1, NEXT = 2;
        static boolean still;                                   // Reduced motion
        final String id;
        float y;                                                // its place in the list
        final boolean first, last;
        private final String name;
        private final int kind;
        private final Drawable icon, check, next;
        private final Ui.Css big = new Ui.Css(Ui.sans, 32, 0, Color.WHITE), small = new Ui.Css(Ui.sans, 26, 0, Color.WHITE);
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF r = new RectF();
        private final Path shape = new Path();
        private String value = "";
        private boolean on, state, weak;
        private float thumb;                                    // 0 off, 1 on
        private ValueAnimator slide;

        Setting(Context c, String id, String name, int icon, int kind, boolean first, boolean last) {
            super(c);
            this.id = id; this.name = name; this.kind = kind; this.first = first; this.last = last;
            this.icon = c.getDrawable(icon).mutate();
            check = kind == SWITCH ? c.getDrawable(R.drawable.ms_check).mutate() : null;
            next = kind == NEXT ? c.getDrawable(R.drawable.ms_next).mutate() : null;
        }
        void value(String v, boolean state, boolean weak) {
            if (v.equals(value) && state == this.state && weak == this.weak) return;
            value = v; this.weak = weak;
            if (state != this.state) {
                this.state = state;
                if (slide != null) slide.cancel();
                if (on && isShown() && !still) {
                    slide = ValueAnimator.ofFloat(thumb, state ? 1 : 0).setDuration(160);
                    slide.setInterpolator(Ui.SLIDE);
                    slide.addUpdateListener(a -> { thumb = (Float) a.getAnimatedValue(); invalidate(); });
                    slide.start();
                } else thumb = state ? 1 : 0;
            }
            invalidate();
        }
        void focus(boolean f) { if (on != f) { on = f; invalidate(); } }

        @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
            float a = s(first ? RADIUS : 8), b = s(last ? RADIUS : 8);
            shape.reset();
            shape.addRoundRect(0, 0, w, h, new float[] { a, a, a, a, b, b, b, b }, Path.Direction.CW);
        }
        private void put(Canvas c, Drawable d, float cx, float cy, float size, int color) {
            int l = Math.round(cx - size / 2), t = Math.round(cy - size / 2), n = Math.round(size);
            d.setTint(color); d.setBounds(l, t, l + n, t + n); d.draw(c);
        }

        @Override protected void onDraw(Canvas c) {
            Tone t = Tone.now;
            float cy = getHeight() / 2f, w = getWidth(), x = s(24 + 34);
            if (on) { p.setColor(t.primary); r.set(0, 0, w, getHeight()); c.drawRoundRect(r, s(RADIUS), s(RADIUS), p); }
            else { p.setColor(Math.round(CARD * 255) << 24 | t.card & 0xFFFFFF); c.drawPath(shape, p); }
            p.setColor(on ? t.onPrimary : t.icon);
            c.drawCircle(x, cy, s(34), p);
            put(c, icon, x, cy, s(38), on ? t.primary : t.onIcon);
            x = s(120);
            if (value.isEmpty()) big.mid(c, name, x, cy, on ? t.onPrimary : t.text);
            else {
                big.mid(c, name, x, cy - s(18), on ? t.onPrimary : t.text);
                small.mid(c, small.fit(value, w - x - s(160)), x, cy + s(21), on ? t.onPrimary : t.soft);
            }
            if (next != null) put(c, next, w - s(36 + 22), cy, s(44), on ? t.onPrimary : t.soft);
            if (kind == SWITCH) toggle(c, t, w - s(36 + 104), cy);
        }

        private void toggle(Canvas c, Tone t, float x, float cy) {
            int fade = weak ? 97 : 255;
            int full = on ? t.onPrimary : t.primary, line = on ? t.onPrimary : t.outline;
            r.set(x, cy - s(32), x + s(104), cy + s(32));
            if (state) { p.setColor(full); c.drawRoundRect(r, s(32), s(32), p); }
            else {
                if (!on) { p.setColor(t.track); p.setAlpha(fade); c.drawRoundRect(r, s(32), s(32), p); }
                Ui.border(c, r, s(32), 4, fade << 24 | line & 0xFFFFFF, p);
            }
            float cx = x + s(32 + 40 * thumb);
            p.setColor(state ? on ? t.primary : t.onPrimary : line);
            p.setAlpha(fade);
            c.drawCircle(cx, cy, s(16 + 8 * thumb), p);
            if (state) put(c, check, cx, cy, s(39) * thumb, full);
        }
    }

    /** Text that wraps, 44 apart: what the focused setting does. */
    static final class Words extends View {
        private final TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        private String text = "";
        private StaticLayout lines;
        Words(Context c) { super(c); p.setTypeface(Ui.sans); p.setTextSize(s(30)); }
        void text(String t) {
            if (t.equals(text)) return;
            text = t; lines = null; invalidate();
        }
        @Override protected void onDraw(Canvas c) {
            p.setColor(Tone.now.soft);
            if (lines == null) {
                float own = p.getFontMetrics().descent - p.getFontMetrics().ascent;
                lines = StaticLayout.Builder.obtain(text, 0, text.length(), p, getWidth()).setIncludePad(false).setLineSpacing(s(44) - own, 1).build();
            }
            lines.draw(c);
        }
    }

    // ---- hold-OK menu and messages ---------------------------------------------------------------------------

    static final class Item {
        final int icon; final String label; final Runnable run;
        Item(int icon, String label, Runnable run) { this.icon = icon; this.label = label; this.run = run; }
    }

    static final class Menu extends Plate {
        static final float W = 640, ITEM = 87;
        private final Ui.Css title = new Ui.Css(Ui.medium, 40, 0, Color.WHITE), css = new Ui.Css(Ui.sans, 32, 0, Color.WHITE);
        private Bitmap art;
        private String name = "";
        private List<Item> items = new ArrayList<>();
        private Drawable[] icons;
        int sel;

        Menu(Context c) { super(c); }
        float high() { return 76 + 114 + 28 + items.size() * (ITEM + 12) - 12; }

        void show(Bitmap art, String name, List<Item> items) {
            this.art = art; this.name = title.fit(name, s(W - 76 - 202 - 28)); this.items = items; sel = 0;
            icons = new Drawable[items.size()];
            for (int i = 0; i < icons.length; i++) icons[i] = getContext().getDrawable(items.get(i).icon).mutate();
            invalidate();
        }
        Item item() { return items.get(sel); }
        boolean move(int by) {
            if (sel + by < 0 || sel + by >= items.size()) return false;
            sel += by;
            invalidate();
            return true;
        }

        @Override protected void onDraw(Canvas c) {
            r.set(0, 0, getWidth(), getHeight());
            plate(c, s(36), SOLID);
            Ui.border(c, r, s(36), 2, Ui.white(.12f), p);
            if (art != null) {
                r.set(s(38) - 1, s(38) - 1, s(38 + 201.6f) + 1, s(38 + 114) + 1);
                p.setColor(Color.WHITE);
                p.setFilterBitmap(true);
                c.drawBitmap(art, null, r, p);
            }
            title.mid(c, name, s(38 + 202 + 28), s(38 + 57), Color.WHITE);
            for (int i = 0; i < items.size(); i++) {
                float y = 38 + 114 + 28 + i * (ITEM + 12);
                r.set(s(38), s(y), s(W - 38), s(y + ITEM));
                if (i != sel) row(c, i, Ui.white(.07f), Color.WHITE);
            }
            float y = 38 + 114 + 28 + sel * (ITEM + 12);     // last: its ring lies over the neighbours
            r.set(s(38 - 6), s(y - 6), s(W - 38 + 6), s(y + ITEM + 6));
            row(c, sel, Color.WHITE, Color.BLACK);
        }
        private void row(Canvas c, int i, int bg, int ink) {
            fill(c, s(i == sel ? 28 : 22), bg);
            float cy = r.centerY();
            int l = Ui.px(38 + 30 + 2), n = Ui.px(32), t = Math.round(cy - n / 2f);
            icons[i].setTint(ink & 0xCCFFFFFF);
            icons[i].setBounds(l, t, l + n, t + n);
            icons[i].draw(c);
            css.mid(c, items.get(i).label, s(38 + 30 + 36 + 22), cy, ink);
        }
    }

    /** A short message near the bottom of the screen. */
    static final class Toast extends Plate {
        private final Ui.Css css = new Ui.Css(Ui.sans, 28, 0, Color.WHITE);
        private String text = "";
        Toast(Context c) { super(c); }
        String shown() { return text; }
        void text(String t) {
            text = css.fit(t, s(1600));
            float w = css.width(text) / Ui.s + 84, h = css.line / Ui.s + 44;
            Ui.replace(this, (1920 - w) / 2, 1080 - 40 - h, w, h);
            invalidate();
        }
        @Override protected void onDraw(Canvas c) {
            r.set(0, 0, getWidth(), getHeight());
            float rad = Math.min(s(40), r.height() / 2);
            plate(c, rad, SOLID);
            Ui.border(c, r, rad, 2, Ui.white(.25f), p);
            css.mid(c, text, s(42), r.height() / 2, Color.WHITE);
        }
    }
}
