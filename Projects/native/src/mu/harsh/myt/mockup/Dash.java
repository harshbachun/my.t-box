package mu.harsh.myt.mockup;

import android.app.ActivityManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.drawable.Drawable;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.os.StatFs;
import android.os.SystemClock;
import android.provider.Settings;
import android.text.format.DateFormat;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewPropertyAnimator;
import android.view.animation.Interpolator;
import android.widget.FrameLayout;

import java.io.BufferedReader;
import java.io.FileReader;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The dashboard: every screen, where the focus is, and what each key does.
 *
 * The browser preview (Projects/mockup) is the design; this follows it screen by screen and key by key.
 * Only ready-made pictures and layers move (position, scale, opacity), so a frame never waits for drawing.
 */
final class Dash extends FrameLayout {
    // keys
    static final int LEFT = 1, RIGHT = 2, UP = 3, DOWN = 4, OK = 5, BACK = 6;
    // screens
    private static final int MAIN = 0, SETTINGS = 1, STATS = 2, LIBRARY = 3;
    // places on the main screen
    private static final int NET = 0, SET = 1, CONT = 2, CARD = 3, TILE = 4, CTL = 5;

    private static final long HOLD_MS = 500, IDLE_MS = 30000, TOAST_MS = 2200, STATS_MS = 3000;
    private static final int BOTTOM = 954;                      // the main row's lower edge

    private final MainActivity act;
    private final Prefs prefs;
    private final Apps apps;
    private final Sounds sounds;
    private final Handler ui = new Handler(Looper.getMainLooper());
    /** Reading apps, the wallpaper and the stats never holds up a frame. */
    private final ExecutorService work = Executors.newFixedThreadPool(2, r -> new Thread(() -> {
        Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND);
        r.run();
    }, "dash-work"));

    // main screen
    private final FrameLayout track, dock;
    private final View dim;
    private final Views.Head head;
    private final Views.Pill net, set, cont, ctlButton;
    private final Views.Tray tray;
    private final Views.More hint;
    private final Views.Glass glass;
    private final Views.Name name;
    private final Views.Grid grid;
    private final Map<String, Views.Card> cards = new HashMap<>();
    private List<Apps.App> row = new ArrayList<>();
    private float rowZoom = 1, rowX, rowY;
    private boolean glassOn, nameOn;
    // other screens
    private final List<View> hints = new ArrayList<>();          // bottom lines: a message takes their place
    private final FrameLayout settingsPage, statsPage, libraryPage;
    private FrameLayout settingsList;
    private View more;
    private final List<Views.Setting> settings = new ArrayList<>(), statRows = new ArrayList<>();
    private final Views.Grid library;
    // on top
    private final View menuDim;
    private final Views.Menu menu;
    private final Views.Toast toast;
    private final Ctl ctl;
    private final AudioManager audio;

    // state
    private final List<Integer> stack = new ArrayList<>(Arrays.asList(MAIN));
    private int zone = CARD, tile, setAt, statAt, libAt;
    private String card;                                          // the focused card, or the last one that was
    private List<Apps.App> all = new ArrayList<>(), tiles = new ArrayList<>();
    private final Map<String, Apps.App> early = new HashMap<>();  // pinned apps read before the full list is ready
    private Apps.App libraryTile, contApp;
    private String appsSeen;
    private boolean loading, openWhenLoaded, menuOpen, dockHidden, holding, running;
    private String moving;

    Dash(MainActivity act, Prefs prefs, Apps apps, Sounds sounds) {
        super(act);
        this.act = act; this.prefs = prefs; this.apps = apps; this.sounds = sounds;
        setClipChildren(false);
        card = prefs.lastCard;

        dim = Ui.place(this, new View(act), 0, 0, 1920, 1080);
        dim.setBackgroundColor(Ui.black(.8f));
        dim.setAlpha(0);

        track = Ui.place(this, Ui.layer(act), 0, 0, 1920, 2160);
        head = Ui.place(track, new Views.Head(act), 112, 68, 1200, 240);
        net = Ui.place(track, new Views.Pill(act, "Ethernet", 28), 0, 112, 10, 10);
        set = Ui.place(track, new Views.Pill(act, "Settings", 28), 0, 112, 10, 10);
        ctlButton = Ui.place(track, new Views.Pill(act, "", 28).icon(R.drawable.ms_ctl), 0, 112, 10, 10);
        hint = Ui.place(track, new Views.More(act, .9f), 936, 1000, 48, 48);     // Down opens All apps
        hints.add(hint);
        dock = Ui.place(track, Ui.layer(act), 0, 0, 1920, 1080);
        tray = Ui.place(dock, new Views.Tray(act), 0, 0, 10, 10);
        cont = Ui.place(dock, new Views.Pill(act, "Continue", 34), 0, 0, 10, 10);
        FrameLayout drawer = Ui.place(track, Ui.layer(act), 0, 1080, 1920, 1080);
        title(drawer, "All apps");
        grid = Ui.place(drawer, new Views.Grid(act, false, 868), Views.Grid.LEFT - 20, Views.Grid.TOP - 20, 1736, 868);
        glass = Ui.place(track, new Views.Glass(act), 0, 0, 10, 10);
        glass.setAlpha(0);
        name = Ui.place(track, new Views.Name(act), 0, 0, Views.Name.W, Views.Name.H);
        name.setAlpha(0);

        settingsPage = panel("Dashboard settings");
        statsPage = panel("Stats line");
        libraryPage = page("App library", "OK adds an app back to All apps, or removes it · Back returns");
        library = Ui.place(libraryPage, new Views.Grid(act, true, 760), Views.Grid.LEFT - 20, Views.Grid.TOP - 20, 1736, 760);
        buildSettings();
        recolour();

        menuDim = Ui.place(this, new View(act), 0, 0, 1920, 1080);
        menuDim.setBackgroundColor(Ui.black(.5f));
        menuDim.setVisibility(INVISIBLE);
        menu = Ui.place(this, new Views.Menu(act), 640, 300, Views.Menu.W, 400);
        menu.setVisibility(INVISIBLE);
        audio = (AudioManager) act.getSystemService(Context.AUDIO_SERVICE);
        ctl = Ui.place(this, new Ctl(act, "=volume", "net", "bluetooth", "sound", "wall", "=dash"), 0, 0, 1920, 1080);
        ctl.setVisibility(INVISIBLE);
        toast = Ui.place(this, new Views.Toast(act), 0, 0, 10, 10);
        toast.setVisibility(INVISIBLE);

        libraryTile = new Apps.App("", "App library", "", Art.library(act), null);
        start();
    }

    /** Everything that depends on the saved settings; also used once after they're carried over from 2.x. */
    void start() {
        card = prefs.lastCard;
        readEarly();
        buildRow();
        applyPrefs();
        show();
    }

    private void title(FrameLayout page, String t) {
        Ui.Css css = new Ui.Css(Ui.sans, 60, 0, Color.WHITE);
        Ui.place(page, new Ui.Label(act, css, false), 112, 68, 1696, css.line / Ui.s + 4).text(t);
    }

    private FrameLayout page(String title, String hint) {
        FrameLayout p = Ui.place(this, Ui.layer(act), 0, 0, 1920, 1080);
        p.setVisibility(INVISIBLE);
        title(p, title);
        Ui.Css css = new Ui.Css(Ui.sans, 28, 0, Ui.white(.9f)).shadow(1, 6, Ui.black(.8f));
        Ui.Label l = Ui.place(p, new Ui.Label(act, css, false), 112, 1020 - css.line / Ui.s, 1696, css.line / Ui.s + 8).text(hint);
        hints.add(l);
        return p;
    }

    // ---- small helpers ----------------------------------------------------------------------------------------

    private int screen() { return stack.get(stack.size() - 1); }
    private void play(int sound) { if (prefs.sound) sounds.play(sound); }
    private void moved() { play(holding ? Sounds.HOLD : Sounds.MOVE); }
    private void blocked() { if (!holding) play(Sounds.EDGE); }
    private long ms(long t) { return prefs.reduced ? 0 : t; }
    private float focusScale() { return prefs.reduced ? 1 : Art.FOCUS; }
    private ViewPropertyAnimator anim(View v, long t, Interpolator i) { return v.animate().setDuration(ms(t)).setInterpolator(i); }

    private void scale(View v, float k) {
        if (v.getTag() instanceof Float && (Float) v.getTag() == k) return;       // already there, or on its way
        v.setTag(k);
        anim(v, 160, Ui.EASE_OUT).scaleX(k).scaleY(k).start();
    }

    /** Text on a button would be drawn again at every size: scale a picture of it instead. */
    private void scalePill(Views.Pill v, boolean on) {
        v.focus(on);
        float k = on ? focusScale() : 1;
        if (v.getTag() instanceof Float && (Float) v.getTag() == k) return;
        v.setTag(k);
        anim(v, 160, Ui.EASE_OUT).scaleX(k).scaleY(k).withLayer().start();
    }

    private static int index(List<Apps.App> list, String id) {
        for (int i = 0; i < list.size(); i++) if (list.get(i).id.equals(id)) return i;
        return -1;
    }

    // ---- the main row ---------------------------------------------------------------------------------------------

    /** A saved id -> its app: a built-in card, or an installed app. null: not installed (its pin is kept). */
    private Apps.App find(String id) {
        if (id == null) return null;
        Apps.App a = apps.builtIn(id);
        if (a != null) return a;
        if (appsSeen == null) return early.get(id);
        int i = index(all, id);
        return i < 0 ? null : all.get(i);
    }

    private void readEarly() {
        Set<String> want = new HashSet<>(prefs.pins);
        if (prefs.lastApp != null) want.add(prefs.lastApp);
        want.removeIf(id -> apps.builtIn(id) != null || early.containsKey(id));
        for (Apps.App a : apps.some(want)) early.put(a.id, a);
    }

    private void buildRow() {
        int was = Math.max(0, index(row, card));
        row = new ArrayList<>();
        for (String id : prefs.pins) { Apps.App a = find(id); if (a != null) row.add(a); }
        if (index(row, card) < 0) card = row.get(Math.min(was, row.size() - 1)).id;   // removed: the card that took its place

        // 4 cards fit at full size; with more they shrink so the tray keeps to the screen (59 = its padding and border).
        int n = row.size();
        rowZoom = Math.max(.7f, Math.min(1, (1696 - 59 - (n - 1) * 32f) / n / Art.W));
        float w = Art.W * rowZoom, h = Art.H * rowZoom, wide = n * w + (n - 1) * 32 + 59, high = h + 59;
        rowX = (1920 - wide) / 2;
        rowY = BOTTOM - high;
        Ui.replace(tray, rowX, rowY, wide, high);

        for (String id : new ArrayList<>(cards.keySet())) if (index(row, id) < 0) dock.removeView(cards.remove(id));
        for (int i = 0; i < n; i++) {
            Apps.App a = row.get(i);
            Views.Card v = cards.get(a.id);
            float x = Ui.px(cardX(i));
            boolean fresh = v == null;
            if (fresh) { cards.put(a.id, v = Ui.place(dock, new Views.Card(act), 0, 0, 10, 10)); v.setTranslationX(x); }
            Ui.replace(v, 0, rowY + 29.5f, w, h);
            v.art(a.art.card(rowZoom, false), rowZoom);
            if (!fresh && v.getTranslationX() != x) anim(v, 160, Ui.EASE_OUT).translationX(x).start();
        }
        placeContinue();
    }

    private float cardX(int i) { return rowX + 29.5f + i * (Art.W * rowZoom + 32); }

    /** The last app opened from here. Hidden until there is one, or while that app isn't installed. */
    private void placeContinue() {
        contApp = find(prefs.lastApp);
        cont.setVisibility(contApp == null ? INVISIBLE : VISIBLE);
        if (contApp == null) { if (zone == CONT) zone = CARD; return; }
        cont.app(contApp.art.card(.3f, false), contApp.name);
        float w = cont.wide();
        Ui.replace(cont, rowX, rowY - 36 - cont.high(), w, cont.high());
        cont.setPivotX(0);
        cont.setPivotY(Ui.px(cont.high()) / 2f);
    }

    private void placePills() {
        float h = ctlButton.high(), w = ctlButton.wide(), x = 1808 - w;
        Ui.replace(ctlButton, x, 112, w, h);
        w = set.wide();
        x -= 20 + w;
        h = set.high();
        Ui.replace(set, x, 112, w, h);
        w = net.wide();
        Ui.replace(net, x - 20 - w, 112, w, h);
    }

    // ---- showing the focus --------------------------------------------------------------------------------------------

    private void show() {
        hideToast();                                             // a message belongs to the screen it appeared on
        int s = screen();
        track.setVisibility(s == MAIN ? VISIBLE : INVISIBLE);
        dim.setVisibility(s == MAIN ? VISIBLE : INVISIBLE);
        settingsPage.setVisibility(s == SETTINGS ? VISIBLE : INVISIBLE);
        statsPage.setVisibility(s == STATS ? VISIBLE : INVISIBLE);
        libraryPage.setVisibility(s == LIBRARY ? VISIBLE : INVISIBLE);
        if (s == MAIN) { placeContinue(); readStats(); }
        focus();
    }

    private void push(int s) { stack.add(s); show(); }

    private void focus() {
        switch (screen()) {
            case MAIN: focusMain(); break;
            case SETTINGS: {
                for (int i = 0; i < settings.size(); i++) settings.get(i).focus(i == setAt);
                // the list moves only when the focus would leave it; 64: the next card peeks out
                Views.Setting v = settings.get(setAt);
                float t = v.y - (v.first ? Views.Setting.HEAD : 4), b = v.y + Views.Setting.H + (v.last ? Views.Setting.FOOT : 64),
                        now = settingsList.getTag() == null ? 0 : (Float) settingsList.getTag();
                if (t < now) now = t; else if (b > now + LIST) now = b - LIST;
                settingsList.setTag(now);
                settingsList.setTranslationY(-Ui.px(now));
                more.setVisibility(now + LIST < listEnd - 1 ? VISIBLE : INVISIBLE);
                settingInfo.text(info(v.id));
                break;
            }
            case STATS: for (int i = 0; i < statRows.size(); i++) statRows.get(i).focus(i == statAt); statInfo.text(info(statRows.get(statAt).id)); break;
            case LIBRARY: {
                for (int i = 0; i < library.cards.size(); i++) {
                    Views.Card v = library.cards.get(i);
                    v.ringWidth = prefs.reduced ? 8 : 6;
                    v.ring(i == libAt);
                    scale(v, i == libAt ? focusScale() : 1);
                }
                if (!library.cards.isEmpty()) library.reveal(libAt);
                break;
            }
        }
    }

    private void focusMain() {
        boolean drawer = zone == TILE;
        float y = drawer ? -Ui.px(1080) : 0;
        if (track.getTag() == null || (Float) track.getTag() != y) {
            track.setTag(y);
            anim(track, 360, Ui.SLIDE).translationY(y).start();
            anim(dim, 360, Ui.SLIDE).alpha(drawer ? 1 : 0).start();
        }
        scalePill(net, zone == NET);
        scalePill(set, zone == SET);
        scalePill(ctlButton, zone == CTL);
        scalePill(cont, zone == CONT);
        for (Map.Entry<String, Views.Card> e : cards.entrySet()) {
            boolean lifted = e.getKey().equals(moving), on = zone == CARD && e.getKey().equals(card);
            Views.Card v = e.getValue();
            scale(v, lifted ? focusScale() + .06f : on ? focusScale() : 1);
            float up = lifted ? -Ui.px(11) : 0, a = moving != null && !lifted ? .35f : 1;
            if (v.getTranslationY() != up || v.getAlpha() != a) anim(v, 160, Ui.EASE_OUT).translationY(up).alpha(a).start();
        }
        for (int i = 0; i < grid.cards.size(); i++) scale(grid.cards.get(i), drawer && i == tile ? focusScale() : 1);
        if (drawer) {
            grid.reveal(tile);
            glassTo(grid.cx(tile), 1080 + grid.cy(tile), grid.zoom, null);
        } else if (zone == CARD) {
            int i = Math.max(0, index(row, card));
            glassTo(cardX(i) + Art.W * rowZoom / 2, rowY + 29.5f + Art.H * rowZoom / 2, rowZoom, row.get(i).name);
        } else hideGlass();
    }

    /** Springs the highlight (and the name, on the main row) to a card, given its centre. */
    private void glassTo(float cx, float cy, float zoom, String label) {
        if (dockHidden) { hideGlass(); return; }
        float w = Art.W * zoom, h = Art.H * zoom, k = focusScale(), gw = Views.Glass.outer(w, k), gh = Views.Glass.outer(h, k);
        glass.fit(w, h, k);
        float x = Ui.px(cx - gw / 2), y = Ui.px(cy - gh / 2);
        boolean lift = moving != null;
        if (lift) y -= Ui.px(11);
        float gs = lift ? (k + .03f) / k : 1;
        if (!glassOn) {                                          // appearing: no spring from the old place
            glassOn = true;
            glass.animate().cancel();
            glass.setTranslationX(x); glass.setTranslationY(y);
            glass.setScaleX(gs); glass.setScaleY(gs);
            anim(glass, 160, Ui.EASE_OUT).alpha(1).start();
        } else anim(glass, 420, Ui.SPRING).translationX(x).translationY(y).scaleX(gs).scaleY(gs).start();

        if (label == null) { hideName(); return; }
        if (lift) label = "◀  " + label + "  ▶";
        x = Ui.px(cx - Views.Name.W / 2);
        y = Ui.px(cy + h * k / 2 + 20);
        if (!nameOn) {
            nameOn = true;
            name.animate().cancel();
            name.setTranslationX(x); name.setTranslationY(y);
            anim(name, 160, Ui.EASE_OUT).alpha(1).start();
        } else anim(name, 420, Ui.SPRING).translationX(x).translationY(y).start();
        name.show(label, ms(240));
    }

    private void hideName() { if (nameOn) { nameOn = false; anim(name, 160, Ui.EASE_OUT).alpha(0).start(); } }
    private void hideGlass() {
        if (glassOn) { glassOn = false; anim(glass, 160, Ui.EASE_OUT).alpha(0).start(); }
        hideName();
    }

    // ---- keys ---------------------------------------------------------------------------------------------------------------

    static int key(int code) {
        switch (code) {
            case KeyEvent.KEYCODE_DPAD_LEFT: return LEFT;
            case KeyEvent.KEYCODE_DPAD_RIGHT: return RIGHT;
            case KeyEvent.KEYCODE_DPAD_UP: return UP;
            case KeyEvent.KEYCODE_DPAD_DOWN: return DOWN;
            case KeyEvent.KEYCODE_DPAD_CENTER: case KeyEvent.KEYCODE_ENTER: case KeyEvent.KEYCODE_NUMPAD_ENTER:
            case KeyEvent.KEYCODE_BUTTON_A: return OK;
            case KeyEvent.KEYCODE_BACK: case KeyEvent.KEYCODE_ESCAPE: return BACK;
            default: return 0;                                    // Home, my.t, volume...: the system's
        }
    }

    private boolean okDown, okHold;
    private long okSeen;
    private final Runnable holdRun = () -> { okHold = false; openMenu(); };

    /** Every OK key-down until the key-up is one press: this TV may send a held OK as many unmarked key-downs. */
    void onKey(int k, boolean down, int repeat) {
        long now = SystemClock.uptimeMillis();
        if (!down) {
            if (k == OK) { okDown = false; endHold(true); }
            return;
        }
        if (k == OK) {
            if (repeat > 0 || (okDown && now - okSeen < 1000)) { okSeen = now; return; }
            okDown = true; okSeen = now;
        } else if (k == BACK && repeat > 0) return;
        openWhenLoaded = false;
        if (wake()) return;                                       // the dock was hidden: this key only brings it back
        if (okHold) endHold(false);                               // another key during a hold cancels it
        if (k == OK && canMenu()) { okHold = true; ui.postDelayed(holdRun, HOLD_MS); return; }   // decided on release
        holding = repeat > 0;
        handle(k);
        holding = false;
    }

    private boolean canMenu() {
        return screen() == MAIN && !ctlOpen && !menuOpen && moving == null
                && (zone == SET || zone == CARD || (zone == TILE && tiles.get(tile) != libraryTile));
    }

    private void endHold(boolean act) {
        if (!okHold) return;
        okHold = false;
        ui.removeCallbacks(holdRun);
        if (act) handle(OK);
    }

    private void handle(int k) {
        if (ctlOpen) { ctlKey(k); return; }
        if (menuOpen) { menuKey(k); return; }
        if (moving != null) { moveKey(k); return; }
        if (k == BACK) { back(); return; }
        if (k == OK) { ok(); return; }
        boolean ok;
        switch (screen()) {
            case MAIN: ok = go(k); break;
            case SETTINGS: { int i = listStep(setAt, settings.size(), k); ok = i >= 0; if (ok) setAt = i; break; }
            case STATS: { int i = listStep(statAt, statRows.size(), k); ok = i >= 0; if (ok) statAt = i; break; }
            default: {
                int i = gridStep(libAt, all.size(), k);
                ok = i >= 0;
                if (ok) libAt = i;
            }
        }
        if (!ok) { blocked(); return; }
        focus();
        moved();
    }

    private static int listStep(int i, int n, int k) {
        if (k == UP) return i - 1;
        return k == DOWN && i + 1 < n ? i + 1 : -1;
    }

    /** Left/right stay in the row, up/down in the column. -1: nothing there. */
    private int gridStep(int i, int n, int k) {
        int c = prefs.cols, col = i % c;
        switch (k) {
            case LEFT: return col > 0 ? i - 1 : -1;
            case RIGHT: return col < c - 1 && i + 1 < n ? i + 1 : -1;
            case UP: return i - c >= 0 ? i - c : -1;
            default: return i + c < n ? i + c : -1;
        }
    }

    /** One step on the main screen or in the drawer; false if there's nothing that way. */
    private boolean go(int k) {
        int below = contApp != null ? CONT : CARD;
        switch (zone) {
            case NET:
                if (k == RIGHT) zone = SET; else if (k == DOWN) zone = below; else return false;
                return true;
            case SET:
                if (k == LEFT) zone = NET; else if (k == RIGHT) zone = CTL; else if (k == DOWN) zone = below; else return false;
                return true;
            case CTL:
                if (k == LEFT) zone = SET; else if (k == DOWN) zone = below; else return false;
                return true;
            case CONT:
                if (k == UP) zone = SET; else if (k == DOWN) zone = CARD; else return false;
                return true;
            case CARD: {
                int i = index(row, card);
                if (k == LEFT && i > 0) card = row.get(i - 1).id;
                else if (k == RIGHT && i + 1 < row.size()) card = row.get(i + 1).id;
                else if (k == UP) zone = contApp != null ? CONT : SET;
                else if (k == DOWN && !tiles.isEmpty()) { tile = Math.min(i, Math.min(prefs.cols, tiles.size()) - 1); zone = TILE; }
                else if (k == DOWN) { openWhenLoaded = true; loadApps(); }   // pressed before the list was ready: opens in a moment
                else return false;
                return true;
            }
            default: {
                int i = gridStep(tile, tiles.size(), k);
                if (i < 0) { if (k != UP) return false; zone = CARD; return true; }
                tile = i;
                return true;
            }
        }
    }

    private void back() {
        if (screen() != MAIN) { play(Sounds.BACK); stack.remove(stack.size() - 1); show(); return; }
        if (zone == TILE) { play(Sounds.BACK); zone = CARD; focus(); return; }
        if (act.isHomeLaunch()) { play(Sounds.EDGE); return; }       // as Home there is nothing to go back to
        play(Sounds.BACK);
        ui.postDelayed(act::finish, 150);
    }

    /** The Home button while the dashboard is Home: back to the main row, on the last card. */
    void home() {
        if (wake()) return;
        if (ctlOpen) closeCtl(false);
        if (menuOpen) closeMenu(false);
        if (moving != null) putDown();
        play(Sounds.HOME);
        stack.clear();
        stack.add(MAIN);
        zone = CARD;
        show();
    }

    // ---- OK ----------------------------------------------------------------------------------------------------------------------

    private void ok() {
        switch (screen()) {
            case SETTINGS: setting(settings.get(setAt).id); return;
            case STATS: stat(statRows.get(statAt).id); return;
            case LIBRARY: toggleLibrary(); return;
        }
        switch (zone) {
            case NET:
                play(Sounds.SELECT);
                if (!act.open(apps.network())) toast("Network settings aren't available");
                break;
            case SET: play(Sounds.SELECT); systemSettings(); break;
            case CTL: openCtl(); break;
            case CONT: open(contApp); break;
            case CARD: open(row.get(index(row, card))); break;
            case TILE: if (tiles.get(tile) == libraryTile) openLibrary(); else open(tiles.get(tile)); break;
        }
    }

    private void systemSettings() { if (!act.open(new Intent(Settings.ACTION_SETTINGS))) toast("Settings isn't available"); }

    private void open(Apps.App a) {
        play(Sounds.SELECT);
        if (!act.open(apps.intent(a))) { toast(apps.builtIn(a.id) != null ? a.name + " isn't available on this box" : "That app isn't available"); return; }
        prefs.lastApp = apps.idFor(a.id);
        if (index(row, a.id) >= 0 && zone != TILE) prefs.lastCard = a.id;
        prefs.save();
    }

    // ---- hold-OK menu ---------------------------------------------------------------------------------------------------------------

    private void openMenu() {
        if (zone == SET) {                                         // held OK on Settings: the dashboard's own settings
            play(Sounds.SELECT);
            setAt = 0;
            push(SETTINGS);
            return;
        }
        boolean fromRow = zone == CARD;
        Apps.App a = fromRow ? row.get(index(row, card)) : tiles.get(tile);
        String id = fromRow ? a.id : apps.idFor(a.pkg);
        boolean myt = id.equals("myt");
        List<Views.Item> items = new ArrayList<>();
        items.add(new Views.Item(R.drawable.ms_open, "Open", () -> open(a)));
        if (!myt) items.add(prefs.pins.contains(id)
                ? new Views.Item(R.drawable.ms_minus, "Remove from main row", () -> unpin(id, a.name))
                : new Views.Item(R.drawable.ms_plus, "Add to main row", () -> pin(id, a.name)));
        if (fromRow && !myt && row.size() > 2) items.add(new Views.Item(R.drawable.ms_swap, "Move", () -> pickUp(id)));
        if (!fromRow) items.add(new Views.Item(R.drawable.ms_block, "Remove from All apps", () -> hide(a)));
        items.add(new Views.Item(R.drawable.ms_info, "App info", () -> {
            play(Sounds.SELECT);
            if (!act.open(apps.info(a.pkg))) toast("App info isn't available");
        }));

        menuOpen = true;
        menu.show(a.art.card(.6f, false), a.name, items);
        float h = menu.high();
        Ui.replace(menu, 640, (1080 - h) / 2, Views.Menu.W, h);
        menu.setPivotX(Ui.px(Views.Menu.W) / 2f);
        menu.setPivotY(Ui.px(h) / 2f);
        menuDim.setVisibility(VISIBLE);
        menu.setVisibility(VISIBLE);
        menu.animate().cancel();
        menu.setAlpha(0); menu.setScaleX(.96f); menu.setScaleY(.96f);
        anim(menu, 160, Ui.EASE_OUT).alpha(1).scaleX(1).scaleY(1).withLayer().start();
        play(Sounds.SELECT);
    }

    private void closeMenu(boolean sound) {
        menuOpen = false;
        menu.setVisibility(INVISIBLE);
        menuDim.setVisibility(INVISIBLE);
        if (sound) play(Sounds.BACK);
        focus();
    }

    private void menuKey(int k) {
        if (k == UP || k == DOWN) { if (menu.move(k == UP ? -1 : 1)) moved(); else blocked(); }
        else if (k == OK) { Runnable r = menu.item().run; closeMenu(false); r.run(); }
        else if (k == BACK) closeMenu(true);
        else blocked();
    }

    private void pin(String id, String name) {
        if (prefs.pins.size() >= Prefs.MAX_PINS) {
            play(Sounds.EDGE);
            toast("The main row is full (" + Prefs.MAX_PINS + " apps). Remove one first");
            return;
        }
        prefs.pins.add(id);
        rowChanged();
        play(Sounds.ON);
        toast(name + " added to the main row");
    }

    private void unpin(String id, String name) {
        prefs.pins.remove(id);
        rowChanged();
        play(Sounds.OFF);
        toast(name + " removed from the main row");
    }

    private void rowChanged() { prefs.save(); buildRow(); focus(); }

    private void hide(Apps.App a) {
        prefs.hidden.put(a.pkg, a.name);
        prefs.save();
        buildGrid();
        focus();
        applyPrefs();
        play(Sounds.OFF);
        toast(a.name + " removed from All apps. The App library puts it back");
    }

    // ---- Move -------------------------------------------------------------------------------------------------------------------------

    private void pickUp(String id) { moving = id; zone = CARD; card = id; play(Sounds.SELECT); focus(); }

    private void putDown() { moving = null; prefs.save(); }

    private void moveKey(int k) {
        if (k == OK || k == BACK) { putDown(); play(Sounds.SELECT); focus(); return; }
        int i = index(row, moving), j = i + (k == LEFT ? -1 : 1);
        if (k == UP || k == DOWN || j < 1 || j >= row.size()) { blocked(); return; }     // my.t keeps the first place
        int a = prefs.pins.indexOf(moving), b = prefs.pins.indexOf(row.get(j).id);
        java.util.Collections.swap(prefs.pins, a, b);
        buildRow();
        focus();
        moved();
    }

    // ---- control center ---------------------------------------------------------------------------------------------------------------

    private boolean ctlOpen;
    private Bitmap wall;
    private int backdrops;
    private final Runnable ctlTimer = this::refreshCtl;

    private void openCtl() {
        play(Sounds.SELECT);
        ctlOpen = true;
        ctl.first();
        refreshCtl();
        for (Ctl.Tile t : ctl.tiles) { t.animate().cancel(); t.setTag(null); }
        focusCtl();
        ctl.back().animate().cancel();
        ctl.panel.animate().cancel();
        ctl.back().setAlpha(0);
        ctl.panel.setAlpha(0);
        ctl.panel.setTranslationX(prefs.reduced ? 0 : Ui.px(60));
        ctl.setVisibility(VISIBLE);
        backdrop(() -> {
            anim(ctl.back(), 240, Ui.EASE_OUT).alpha(1).withEndAction(() -> { if (ctlOpen) track.setVisibility(INVISIBLE); }).start();   // covered now
            anim(ctl.panel, 360, Ui.SLIDE).alpha(1).translationX(0).withLayer().start();
        });
    }

    /** A small picture of the home screen as it is now, blurred and dimmed off the main thread. */
    private void backdrop(Runnable ready) {
        int n = ++backdrops;
        Bitmap b = Bitmap.createBitmap(480, 270, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        if (wall != null) c.drawBitmap(wall, null, new Rect(0, 0, 480, 270), new Paint(Paint.FILTER_BITMAP_FLAG));
        c.scale(480 / (1920 * Ui.s), 270 / (1080 * Ui.s));
        track.draw(c);
        work.execute(() -> {
            Bitmap done = Wall.blurred(b, Ctl.BLUR, Ctl.DIM, 0x06080C);
            ui.post(() -> {
                if (n != backdrops || !ctlOpen) return;                 // closed, or a newer one is coming
                ctl.backdrop(done);
                if (ready != null) ready.run();
            });
        });
    }

    private void closeCtl(boolean sound) {
        ctlOpen = false;
        backdrops++;
        ui.removeCallbacks(ctlTimer);
        if (screen() == MAIN) track.setVisibility(VISIBLE);
        anim(ctl.back(), 200, Ui.EASE_OUT).alpha(0).withEndAction(() -> { if (!ctlOpen) { ctl.setVisibility(INVISIBLE); ctl.backdrop(null); } }).start();
        anim(ctl.panel, 200, Ui.EASE_OUT).alpha(0).translationX(prefs.reduced ? 0 : Ui.px(60)).withLayer().start();
        if (sound) play(Sounds.BACK);
        focus();
    }

    private void focusCtl() {
        for (Ctl.Tile t : ctl.tiles) {
            boolean on = t == ctl.focused();
            t.focus(on);
            float k = on && !prefs.reduced ? 1.04f : 1;
            if (t.getTag() instanceof Float && (Float) t.getTag() == k) continue;
            t.setTag(k);
            anim(t, 160, Ui.EASE_OUT).scaleX(k).scaleY(k).withLayer().start();
        }
    }

    private int volume() { return audio.getStreamVolume(AudioManager.STREAM_MUSIC); }
    private boolean muted() { return audio.isStreamMute(AudioManager.STREAM_MUSIC); }
    private void adjust(int how) {
        try { audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, how, 0); } catch (SecurityException e) { toast("The box doesn't allow that now"); }
    }

    /** The connected Bluetooth speaker or headphones, or null. The audio system knows it; no Bluetooth permission needed. */
    private String speaker() {
        for (AudioDeviceInfo d : audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS))
            if (d.getType() == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP) return d.getProductName().toString();
        return null;
    }

    /** Every second while it's open: the remote's own volume keys go to the box, not to us. */
    private void refreshCtl() {
        ui.removeCallbacks(ctlTimer);
        if (!ctlOpen) return;
        if (running) ui.postDelayed(ctlTimer, 1000);
        int max = Math.max(1, audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)), v = volume();
        boolean mute = muted();
        ctl.tile("volume").set(mute || v == 0 ? R.drawable.ms_mute : R.drawable.ms_vol, "Volume",
                mute ? "Muted" : Math.round(v * 100f / max) + " %", mute ? Ctl.OFF : Ctl.ON, (float) v / max);
        String n = network(), bt = speaker();
        boolean off = n.equals("Offline");
        ctl.tile("net").set(netIcon(n), off ? "Network" : n, off ? "Offline" : "Connected", off ? Ctl.OFF : Ctl.BLUE, -1);
        ctl.tile("bluetooth").set(bt == null ? R.drawable.ms_bt : R.drawable.ms_bton, "Bluetooth", bt == null ? "No speaker" : bt, bt == null ? Ctl.OFF : Ctl.ON, -1);
        ctl.tile("sound").set(R.drawable.ms_note, "Key sounds", onOff(prefs.sound), prefs.sound ? Ctl.ON : Ctl.OFF, -1);
        ctl.tile("wall").set(R.drawable.ms_wall, "Wallpaper", note("wall"), Ctl.ON, -1);
        ctl.tile("dash").set(R.drawable.ms_dash, "Dashboard settings", "Clock, greeting, tiles and more", Ctl.OFF, -1);
    }

    private void ctlKey(int k) {
        if (k == BACK) { closeCtl(true); return; }
        String id = ctl.focused().id;
        if (k == OK) { ctlOk(id); refreshCtl(); return; }
        if (id.equals("volume") && (k == LEFT || k == RIGHT)) {
            int before = volume();
            boolean mute = muted();
            adjust(k == RIGHT ? AudioManager.ADJUST_RAISE : AudioManager.ADJUST_LOWER);
            if (volume() == before && muted() == mute) blocked(); else moved();
            refreshCtl();
            return;
        }
        if (!ctl.move(k)) { blocked(); return; }
        focusCtl();
        moved();
    }

    private void ctlOk(String id) {
        switch (id) {
            case "volume": {
                boolean was = muted();
                if (!was) play(Sounds.OFF);
                adjust(was ? AudioManager.ADJUST_UNMUTE : AudioManager.ADJUST_MUTE);
                if (was) play(Sounds.ON);
                break;
            }
            case "net":
                play(Sounds.SELECT);
                if (!act.open(apps.network())) toast("Network settings aren't available");
                break;
            case "bluetooth":                                     // this box has no Bluetooth screen, only one to pair something new
                play(Sounds.SELECT);
                if (!act.open(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS)) && (speaker() != null || !act.open(new Intent().setComponent(
                        new ComponentName("com.android.tv.settings", "com.android.tv.settings.accessories.AddAccessoryActivity"))))) systemSettings();
                break;
            case "dash":
                closeCtl(false);
                play(Sounds.SELECT);
                setAt = 0;
                push(SETTINGS);
                break;
            default: setting(id);                                 // Key sounds and Wallpaper: the same switches as in Dashboard settings
        }
    }

    // ---- idle dock and messages -----------------------------------------------------------------------------------------------------------

    private final Runnable idle = this::hideDock;
    private void armIdle() { ui.removeCallbacks(idle); ui.postDelayed(idle, IDLE_MS); }

    private void hideDock() {
        if (!running) return;
        if (screen() != MAIN || zone == TILE || ctlOpen || menuOpen || moving != null || okHold) { armIdle(); return; }
        dockHidden = true;
        float down = Ui.px(BOTTOM - rowY + (contApp == null ? 0 : 36 + cont.high()) + 260);
        anim(dock, 500, Ui.DOCK).translationY(down).start();
        anim(hint, 500, Ui.DOCK).translationY(Ui.px(60)).alpha(0).start();
        hideGlass();
    }

    /** true: this key was used up to bring the dock back. */
    private boolean wake() {
        armIdle();
        if (!dockHidden) return false;
        dockHidden = false;
        anim(dock, 500, Ui.DOCK).translationY(0).start();
        anim(hint, 500, Ui.DOCK).translationY(0).alpha(1).start();
        play(Sounds.MOVE);
        ui.postDelayed(() -> { if (!dockHidden && screen() == MAIN) focus(); }, ms(500));
        return true;
    }

    private final Runnable toastOff = this::hideToast;
    private void toast(String t) {
        toast.text(t);
        toast.setVisibility(VISIBLE);
        for (View v : hints) v.setVisibility(INVISIBLE);
        name.setVisibility(INVISIBLE);                           // the message takes the place of the selected app's name
        ui.removeCallbacks(toastOff);
        ui.postDelayed(toastOff, TOAST_MS);
    }
    private void hideToast() {
        ui.removeCallbacks(toastOff);
        toast.setVisibility(INVISIBLE);
        name.setVisibility(VISIBLE);
        for (View v : hints) v.setVisibility(VISIBLE);
    }

    // ---- All apps and the App library -------------------------------------------------------------------------------------------------------

    /** Reads the installed apps in the background; does nothing more if none was added, removed or updated. */
    private void loadApps() {
        if (loading) return;
        loading = true;
        String seen = appsSeen;
        float zoom = Views.Grid.zoomFor(prefs.cols);
        work.execute(() -> {
            String version = null;
            List<Apps.App> list = null;
            try {
                version = apps.version();
                if (!version.equals(seen)) {
                    list = apps.load();
                    for (Apps.App a : list) a.art.card(zoom, true);           // drawn now, so opening the drawer is instant
                }
            } catch (RuntimeException e) { list = null; }                     // tried again next time
            String v = version;
            List<Apps.App> l = list;
            ui.post(() -> { loading = false; if (l != null) appsLoaded(l, v); });
        });
    }

    private void appsLoaded(List<Apps.App> list, String version) {
        String at = zone == TILE && tile < tiles.size() ? tiles.get(tile).id : null, lib = libAt < all.size() ? all.get(libAt).id : null;
        all = list;
        appsSeen = version;
        early.clear();
        buildGrid();
        if (at != null) { int i = index(tiles, at); if (i >= 0) tile = i; }
        if (screen() == LIBRARY) { buildLibrary(); int i = index(all, lib); if (i >= 0) libAt = i; }
        if (moving != null && index(all, moving) < 0 && apps.builtIn(moving) == null) putDown();
        buildRow();
        applyPrefs();
        if (openWhenLoaded && screen() == MAIN && zone == CARD) go(DOWN);
        openWhenLoaded = false;
        focus();
    }

    private void buildGrid() {
        if (appsSeen == null) return;
        tiles = new ArrayList<>();
        for (Apps.App a : all) if (!prefs.hidden.containsKey(a.pkg)) tiles.add(a);
        tiles.add(libraryTile);
        tile = Math.min(tile, tiles.size() - 1);
        grid.build(tiles, prefs.cols);
    }

    private void openLibrary() {
        if (appsSeen == null) { loadApps(); toast("Reading the app list. Try again in a moment"); return; }
        play(Sounds.SELECT);
        libAt = 0;
        buildLibrary();
        push(LIBRARY);
    }

    private void buildLibrary() {
        library.build(all, prefs.cols);
        for (int i = 0; i < all.size(); i++) library.removed(i, prefs.hidden.containsKey(all.get(i).pkg));
        libAt = Math.max(0, Math.min(libAt, all.size() - 1));
    }

    private void toggleLibrary() {
        if (all.isEmpty()) return;
        Apps.App a = all.get(libAt);
        boolean back = prefs.hidden.remove(a.pkg) != null;
        if (!back) prefs.hidden.put(a.pkg, a.name);
        prefs.save();
        library.removed(libAt, !back);
        buildGrid();
        applyPrefs();
        play(back ? Sounds.ON : Sounds.OFF);
        toast(back ? a.name + " is back in All apps" : a.name + " removed from All apps");
    }

    // ---- settings -----------------------------------------------------------------------------------------------------------------------------

    // Material 3 Expressive, coloured from the wallpaper (Tone). The same page as in the preview: what the focused
    // setting does on the left, joined cards in groups on the right.

    private final List<Ui.Label> panelTitles = new ArrayList<>(), heads = new ArrayList<>();
    private final List<View> panelBacks = new ArrayList<>();
    private Views.Words settingInfo, statInfo;

    private FrameLayout panel(String title) {
        FrameLayout p = Ui.place(this, Ui.layer(act), 0, 0, 1920, 1080);
        p.setVisibility(INVISIBLE);
        panelBacks.add(Ui.place(p, new View(act), 0, 0, 1920, 1080));
        Ui.Css css = new Ui.Css(Ui.sans, 60, 0, Color.WHITE);
        panelTitles.add(Ui.place(p, new Ui.Label(act, css, false), 112, 68 + 38 - css.line / Ui.s / 2, 600, css.line / Ui.s + 4).text(title));
        return p;
    }

    private void buildSettings() {
        settingInfo = Ui.place(settingsPage, new Views.Words(act), 112, 168, 560, 300);
        statInfo = Ui.place(statsPage, new Views.Words(act), 112, 168, 560, 300);
        settingsList = list(settingsPage, settings, new Object[][] { { "General" },
                { "clock", "Clock format", R.drawable.ms_clock, Views.Setting.PLAIN }, { "sound", "Navigation sound", R.drawable.ms_note, Views.Setting.SWITCH },
                { "greet", "Greeting name", R.drawable.ms_greet, Views.Setting.SWITCH }, { "stats", "Stats line", R.drawable.ms_stats, Views.Setting.NEXT },
                { "Look" }, { "wall", "Wallpaper", R.drawable.ms_wall, Views.Setting.PLAIN }, { "frost", "Frosted glass", R.drawable.ms_frost, Views.Setting.SWITCH },
                { "motion", "Reduced motion", R.drawable.ms_motion, Views.Setting.SWITCH },
                { "Apps and Home" }, { "cols", "All apps: tiles per row", R.drawable.ms_cols, Views.Setting.PLAIN }, { "order", "Main row order", R.drawable.ms_swap, Views.Setting.NEXT },
                { "home", "Use as Home screen", R.drawable.ms_home, Views.Setting.SWITCH }, { "library", "App library", R.drawable.ms_library, Views.Setting.NEXT },
                { "This box" }, { "system", "System settings", R.drawable.ms_system, Views.Setting.NEXT } });
        more = Ui.place(settingsPage, new Views.More(act, .8f), 1262, 1022, 44, 44);
        list(statsPage, statRows, new Object[][] { { "Stats line" }, { "on", "Show under the clock", R.drawable.ms_show, Views.Setting.SWITCH },
                { "What it shows" }, { "cpu", "CPU", R.drawable.ms_cpu, Views.Setting.SWITCH }, { "mem", "Free memory", R.drawable.ms_mem, Views.Setting.SWITCH },
                { "storage", "Free storage", R.drawable.ms_storage, Views.Setting.SWITCH } });
    }

    private static final float LIST = 960;                      // height of the window onto the settings
    private float listEnd;

    /** rows: { group name } or { id, name, icon, kind }. */
    private FrameLayout list(FrameLayout page, List<Views.Setting> into, Object[][] rows) {
        FrameLayout window = Ui.window(Ui.place(page, new FrameLayout(act), 760, 56, Views.Setting.W, LIST), Views.Setting.W, LIST);
        FrameLayout list = new FrameLayout(act);
        Ui.Css css = new Ui.Css(Ui.sans, 28, 0, Color.WHITE);
        float y = 0;
        for (int i = 0; i < rows.length; i++) {
            Object[] o = rows[i];
            if (o.length == 1) {
                heads.add(Ui.place(list, new Ui.Label(act, css, false), 32, y + 30 - css.line / Ui.s / 2, 900, css.line / Ui.s + 4).text((String) o[0]));
                y += Views.Setting.HEAD;
                continue;
            }
            boolean last = i == rows.length - 1 || rows[i + 1].length == 1;
            Views.Setting v = Ui.place(list, new Views.Setting(act, (String) o[0], (String) o[1], (Integer) o[2], (Integer) o[3], rows[i - 1].length == 1, last),
                    0, y, Views.Setting.W, Views.Setting.H);
            v.y = y;
            into.add(v);
            y += Views.Setting.H + (last ? Views.Setting.FOOT : Views.Setting.GAP);
        }
        window.addView(list, new LayoutParams(Ui.px(Views.Setting.W), Ui.px(y)));
        if (page == settingsPage) listEnd = y;
        return list;
    }

    private void recolour() {
        for (View v : panelBacks) v.setBackgroundColor(204 << 24 | Tone.now.surface & 0xFFFFFF);      // the tint over the wallpaper, 80 %
        for (Ui.Label l : panelTitles) l.color(Tone.now.text);
        for (Ui.Label l : heads) l.color(Tone.now.primary);
        for (Views.Setting v : settings) v.invalidate();
        for (Views.Setting v : statRows) v.invalidate();
        settingInfo.invalidate();
        statInfo.invalidate();
    }

    /** What the left side of the page says (the same words as INFO in the preview's app.js). */
    private static String info(String id) {
        switch (id) {
            case "clock": return "Follow the box, or always show 24-hour or 12-hour time.";
            case "sound": return "Soft clicks when you move around and choose something.";
            case "greet": return "Shows your name in the greeting above the clock.";
            case "stats": return "Free memory, free storage and CPU under the clock.";
            case "wall": return "The picture behind everything. The colours of this page follow it.";
            case "frost": return "Blurs the wallpaper behind the row, buttons and menus.";
            case "motion": return "Things change at once instead of moving.";
            case "cols": return "More tiles in a row makes each tile smaller.";
            case "order": return "Pick up a card on the main row and move it.";
            case "home": return "The Home button opens this dashboard. Off brings Google TV back.";
            case "library": return "Every installed app. Put one back in All apps, or remove it.";
            case "system": return "Network, sound, accounts and everything else on the box.";
            case "on": return "One small line under the clock. It refreshes only while the dashboard is on screen.";
            case "cpu": return "How busy the processor is.";
            case "mem": return "Memory that apps can still use.";
            default: return "Space left for apps and their data.";
        }
    }

    private static String onOff(boolean b) { return b ? "On" : "Off"; }
    private boolean use24() { return prefs.clock.equals("system") ? DateFormat.is24HourFormat(act) : prefs.clock.equals("24"); }

    private void applyPrefs() {
        Views.Setting.still = prefs.reduced;
        for (Views.Setting v : settings) v.value(note(v.id), on(v.id), false);
        boolean noCpu = noCpu();
        for (Views.Setting v : statRows) {
            boolean no = noCpu && v.id.equals("cpu");
            v.value(no ? "Not available on this box" : "", !no && on(v.id), no);
        }
        tick();
        readStats();
        wallpaper();
    }

    /** Whether a settings switch is on. */
    private boolean on(String id) {
        switch (id) {
            case "sound": return prefs.sound;
            case "greet": return prefs.greet;
            case "frost": return prefs.frost;
            case "motion": return prefs.reduced;
            case "home": return act.homeEntryEnabled();
            case "on": return prefs.stats;
            case "cpu": return prefs.statCpu;
            case "mem": return prefs.statMem;
            case "storage": return prefs.statStorage;
            default: return false;
        }
    }

    /** The small line under a setting's name; a switch needs none. */
    private String note(String id) {
        switch (id) {
            case "sound": case "frost": case "motion": case "home": return "";
            case "greet": return prefs.greet ? prefs.greetName : "";
            case "cols": return prefs.cols + " per row";
            case "order": return "Move cards";
            case "library": return prefs.hidden.isEmpty() ? "Add or remove apps" : prefs.hidden.size() + " removed from All apps";
            case "system": return "Opens the box's own Settings";
            case "wall": return prefs.wall.equals("glow") ? "Red glow" : prefs.wall.equals("blue") ? "Liquid blue" : "Le Morne";
            case "stats": {
                if (!prefs.stats) return "Off";
                List<String> on = new ArrayList<>();
                if (prefs.statCpu) on.add("CPU");
                if (prefs.statMem) on.add("Memory");
                if (prefs.statStorage) on.add("Storage");
                return (on.isEmpty() ? "Nothing chosen" : String.join(", ", on));
            }
            default: return prefs.clock.equals("system") ? "Box setting (" + (use24() ? "24" : "12") + "-hour)" : prefs.clock + "-hour";
        }
    }

    private void setting(String id) {
        boolean on = true;
        switch (id) {
            case "clock":
                prefs.clock = prefs.clock.equals("system") ? "24" : prefs.clock.equals("24") ? "12" : "system";
                on = prefs.clock.equals("system");
                break;
            case "sound":
                if (prefs.sound) play(Sounds.OFF);                     // the last sound before muting
                prefs.sound = !prefs.sound;
                if (prefs.sound) play(Sounds.ON);
                prefs.save();
                applyPrefs();
                return;
            case "greet": on = prefs.greet = !prefs.greet; break;
            case "stats": play(Sounds.SELECT); statAt = 0; push(STATS); return;
            case "wall": prefs.wall = prefs.wall.equals("default") ? "glow" : prefs.wall.equals("glow") ? "blue" : "default"; break;
            case "frost": on = prefs.frost = !prefs.frost; break;
            case "motion": on = prefs.reduced = !prefs.reduced; glass.w = 0; break;     // the highlight changes size with it
            case "cols": prefs.cols = prefs.cols >= 7 ? 4 : prefs.cols + 1; buildGrid(); break;
            case "order": {
                if (row.size() < 2) { toast("Pin another app to the main row first"); return; }
                stack.clear();
                stack.add(MAIN);
                zone = CARD;
                card = row.get(1).id;
                show();
                pickUp(card);
                return;
            }
            case "home":
                on = act.setHomeEntryEnabled(!act.homeEntryEnabled());
                play(on ? Sounds.ON : Sounds.OFF);
                applyPrefs();
                toast(on ? "On: the Home button may now ask which Home to use" : "Off: Google TV is the Home screen again");
                return;
            case "library": openLibrary(); return;
            case "system": play(Sounds.SELECT); systemSettings(); return;
        }
        prefs.save();
        applyPrefs();
        play(on ? Sounds.ON : Sounds.OFF);
    }

    private void stat(String id) {
        boolean on;
        switch (id) {
            case "on": on = prefs.stats = !prefs.stats; break;
            case "cpu": on = prefs.statCpu = !prefs.statCpu; break;
            case "mem": on = prefs.statMem = !prefs.statMem; break;
            default: on = prefs.statStorage = !prefs.statStorage;
        }
        prefs.save();
        applyPrefs();
        play(on ? Sounds.ON : Sounds.OFF);
    }

    private String wallShown = "";
    private void wallpaper() {
        boolean frost = prefs.frost;
        String which = prefs.wall, want = which + frost;
        if (want.equals(wallShown)) return;
        wallShown = want;
        work.execute(() -> {
            Bitmap b = Wall.load(act, which), blur = frost && b != null ? Wall.blurred(b) : null;
            Tone tone = b == null ? Tone.now : Tone.of(b);
            ui.post(() -> {
                if (!want.equals(wallShown)) return;                    // changed again meanwhile
                Wall.setBlur(blur);
                act.wallpaper(b);
                wall = b;
                if (ctlOpen) backdrop(null);
                for (View v : new View[] { net, set, ctlButton, cont, tray, menu, toast }) v.invalidate();
                Tone.now = tone;
                recolour();
            });
        });
    }

    // ---- clock, network, stats ---------------------------------------------------------------------------------------------------------------------

    private final Runnable ticker = this::tickAgain;
    private void tickAgain() {
        tick();
        long now = System.currentTimeMillis();
        ui.postDelayed(ticker, Math.min(10000, 60000 - now % 60000 + 20));   // on the minute; at most 10 s late if the box's time is corrected
    }

    private void tick() {
        Calendar c = Calendar.getInstance();
        int h = c.get(Calendar.HOUR_OF_DAY), m = c.get(Calendar.MINUTE);
        boolean c24 = use24();
        String hello = h < 12 ? "GOOD MORNING" : h < 18 ? "GOOD AFTERNOON" : "GOOD EVENING";
        if (prefs.greet && !prefs.greetName.isEmpty()) hello += ", " + prefs.greetName.toUpperCase(Locale.UK);
        head.time(hello, String.format(Locale.UK, "%d:%02d", c24 ? h : (h + 11) % 12 + 1, m), c24 ? "" : h < 12 ? "AM" : "PM",
                new SimpleDateFormat("EEEE d MMMM", Locale.UK).format(c.getTime()).toUpperCase(Locale.UK));
        net.lead(netIcon(network()));
        if (net.text(network()) || net.getWidth() <= Ui.px(10)) placePills();
    }

    private static int netIcon(String n) { return n.equals("Wi-Fi") ? R.drawable.ms_wifi : n.equals("Offline") ? R.drawable.ms_offline : R.drawable.ms_eth; }

    /** Ethernet, Wi-Fi or Offline (a Wi-Fi network's name would need the location permission). */
    private String network() {
        try {
            NetworkInfo ni = ((ConnectivityManager) act.getSystemService(Context.CONNECTIVITY_SERVICE)).getActiveNetworkInfo();
            if (ni == null || !ni.isConnected()) return "Offline";
            return ni.getType() == ConnectivityManager.TYPE_ETHERNET ? "Ethernet" : ni.getType() == ConnectivityManager.TYPE_WIFI ? "Wi-Fi" : ni.getTypeName();
        } catch (RuntimeException e) { return "Network"; }
    }

    private int statReads;
    private boolean cpuSeen, reading;
    private long cpuTotal = -1, cpuIdle;
    private final Drawable[] statIcons = new Drawable[3];
    private final Runnable statTimer = this::readStats;
    private boolean noCpu() { return !cpuSeen && statReads >= 3; }

    /** Every few seconds, and only while the main screen is showing. */
    private void readStats() {
        ui.removeCallbacks(statTimer);
        if (!prefs.stats || !(prefs.statCpu || prefs.statMem || prefs.statStorage)) { head.stats(new Drawable[0], new String[0]); return; }
        if (!running || screen() == LIBRARY || screen() == SETTINGS) return;
        ui.postDelayed(statTimer, STATS_MS);
        if (reading) return;
        reading = true;
        work.execute(() -> {
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            ((ActivityManager) act.getSystemService(Context.ACTIVITY_SERVICE)).getMemoryInfo(mi);
            double gb = -1;
            try { gb = new StatFs(Environment.getDataDirectory().getPath()).getAvailableBytes() / 1e9; } catch (RuntimeException e) { /* left out */ }
            int cpu = cpu();
            double free = gb;
            ui.post(() -> { reading = false; showStats(cpu, mi.availMem >> 20, free); });
        });
    }

    private void showStats(int cpu, long mb, double gb) {
        boolean before = noCpu();
        statReads++;
        if (cpu >= 0) cpuSeen = true;
        if (before != noCpu()) for (Views.Setting v : statRows) if (v.id.equals("cpu")) v.value("Not available on this box", false, true);
        if (!prefs.stats) return;
        List<Drawable> icons = new ArrayList<>();
        List<String> text = new ArrayList<>();
        if (prefs.statCpu && cpu >= 0) { icons.add(statIcon(0, R.drawable.ms_cpu)); text.add("CPU " + cpu + "%"); }
        if (prefs.statMem) { icons.add(statIcon(1, R.drawable.ms_mem)); text.add(mb + " MB free"); }
        if (prefs.statStorage && gb >= 0) { icons.add(statIcon(2, R.drawable.ms_storage)); text.add(String.format(Locale.UK, "%.1f GB free", gb)); }
        head.stats(icons.toArray(new Drawable[0]), text.toArray(new String[0]));
    }

    private Drawable statIcon(int i, int res) {
        if (statIcons[i] == null) { statIcons[i] = act.getDrawable(res).mutate(); statIcons[i].setTint(Ui.white(.9f)); }
        return statIcons[i];
    }

    /** CPU % since the last call, or -1: Android 8 usually doesn't let an app read it. */
    private int cpu() {
        try (BufferedReader r = new BufferedReader(new FileReader("/proc/stat"))) {
            String[] f = r.readLine().trim().split("\\s+");               // cpu user nice system idle iowait irq softirq steal
            long total = 0, rest = Long.parseLong(f[4]) + Long.parseLong(f[5]);
            for (int k = 1; k < f.length && k <= 8; k++) total += Long.parseLong(f[k]);
            long t = total - cpuTotal, i = rest - cpuIdle;
            boolean first = cpuTotal < 0;
            cpuTotal = total; cpuIdle = rest;
            return first || t <= 0 ? -1 : (int) Math.round(100.0 * (t - i) / t);
        } catch (Exception e) { return -1; }
    }

    // ---- coming and going ----------------------------------------------------------------------------------------------------------------------------------

    void resume() {
        running = true;
        okDown = false;
        armIdle();
        ui.removeCallbacks(ticker);
        tickAgain();
        if (screen() == MAIN) placeContinue();                          // the app just left is now the one to continue
        focus();
        if (ctlOpen) refreshCtl();
        applyPrefs();                                                   // the box's 12/24-hour setting may have changed
        ui.postDelayed(this::loadApps, appsSeen == null ? 400 : 50);
    }

    /** Behind another app: no timers, no sound output, no work. */
    void pause() {
        running = false;
        okDown = false;
        endHold(false);
        ui.removeCallbacks(idle);
        ui.removeCallbacks(ticker);
        ui.removeCallbacks(statTimer);
        ui.removeCallbacks(ctlTimer);
        sounds.rest();
    }

    /** One line of facts for checks: adb shell dumpsys activity mu.harsh.myt.mockup */
    String state() {
        List<String> r = new ArrayList<>(), t = new ArrayList<>();
        for (Apps.App a : row) r.add(a.id);
        for (Apps.App a : tiles) t.add(a.id);
        return "MYT screen=" + new String[] { "main", "settings", "stats", "library" }[screen()]
                + " zone=" + new String[] { "net", "set", "cont", "card", "tile", "ctl" }[zone] + " card=" + card + " tile=" + tile
                + " setting=" + settings.get(setAt).id + " stat=" + statRows.get(statAt).id + " lib=" + libAt
                + " menu=" + (menuOpen ? menu.item().label.replace(' ', '_') : "-") + " moving=" + (moving == null ? "-" : moving)
                + " ctl=" + (ctlOpen ? ctl.focused().id : "-") + " vol=" + volume() + (muted() ? "m" : "")
                + " dock=" + (dockHidden ? "hidden" : "shown") + " cont=" + (contApp == null ? "-" : contApp.id)
                + " toast=" + (toast.getVisibility() == VISIBLE ? toast.shown().replace(' ', '_') : "-")
                + " row=" + String.join(",", r) + " tiles=" + String.join(",", t) + " gone=" + String.join(",", prefs.hidden.keySet())
                + " cols=" + prefs.cols + " clock=" + prefs.clock + " wall=" + prefs.wall + " frost=" + prefs.frost + " sound=" + prefs.sound
                + " motion=" + prefs.reduced + " greet=" + prefs.greet + " stats=" + prefs.stats + "/" + prefs.statCpu + "/" + prefs.statMem + "/" + prefs.statStorage
                + " home=" + act.isHomeLaunch() + " entry=" + act.homeEntryEnabled() + " running=" + running;
    }

    void close() { ui.removeCallbacksAndMessages(null); work.shutdownNow(); }

    @Override public boolean hasOverlappingRendering() { return false; }
}
