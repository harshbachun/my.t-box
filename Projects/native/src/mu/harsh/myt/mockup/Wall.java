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

    static Bitmap load(Context c, boolean glow) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inScaled = false;
        return BitmapFactory.decodeResource(c.getResources(), glow ? R.drawable.dash_bg : R.drawable.wall_blue, o);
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
    static Bitmap blurred(Bitmap wall) {
        Bitmap half = Bitmap.createScaledBitmap(wall, W * 2, H * 2, true);
        Bitmap small = Bitmap.createScaledBitmap(half, W, H, true);
        int[] a = new int[W * H], b = new int[W * H];
        small.getPixels(a, 0, W, 0, 0, W, H);
        for (int i = 0; i < 3; i++) { box(a, b, W, H, 1, W); box(b, a, H, W, W, 1); }   // three box blurs = Gaussian
        for (int i = 0; i < a.length; i++) {
            int r = a[i] >> 16 & 255, g = a[i] >> 8 & 255, bl = a[i] & 255;
            float l = .213f * r + .715f * g + .072f * bl;
            a[i] = 0xFF000000 | sat(l, r) << 16 | sat(l, g) << 8 | sat(l, bl);
        }
        return Bitmap.createBitmap(a, W, H, Bitmap.Config.ARGB_8888);
    }

    private static int sat(float l, int v) { return Math.max(0, Math.min(255, Math.round(l + 1.4f * (v - l)))); }

    /** One 7-wide blur along lines of n pixels, "step" apart; "next" is the distance between lines. */
    private static void box(int[] in, int[] out, int n, int lines, int step, int next) {
        for (int k = 0; k < lines; k++) {
            for (int i = 0; i < n; i++) {
                int r = 0, g = 0, b = 0;
                for (int d = -3; d <= 3; d++) {
                    int p = in[k * next + Math.max(0, Math.min(n - 1, i + d)) * step];
                    r += p >> 16 & 255; g += p >> 8 & 255; b += p & 255;
                }
                out[k * next + i * step] = 0xFF000000 | (r + 3) / 7 << 16 | (g + 3) / 7 << 8 | (b + 3) / 7;
            }
        }
    }
}
