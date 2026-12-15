"""
Renders the coin toss's two sounds to WAV files for the app (no recording, no licence): the flick (a bright metallic
ping as the thumb sends the coin up, with a fading shimmer while it spins) and the landing (two quick metal clinks on
the ground and a short ring). Run: python3 scripts/make-toss-sounds.py
"""
import math
import random
import struct
import wave
from pathlib import Path

SR = 44100
OUT = Path(__file__).resolve().parent.parent / "assets" / "sounds"
random.seed(7)


def write(name, samples):
    peak = max(1e-6, max(abs(s) for s in samples))
    k = 0.85 / peak
    with wave.open(str(OUT / name), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, s * k)) * 32767)) for s in samples))


def ring(out, start, dur, partials, gain):
    """A struck metal disc: a few inharmonic partials, each decaying on its own."""
    n0 = int(start * SR)
    for i in range(int(dur * SR)):
        t = i / SR
        v = 0.0
        for f, a, d in partials:
            v += a * math.sin(2 * math.pi * f * t) * math.exp(-t / d)
        attack = min(1.0, t / 0.002)
        if n0 + i < len(out):
            out[n0 + i] += gain * attack * v


def tick(out, start, gain):
    n0 = int(start * SR)
    for i in range(int(0.006 * SR)):
        if n0 + i < len(out):
            out[n0 + i] += gain * (random.random() * 2 - 1) * (1 - i / (0.006 * SR))


COIN = [(2950, 1.0, 0.18), (4630, 0.55, 0.12), (6180, 0.35, 0.08), (8040, 0.2, 0.05)]

# The flick: thumb click, the ping, then a shimmer that flutters as the coin spins (about 0.9 s).
flick = [0.0] * int(0.95 * SR)
tick(flick, 0.0, 0.5)
ring(flick, 0.004, 0.9, COIN, 0.9)
for i in range(len(flick)):
    t = i / SR
    flick[i] *= 0.55 + 0.45 * (0.5 + 0.5 * math.sin(2 * math.pi * 14 * t))
write("toss-flick.wav", flick)

# The landing: two clinks close together (it bounces once) and a short settle.
land = [0.0] * int(0.7 * SR)
tick(land, 0.0, 0.7)
ring(land, 0.001, 0.5, [(f * 0.92, a, d * 0.7) for f, a, d in COIN], 1.0)
tick(land, 0.085, 0.4)
ring(land, 0.086, 0.45, [(f * 0.92, a, d * 0.5) for f, a, d in COIN], 0.5)
ring(land, 0.16, 0.5, [(f * 0.9, a, d * 0.9) for f, a, d in COIN[:2]], 0.18)
write("toss-land.wav", land)
print("wrote toss-flick.wav, toss-land.wav")
