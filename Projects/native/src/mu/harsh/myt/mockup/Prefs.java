package mu.harsh.myt.mockup;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Everything the dashboard remembers. Same names and defaults as the browser preview (app.js). */
final class Prefs {
    static final int MAX_PINS = 5;

    String clock = "system";                 // system, 24, 12
    boolean sound = true, greet = true, stats = false, statCpu = true, statMem = true, statStorage = true;
    boolean frost = true, reduced = false;
    String greetName = "Guest";
    String wall = "default";                 // default = Le Morne, blue = Liquid blue, glow = Red glow
    int cols = 4;
    final List<String> pins = new ArrayList<>(Arrays.asList("myt", "youtube", "netflix", "appletv"));
    final Map<String, String> hidden = new LinkedHashMap<>();   // package -> name, removed from All apps
    String lastCard = "myt";
    String lastApp = null;                   // the Continue button's app

    private final SharedPreferences sp;

    Prefs(Context c) {
        sp = c.getSharedPreferences("dash", Context.MODE_PRIVATE);
        String all = sp.getString("all", null);
        if (all != null) try { read(new JSONObject(all)); } catch (JSONException e) { /* keep the defaults */ }
    }

    void save() {
        try {
            JSONObject o = new JSONObject();
            o.put("clockMode", clock).put("sound", sound).put("greet", greet).put("greetName", greetName)
                    .put("stats", stats).put("statCpu", statCpu).put("statMem", statMem).put("statStorage", statStorage)
                    .put("wall", wall).put("photo", true).put("frost", frost).put("glass", true).put("reducedMotion", reduced).put("cols", cols)
                    .put("pins", new JSONArray(pins)).put("hidden", new JSONObject(hidden)).put("lastCard", lastCard);
            if (lastApp != null) o.put("lastApp", lastApp);
            sp.edit().putString("all", o.toString()).apply();
        } catch (JSONException e) { /* can't happen: plain strings and booleans */ }
    }

    private void read(JSONObject o) {
        clock = o.optString("clockMode", clock);
        if (!clock.equals("24") && !clock.equals("12")) clock = "system";
        sound = o.optBoolean("sound", sound);
        greet = o.optBoolean("greet", greet);
        greetName = o.optString("greetName", greetName);
        stats = o.optBoolean("stats", stats);
        statCpu = o.optBoolean("statCpu", statCpu);
        statMem = o.optBoolean("statMem", statMem);
        statStorage = o.optBoolean("statStorage", statStorage);
        String w = o.optString("wall");
        // Settings from before the Le Morne photo (3.4) switch to it once; after that your choice stays.
        wall = o.has("photo") && (w.equals("glow") || w.equals("blue")) ? w : "default";
        // Settings from before 3.5 get Frosted glass once; after that your choice stays.
        frost = !o.has("glass") || o.optBoolean("frost", frost);
        reduced = o.optBoolean("reducedMotion", reduced);
        cols = Math.max(4, Math.min(7, o.optInt("cols", cols)));
        readPins(o.optJSONArray("pins"));
        readHidden(o.optJSONObject("hidden"));
        lastCard = o.optString("lastCard", lastCard);
        lastApp = o.has("lastApp") ? o.optString("lastApp") : lastApp;
    }

    private void readPins(JSONArray a) {
        if (a == null) return;
        pins.clear();
        pins.add("myt");                       // always first
        for (int i = 0; i < a.length(); i++) {
            String id = a.optString(i, "");
            if (!id.isEmpty() && !pins.contains(id) && pins.size() < MAX_PINS) pins.add(id);
        }
    }

    private void readHidden(JSONObject h) {
        if (h == null) return;
        hidden.clear();
        for (Iterator<String> it = h.keys(); it.hasNext(); ) { String k = it.next(); hidden.put(k, h.optString(k, k)); }
    }

    // ---- once, after updating from 2.x: its settings were kept by the web page ------------------------

    boolean needsImport() { return !sp.getBoolean("imported", false) && sp.getInt("importTries", 0) < 3; }
    void importStarted() { sp.edit().putInt("importTries", sp.getInt("importTries", 0) + 1).apply(); }
    void skipImport() { sp.edit().putBoolean("imported", true).apply(); }

    /** store: the page's localStorage as one JSON object of strings. */
    void importWeb(String store) throws JSONException {
        JSONObject s = new JSONObject(store);
        String p = s.optString("mytMockupPrefs", "");
        if (!p.isEmpty()) read(new JSONObject(p));
        String pinsText = s.optString("mytPins", ""), hiddenText = s.optString("mytHidden", "");
        if (!pinsText.isEmpty()) readPins(new JSONArray(pinsText));
        if (!hiddenText.isEmpty()) readHidden(new JSONObject(hiddenText));
        String card = s.optString("mytLastCard", "");
        if (card.startsWith("dash:card:")) lastCard = card.substring(10);
        String app = s.optString("mytLastApp", "");
        if (!app.isEmpty()) lastApp = app;
        save();
        skipImport();
    }
}
