package mu.harsh.myt.mockup;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;

import java.io.InputStream;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * An app's picture. Cards are drawn once into a bitmap, rounded corners and all, so an animation frame only has to
 * move a ready-made picture: no clipping, no shapes and no scaling of large images while something moves.
 */
final class Art {
    static final float W = 336, H = 190, RADIUS = 28;
    /** Cards are drawn at their focused size, so they're sharpest when selected. */
    static final float FOCUS = 1.07f;

    private enum Kind { BANNER, ICON, LETTER, LIBRARY }

    private final Kind kind;
    private final Bitmap src;
    private final String letter;
    private final Drawable glyph;
    private final Map<String, Bitmap> made = new LinkedHashMap<String, Bitmap>() {
        @Override protected boolean removeEldestEntry(Map.Entry<String, Bitmap> e) { return size() > 5; }
    };

    private Art(Kind kind, Bitmap src, String letter, Drawable glyph) {
        this.kind = kind; this.src = src; this.letter = letter; this.glyph = glyph;
    }

    /** The same picture for another place, with its own drawn sizes; null if there is no picture, only a letter. */
    Art copy() { return kind == Kind.LETTER ? null : new Art(kind, src, letter, glyph); }

    static Art banner(Bitmap b) { return new Art(Kind.BANNER, b, null, null); }
    static Art icon(Bitmap b) { return new Art(Kind.ICON, b, null, null); }
    static Art letter(String name) {
        String n = name.trim();
        return new Art(Kind.LETTER, null, n.isEmpty() ? "?" : n.substring(0, 1).toUpperCase(java.util.Locale.ROOT), null);
    }
    static Art library(Context c) { return new Art(Kind.LIBRARY, null, null, c.getDrawable(R.drawable.ms_library).mutate()); }

    static Art asset(Context c, String file, boolean isIcon, String name) {
        try (InputStream in = c.getAssets().open(file)) {
            Bitmap b = BitmapFactory.decodeStream(in);
            if (b != null) return isIcon ? icon(b) : banner(b);
        } catch (java.io.IOException e) { /* fall through */ }
        return letter(name);
    }

    /** Any drawable as a bitmap no larger than a focused card needs. */
    static Bitmap bitmap(Drawable d, int fallbackW, int fallbackH) {
        int w = d.getIntrinsicWidth() > 0 ? d.getIntrinsicWidth() : fallbackW;
        int h = d.getIntrinsicHeight() > 0 ? d.getIntrinsicHeight() : fallbackH;
        float k = Math.min(1f, Math.min(384f / w, 216f / h));
        w = Math.max(1, Math.round(w * k));
        h = Math.max(1, Math.round(h * k));
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        d.setBounds(0, 0, w, h);
        d.draw(new Canvas(b));
        return b;
    }

    /**
     * The finished card at a zoom (1 = 336 x 190), with one clear pixel around it so its edges stay smooth while it
     * moves. edge: the thin light line that keeps dark art visible on the dimmed All apps background.
     */
    synchronized Bitmap card(float zoom, boolean edge) {
        String key = Math.round(zoom * 10000) + (edge ? "e" : "");
        Bitmap b = made.get(key);
        if (b == null) { b = draw(zoom, edge); b.prepareToDraw(); made.put(key, b); }
        return b;
    }

    private Bitmap draw(float zoom, boolean edge) {
        int w = Math.max(1, Math.round(W * zoom * FOCUS * Ui.s)), h = Math.max(1, Math.round(H * zoom * FOCUS * Ui.s));
        Bitmap flat = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(flat);
        c.scale(w / W, h / H);                              // from here on: 336 x 190 units
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG | Paint.DITHER_FLAG);
        switch (kind) {
            case BANNER: {
                c.drawColor(0xFF1E1E22);
                float k = Math.max(W / src.getWidth(), H / src.getHeight());   // cover
                float bw = src.getWidth() * k, bh = src.getHeight() * k;
                picture(c, (W - bw) / 2, (H - bh) / 2, bw, bh, w / W, p);
                break;
            }
            case ICON:
                c.drawColor(0xFF0B0B0D);
                picture(c, (W - 128) / 2, (H - 128) / 2, 128, 128, w / W, p);
                break;
            case LETTER: {
                c.drawColor(0xFF0B0B0D);
                p.setTypeface(Ui.bold);
                p.setTextSize(84);
                p.setTextAlign(Paint.Align.CENTER);
                p.setColor(Ui.white(.85f));
                Paint.FontMetrics m = p.getFontMetrics();
                c.drawText(letter, W / 2, H / 2 - (m.ascent + m.descent) / 2, p);
                break;
            }
            case LIBRARY:
                c.drawColor(Ui.white(.08f));
                glyph.setBounds(Math.round(W / 2 - 36), Math.round(H / 2 - 36), Math.round(W / 2 + 36), Math.round(H / 2 + 36));
                glyph.draw(c);
                break;
        }
        Bitmap out = Bitmap.createBitmap(w + 2, h + 2, Bitmap.Config.ARGB_8888);
        Canvas o = new Canvas(out);
        o.translate(1, 1);
        float k = w / W, r = RADIUS * k;
        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        fill.setShader(new BitmapShader(flat, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
        o.drawRoundRect(0, 0, w, h, r, r, fill);
        if (kind == Kind.LIBRARY || edge) {
            boolean lib = kind == Kind.LIBRARY;
            float lw = lib ? 2 * k : 1.5f * k * (1 / zoom);  // the edge keeps its thickness on smaller tiles
            Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
            line.setStyle(Paint.Style.STROKE);
            line.setStrokeWidth(lw);
            line.setColor(lib ? Ui.white(.35f) : Ui.white(.14f));
            if (lib) line.setPathEffect(new DashPathEffect(new float[] { 6 * k, 5 * k }, 0));
            o.drawRoundRect(new RectF(lw / 2, lw / 2, w - lw / 2, h - lw / 2), r - lw / 2, r - lw / 2, line);
        }
        flat.recycle();
        return out;
    }

    /** Draws the source picture; much larger ones are halved first, which keeps small copies clean. */
    private void picture(Canvas c, float x, float y, float w, float h, float unit, Paint p) {
        Bitmap b = src;
        while (b.getWidth() > 2 * w * unit && b.getHeight() > 2 * h * unit) {
            Bitmap half = Bitmap.createScaledBitmap(b, Math.max(1, b.getWidth() / 2), Math.max(1, b.getHeight() / 2), true);
            if (b != src) b.recycle();
            b = half;
        }
        c.drawBitmap(b, null, new RectF(x, y, x + w, y + h), p);
        if (b != src) b.recycle();
    }
}
