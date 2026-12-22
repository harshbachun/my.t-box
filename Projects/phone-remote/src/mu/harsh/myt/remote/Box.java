package mu.harsh.myt.remote;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;
import android.util.Base64;

import java.io.DataInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.math.BigInteger;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateCrtKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

import javax.crypto.Cipher;

/**
 * The connection to the TV box: a small ADB client (the box's network ADB, port 5555).
 * It runs res/raw/box.sh there, which presses keys on the box's own virtual keyboard: about 25 ms a press,
 * against 2 s for Android's "input" program on this box. The script answers "@" to every line.
 */
final class Box {
    static final int IDLE = 0, CONNECTING = 1, APPROVE = 2, READY = 3, UNREACHABLE = 4, NOT_PAIRED = 5, NO_ANSWER = 6;

    interface Listener { void onBox(int state); }

    static final String DEFAULT_HOST = "192.168.100.22";
    private static final int CNXN = 0x4e584e43, AUTH = 0x48545541, OPEN = 0x4e45504f, OKAY = 0x59414b4f,
            CLSE = 0x45534c43, WRTE = 0x45545257;
    private static final int LOCAL_ID = 1;
    private static final long TRUST_MS = 3_000;       // quiet for longer than this: check the line before using it

    /** All network work happens on this one thread, in order. */
    static final ScheduledExecutorService IO = Executors.newSingleThreadScheduledExecutor();
    private static final Box BOX = new Box();
    static Box get() { return BOX; }

    private volatile Listener listener;
    private volatile int state = IDLE;
    private volatile Link link;
    private volatile Socket waiting;                 // open while the TV is asking "Allow debugging?"
    private volatile long failedAt;

    void listen(Listener l) { listener = l; if (l != null) l.onBox(state); }
    private void set(int s) { if (s == state) return; state = s; Listener l = listener; if (l != null) l.onBox(s); }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("remote", Context.MODE_PRIVATE); }
    static String host(Context c) { return prefs(c).getString("host", DEFAULT_HOST); }

    /** Connect now. pair = may ask the TV to show its "Allow debugging?" question (only from the app's own screen). */
    void connect(Context c, boolean pair) {
        stopWaiting();
        IO.execute(() -> open(c.getApplicationContext(), pair));
    }

    void disconnect() { stopWaiting(); IO.execute(() -> { drop(); set(IDLE); }); }

    private void stopWaiting() {
        Socket s = waiting;
        if (s != null) try { s.close(); } catch (IOException ignored) { }
    }

    private ScheduledFuture<?> beat;                 // while a key is held (only touched on the IO thread)

    /** Press a key and keep it down until release(). The box lets go by itself if this phone goes quiet for a second. */
    void hold(Context c, Art.Key k) {
        if (k.isCommand()) { send(c, "X " + k.command, true, null); return; }
        send(c, "D " + k.command, true, null);
        IO.execute(() -> {
            stopBeat();
            beat = IO.scheduleAtFixedRate(() -> line("H"), 300, 300, TimeUnit.MILLISECONDS);
        });
    }

    void release() { IO.execute(() -> { stopBeat(); line("U"); }); }

    /** One short press. done gets READY, or what went wrong, once the box has it. */
    void tap(Context c, Art.Key k, Listener done) { send(c, (k.isCommand() ? "X " : "T ") + k.command, false, done); }

    private void stopBeat() { if (beat != null) { beat.cancel(false); beat = null; } }

    /** Only if still connected: never reconnects. */
    private void line(String s) {
        Link l = link;
        if (l != null && !l.closed) try { l.type(s); } catch (IOException e) { drop(); set(UNREACHABLE); }
    }

    private void send(Context context, String text, boolean pair, Listener done) {
        Context c = context.getApplicationContext();
        if (waiting != null) { if (done != null) done.onBox(NOT_PAIRED); return; }   // the TV is still asking
        long asked = SystemClock.elapsedRealtime();
        IO.execute(() -> {
            // Pressed while an earlier try was failing: drop it, so old presses never arrive in a burst.
            if (failedAt > asked) { if (done != null) done.onBox(state); return; }
            if (open(c, pair)) {
                line(text);
                Link l = link;
                if (l != null) {
                    int mine = l.sent;
                    IO.schedule(() -> {
                        if (l != link || l.done >= mine) return;
                        drop(); set(NO_ANSWER);
                        if (done != null) done.onBox(NO_ANSWER);
                    }, 8, TimeUnit.SECONDS);
                }
            }
            if (done != null) done.onBox(state);
        });
    }

    private boolean open(Context c, boolean pair) {
        if (link != null && !link.closed && (SystemClock.elapsedRealtime() - link.lastHeard < TRUST_MS || link.alive())) { set(READY); return true; }
        drop();
        set(CONNECTING);
        try {
            link = new Link(c, host(c), pair);
            set(READY);
            return true;
        } catch (NotPaired e) {
            set(NOT_PAIRED);
        } catch (Exception e) {
            android.util.Log.w("MytRemote", "connect: " + e);
            set(UNREACHABLE);
        }
        failedAt = SystemClock.elapsedRealtime();
        return false;
    }

    private void drop() { if (link != null) { link.close(); link = null; } }

    private static final class NotPaired extends IOException { }

    // ------------------------------------------------------------------ one connection
    private final class Link {
        final Socket socket = new Socket();
        final DataInputStream in;
        final OutputStream out;
        int remoteId;
        boolean mayWrite = true;                       // ADB: one unanswered write at a time
        volatile boolean closed;
        volatile int sent, done;
        volatile long lastHeard = SystemClock.elapsedRealtime();

        Link(Context c, String host, boolean pair) throws Exception {
            try {
                int colon = host.indexOf(':');
                socket.setTcpNoDelay(true);
                socket.connect(new InetSocketAddress(colon < 0 ? host : host.substring(0, colon),
                        colon < 0 ? 5555 : Integer.parseInt(host.substring(colon + 1))), 2500);
                socket.setSoTimeout(5000);
                in = new DataInputStream(socket.getInputStream());
                out = socket.getOutputStream();
                login(c, pair);
                send(OPEN, LOCAL_ID, 0, ("exec:" + script(c) + "\0").getBytes(StandardCharsets.UTF_8));
                while (true) {
                    Msg m = read();
                    if (m.cmd == OKAY && m.arg1 == LOCAL_ID) { remoteId = m.arg0; break; }
                    if (m.cmd == CLSE) throw new IOException("the box refused a shell");
                }
                socket.setSoTimeout(0);
            } catch (Exception e) {
                close();
                if (waiting != null) throw new NotPaired();     // refused, or nobody answered on the TV
                throw e;
            } finally { waiting = null; }
            Thread t = new Thread(this::listen, "box-reader");
            t.setDaemon(true);
            t.start();
        }

        private void login(Context c, boolean pair) throws Exception {
            KeyPair keys = keys(c);
            send(CNXN, 0x01000000, 4096, "host::\0".getBytes(StandardCharsets.UTF_8));
            boolean signed = false, asked = false;
            while (true) {
                Msg m = read();
                if (m.cmd == CNXN) return;
                if (m.cmd != AUTH || m.arg0 != 1) continue;
                if (!signed) {
                    signed = true;
                    send(AUTH, 2, 0, sign(keys, m.data));
                } else if (!pair) {
                    throw new NotPaired();
                } else if (!asked) {                   // new phone: the TV asks "Allow debugging?"
                    asked = true;
                    send(AUTH, 3, 0, publicKey(keys));
                    socket.setSoTimeout(90_000);
                    waiting = socket;
                    set(APPROVE);
                }
            }
        }

        synchronized void type(String command) throws IOException {
            long until = SystemClock.elapsedRealtime() + 3000;
            while (!mayWrite && !closed) {
                long left = until - SystemClock.elapsedRealtime();
                if (left <= 0) throw new IOException("the box stopped answering");
                try { wait(left); } catch (InterruptedException e) { throw new IOException(e); }
            }
            if (closed) throw new IOException("closed");
            mayWrite = false;
            sent++;
            send(WRTE, LOCAL_ID, remoteId, (command + "\n").getBytes(StandardCharsets.UTF_8));
        }

        /** A quick question to the box, so a dead line costs half a second instead of a lost press. */
        synchronized boolean alive() {
            try {
                type("H");
                long until = SystemClock.elapsedRealtime() + 500;
                for (long left; done < sent && !closed && (left = until - SystemClock.elapsedRealtime()) > 0; ) wait(left);
                return done >= sent && !closed;
            } catch (IOException | InterruptedException e) { return false; }
        }

        private void listen() {
            try {
                while (true) {
                    Msg m = read();
                    lastHeard = SystemClock.elapsedRealtime();
                    if (m.cmd == OKAY) synchronized (this) { mayWrite = true; notifyAll(); }
                    else if (m.cmd == WRTE) {
                        for (byte b : m.data) if (b == '@') done++;
                        synchronized (this) { notifyAll(); }
                        send(OKAY, LOCAL_ID, remoteId, new byte[0]);
                    } else if (m.cmd == CLSE) break;
                }
            } catch (IOException ignored) { }
            close();
        }

        void close() {
            closed = true;
            try { socket.close(); } catch (IOException ignored) { }
            synchronized (this) { notifyAll(); }
        }

        private void send(int cmd, int arg0, int arg1, byte[] data) throws IOException {
            int sum = 0;
            for (byte b : data) sum += b & 0xff;
            ByteBuffer b = ByteBuffer.allocate(24 + data.length).order(ByteOrder.LITTLE_ENDIAN);
            b.putInt(cmd).putInt(arg0).putInt(arg1).putInt(data.length).putInt(sum).putInt(~cmd).put(data);
            synchronized (out) { out.write(b.array()); out.flush(); }
        }

        private Msg read() throws IOException {
            byte[] head = new byte[24];
            in.readFully(head);
            ByteBuffer b = ByteBuffer.wrap(head).order(ByteOrder.LITTLE_ENDIAN);
            Msg m = new Msg();
            m.cmd = b.getInt(); m.arg0 = b.getInt(); m.arg1 = b.getInt();
            int n = b.getInt(); b.getInt();
            if (b.getInt() != ~m.cmd || n < 0 || n > 1 << 20) throw new IOException("not an ADB answer");
            m.data = new byte[n];
            in.readFully(m.data);
            return m;
        }
    }

    private static final class Msg { int cmd, arg0, arg1; byte[] data; }

    private static String script;
    private static String script(Context c) throws IOException {
        if (script == null) {
            StringBuilder b = new StringBuilder();
            try (java.io.BufferedReader r = new java.io.BufferedReader(new java.io.InputStreamReader(c.getResources().openRawResource(R.raw.box), StandardCharsets.UTF_8))) {
                for (String s; (s = r.readLine()) != null; ) if (!s.startsWith("#")) b.append(s).append('\n');
            }
            script = b.toString();
        }
        return script;
    }

    // ------------------------------------------------------------------ this phone's key
    private static KeyPair cached;
    /** Made once on this phone and kept in the app's private storage (never backed up). */
    private static KeyPair keys(Context c) throws Exception {
        if (cached == null) cached = loadKeys(c);
        return cached;
    }

    private static KeyPair loadKeys(Context c) throws Exception {
        File f = new File(c.getFilesDir(), "adbkey");
        if (f.exists()) {
            KeyFactory kf = KeyFactory.getInstance("RSA");
            RSAPrivateCrtKey priv = (RSAPrivateCrtKey) kf.generatePrivate(new PKCS8EncodedKeySpec(Files.readAllBytes(f.toPath())));
            return new KeyPair(kf.generatePublic(new java.security.spec.RSAPublicKeySpec(priv.getModulus(), priv.getPublicExponent())), priv);
        }
        KeyPairGenerator g = KeyPairGenerator.getInstance("RSA");
        g.initialize(2048);
        KeyPair k = g.generateKeyPair();
        File tmp = new File(c.getFilesDir(), "adbkey.tmp");
        try (FileOutputStream o = new FileOutputStream(tmp)) { o.write(k.getPrivate().getEncoded()); }
        if (!tmp.renameTo(f)) throw new IOException("can't save the key");
        return k;
    }

    private static byte[] sign(KeyPair k, byte[] token) throws Exception {
        byte[] sha1 = { 0x30, 0x21, 0x30, 0x09, 0x06, 0x05, 0x2b, 0x0e, 0x03, 0x02, 0x1a, 0x05, 0x00, 0x04, 0x14 };
        Cipher c = Cipher.getInstance("RSA/ECB/PKCS1Padding");
        c.init(Cipher.ENCRYPT_MODE, k.getPrivate());
        c.update(sha1);
        return c.doFinal(token);
    }

    /** Android's own public key format: word count, -1/n mod 2^32, n, 2^4096 mod n (little endian), exponent. */
    private static byte[] publicKey(KeyPair k) {
        RSAPrivateCrtKey p = (RSAPrivateCrtKey) k.getPrivate();
        BigInteger n = p.getModulus(), r32 = BigInteger.ONE.shiftLeft(32);
        ByteBuffer b = ByteBuffer.allocate(524).order(ByteOrder.LITTLE_ENDIAN);
        b.putInt(64).putInt(r32.subtract(n.modInverse(r32)).intValue());
        little(b, n);
        little(b, BigInteger.ONE.shiftLeft(4096).mod(n));
        b.putInt(p.getPublicExponent().intValue());
        return (Base64.encodeToString(b.array(), Base64.NO_WRAP) + " myt-remote@phone\0").getBytes(StandardCharsets.UTF_8);
    }

    private static void little(ByteBuffer b, BigInteger v) {
        byte[] big = v.toByteArray();
        for (int i = 0; i < 256; i++) b.put(i < big.length ? big[big.length - 1 - i] : 0);
    }
}
