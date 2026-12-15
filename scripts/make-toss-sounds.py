"""
Renders the coin toss's two sounds to WAV files for the app, copying the website's own toss sound
(tapturf-next components/tools/tossSound.ts and its use in tossPlayer.ts; his ask, 15 Dec 2026: "Toss's sound is not
right, can you copy webapp's?"). The website makes them live with Web Audio; this does the same maths offline:

  click(freq, vol): 25 ms of white noise fading as (1 - t)^3, through a band-pass (Q 0.9) at freq, times vol.
  ting(vol): five sine partials at 2280 Hz x (1, 1.73, 2.32, 3.17, 4.08), levels (1, .5, .34, .2, .12) x 0.22, each
             rising exponentially from 0.0001 in 4 ms then falling exponentially to 0.0001 by its decay
             (.95, .62, .46, .30, .20 s), all times vol, plus click(3400, vol x 0.35).

  The flick (as the thumb lets go): click(5200, 0.12).
  The landing: ting(0.5) at 0, ting(0.14) at 0.2 s, ting(0.05) at 0.32 s.

Both files share one scale, so the flick stays as soft next to the landing as on the website.
Run: python3 scripts/make-toss-sounds.py
"""
import math
import random
import struct
import wave
from pathlib import Path

SR = 44100
OUT = Path(__file__).resolve().parent.parent / "assets" / "sounds"
random.seed(7)


def bandpass(x, freq, q):
    """Web Audio's band-pass (RBJ cookbook, 0 dB peak gain)."""
    w0 = 2 * math.pi * freq / SR
    alpha = math.sin(w0) / (2 * q)
    a0 = 1 + alpha
    b0, b1, b2 = alpha / a0, 0.0, -alpha / a0
    a1, a2 = -2 * math.cos(w0) / a0, (1 - alpha) / a0
    y = []
    x1 = x2 = y1 = y2 = 0.0
    for v in x:
        o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, v, y1, o
        y.append(o)
    return y


def click(out, start, freq, vol):
    n = int(SR * 0.025)
    noise = [(random.random() * 2 - 1) * (1 - i / n) ** 3 for i in range(n)]
    # let the filter ring out a little past the burst
    shaped = bandpass(noise + [0.0] * int(SR * 0.02), freq, 0.9)
    n0 = int(start * SR)
    for i, v in enumerate(shaped):
        if n0 + i < len(out):
            out[n0 + i] += vol * v


PARTIALS = [(1, 1, 0.95), (1.73, 0.5, 0.62), (2.32, 0.34, 0.46), (3.17, 0.2, 0.3), (4.08, 0.12, 0.2)]


def env(t, peak, d):
    """exponentialRampToValueAtTime 0.0001 -> peak over 4 ms, then peak -> 0.0001 by d."""
    lo = 0.0001
    if t < 0.004:
        return lo * (peak / lo) ** (t / 0.004)
    if t < d:
        return peak * (lo / peak) ** ((t - 0.004) / (d - 0.004))
    return 0.0


def ting(out, start, vol):
    n0 = int(start * SR)
    for r, a, d in PARTIALS:
        f = 2280 * r
        for i in range(int((d + 0.05) * SR)):
            t = i / SR
            if n0 + i < len(out):
                out[n0 + i] += vol * env(t, a * 0.22, d) * math.sin(2 * math.pi * f * t)
    click(out, start, 3400, vol * 0.35)


flick = [0.0] * int(0.08 * SR)
click(flick, 0.0, 5200, 0.12)

land = [0.0] * int(1.35 * SR)
ting(land, 0.0, 0.5)
ting(land, 0.2, 0.14)
ting(land, 0.32, 0.05)

# One scale for both, so they keep the website's balance.
peak = max(1e-6, max(abs(s) for s in flick + land))
k = 0.89 / peak


def write(name, samples):
    with wave.open(str(OUT / name), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, s * k)) * 32767)) for s in samples))


write("toss-flick.wav", flick)
write("toss-land.wav", land)
print("wrote toss-flick.wav, toss-land.wav; scale", round(k, 2), "flick peak", round(max(abs(s) for s in flick) * k, 3))
