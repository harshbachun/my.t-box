package mu.harsh.myt.remote;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;

/**
 * The remote, drawn from the web preview's design (Projects/mockup: .remote in style.css). Sizes are the preview's
 * CSS pixels: a 212 x 478 remote. Used by both the widget (as a picture) and the app's own screen.
 */
final class Art {
    static final float W = 212, H = 478;

    /** One key: its circle in the drawing, and its number on the box: "scan key" (see res/raw/box.sh), or a command. */
    enum Key {
        POWER(42, 44, 22, "164 26", R.string.k_power),
        ASSIST(170, 44, 22, "input keyevent 219", R.string.k_assist),
        RED(40, 102, 20, "117 183", R.string.k_red),
        BLUE(84, 102, 20, "113 186", R.string.k_blue),
        YELLOW(128, 102, 20, "121 185", R.string.k_yellow),
        GREEN(172, 102, 20, "120 184", R.string.k_green),
        BACK(42, 160, 22, "236 4", R.string.k_back),
        MYT(170, 160, 22, "370 0", R.string.k_myt),          // the real remote's my.t key
        UP(106, 224, 22, "147 19", R.string.k_up),
        LEFT(46, 284, 22, "151 21", R.string.k_left),
        OK(106, 284, 42, "034 23", R.string.k_ok),
        RIGHT(166, 284, 22, "152 22", R.string.k_right),
        DOWN(106, 344, 22, "154 20", R.string.k_down),
        VOLDOWN(44, 419, 22, "162 25", R.string.k_voldown),
        HOME(106, 430, 22, "146 3", R.string.k_home),
        VOLUP(168, 419, 22, "163 24", R.string.k_volup);

        final float x, y, r;
        final String command;
        boolean isCommand() { return !Character.isDigit(command.charAt(0)); }
        final int label;
        Key(float x, float y, float r, String command, int label) { this.x = x; this.y = y; this.r = r; this.command = command; this.label = label; }
    }

    static Key at(float x, float y) {
        Key best = null;
        float bestD = 1e9f;
        for (Key k : Key.values()) {
            float d = (float) Math.hypot(x - k.x, y - k.y) - k.r;
            if (d < 8 && d < bestD) { best = k; bestD = d; }
        }
        return best;
    }

    static Bitmap bitmap(float scale) {
        Bitmap b = Bitmap.createBitmap(Math.round(W * scale), Math.round(H * scale), Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        c.scale(scale, scale);
        draw(c, null);
        return b;
    }

    private static final Paint P = new Paint(Paint.ANTI_ALIAS_FLAG);

    static synchronized void draw(Canvas c, Key pressed) {
        // Body
        RectF body = new RectF(.5f, .5f, W - .5f, H - .5f);
        fill(new LinearGradient(0, 0, 0, H, new int[]{ 0xff232326, 0xff19191b, 0xff151517 }, new float[]{ 0, .4f, 1 }, Shader.TileMode.CLAMP));
        c.drawRoundRect(body, 46, 46, P);
        line(0xff2e2e33, 1);
        c.drawRoundRect(body, 46, 46, P);
        fill(0xff050505);
        c.drawCircle(106, 16, 2, P);
        // D-pad ring
        disc(c, 106, 284, 86, 0xff1c1c1f, 0xff0c0c0e, 0xff2b2b30);

        for (Key k : Key.values()) {
            switch (k) {
                case UP: case DOWN: case LEFT: case RIGHT: break;                  // drawn on the ring
                case OK: disc(c, k.x, k.y, k.r, 0xff1d1d20, 0xff0b0b0d, 0xff34343a); break;
                case MYT: disc(c, k.x, k.y, k.r, 0xffffffff, 0xffe9e9e9, 0xff2b2b30); break;
                case RED: disc(c, k.x, k.y, k.r, 0xffde5d62, 0xffd6343a, 0x66000000); break;
                case BLUE: disc(c, k.x, k.y, k.r, 0xff579de0, 0xff2d84d8, 0x66000000); break;
                case YELLOW: disc(c, k.x, k.y, k.r, 0xfff5ce59, 0xfff2c230, 0x66000000); break;
                case GREEN: disc(c, k.x, k.y, k.r, 0xff61b877, 0xff3aa655, 0x66000000); break;
                default: disc(c, k.x, k.y, k.r, 0xff1f1f22, 0xff0d0d0f, 0xff2b2b30);
            }
            icon(c, k);
            if (k == pressed) {
                fill(k == Key.MYT ? 0x40c4202b : 0x40ffffff);
                c.drawCircle(k.x, k.y, k.r, P);
            }
        }
    }

    // ------------------------------------------------------------------ helpers
    private static void fill(int color) { P.reset(); P.setAntiAlias(true); P.setColor(color); }
    private static void fill(Shader s) { fill(Color.WHITE); P.setShader(s); }
    private static void line(int color, float w) {
        fill(color); P.setStyle(Paint.Style.STROKE); P.setStrokeWidth(w); P.setStrokeCap(Paint.Cap.ROUND); P.setStrokeJoin(Paint.Join.ROUND);
    }
    private static void disc(Canvas c, float x, float y, float r, int inner, int outer, int edge) {
        fill(new RadialGradient(x, y - r * .3f, r * 1.5f, inner, outer, Shader.TileMode.CLAMP));
        c.drawCircle(x, y, r, P);
        line(edge, 1);
        c.drawCircle(x, y, r - .5f, P);
    }
    private static void text(Canvas c, String s, float x, float y, float size, int color) {
        fill(color);
        P.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        P.setTextSize(size);
        P.setTextAlign(Paint.Align.CENTER);
        c.drawText(s, x, y - (P.ascent() + P.descent()) / 2, P);
    }

    /** The preview's SVG icons: a 24 x 24 grid shown at 20 x 20. */
    private static void icon(Canvas c, Key k) {
        if (k == Key.OK) { text(c, "OK", k.x, k.y, 17, Color.WHITE); return; }
        if (k == Key.MYT) { text(c, "my.t", k.x, k.y - 1, 13, 0xffc4202b); return; }
        if (k == Key.ASSIST) {
            float l = k.x - k.r, t = k.y - k.r;
            dot(c, l + 15.5f, t + 21.5f, 3.5f, 0xff4285f4); dot(c, l + 22.5f, t + 17.5f, 3.5f, 0xffea4335);
            dot(c, l + 27, t + 25, 3, 0xfffbbc04); dot(c, l + 31.5f, t + 13.5f, 2.5f, 0xff34a853);
            return;
        }
        Path p = new Path();
        switch (k) {
            case POWER:
                p.moveTo(12, 3); p.lineTo(12, 11);
                p.addArc(new RectF(5, 4.75f, 19, 18.75f), -45, 270);
                break;
            case BACK: p.moveTo(19, 12); p.lineTo(5, 12); p.moveTo(11, 6); p.lineTo(5, 12); p.lineTo(11, 18); break;
            case UP: p.moveTo(6, 15); p.lineTo(12, 9); p.lineTo(18, 15); break;
            case DOWN: p.moveTo(6, 9); p.lineTo(12, 15); p.lineTo(18, 9); break;
            case LEFT: p.moveTo(15, 6); p.lineTo(9, 12); p.lineTo(15, 18); break;
            case RIGHT: p.moveTo(9, 6); p.lineTo(15, 12); p.lineTo(9, 18); break;
            case HOME: p.moveTo(4, 11.5f); p.lineTo(12, 6); p.lineTo(20, 11.5f); p.lineTo(20, 18); p.lineTo(4, 18); p.close(); break;
            case VOLDOWN: speaker(p, 4); p.addArc(new RectF(12.5f, 9.5f, 17.5f, 14.5f), -37, 74); break;
            case VOLUP:
                speaker(p, 3);
                p.addArc(new RectF(10, 9, 16, 15), -42, 84);
                p.addArc(new RectF(7, 5.5f, 20, 18.5f), -44, 88);
                p.addArc(new RectF(4, 2.5f, 23, 21.5f), -43, 86);
                break;
            default: return;
        }
        c.save();
        c.translate(k.x - 10, k.y - 10);
        c.scale(20 / 24f, 20 / 24f);
        line(k == Key.POWER ? 0xffe5393b : 0xffececec, 2);
        c.drawPath(p, P);
        c.restore();
    }
    private static void speaker(Path p, float x) {
        p.moveTo(x, 9); p.lineTo(x + 4, 9); p.lineTo(x + 9, 5); p.lineTo(x + 9, 19); p.lineTo(x + 4, 15); p.lineTo(x, 15); p.close();
    }
    private static void dot(Canvas c, float x, float y, float r, int color) { fill(color); c.drawCircle(x, y, r, P); }
}
