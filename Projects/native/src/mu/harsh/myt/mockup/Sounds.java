package mu.harsh.myt.mockup;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;

/**
 * The glass navigation sounds (rendered by make-sounds.py from the preview's tuned values).
 * Everything runs on its own thread: starting a sound can take a few milliseconds, which would cost frames.
 */
final class Sounds {
    static final int MOVE = 0, HOLD = 1, SELECT = 2, BACK = 3, HOME = 4, EDGE = 5, ON = 6, OFF = 7;
    private static final int[] RES = { R.raw.snd_move, R.raw.snd_hold, R.raw.snd_select, R.raw.snd_back,
            R.raw.snd_home, R.raw.snd_edge, R.raw.snd_on, R.raw.snd_off };
    /** The audio output is kept awake this long after a key, so the next sound starts at once. */
    private static final long AWAKE_MS = 15000;

    private final HandlerThread thread = new HandlerThread("glass-sounds");
    private final Handler h;
    private SoundPool pool;
    private final int[] ids = new int[RES.length];
    private int silence, awake;              // awake: the silent loop's stream, 0 = off
    private long lastRepeat;
    private final Runnable sleep = this::stopLoop;

    Sounds(Context c) {
        Context app = c.getApplicationContext();
        thread.start();
        h = new Handler(thread.getLooper());
        h.post(() -> {
            pool = new SoundPool.Builder().setMaxStreams(6).setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)          // follows the TV volume, as in 2.x
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build();
            for (int i = 0; i < RES.length; i++) ids[i] = pool.load(app, RES[i], 1);
            silence = pool.load(app, R.raw.snd_silence, 1);
        });
    }

    void play(int kind) {
        if (kind == MOVE || kind == HOLD || kind == EDGE) {      // repeatable sounds: no machine-gun clicks
            long now = SystemClock.uptimeMillis();
            if (now - lastRepeat < 28) return;
            lastRepeat = now;
        }
        h.post(() -> {
            if (pool == null) return;
            if (awake == 0) awake = pool.play(silence, 0f, 0f, 1, -1, 1f);
            h.removeCallbacks(sleep);
            h.postDelayed(sleep, AWAKE_MS);
            pool.play(ids[kind], 1f, 1f, 0, 0, 1f + (float) (Math.random() - .5) * .04f);   // +-2 %: repeats feel natural
        });
    }

    /** Behind another app: let go of the audio output. */
    void rest() { h.removeCallbacks(sleep); h.postDelayed(sleep, 400); }

    private void stopLoop() {
        if (pool != null && awake != 0) pool.stop(awake);
        awake = 0;
    }

    void release() {
        h.post(() -> { if (pool != null) pool.release(); pool = null; });
        thread.quitSafely();
    }
}
