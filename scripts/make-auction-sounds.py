"""
Renders the auction room's sounds to WAV files for the app, from the same
recipes the website plays live in the browser (tapturf-next/components/auction/sound.ts:
tone, knock and playSound). The browser makes them with Web Audio; a phone
plays files, so they are made once here. Run: python3 scripts/make-auction-sounds.py
"""
import math
import random
import struct
import wave
from pathlib import Path

SR = 44100
OUT = Path(__file__).resolve().parent.parent / "assets" / "sounds"


def buf(seconds):
    return [0.0] * int(SR * seconds)


def osc(kind, phase):
    p = phase % 1.0
    if kind == "sine":
        return math.sin(2 * math.pi * p)
    if kind == "square":
        return 1.0 if p < 0.5 else -1.0
    if kind == "triangle":
        return 4 * abs(p - 0.5) - 1
    raise ValueError(kind)


def env(t, dur, gain):
    """Web Audio: 0.0001 -> gain over 8 ms, then exponentially down to 0.0001 at dur."""
    if t < 0 or t > dur:
        return 0.0
    if t < 0.008:
        return 0.0001 * (gain / 0.0001) ** (t / 0.008)
    return gain * (0.0001 / gain) ** ((t - 0.008) / max(1e-6, dur - 0.008))


def tone(out, at, f0, f1, dur, gain, kind="sine"):
    f1 = max(20, f1)
    phase = 0.0
    start = int(at * SR)
    for i in range(int((dur + 0.02) * SR)):
        t = i / SR
        f = f0 * (f1 / f0) ** min(1.0, t / dur)
        phase += f / SR
        j = start + i
        if j < len(out):
            out[j] += osc(kind, phase) * env(t, dur, gain)


def knock(out, at, gain, rng):
    """Filtered noise burst (band pass 900 Hz, Q 0.9) over a low thump, as the website's knock()."""
    n = int(SR * 0.09)
    noise = [(rng.random() * 2 - 1) * (1 - i / n) ** 3 for i in range(n)]
    w0 = 2 * math.pi * 900 / SR
    alpha = math.sin(w0) / (2 * 0.9)
    b0, b1, b2 = alpha, 0.0, -alpha
    a0, a1, a2 = 1 + alpha, -2 * math.cos(w0), 1 - alpha
    x1 = x2 = y1 = y2 = 0.0
    start = int(at * SR)
    for i, x in enumerate(noise):
        y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
        x2, x1, y2, y1 = x1, x, y1, y
        if start + i < len(out):
            out[start + i] += y * gain
    tone(out, at, 190, 70, 0.16, gain * 0.9, "triangle")


def write(name, out):
    peak = max(1e-9, max(abs(s) for s in out))
    scale = min(1.0, 0.95 / peak)
    with wave.open(str(OUT / f"{name}.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, s * scale)) * 32767)) for s in out))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    rng = random.Random(7)
    t = 0.01
    o = buf(0.8)
    knock(o, t, 0.7, rng); knock(o, t + 0.2, 0.7, rng); knock(o, t + 0.52, 1, rng)
    write("gavel", o)
    o = buf(1.0)
    knock(o, t, 1, rng)
    for i, f in enumerate([523.25, 659.25, 783.99, 1046.5]):
        tone(o, t + 0.18 + i * 0.11, f, f, 0.5 if i == 3 else 0.16, 0.22, "triangle")
    write("sold", o)
    o = buf(0.9)
    knock(o, t, 0.8, rng)
    tone(o, t + 0.16, 330, 220, 0.28, 0.2, "sine")
    tone(o, t + 0.42, 247, 165, 0.42, 0.2, "sine")
    write("unsold", o)
    o = buf(0.13)
    tone(o, t, 880, 1320, 0.09, 0.16, "square")
    write("bid", o)
    o = buf(0.08)
    tone(o, t, 1000, 1000, 0.045, 0.12, "sine")
    write("tick", o)
    o = buf(0.4)
    tone(o, t, 392, 392, 0.12, 0.16, "triangle")
    tone(o, t + 0.12, 587.33, 587.33, 0.22, 0.16, "triangle")
    write("open", o)


if __name__ == "__main__":
    main()
