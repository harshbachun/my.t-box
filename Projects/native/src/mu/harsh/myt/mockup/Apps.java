package mu.harsh.myt.mockup;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.provider.Settings;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * The apps on the box, and how to open them (same rules as 2.x):
 * - my.t: only Skiptv's declared public action, no extras, and only if it resolves to an exported, enabled
 *   activity with no permission.
 * - other apps: their standard TV (LEANBACK_LAUNCHER) or ordinary LAUNCHER entry.
 */
final class Apps {
    static final String MYT_PKG = "com.skyworth.iptv";
    private static final String MYT_ROWS = "com.skyworth.tvhomescreenchannels";   // "my.t" in All apps; its own picture is the old logo
    private static final String MYT_ACTION = "com.skyworth.iptv";

    static final class App {
        final String id, name, pkg;      // id: "myt", "youtube", "netflix", "appletv", or the package name
        final Art art;
        final Intent launch;             // null for the four built-in cards: looked up when opened
        App(String id, String name, String pkg, Art art, Intent launch) {
            this.id = id; this.name = name; this.pkg = pkg; this.art = art; this.launch = launch;
        }
    }

    private final Context ctx;
    private final PackageManager pm;
    /** The four cards with their own art; always on the row unless you remove them. */
    final List<App> builtIn = new ArrayList<>();

    Apps(Context c) {
        ctx = c.getApplicationContext();
        pm = ctx.getPackageManager();
        builtIn.add(new App("myt", "my.t Live TV", MYT_PKG, Art.asset(ctx, "apps/myt-card.png", false, "m"), null));
        builtIn.add(new App("youtube", "YouTube", "com.google.android.youtube.tv", Art.asset(ctx, "apps/youtube.png", false, "Y"), null));
        builtIn.add(new App("netflix", "Netflix", "com.netflix.mediaclient", Art.asset(ctx, "apps/netflix-card.png", false, "N"), null));
        builtIn.add(new App("appletv", "Apple TV", "com.apple.atve.androidtv.appletv", Art.asset(ctx, "apps/appletv.png", false, "A"), null));
    }

    App builtIn(String id) {
        for (App a : builtIn) if (a.id.equals(id)) return a;
        return null;
    }

    /** Pins are stored by card id for the built-in four, by package name for the rest. */
    String idFor(String pkg) {
        for (App a : builtIn) if (!a.id.equals("myt") && a.pkg.equals(pkg)) return a.id;
        return pkg;
    }

    // ---- the installed apps ----------------------------------------------------------------------

    private static final class Entry { ActivityInfo ai; Intent launch; }

    /** Every TV entry, plus ordinary entries of apps you installed yourself. */
    private List<Entry> entries() {
        List<Entry> out = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        seen.add(ctx.getPackageName());
        Intent tv = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER);
        for (ResolveInfo ri : pm.queryIntentActivities(tv, 0)) add(ri, tv, out, seen);
        Intent phone = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        for (ResolveInfo ri : pm.queryIntentActivities(phone, 0))
            if ((ri.activityInfo.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) == 0) add(ri, phone, out, seen);
        return out;
    }

    private static void add(ResolveInfo ri, Intent base, List<Entry> out, Set<String> seen) {
        ActivityInfo ai = ri.activityInfo;
        if (ai == null || !ai.exported || !ai.enabled || !seen.add(ai.packageName)) return;
        Entry e = new Entry();
        e.ai = ai;
        e.launch = new Intent(base).setComponent(new ComponentName(ai.packageName, ai.name));
        out.add(e);
    }

    /** Changes when an app is added, removed or updated (an app's install folder is new each time). */
    String version() {
        List<String> parts = new ArrayList<>();
        for (Entry e : entries()) parts.add(e.ai.packageName + "/" + e.ai.name + "=" + e.ai.applicationInfo.sourceDir);
        Collections.sort(parts);
        return Locale.getDefault() + " " + parts;
    }

    /** All apps, A to Z, with their art. Slow (reads every app's banner): call it off the main thread. */
    List<App> load() {
        List<App> out = new ArrayList<>();
        for (Entry e : entries()) out.add(app(e));
        Collections.sort(out, (a, b) -> a.name.compareToIgnoreCase(b.name));
        return out;
    }

    /** Just these packages (the ones that are installed): quick enough at start-up for the pinned apps. */
    List<App> some(Set<String> pkgs) {
        List<App> out = new ArrayList<>();
        if (!pkgs.isEmpty()) for (Entry e : entries()) if (pkgs.contains(e.ai.packageName)) out.add(app(e));
        return out;
    }

    /** Our own card for an app that has one, so All apps shows the same picture as the main row. */
    private Art ours(String pkg) {
        String id = pkg.equals(MYT_PKG) || pkg.equals(MYT_ROWS) ? "myt" : idFor(pkg);
        App a = builtIn(id);
        return a == null ? null : a.art.copy();
    }

    private App app(Entry e) {
        String name = String.valueOf(e.ai.loadLabel(pm));
        Art art = ours(e.ai.packageName);
        if (art != null) return new App(e.ai.packageName, name, e.ai.packageName, art, e.launch);
        try {
            Drawable banner = e.ai.loadBanner(pm);
            if (banner == null) banner = e.ai.applicationInfo.loadBanner(pm);
            art = banner != null ? Art.banner(Art.bitmap(banner, 320, 180)) : Art.icon(Art.bitmap(e.ai.loadIcon(pm), 96, 96));
        } catch (RuntimeException | OutOfMemoryError ex) { art = Art.letter(name); }   // one broken app never hides the rest
        return new App(e.ai.packageName, name, e.ai.packageName, art, e.launch);
    }

    // ---- opening ---------------------------------------------------------------------------------

    /** What opens this app now, or null if it isn't available. */
    Intent intent(App a) {
        if (a.launch != null) return new Intent(a.launch);
        if (a.id.equals("myt")) {
            Intent i = new Intent(MYT_ACTION).setPackage(MYT_PKG);
            ResolveInfo ri = pm.resolveActivity(i, 0);
            ActivityInfo ai = ri == null ? null : ri.activityInfo;
            return ai != null && ai.exported && ai.enabled && ai.permission == null ? i : null;
        }
        Intent i = pm.getLeanbackLaunchIntentForPackage(a.pkg);
        if (i == null) i = pm.getLaunchIntentForPackage(a.pkg);
        if (i == null) return null;
        ResolveInfo ri = pm.resolveActivity(i, 0);
        return ri != null && ri.activityInfo != null && ri.activityInfo.exported ? i : null;
    }

    Intent info(String pkg) {
        try { pm.getPackageInfo(pkg, 0); } catch (PackageManager.NameNotFoundException e) { return null; }
        return new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", pkg, null));
    }

    /** The box's network settings, or the main Settings screen if it has none. */
    Intent network() {
        for (String a : new String[] { Settings.ACTION_WIFI_SETTINGS, Settings.ACTION_WIRELESS_SETTINGS, Settings.ACTION_SETTINGS }) {
            Intent i = new Intent(a);
            if (pm.resolveActivity(i, 0) != null) return i;
        }
        return null;
    }
}
