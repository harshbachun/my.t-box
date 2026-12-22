package mu.harsh.myt.mockup;

import android.graphics.Bitmap;

/**
 * The settings page's colours: Material 3 "dynamic colour", the same sums as palette() in the preview's app.js.
 * One main hue comes from the wallpaper; the tones (0 black - 100 white, CIE L*) are fixed, so text stays readable
 * on any wallpaper. Worked out once per wallpaper, off the main thread.
 */
final class Tone {
    static Tone now = new Tone(4.7f, 1);          // a blue, until the wallpaper has been read

    final int primary, onPrimary, icon, onIcon, surface, card, track, text, soft, outline;

    private Tone(double hue, double k) {
        double p = .115 * k, s = .045 * k, n = .02 * k, v = .028 * k;
        primary = tone(80, hue, p); onPrimary = tone(20, hue, p);
        icon = tone(30, hue, s); onIcon = tone(90, hue, s);
        surface = tone(6, hue, n); card = tone(17, hue, n); track = tone(24, hue, n);
        text = tone(92, hue, n / 2); soft = tone(80, hue, v); outline = tone(60, hue, v);
    }

    static Tone of(Bitmap wall) {
        Bitmap b = Bitmap.createScaledBitmap(Bitmap.createScaledBitmap(wall, 384, 216, true), 48, 27, true);
        int[] px = new int[48 * 27];
        b.getPixels(px, 0, 48, 0, 0, 48, 27);
        double[] bin = new double[36], as = new double[36], bs = new double[36];
        double all = 0;
        for (int c : px) {
            double r = lin(c >> 16 & 255), g = lin(c >> 8 & 255), bl = lin(c & 255);
            double l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * bl), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * bl),
                    s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * bl);
            double x = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, y = .0259040371 * l + .7827717662 * m - .808675766 * s, chroma = Math.hypot(x, y);
            all += chroma;
            if (chroma < .02) continue;
            int k = Math.min(35, (int) ((Math.atan2(y, x) / Math.PI + 1) * 18));
            bin[k] += chroma; as[k] += x; bs[k] += y;
        }
        if (all / px.length < .008) return new Tone(0, 0);          // a grey picture gets a grey page
        int best = 0;
        for (int k = 1; k < 36; k++) if (near(bin, k) > near(bin, best)) best = k;
        return new Tone(Math.atan2(near(bs, best), near(as, best)), 1);
    }

    private static double near(double[] x, int k) { return x[(k + 35) % 36] + x[k] + x[(k + 1) % 36]; }
    private static double lin(int v) { double x = v / 255.; return x <= .04045 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }
    private static int gam(double v) {
        v = Math.max(0, Math.min(1, v));
        return (int) Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055));
    }
    private static double cube(double v) { return v * v * v; }

    /** The colour of this tone; its strength gives way where the screen can't show it. */
    private static int tone(double t, double hue, double c) {
        double y = t > 8 ? cube((t + 16) / 116) : t / 903.3;
        for (;; c = c < .004 ? 0 : c * .94) {
            double a = c * Math.cos(hue), b = c * Math.sin(hue), lo = 0, hi = 1, r = 0, g = 0, bl = 0;
            for (int i = 0; i < 18; i++) {
                double L = (lo + hi) / 2, l = cube(L + .3963377774 * a + .2158037573 * b), m = cube(L - .1055613458 * a - .0638541728 * b), s = cube(L - .0894841775 * a - 1.291485548 * b);
                r = 4.0767416621 * l - 3.3077115913 * m + .2309699292 * s;
                g = -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s;
                bl = -.0041960863 * l - .7034186147 * m + 1.707614701 * s;
                if (.2126 * r + .7152 * g + .0722 * bl < y) lo = L; else hi = L;
            }
            if (c == 0 || Math.min(r, Math.min(g, bl)) > -.0005 && Math.max(r, Math.max(g, bl)) < 1.0005)
                return 0xFF000000 | gam(r) << 16 | gam(g) << 8 | gam(bl);
        }
    }
}
