package mu.harsh.myt.mockup;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Shader;
import android.view.View;
import android.view.ViewParent;

/**
 * The wallpaper, and the blurred copy behind "Frosted glass". Android 8 can't blur what's behind a view, but only the
 * still wallpaper is ever behind these panels, so one small picture blurred ahead of time looks the same and costs
 * nothing while things move.
 */
final class Wall {
    private Wall() { }

    private static final int W = 240, H = 135;               // 1/8 size: 28 px of blur becomes 3.5
    private static final Paint FROST = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private static final Matrix M = new Matrix();
    private static Bitmap blur;                              // null: plain dark glass
    private static BitmapShader shader;

    static Bitmap load(Context c, String wall) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inScaled = false;
        return BitmapFactory.decodeResource(c.getResources(), wall.equals("glow") ? R.drawable.dash_bg : wall.equals("blue") ? R.drawable.wall_blue : R.drawable.wall_morne, o);
    }

    static void setBlur(Bitmap b) {
        blur = b;
        shader = b == null ? null : new BitmapShader(b, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
    }

    static boolean frosted() { return blur != null; }

    /** Paint that shows the blurred wallpaper exactly where this view covers it. scrolled: how far its list has moved up. */
    static Paint frost(View v, float scrolled) {
        float x = 0, y = -scrolled;
        for (View e = v; e != null && !(e instanceof Dash); ) {
            x += e.getLeft(); y += e.getTop();
            ViewParent p = e.getParent();
            e = p instanceof View ? (View) p : null;
        }
        M.setScale(1920 * Ui.s / W, 1080 * Ui.s / H);
        M.postTranslate(-x, -y);
        shader.setLocalMatrix(M);
        FROST.setShader(shader);
        return FROST;
    }

    /** The CSS "blur(28px) saturate(140%)" of the whole wallpaper, at 1/8 size. */
    static Bitmap blurred(Bitmap wall) { return blurred(wall, 3, 0, 0); }

    /** r: how far each of the three passes reaches; then "dim" of the colour "over" is laid on top. */
    static Bitmap blurred(Bitmap wall, int reach, float dim, int over) {
        Bitmap half = Bitmap.createScaledBitmap(wall, W * 2, H * 2, true);
        Bitmap small = Bitmap.createScaledBitmap(half, W, H, true);
        int[] a = new int[W * H], b = new int[W * H];
        small.getPixels(a, 0, W, 0, 0, W, H);
        for (int i = 0; i < 3; i++) { box(a, b, W, H, 1, W, reach); box(b, a, H, W, W, 1, reach); }   // three box blurs = Gaussian
        for (int i = 0; i < a.length; i++) {
            int r = a[i] >> 16 & 255, g = a[i] >> 8 & 255, bl = a[i] & 255;
            float l = .213f * r + .715f * g + .072f * bl;
            a[i] = 0xFF000000 | mix(sat(l, r), over >> 16 & 255, dim) << 16 | mix(sat(l, g), over >> 8 & 255, dim) << 8 | mix(sat(l, bl), over & 255, dim);
        }
        return Bitmap.createBitmap(a, W, H, Bitmap.Config.ARGB_8888);
    }

    private static int mix(int v, int over, float k) { return Math.round(v + (over - v) * k); }
    private static int sat(float l, int v) { return Math.max(0, Math.min(255, Math.round(l + 1.4f * (v - l)))); }

    /** One blur, 2 * reach + 1 wide, along lines of n pixels, "step" apart; "next" is the distance between lines. */
    private static void box(int[] in, int[] out, int n, int lines, int step, int next, int reach) {
        int wide = 2 * reach + 1;
        for (int k = 0; k < lines; k++) {
            for (int i = 0; i < n; i++) {
                int r = 0, g = 0, b = 0;
                for (int d = -reach; d <= reach; d++) {
                    int p = in[k * next + Math.max(0, Math.min(n - 1, i + d)) * step];
                    r += p >> 16 & 255; g += p >> 8 & 255; b += p & 255;
                }
                out[k * next + i * step] = 0xFF000000 | (r + reach) / wide << 16 | (g + reach) / wide << 8 | (b + reach) / wide;
            }
        }
    }
}
