"""Synthesize the underscore + SFX and mix them with the timed voiceover.

Outputs:
  public/audio/mix_raw.wav      (pre-master stereo mix)
  public/audio/mix_master.wav   (-14 LUFS mastered stereo mix)
"""
import json
import math
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
FFMPEG = ROOT / "node_modules" / "ffmpeg-static" / "ffmpeg.exe"
AUDIO = ROOT / "public" / "audio"
VO_DIR = AUDIO / "vo"
TREND_DIR = AUDIO / "trend"
SR = 48000
DUR = 44.80
N = int(round(SR * DUR))
rng = np.random.default_rng(20261224)

# Score/SFX cues below stay authored on the original semantic 44.8s clock.
# Map every event start onto the revised opening-huss timeline.
_ANCHORS = json.loads((ROOT / "public" / "retime.json").read_text(encoding="utf-8"))["anchors"]


def old_to_new(x):
    if x <= _ANCHORS[0]["old"]:
        return _ANCHORS[0]["new"]
    if x >= _ANCHORS[-1]["old"]:
        return _ANCHORS[-1]["new"]
    for a, b in zip(_ANCHORS, _ANCHORS[1:]):
        if x <= b["old"]:
            p = (x - a["old"]) / (b["old"] - a["old"])
            return a["new"] + p * (b["new"] - a["new"])
    return _ANCHORS[-1]["new"]


def t_axis(dur):
    return np.arange(int(round(dur * SR)), dtype=np.float64) / SR


def fft_filter(x, low=None, high=None):
    x = np.asarray(x, dtype=np.float64)
    n = len(x)
    spec = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    mask = np.ones_like(f)
    if low:
        mask *= 1.0 / (1.0 + (low / np.maximum(f, 1e-6)) ** 4)
    if high:
        mask *= 1.0 / (1.0 + (f / high) ** 4)
    return np.fft.irfft(spec * mask, n)


def fade_edges(x, attack=0.005, release=0.02):
    x = x.copy()
    a = min(len(x), int(attack * SR))
    r = min(len(x), int(release * SR))
    if a > 0:
        x[:a] *= np.linspace(0, 1, a) ** 1.5
    if r > 0:
        x[-r:] *= np.linspace(1, 0, r) ** 1.5
    return x


def add(buf, start, sig, gain=1.0, pan=0.0, warp=True):
    """Add mono signal into stereo buffer at start seconds (old clock by default)."""
    if warp:
        start = old_to_new(start)
    i = int(round(start * SR))
    if i >= len(buf):
        return
    if i < 0:
        sig = sig[-i:]
        i = 0
    n = min(len(sig), len(buf) - i)
    if n <= 0:
        return
    angle = (pan + 1.0) * math.pi / 4.0
    buf[i : i + n, 0] += sig[:n] * gain * math.cos(angle)
    buf[i : i + n, 1] += sig[:n] * gain * math.sin(angle)


def add_center(buf, start, sig, gain=1.0, warp=True):
    if warp:
        start = old_to_new(start)
    i = int(round(start * SR))
    if i >= len(buf):
        return
    if i < 0:
        sig = sig[-i:]
        i = 0
    n = min(len(sig), len(buf) - i)
    if n > 0:
        buf[i : i + n, 0] += sig[:n] * gain
        buf[i : i + n, 1] += sig[:n] * gain


def midi(note):
    return 440.0 * 2 ** ((note - 69) / 12.0)


# ---------- Instruments ----------
def make_kick(dur=0.36, punch=1.0):
    t = t_axis(dur)
    freq = 43 + 105 * np.exp(-t / 0.035)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    body = np.sin(phase) * np.exp(-t / 0.14)
    click = rng.standard_normal(len(t)) * np.exp(-t / 0.004) * 0.14
    return fade_edges((body + click) * punch, 0.001, 0.03)


def make_snare(dur=0.22):
    t = t_axis(dur)
    noise = rng.standard_normal(len(t))
    noise = fft_filter(noise, 1100, 5500)
    body = np.sin(2 * np.pi * 185 * t) * np.exp(-t / 0.055) * 0.45
    env = np.exp(-t / 0.075)
    return fade_edges((noise * 0.9 * env + body), 0.001, 0.02)


def make_hat(pool, idx, dur=0.055):
    i0 = (idx * 977) % (len(pool) - int(dur * SR) - 1)
    x = pool[i0 : i0 + int(dur * SR)].copy()
    t = t_axis(dur)
    x *= np.exp(-t / 0.017)
    return fade_edges(x, 0.0005, 0.008)


def make_bass(freq, dur=0.24):
    t = t_axis(dur)
    sig = np.sin(2 * np.pi * freq * t)
    sig += 0.34 * np.sin(2 * np.pi * 2 * freq * t) * np.exp(-t / 0.10)
    sig += 0.12 * np.sin(2 * np.pi * 3 * freq * t) * np.exp(-t / 0.07)
    env = (1 - np.exp(-t / 0.008)) * np.exp(-t / 0.19)
    return fade_edges(sig * env, 0.003, 0.025)


def make_pluck(freq, dur=0.26, bright=0.22):
    t = t_axis(dur)
    sig = np.sin(2 * np.pi * freq * t)
    sig += 0.35 * np.sin(2 * np.pi * 2 * freq * t) * np.exp(-t / 0.09)
    sig += bright * np.sin(2 * np.pi * 3 * freq * t) * np.exp(-t / 0.05)
    env = (1 - np.exp(-t / 0.004)) * np.exp(-t / 0.11)
    return fade_edges(sig * env, 0.002, 0.04)


def make_piano(freq, dur=1.9, bright=0.22, detune=0.0):
    """Felt-piano voice: soft hammer, mellow partials and a long natural decay."""
    t = t_axis(dur)
    w = 2 * np.pi * freq * (1.0 + detune) * t
    sig = np.sin(w)
    sig += 0.42 * np.sin(2 * w + 0.2) * np.exp(-t / 0.72)
    sig += 0.22 * bright * np.sin(3 * w + 0.5) * np.exp(-t / 0.36)
    sig += 0.10 * bright * np.sin(4 * w + 0.1) * np.exp(-t / 0.17)
    sig += 0.05 * bright * np.sin(5 * w) * np.exp(-t / 0.08)
    hammer = fft_filter(rng.standard_normal(len(t)), 420, 2400) * np.exp(-t / 0.011) * 0.055
    env = (1 - np.exp(-t / 0.006)) * np.exp(-t / (dur * 0.52))
    return fade_edges((sig + hammer) * env, 0.002, min(0.22, dur * 0.28))


def make_bell(freq, dur=1.2, shimmer=0.35):
    t = t_axis(dur)
    sig = np.sin(2 * np.pi * freq * t)
    sig += 0.45 * np.sin(2 * np.pi * freq * 2.01 * t) * np.exp(-t / 0.25)
    sig += shimmer * np.sin(2 * np.pi * freq * 3.02 * t) * np.exp(-t / 0.11)
    sig += 0.18 * np.sin(2 * np.pi * freq * 4.09 * t) * np.exp(-t / 0.06)
    env = np.exp(-t / 0.42) * (1 - np.exp(-t / 0.003))
    return fade_edges(sig * env, 0.002, 0.08)


def make_pad(freqs, dur, attack=0.35, release=0.55, bright=1.0):
    t = t_axis(dur)
    sig = np.zeros_like(t)
    for f in freqs:
        for det, w in [(-0.006, 0.32), (0.0, 0.5), (0.005, 0.3)]:
            ph = 2 * np.pi * f * (1 + det) * t
            sig += w * (
                np.sin(ph)
                + 0.28 * bright * np.sin(2 * ph + 0.4)
                + 0.12 * bright * np.sin(3 * ph + 1.1)
            )
    sig /= max(1, len(freqs)) * 1.5
    env = np.ones_like(t)
    a = min(len(t), int(attack * SR))
    r = min(len(t), int(release * SR))
    env[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    env[-r:] *= np.cos(np.linspace(0, np.pi / 2, r)) ** 2
    lfo = 1 + 0.03 * np.sin(2 * np.pi * 0.21 * t + 0.3)
    return sig * env * lfo


def make_riser(dur, start_f=350, end_f=1600, noise_mix=0.55):
    t = t_axis(dur)
    u = t / max(dur, 1e-6)
    freq = start_f * (end_f / start_f) ** (u ** 1.4)
    ph = 2 * np.pi * np.cumsum(freq) / SR
    tone = np.sin(ph) * 0.22 + 0.12 * np.sin(2.01 * ph)
    noise = rng.standard_normal(len(t))
    noise = fft_filter(noise, 500, 8000)
    env = (u ** 2.2) * (1 - np.exp(-(1 - u) / 0.02))
    return fade_edges((tone + noise_mix * noise * 0.5) * env, 0.02, 0.01)


def make_whoosh(dur=0.32, intensity=0.7):
    t = t_axis(dur)
    u = t / dur
    env = np.sin(np.pi * u) ** 1.6
    noise = rng.standard_normal(len(t))
    # sweep-like shaping by mixing low, band and high noise with different envelopes
    low = fft_filter(noise, 130, 520)
    band = fft_filter(noise, 500, 2300)
    high = fft_filter(noise, 2400, 8500)
    sig = low * (1 - u) * 1.2 + band * np.sin(np.pi * u) * 1.0 + high * (u ** 1.5) * 0.9
    return fade_edges(sig * env * intensity, 0.01, 0.04)


def make_impact(dur=1.6, strength=1.0):
    t = t_axis(dur)
    freq = 36 + 65 * np.exp(-t / 0.11)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    sub = np.sin(phase) * np.exp(-t / 0.45) * 1.0
    crash = fft_filter(rng.standard_normal(len(t)), 1400, 9500)
    crash *= np.exp(-t / 0.34) * 0.55
    body = np.sin(2 * np.pi * 75 * t) * np.exp(-t / 0.16) * 0.4
    return fade_edges((sub + crash + body) * strength, 0.001, 0.25)


def make_crowd(dur=2.0, intensity=1.0):
    t = t_axis(dur)
    raw = rng.standard_normal(len(t))
    band = fft_filter(raw, 650, 3200)
    band2 = fft_filter(rng.standard_normal(len(t)), 1200, 4800)
    # wobbly cheer texture
    mod = 0.62 + 0.22 * np.sin(2 * np.pi * 3.1 * t + 0.4) + 0.16 * np.sin(2 * np.pi * 5.7 * t + 1.2)
    env = (1 - np.exp(-t / 0.12)) * np.exp(-t / 0.9)
    sig = (band + 0.55 * band2) * mod * env
    return fade_edges(sig * intensity, 0.02, 0.25)


def make_sparkle(dur=1.3, root=84, count=10, seed=1):
    local = np.random.default_rng(seed)
    t = t_axis(dur)
    out = np.zeros_like(t)
    scale = [0, 4, 7, 12, 16, 19, 24]
    for k in range(count):
        start = local.uniform(0, dur * 0.62)
        note = root + scale[local.integers(0, len(scale))]
        i0 = int(start * SR)
        seg_t = t[: len(t) - i0]
        f = midi(note)
        bell = (
            np.sin(2 * np.pi * f * seg_t)
            + 0.4 * np.sin(2 * np.pi * f * 2.01 * seg_t) * np.exp(-seg_t / 0.08)
        ) * np.exp(-seg_t / local.uniform(0.12, 0.3))
        out[i0:] += bell * local.uniform(0.3, 0.7)
    return fade_edges(out / max(1, count ** 0.6), 0.002, 0.08)


def load_wav_mono(path):
    with wave.open(str(path), "rb") as w:
        sr = w.getframerate()
        ch = w.getnchannels()
        raw = w.readframes(w.getnframes())
        data = np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768.0
        if ch > 1:
            data = data.reshape(-1, ch).mean(axis=1)
        assert sr == SR, (path, sr)
        return data


def rms(x):
    return float(np.sqrt(np.mean(np.square(x)) + 1e-12))


def write_wav(path, stereo):
    data = np.clip(stereo, -1.0, 1.0)
    pcm = (data * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def main():
    timeline = json.loads((ROOT / "public" / "timings.json").read_text(encoding="utf-8"))
    lines = timeline["lines"]

    # ---------- Voiceover ----------
    vo = np.zeros((N, 2), dtype=np.float64)
    voice_active = np.zeros(N, dtype=np.float64)
    wav_cache = AUDIO / "vo_wav"
    wav_cache.mkdir(parents=True, exist_ok=True)
    for line in lines:
        mp3 = VO_DIR / line["file"]
        wav = wav_cache / (mp3.stem + ".wav")
        subprocess.run(
            [str(FFMPEG), "-y", "-loglevel", "error", "-i", str(mp3), "-ac", "1", "-ar", str(SR), str(wav)],
            check=True,
        )
        sig = load_wav_mono(wav)
        sig = fft_filter(sig, 75, None)
        target_rms = 0.105
        sig *= target_rms / rms(sig)
        peak = np.max(np.abs(sig))
        if peak > 0.92:
            sig *= 0.92 / peak
        start = line["audioStart"]
        add_center(vo, start, sig, 1.0, warp=False)
        word_end = line["end"] + 0.12
        i0 = max(0, int((line["start"] - 0.08) * SR))
        i1 = min(N, int(word_end * SR))
        voice_active[i0:i1] = 1.0
        print(f"VO {line['id']:02d}: start={start:.2f}s rms={rms(sig):.3f} peak={peak:.2f}")

    # smooth ducking gate
    gate = voice_active.copy()
    kernel = np.hanning(int(0.20 * SR))
    kernel /= kernel.sum()
    gate = np.convolve(gate, kernel, mode="same")
    gate = np.clip(gate, 0, 1)

    # ---------- Music ----------
    music = np.zeros((N, 2), dtype=np.float64)
    fx = np.zeros((N, 2), dtype=np.float64)

    white = rng.standard_normal(int(SR * DUR) + SR)
    hat_pool = fft_filter(white, 6500, None)
    air_pool = fft_filter(white, 1200, 5200)

    kick_main = make_kick()
    kick_soft = make_kick(dur=0.5, punch=0.56)
    kick_deep = make_kick(dur=0.62, punch=0.82)

    def add_piano(buf, start, note, dur=2.0, gain=0.12, pan=0.0, bright=0.22, echo=True, detune=0.0):
        f = midi(note) if isinstance(note, (int, np.integer)) else float(note)
        add(buf, start, make_piano(f, dur, bright, detune), gain, pan)
        if echo:
            add(buf, start + 0.27, make_piano(f * 1.0009, dur * 0.88, bright * 0.8, detune), gain * 0.23, -pan * 0.65 + 0.12)
            add(buf, start + 0.55, make_piano(f * 0.9992, dur * 0.78, bright * 0.62, detune), gain * 0.10, pan * 0.6 - 0.08)

    def add_heart(t, gain=0.15, tail=0.22):
        # gentle "lub-dub" heartbeat; felt more than heard
        add_center(music, t, kick_soft, gain)
        add_center(music, t + tail, kick_soft, gain * 0.56)

    def add_chord_pad(start, dur, notes, gain=0.075, bright=0.78, high_gain=0.032, attack=0.55, release=0.8):
        # Stretch pad length with the local timeline density (opening is wider).
        ns = old_to_new(start)
        nd = old_to_new(start + dur) - ns
        add(music, ns, make_pad([midi(n) for n in notes], nd + 0.42, attack=attack, release=release, bright=bright), gain, -0.34, warp=False)
        add(music, ns, make_pad([midi(n + 12) for n in notes[-2:]], nd + 0.42, attack=attack * 1.35, release=release * 0.9, bright=bright * 1.1), high_gain, 0.38, warp=False)

    def add_bass_bed(start, dur, root, gain=0.13):
        ns = old_to_new(start)
        nd = old_to_new(start + dur) - ns
        add_center(music, ns, make_bass(midi(root + 12), min(1.35, dur)), gain, warp=False)
        # warm sustained low octave underneath the piano
        add(music, ns, make_pad([midi(root + 12)], nd + 0.25, attack=0.22, release=0.5, bright=0.18), gain * 0.52, -0.1, warp=False)

    # ===================== SECTION A (0 - 29.78): honesty, doubt, discovery =====================
    # A1 0-5: tender, sparse piano: "I joined BSc CSIT, but I was unsure."
    chords_a = [
        (0.00, 2.55, [50, 57, 60, 64], 38),          # Dm
        (2.55, 2.45, [46, 53, 58, 62], 34),          # Bbadd9
        (5.00, 2.50, [53, 57, 60, 64], 41),          # Fmaj7
        (7.50, 2.50, [48, 55, 62, 64], 36),          # Cadd9
        (10.00, 2.40, [50, 57, 60, 64], 38),         # Dm
        (12.40, 2.80, [53, 57, 60, 64, 67], 41),     # Fmaj9 - discovery warmth
        (15.20, 2.30, [48, 55, 62, 64, 67], 36),     # Cadd9 - valley-wide community
        (17.50, 2.50, [50, 53, 57, 60], 38),         # Dm - doubt returns
        (20.00, 2.50, [46, 53, 58, 62], 34),         # Bb - the risk
        (22.50, 2.50, [48, 55, 60, 64], 36),         # C - filling the form
        (25.00, 2.40, [46, 53, 58, 62, 65], 34),     # Bbadd9 - interview call (hope)
        (27.40, 1.70, [53, 57, 60, 64], 41),         # Fmaj7 - honest interview
        (29.10, 0.68, [45, 52, 57, 61], 33),         # A major - one week later swell
        (29.78, 1.22, [50, 57, 62, 66, 69], 38),     # D major - SELECTED burst
    ]

    def chord_a_at(t):
        for st, dur, notes, root in chords_a:
            if st <= t < st + dur:
                return notes, root
        return chords_a[-1][2], chords_a[-1][3]

    for idx, (st, dur, notes, root) in enumerate(chords_a):
        if st < 17.5:
            g = 0.064 if st < 10.0 else 0.074
            hg = 0.022 if st < 10.0 else 0.036
            br = 0.72 if st < 10.0 else 0.86
        elif st < 25.0:
            g, hg, br = 0.074, 0.018, 0.66
        elif st < 29.1:
            g, hg, br = 0.080, 0.038, 0.86
        elif st < 29.78:
            g, hg, br = 0.082, 0.050, 0.95
        else:
            g, hg, br = 0.090, 0.062, 1.05
        add_chord_pad(st, dur, notes, gain=g, bright=br, high_gain=hg, attack=0.5 if st != 29.78 else 0.18, release=0.75)
        if st < 29.1 or st >= 29.78:
            add_bass_bed(st, dur, root, gain=0.10 if st < 17.5 else 0.125)
        elif st < 29.78:
            add_bass_bed(st, dur, root, gain=0.10)

    # A1: sparse slow broken chords, like quiet thoughts
    for k, t in enumerate([0.35, 0.95, 1.58, 2.20, 2.86, 3.48, 4.12, 4.70]):
        notes, root = chord_a_at(t)
        n = notes[[0, 2, 1, 3, 2, 1, 3, 2][k % 8]] + 12
        add_piano(music, t, n, 2.3, 0.115, -0.22 if k % 2 else 0.22, 0.19)
    add_piano(music, 0.35, 38 + 12, 2.8, 0.115, -0.05, 0.15)

    # A2 5.0-10.4: an answering pattern enters; soft heartbeat keeps the pulse alive
    for k, t in enumerate(np.arange(5.08, 10.35, 0.42)):
        notes, root = chord_a_at(float(t))
        n = notes[[0, 1, 2, 3, 2, 1, 2, 0][k % 8]] + 12
        add_piano(music, float(t), n, 1.85, 0.100, 0.24 * math.sin(k * 0.9), 0.21)
    for k in range(7):
        t = 5.02 + k * 0.79
        add_heart(t, 0.105 + 0.006 * k)
    for k, t in enumerate([5.06, 7.56]):
        add_piano(music, t, chord_a_at(t)[1] + 12, 2.6, 0.12, 0.0, 0.16)

    # A3 10.4-17.5: Instagram opens; warm, flowing piano and lifting strings
    for k, t in enumerate(np.arange(10.46, 17.40, 0.295)):
        notes, root = chord_a_at(float(t))
        pat = [0, 1, 2, 3, 4, 3, 2, 1, 2, 3, 1, 0]
        idx = pat[k % len(pat)]
        if idx >= len(notes):
            idx = idx % len(notes)
        n = notes[idx] + 12
        add_piano(music, float(t), n, 1.6, 0.082 + (0.012 if t >= 12.3 else 0.0), 0.30 * math.sin(k * 0.65), 0.25)
    # bright, legible piano milestones on the important spoken words
    for t, note, g in [(11.97, 74, 0.125), (12.86, 77, 0.125), (15.31, 76, 0.105), (16.16, 79, 0.10)]:
        add_piano(music, t + 0.015, note, 2.4, g, 0.12, 0.30)
    for k in range(9):
        add_heart(10.48 + k * 0.79, 0.115)
    # warm string swell under "one community... across Kathmandu Valley"
    add(music, 12.35, make_pad([midi(65), midi(69), midi(72), midi(77)], 3.1, attack=0.9, release=0.7, bright=0.72), 0.050, 0.2)

    # A4 17.5-24.9: doubt, the risk, filling the form
    for t, note, g in [(17.64, 65, 0.125), (18.54, 69, 0.105), (19.40, 64, 0.105), (20.42, 58, 0.12), (21.22, 65, 0.11), (21.82, 60, 0.12)]:
        add_piano(music, t, note, 2.3, g, -0.12, 0.19)
    for k in range(8):
        add_heart(17.58 + k * 0.78, 0.165 + 0.008 * k)
    # determination lift 19.95-21.72
    add(fx, 19.95, make_riser(1.78, 230, 760, 0.28), 0.11)
    add_center(fx, 21.72, kick_soft, 0.22)
    # form filling 22.4-24.6: focused, gentle ostinato + growing pulse
    for k, t in enumerate(np.arange(22.40, 24.55, 0.24)):
        notes, root = chord_a_at(float(t))
        n = notes[[0, 2, 1, 3][k % 4]] + 12
        add_piano(music, float(t), n, 1.35, 0.082 + 0.002 * k, -0.18 if k % 2 else 0.18, 0.22)
    for k in range(4):
        add_heart(22.42 + k * 0.62, 0.165 + 0.015 * k)
    add(fx, 22.88, make_riser(1.56, 300, 1500, 0.42), 0.15)
    add_center(fx, 24.55, kick_deep, 0.20)

    # A5 25.0-29.78: the call, honesty, one week later
    for k, t in enumerate(np.arange(25.10, 27.20, 0.40)):
        notes, root = chord_a_at(float(t))
        n = notes[[0, 1, 2, 3, 2, 1][k % 6]] + 12
        add_piano(music, float(t), n, 2.0, 0.118, 0.22 * math.sin(k * 0.8), 0.24)
    for k, t in enumerate(np.arange(27.42, 29.02, 0.38)):
        notes, root = chord_a_at(float(t))
        n = notes[[0, 2, 1, 3, 2, 1][k % 6]] + 12
        add_piano(music, float(t), n, 2.0, 0.115, 0.20 * math.sin(k * 0.8), 0.22)
    # honesty chime at the word "honesty"
    add(fx, 28.43, make_bell(midi(81), 1.25, 0.22), 0.105, pan=0.18)
    # one-week-later suspended swell
    add(fx, 29.12, make_riser(0.64, 320, 1800, 0.42), 0.14)
    add(music, 29.10, make_pad([midi(57), midi(61), midi(64), midi(69)], 0.86, attack=0.35, release=0.25, bright=0.9), 0.065, 0.0)

    # ===================== SELECTED burst at 29.78 =====================
    add_center(fx, 29.78, make_impact(dur=1.7, strength=1.0), 0.66)
    add(fx, 29.80, make_sparkle(1.6, root=86, count=14, seed=9), 0.24, pan=0.0)
    add(fx, 29.84, make_crowd(1.85, 0.8), 0.095, pan=0.0)
    add(fx, 29.78, make_whoosh(0.36, 0.85), 0.14, pan=0.0)

    # ===================== SECTION B: growth, split screen, CTA (29.78 - 44.80) =====================
    chords_b = [
        (29.78, 3.22, [50, 57, 62, 66, 69], 38),     # D major
        (33.00, 3.00, [47, 54, 59, 62, 66], 35),     # B minor
        (36.00, 3.00, [43, 50, 55, 59, 62], 43),     # G major
        (39.00, 1.50, [43, 50, 55, 59, 67], 43),     # G major (CTA opens)
        (40.50, 1.50, [45, 52, 57, 61, 64], 45),     # A major (lift)
        (42.00, 2.80, [38, 50, 57, 62, 66, 69, 74], 38),  # D major (resolve on OPEN)
    ]

    def chord_b_at(t):
        for st, dur, notes, root in chords_b:
            if st <= t < st + dur:
                return st, notes, root
        st, dur, notes, root = chords_b[-1]
        return st, notes, root

    for st, dur, notes, root in chords_b:
        cta = st >= 39.0
        add_chord_pad(st, dur, notes, gain=0.094 if cta else 0.086, bright=1.0 if cta else 0.92,
                      high_gain=0.066 if cta else 0.046, attack=0.24 if st not in (29.78, 42.0) else 0.14, release=0.7)
        # lush high strings for the uplifting arc
        add(music, st, make_pad([midi(notes[-1] + 12), midi(notes[-2] + 12)], dur + 0.35,
                                attack=0.6, release=0.6, bright=0.85), 0.052 if cta else 0.038, 0.32)
        add_bass_bed(st, dur, root, gain=0.155 if cta else 0.135)
        # bell/glint at every chord change
        add(fx, st, make_bell(midi(notes[-1] + 24), 1.25, 0.22), 0.060 if cta else 0.045, pan=0.22 if int(st * 2) % 2 else -0.22)

    # gentle cinematic groove: no dance hi-hat/snare, just warm pulse, soft kick, piano ostinato
    b0 = 30.00
    beat = 0.75
    for k in range(int((44.25 - b0) / beat) + 1):
        t = b0 + k * beat
        bar_pos = k % 4
        st, notes, root = chord_b_at(t)
        cta = t >= 39.0
        energy = 0.80 if t < 35.7 else (0.92 if not cta else 1.08)
        if t < 31.1:
            energy *= 0.72
        # soft low kick pattern (1 & 3 stronger)
        kick_g = (0.29 if bar_pos == 0 else 0.15 if bar_pos == 1 else 0.23 if bar_pos == 2 else 0.13) * energy
        add_center(music, t, kick_soft if bar_pos in (1, 3) else kick_deep, kick_g)
        # airy brushed offbeat whisper (very low)
        if bar_pos in (1, 3):
            ar = t_axis(0.12)
            brush = fft_filter(rng.standard_normal(len(ar)), 1800, 5600) * np.exp(-ar / 0.035)
            add(music, t, fade_edges(brush, 0.004, 0.03), 0.020 * energy, pan=0.18 if bar_pos == 1 else -0.18)
        # bass on the beat with an octave lift on the 3rd beat
        bn = root + (12 if bar_pos == 2 else 0)
        add_center(music, t, make_bass(midi(bn + 12), 0.32), 0.115 * energy)
        # occasional warm tom / pulse pickup to lift into new bars
        if bar_pos == 3 and t >= 33.0:
            add(music, t + 0.375, make_bass(midi(root + 12), 0.22), 0.075 * energy)
    # flowing piano ostinato in eighths
    for k, t in enumerate(np.arange(30.18, 44.35, 0.375)):
        st, notes, root = chord_b_at(float(t))
        pat = [0, 1, 2, 3, 4, 3, 2, 1]
        idx = pat[k % len(pat)]
        if idx >= len(notes):
            idx = idx % len(notes)
        n = notes[idx] + 12
        cta = t >= 39.0
        vel = 0.086 if t < 35.7 else (0.100 if not cta else 0.112)
        if t < 31.15:
            vel *= 0.78
        add_piano(music, float(t), n, 1.45, vel, 0.30 * math.sin(k * 0.55), 0.26, echo=(k % 2 == 0))
    # hand-placed high piano/bell melody beats for growth and CTA
    melody_b = [
        (31.22, 78, 0.125), (31.98, 81, 0.10), (33.02, 78, 0.11), (33.96, 81, 0.11),
        (34.66, 83, 0.115), (35.74, 79, 0.12), (37.04, 83, 0.125), (38.12, 86, 0.11),
        (39.16, 79, 0.13), (39.92, 83, 0.115), (40.70, 85, 0.13), (41.48, 88, 0.115),
        (42.20, 86, 0.14), (43.05, 90, 0.12), (43.52, 86, 0.10),
    ]
    for t, note, g in melody_b:
        add_piano(music, t, note, 2.1, g, 0.12 if int(t * 10) % 2 else -0.12, 0.30)
    # extra warm shimmer at key visual beats
    for t, g, seed in [(31.2, 0.10, 2), (33.0, 0.085, 3), (33.95, 0.08, 4), (34.65, 0.085, 5),
                       (35.72, 0.10, 6), (37.04, 0.09, 7), (39.10, 0.085, 8), (40.70, 0.10, 10), (42.18, 0.14, 11)]:
        add(fx, t, make_sparkle(0.95, root=86, count=6, seed=seed), g, pan=0.12 * math.sin(seed))

    # ===================== CTA lift: 39.0 - 44.8 =====================
    add(fx, 39.05, make_whoosh(0.42, 0.8), 0.11, pan=0.0)
    add(fx, 40.50, make_riser(1.45, 320, 1700, 0.35), 0.075)
    # resolve on the word "open" / the big OPEN title
    add_center(fx, 42.18, make_impact(dur=1.7, strength=1.05), 0.62)
    add(fx, 42.20, make_sparkle(1.9, root=86, count=14, seed=21), 0.20, pan=0.0)
    add(fx, 43.08, make_sparkle(1.5, root=88, count=10, seed=14), 0.12, pan=0.0)
    add(fx, 43.18, make_bell(midi(86), 1.5, 0.32), 0.085, pan=0.0)

    # ===================== Story SFX =====================
    # opening air + first-day shimmer
    add(fx, 0.18, make_sparkle(0.95, root=84, count=5, seed=31), 0.060, pan=-0.12)
    add(fx, 0.70, make_crowd(2.6, 0.22), 0.035, pan=0.0)
    # discovery: post appears, community is named, form opens
    add(fx, 11.96, make_sparkle(1.05, root=86, count=7, seed=5), 0.115, pan=0.05)
    add(fx, 12.76, make_sparkle(1.15, root=88, count=9, seed=6), 0.12, pan=-0.08)
    add(fx, 14.05, make_riser(1.65, 360, 980, 0.25), 0.060, pan=0.0)
    add(fx, 16.62, make_whoosh(0.38, 0.62), 0.085, pan=0.1)
    add(fx, 17.18, make_sparkle(0.85, root=86, count=8, seed=17), 0.12, pan=0.0)
    # doubting / risk: soft minor chime accents
    for j, t in enumerate([17.64, 18.72, 19.62]):
        add(fx, t, make_bell(midi(74 if j % 2 == 0 else 77), 1.0, 0.16), 0.050, pan=-0.25 if j % 2 else 0.25)
    # filling the form: soft keyboard ticks
    for j, t in enumerate([22.42, 22.58, 22.74, 22.90, 23.06, 23.22, 24.28, 24.36, 24.44]):
        tk = t_axis(0.03)
        tick = fft_filter(rng.standard_normal(len(tk)), 1800, 6000) * np.exp(-tk / 0.008)
        add(fx, t, tick, 0.16, pan=rng.uniform(-0.35, 0.35))
    # submit click + gentle impact, then the blackout beat
    ck = t_axis(0.055)
    click = fft_filter(rng.standard_normal(len(ck)), 850, 5200) * np.exp(-ck / 0.012)
    add_center(fx, 24.55, click, 0.50)
    add_center(fx, 24.60, make_impact(dur=0.85, strength=0.72), 0.40)
    for t in [24.92, 25.20]:
        add_heart(t, 0.15, tail=0.2)

    # phone ringing for the interview call (25.18-26.18)
    for ring_t in [25.16, 25.68]:
        rb = t_axis(0.40)
        # muffled phone buzz: 150 Hz + harmonics, on/off pulses
        gate_r = 0.5 + 0.5 * np.sin(2 * np.pi * 22 * rb - np.pi / 2)
        gate_r = np.clip(gate_r * 3.5, 0, 1)
        buzz = (np.sin(2 * np.pi * 148 * rb) + 0.5 * np.sin(2 * np.pi * 296 * rb) + 0.25 * np.sin(2 * np.pi * 444 * rb))
        buzz = fft_filter(buzz, 90, 1400) * gate_r * (1 - np.exp(-rb / 0.015)) * np.exp(-rb / 0.55)
        add(fx, ring_t, fade_edges(buzz, 0.005, 0.05), 0.105, pan=0.12)
        # bright soft marimba-like notification motif
        for off, note, g in [(0.02, 88, 0.11), (0.14, 92, 0.10)]:
            add(fx, ring_t + off, make_bell(midi(note), 0.62, 0.22), g, pan=-0.12)
    # answer tap
    tap = t_axis(0.045)
    add_center(fx, 26.19, fade_edges(fft_filter(rng.standard_normal(len(tap)), 900, 4500) * np.exp(-tap / 0.01), 0.002, 0.02), 0.34)
    add(fx, 26.21, make_bell(midi(93), 0.6, 0.2), 0.075, pan=0.0)
    # interview room: soft paper/pen foley, then the honest chime
    for t in [27.52, 27.78, 28.08]:
        pp = t_axis(0.10)
        paper = fft_filter(rng.standard_normal(len(pp)), 1400, 5000) * np.sin(np.pi * pp / 0.10) ** 2
        add(fx, t, paper, 0.035, pan=rng.uniform(-0.25, 0.25))

    # one week later page/whoosh
    add(fx, 29.04, make_whoosh(0.36, 0.6), 0.085, pan=-0.08)

    # ===================== Opening trend chant: HUSS! HUSS! HUSS! =====================
    # Skill-provided auto-tuned huss asset; 0.30-1.04s holds the three-beat chant.
    # Placed on the new clock at 0.08s, right before the opening voiceover at 0.90s.
    huss = np.zeros((N, 2), dtype=np.float64)
    huss_wav = wav_cache / "huss_intro.wav"
    subprocess.run(
        [str(FFMPEG), "-y", "-loglevel", "error", "-ss", "0.30", "-t", "0.74",
         "-i", str(TREND_DIR / "huss-huss-huss.mp3"), "-ac", "1", "-ar", str(SR), str(huss_wav)],
        check=True,
    )
    huss_sig = load_wav_mono(huss_wav)
    huss_sig = fade_edges(fft_filter(huss_sig, 95, None), 0.006, 0.06)
    huss_sig *= 0.135 / rms(huss_sig)
    huss_peak = np.max(np.abs(huss_sig))
    if huss_peak > 0.64:
        huss_sig *= 0.64 / huss_peak
    CHANT_START = 0.08
    add_center(huss, CHANT_START, huss_sig, 1.0, warp=False)
    # short stereo echo tail for the auto-tuned arena-chant feel
    add(huss, CHANT_START + 0.115, huss_sig, 0.24, pan=-0.38, warp=False)
    add(huss, CHANT_START + 0.235, huss_sig, 0.12, pan=0.42, warp=False)
    print("Huss intro: rms 0.135 peak", round(float(huss_peak), 2), "at", CHANT_START, "s")

    # ===================== Transitions / micro-cut whooshes =====================
    transition_times = [5.00, 8.50, 10.40, 17.52, 20.30, 22.27, 25.00, 27.25, 29.02, 31.15,
                        33.00, 33.95, 34.65, 35.70, 39.05]
    for i, t in enumerate(transition_times):
        gain = 0.085 + 0.025 * (i % 3)
        if t in (25.00, 29.78, 31.15, 35.70, 39.05):
            gain = 0.13
        if t == 25.00:
            continue  # the submit impact and blackout already carry this cut
        add(fx, t - 0.14, make_whoosh(0.30, 0.7 + 0.08 * (i % 2)), gain, pan=(-0.22 if i % 2 else 0.22))

    # ---------- Mix ----------
    # Duck music and fx gently under speech
    duck_music = 1.0 - 0.36 * gate
    duck_fx = 1.0 - 0.14 * gate
    music *= duck_music[:, None]
    fx *= duck_fx[:, None]

    mix = vo * 1.0 + music * 0.90 + fx * 0.70 + huss * 0.96
    # global fades
    fi = int(0.06 * SR)
    fo = int(0.32 * SR)
    mix[:fi] *= np.linspace(0, 1, fi)[:, None]
    mix[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.2

    print("Vo RMS:", round(rms(vo), 4), "Huss RMS:", round(rms(huss), 4), "Music RMS:", round(rms(music), 4), "FX RMS:", round(rms(fx), 4), "Mix RMS:", round(rms(mix), 4))
    peak = np.max(np.abs(mix))
    print("Raw mix peak:", round(float(peak), 4))
    raw_path = AUDIO / "mix_raw.wav"
    write_wav(raw_path, mix * (0.94 / max(peak, 1e-6)))

    master_path = AUDIO / "mix_master.wav"
    subprocess.run(
        [
            str(FFMPEG), "-y", "-loglevel", "error", "-i", str(raw_path),
            "-af", "loudnorm=I=-14:TP=-1.5:LRA=9:linear=true",
            "-ar", str(SR), "-ac", "2", "-c:a", "pcm_s16le", str(master_path),
        ],
        check=True,
    )
    print("Wrote", raw_path)
    print("Wrote", master_path)


if __name__ == "__main__":
    main()
