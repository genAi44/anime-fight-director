#!/usr/bin/env python3
"""Synthesize anime-fight SFX (whoosh, hit, hitBig, block, clash, charge, beam) from manifest events. No assets needed."""
import json, sys, wave
import numpy as np
SR = 44100
man = json.load(open(sys.argv[1])); outp = sys.argv[2]
N = int((man["seconds"] + 1.0) * SR); mix = np.zeros(N)
rs = np.random.RandomState(7)
def env(n, a=.003, d=.2): t = np.arange(n) / SR; return np.minimum(1, t / a) * np.exp(-t / d)
def lp(x, k):  # one-pole lowpass
    y = np.zeros_like(x); s = 0
    for i, v in enumerate(x): s += k * (v - s); y[i] = s
    return y
def whoosh(dur=.28):
    n = int(dur * SR); x = rs.randn(n); t = np.linspace(0, 1, n); k = 0.02 + 0.5 * np.sin(np.pi * t) ** 2
    y = np.zeros(n); s = 0
    for i in range(n): s += k[i] * (x[i] - s); y[i] = s
    return y * np.sin(np.pi * t) ** 1.5 * 1.6
def thump(f0=150, f1=40, dur=.3, noise=.5):
    n = int(dur * SR); t = np.arange(n) / SR; f = f1 + (f0 - f1) * np.exp(-t * 28); ph = 2 * np.pi * np.cumsum(f) / SR
    return (np.sin(ph) * 1.0 + rs.randn(n) * noise * np.exp(-t * 40)) * env(n, .001, dur / 3)
def clang(dur=.5):
    n = int(dur * SR); t = np.arange(n) / SR; y = sum(np.sin(2 * np.pi * f * t) * np.exp(-t * d) for f, d in [(1180, 7), (2150, 9), (3310, 12)]); return y * .35 + thump(200, 60, .2) * .6
def charge(dur=1.2):
    n = int(dur * SR); t = np.arange(n) / SR; f = 90 + 700 * (t / dur) ** 2; ph = 2 * np.pi * np.cumsum(f) / SR
    return (np.sin(ph) + .4 * np.sign(np.sin(ph * .5)) * .3 + rs.randn(n) * .05) * np.minimum(1, t / .2) * .5
def beam(dur=1.0):
    n = int(dur * SR); t = np.arange(n) / SR; y = rs.randn(n) * .25 + np.sin(2 * np.pi * 70 * t) * .8 + np.sin(2 * np.pi * 140 * t + np.sin(t * 40)) * .4
    return y * np.minimum(1, t / .05) * np.minimum(1, (dur - t) / .2) * .8
def put(sig, at, g=1.0):
    i = int(at * SR); sig = sig[: max(0, N - i)]
    if i >= 0 and len(sig): mix[i:i + len(sig)] += sig * g
for e in man["events"]:
    at, ty = e["real"], e["type"]
    if ty == "whoosh": put(whoosh(), at, .45)
    elif ty == "hit": put(thump(), at, .95)
    elif ty == "hitBig": put(thump(120, 30, .5, .7), at, 1.1); put(thump(300, 80, .2, 1), at, .5)
    elif ty == "block": put(thump(260, 100, .15, 1), at, .6)
    elif ty == "clash": put(clang(), at, .9)
    elif ty == "charge": put(charge(e.get("dur", 1.2)), at, .6)
    elif ty == "beam": put(beam(e.get("dur", 1.0)), at, .6)
    elif ty == "land": put(thump(90, 30, .35, .3), at, .7)
pk = np.max(np.abs(mix)) or 1; mix = np.tanh(mix / pk * 1.6) * .9
w = wave.open(outp, "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype("<i2").tobytes()); w.close()
print("sfx ->", outp, f"({len(man['events'])} events)")
