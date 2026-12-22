"""Renders the dashboard's eight glass sounds to res/raw/*.wav.

The same instrument and the same tuned values as SOUNDS in ../mockup/app.js (which plays them live with Web Audio):
a short band-passed tap, a sine "glass body" and a faint partial at 2.76x. Only the +-2 % pitch variation is left to
the app, which varies the playback speed. Run it again after changing a value; needs nothing but Python 3.
"""
import math
import os
import random
import struct
import wave

RATE = 48000
MASTER = 0.5
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'res', 'raw')

# voice: f Hz, a level, d decay s, from start pitch ratio, g glide s, t delay s, p partial level
SOUNDS = {
    'move':   (0.35, [dict(f=2050, a=0.22, d=0.022, p=0.32)]),
    'hold':   (0.16, [dict(f=2400, a=0.12, d=0.011, p=0.22)]),
    'select': (0.27, [dict(f=992, a=0.18, d=0.049, frm=1.10, g=0.012, p=0.40), dict(f=1984, a=0.06, d=0.0195)]),
    'back':   (0.088, [dict(f=651, a=0.132, d=0.047, frm=1.40, g=0.055, p=0.14),
                       dict(f=325, a=0.055, d=0.0385, frm=1.40, g=0.055)]),
    'home':   (0.16, [dict(f=494, a=0.192, d=0.072, p=0.14), dict(f=247, a=0.072, d=0.066),
                      dict(f=741, a=0.16, d=0.096, t=0.036, p=0.14)]),
    'edge':   (0.12, [dict(f=520, a=0.18, d=0.030, frm=1.15, g=0.010)]),
    'on':     (0.25, [dict(f=1800, a=0.18, d=0.025, p=0.30), dict(f=2400, a=0.18, d=0.035, t=0.045, p=0.30)]),
    'off':    (0.25, [dict(f=2400, a=0.16, d=0.025, p=0.30), dict(f=1800, a=0.16, d=0.035, t=0.045, p=0.30)]),
}


def ramp(v0, v1, x):
    """Web Audio's exponentialRampToValueAtTime, x = 0..1."""
    return v0 * (v1 / v0) ** x


def tone(buf, t0, f, a, d, frm, g):
    phase, start = 0.0, int(round(t0 * RATE))
    for i in range(int(d * RATE)):
        t = i / RATE
        freq = ramp(f * frm, f, t / g) if t < g else f
        env = 0.0001 + (a - 0.0001) * t / 0.0015 if t < 0.0015 else ramp(a, 0.0001, (t - 0.0015) / (d - 0.0015))
        buf[start + i] += env * math.sin(phase)
        phase += 2 * math.pi * freq / RATE


def tap(buf, t0, noise, f, level):
    """White noise fading out over 6 ms, through a band-pass (Q 1.2, 0 dB peak) with its own fast fade."""
    w = 2 * math.pi * min(f * 1.1, 18000) / RATE
    alpha = math.sin(w) / (2 * 1.2)
    b0, a0, a1, a2 = alpha, 1 + alpha, -2 * math.cos(w), 1 - alpha
    x1 = x2 = y1 = y2 = 0.0
    start = int(round(t0 * RATE))
    for i in range(int(0.008 * RATE)):
        x = noise[i] if i < len(noise) else 0.0
        y = (b0 * x - b0 * x2 - a1 * y1 - a2 * y2) / a0
        x2, x1, y2, y1 = x1, x, y1, y
        buf[start + i] += y * ramp(level, 0.0001, min(1, i / RATE / 0.006))


def render(noise_level, voices):
    rng = random.Random(7)
    n = round(RATE * 0.006)
    noise = [(rng.random() * 2 - 1) * (1 - i / n) for i in range(n)]
    buf = [0.0] * int(0.2 * RATE)                    # a little silence after: very short clips can be dropped
    for i, v in enumerate(voices):
        t, f, a, d = v.get('t', 0), v['f'], v['a'], v['d']
        frm, g = v.get('frm', 1.04), v.get('g', 0.01)
        tap(buf, t, noise, f, noise_level * (0.5 if i else 1))
        tone(buf, t, f, a, d, frm, g)
        if v.get('p'):
            tone(buf, t, min(f * 2.76, 20000), a * v['p'], d * 0.55, frm, g)
    return [x * MASTER for x in buf]


def save(name, samples):
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b''.join(struct.pack('<h', max(-32767, min(32767, round(x * 32767)))) for x in samples))


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, (level, voices) in SOUNDS.items():
        s = render(level, voices)
        save('snd_' + name, s)
        print('%-7s peak %.3f  rms(first 50 ms) %.4f' % (
            name, max(map(abs, s)), math.sqrt(sum(x * x for x in s[:2400]) / 2400)))
    save('snd_silence', [0.0] * (RATE // 4))
