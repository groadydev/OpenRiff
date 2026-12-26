"""Turns the original recordings into the app's instruments.

    python fetch.py <folder>    downloads the originals listed in sources.json
    python build.py <folder>    writes apps/web/public/sounds and apps/web/src/model/sounds.json

Needs ffmpeg, and the Python packages numpy and scipy.

Every note is cut to start with its attack, tuned, and brought to an even level.
An instrument becomes one MP3 with all its notes in a row. The MP3 starts with a
click, which the app uses to find out how much silence the decoder added.
"""

import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy import signal

RATE = 44100
CLICK_AT = 0.1
FIRST_AT = 0.5
GAP = 0.04

ORIGINALS = Path(sys.argv[1])
ONLY = sys.argv[2:]
APP = Path(__file__).resolve().parents[2] / "apps" / "web"
SOUNDS = APP / "public" / "sounds"
ZONES = APP / "src" / "model" / "sounds.json"

NAMES = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def ms(t):
    return int(t * RATE / 1000)


# --- Reading and measuring ---------------------------------------------------


def read(path):
    """Two channels by frames."""
    command = ["ffmpeg", "-loglevel", "error", "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(RATE), "-"]
    raw = subprocess.run(command, check=True, capture_output=True).stdout
    data = np.frombuffer(raw, np.float32).reshape(-1, 2).T.astype(np.float64)
    return data - data.mean(axis=1, keepdims=True)


def files(pattern):
    found = sorted(ORIGINALS.glob(pattern))
    if not found:
        raise SystemExit(f"Nothing matches {pattern}")
    return found


def envelope(x, window=2.0):
    n = max(1, ms(window))
    return np.sqrt(signal.oaconvolve((x**2).mean(axis=0), np.ones(n) / n)[: x.shape[1]].clip(0))


def cut_start(x, share, before=2.0, search=1.5, window=1.0):
    """Starts a sound just before it first reaches `share` of its loudest part."""
    env = envelope(x, window)
    top = env[: int(search * RATE)].max()
    at = max(0, int(np.argmax(env >= top * share)) - ms(before))
    x = x[:, at:].copy()
    n = ms(before * 0.75)
    x[:, :n] *= np.linspace(0, 1, n)
    return x


def fade_end(x, seconds, fade):
    x = x[:, : int(seconds * RATE)].copy()
    # Stop where nothing can be heard any more.
    env = envelope(x, 20)
    heard = np.nonzero(env > env.max() * 0.0015)[0]
    x = x[:, : min(x.shape[1], heard[-1] + ms(30))]
    n = min(x.shape[1], int(fade * RATE))
    x[:, -n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    return x


def loudness(x, seconds=0.5):
    """Halfway between plain level and how sensitive ears are, so basses aren't boosted too much."""
    part = x[:, : int(seconds * RATE)]
    spectrum = (np.abs(np.fft.rfft(part, axis=1)) ** 2).sum(axis=0)
    f = np.fft.rfftfreq(part.shape[1], 1 / RATE)
    f2 = f**2
    a = 1.2589 * 12194**2 * f2**2 / ((f2 + 20.6**2) * np.sqrt((f2 + 107.7**2) * (f2 + 737.9**2)) * (f2 + 12194**2) + 1e-9)
    scale = 1 / part.shape[1] ** 2
    return np.sqrt(spectrum.sum() * scale * np.sqrt((spectrum * a**2).sum() / spectrum.sum()))


def period_pitch(x, low=24, high=112):
    """The MIDI pitch by how often the wave repeats."""
    part = x.mean(axis=0)[ms(60) : ms(60) + 16384]
    part = part * np.hanning(len(part))
    size = 65536
    power = np.abs(np.fft.rfft(part, size)) ** 2
    corr = np.fft.irfft(power)
    corr /= corr[0]
    shape = np.fft.irfft(np.abs(np.fft.rfft(np.hanning(len(part)), size)) ** 2)
    corr = corr[:4000] / (shape[:4000] / shape[0])
    lags = np.arange(int(RATE / hz(high)), int(RATE / hz(low)))
    best = corr[lags].max()
    for lag in lags[1:-1]:
        if corr[lag] > 0.9 * best and corr[lag] >= corr[lag - 1] and corr[lag] >= corr[lag + 1]:
            return 69 + 12 * np.log2(RATE / lag / 440)
    return None


def hz(pitch):
    return 440 * 2 ** ((pitch - 69) / 12)


def tuning(x, pitch, skip=0.08, seconds=1.5):
    """How far the sound is from `pitch`, in semitones, from its strongest low overtones."""
    skip = int(skip * RATE)
    n = min(x.shape[1] - skip, int(seconds * RATE))
    part = x.mean(axis=0)[skip : skip + n]
    size = 2**19
    mag = np.abs(np.fft.rfft(part * np.hanning(len(part)), size))
    off, weight = 0.0, 0.0
    for k in (1, 2, 3):
        middle = hz(pitch) * k
        a, b = (int(middle * 2 ** (c / 1200) * size / RATE) for c in (-60, 60))
        if b >= len(mag) or b - a < 3:
            continue
        i = a + int(np.argmax(mag[a:b]))
        off += 12 * np.log2(i * RATE / size / middle) * mag[i]
        weight += mag[i]
    return off / weight


# --- Changing ------------------------------------------------------------------


def repitch(x, semitones):
    if abs(semitones) < 1e-6:
        return x
    n = int(x.shape[1] / 2 ** (semitones / 12))
    at = np.arange(n) * 2 ** (semitones / 12)
    up = signal.resample_poly(x, 4, 1, axis=1)
    grid = np.arange(up.shape[1]) / 4
    return np.stack([np.interp(at, grid, ch) for ch in up])


def mix(*parts):
    out = np.zeros((2, max(p.shape[1] for p in parts)))
    for p in parts:
        out[:, : p.shape[1]] += p
    return out


def pan(x, at):
    mono = x.mean(axis=0)
    return np.stack([mono * min(1, 1 - at), mono * min(1, 1 + at)])


def shift(x, milliseconds):
    return np.pad(x, ((0, 0), (ms(milliseconds), 0)))


def unit(x):
    return x / np.abs(x).max()


def drive(x, amount):
    return np.tanh(unit(x) * amount) / np.tanh(amount)


def pass_filter(x, freq, kind, order=2):
    return signal.sosfilt(signal.butter(order, freq, kind, fs=RATE, output="sos"), x, axis=1)


def brighten(x, freq, amount, cut=30):
    """Lifts what is above `freq`, and drops the rumble below `cut`."""
    x = pass_filter(x, cut, "high")
    return x + amount * pass_filter(x, freq, "high")


def shorten(x, seconds):
    """Speeds up how a sound dies away."""
    return x * np.exp(-np.arange(x.shape[1]) / (seconds * RATE))


def crush(x):
    """An old sampler: half the sample rate, coarse steps and a dull top."""
    half = signal.resample_poly(unit(x), 1, 2, axis=1)
    half = np.round(half * 400) / 400
    x = np.repeat(half, 2, axis=1)
    return pass_filter(drive(x, 1.3), 7000, "low", 3)


def add_loop(x, first=1.0, shortest=0.9, longest=2.6, fade=0.18):
    """Finds a stretch that can repeat without being noticed, and blends its ends together."""
    end = x.shape[1] - ms(120)
    env = envelope(x, 60)
    # Leave out the end of the note, where the player stops.
    held = np.nonzero(env > env[int(first * RATE * 0.7) :].max() * 0.4)[0]
    end = min(end, held[-1] - ms(150))
    first = int(first * RATE)
    window = ms(90)
    fade = int(fade * RATE)
    if end - first < int(shortest * RATE) + window:
        first = max(fade, end - int(shortest * RATE) - window)
    mono = x.mean(axis=0)
    best = (-2.0, 0, 0)
    for a in np.linspace(first, max(first, end - shortest * RATE - window), 14).astype(int):
        ref = mono[a - window : a + window]
        low, high = a + int(shortest * RATE * 0.8), min(end, a + int(longest * RATE))
        if high - low < 100:
            continue
        area = mono[low - window : high + window]
        dots = signal.oaconvolve(area, ref[::-1], mode="valid")
        energy = np.sqrt(signal.oaconvolve(area**2, np.ones(len(ref)), mode="valid").clip(1e-12) * (ref**2).sum())
        scores = dots / energy
        i = int(np.argmax(scores))
        if scores[i] > best[0]:
            best = (float(scores[i]), int(a), low + i)
    score, a, b = best
    x = x[:, : b + ms(120)].copy()
    # The level must be the same at both ends, or each round would jump.
    tilt = env[min(a + ms(30), len(env) - 1)] / env[min(b + ms(30), len(env) - 1)]
    x[:, a:b] *= tilt ** np.linspace(0, 1, b - a)
    t = np.linspace(0, 1, fade)
    g_in, g_out = np.sin(t * np.pi / 2), np.cos(t * np.pi / 2)
    level = np.sqrt(g_in**2 + g_out**2 + 2 * max(0.0, score) * g_in * g_out)
    x[:, b - fade : b] = (x[:, b - fade : b] * g_out + x[:, a - fade : a] * g_in) / level
    x = np.concatenate([x[:, :b], x[:, a : a + ms(10)]], axis=1)
    return x, a / RATE, (b - a) / RATE, score


# --- Instruments ---------------------------------------------------------------


class Note:
    def __init__(self, audio, root, velocity=1.0, loop=(0.0, 0.0), gain=1.0, low=None, high=None):
        self.audio, self.root, self.velocity, self.loop, self.gain = audio, root, velocity, loop, gain
        self.low, self.high = low, high


def note_name(text):
    m = re.search(r"(?:^|_)([A-Ga-g])([#b]?)(-?\d)(?=_|\.|v|$)", text)
    if not m:
        raise SystemExit(f"No note in {text}")
    return NAMES[m[1].upper()] + {"#": 1, "b": -1, "": 0}[m[2]] + 12 * (int(m[3]) + 1)


def octave_offset(name, sounds):
    """Libraries number octaves differently, so listen for which octave the notes are really in."""
    votes = []
    for nominal, x in sounds:
        heard = period_pitch(x)
        if heard is not None:
            votes.append(round((heard - nominal) / 12))
    offset = max(set(votes), key=votes.count) * 12
    agree = votes.count(offset // 12) / len(votes)
    print(f"  octave {offset:+d} ({agree:.0%} agree)")
    return offset


def melodic(name, sounds, seconds, share=0.08, level=0.05, loop=False, tilt=0.0, fade=1.0, before=2.0, offset=None, blend=0.18):
    """`sounds` is a list of (nominal pitch, velocity, audio)."""
    sounds = [(p, v, cut_start(x, share, before)) for p, v, x in sounds]
    if offset is None:
        offset = octave_offset(name, [(p, x) for p, _, x in sounds])
    notes = []
    for nominal, velocity, x in sorted(sounds, key=lambda s: (s[0], s[1])):
        pitch = nominal + offset
        # Held notes settle after the attack.
        off = tuning(x, pitch, 0.4, 3) if loop else tuning(x, pitch)
        points = (0.0, 0.0)
        score = None
        if loop:
            x, start, length, score = add_loop(x[:, : int(seconds * RATE)], fade=blend)
            points = (start, length)
        else:
            x = fade_end(x, seconds(pitch) if callable(seconds) else seconds, fade)
        wanted = level * 10 ** (tilt * (pitch - 60) / 12 / 20)
        top = np.abs(x).max()
        gain = min(wanted / loudness(x) * top, 0.75)
        print(f"  {pitch:3} v{velocity:.2f} {x.shape[1] / RATE:5.2f} s, {off * 100:+5.0f} cents, gain {gain:.2f}"
              + (f", loop {points[1]:.2f} s, match {score:.2f}" if loop else ""))
        notes.append(Note(unit(x), pitch + off, velocity, points, gain))
    return spread(notes)


def spread(notes):
    """Gives every note the keys closest to it."""
    for velocity in {n.velocity for n in notes}:
        layer = sorted((n for n in notes if n.velocity == velocity), key=lambda n: n.root)
        low = 0
        for n, after in zip(layer, layer[1:] + [None]):
            high = 127 if after is None else int((n.root + after.root) / 2)
            n.low, n.high = low, high
            low = high + 1
    return notes


def from_names(pattern, velocities, keep=lambda p: True):
    out = []
    for path in files(pattern):
        for mark, velocity in velocities.items():
            if re.search(mark, path.name) and keep(path):
                out.append((note_name(path.stem.replace("Marimba_hit_Outrigger", "")), velocity, read(path)))
    return out


def from_sfz(pattern, folder=None):
    """Reads which key and velocity each sample is for."""
    path = files(pattern)[0]
    text = re.sub(r"//.*", "", path.read_text("utf8", "ignore"))
    for name, value in re.findall(r"#define\s+(\$\w+)\s+(\S+)", text):
        text = text.replace(name, value)
    base = {}
    out = []
    control = re.search(r"default_path=(\S+)", text)
    for kind, body in re.findall(r"<(\w+)>([^<]*)", text):
        values = {k: v.strip() for k, v in re.findall(r"(\w+)=(.*?)(?=\s+\w+=|\s*$)", body, re.S | re.M)}
        if kind in ("global", "group"):
            base = {**(base if kind == "group" else {}), **values}
        elif kind == "region":
            out.append({**base, **values})
    root = path.parent / (control[1].replace("\\", "/") if control else "")
    for r in out:
        r["path"] = root / r["sample"].replace("\\", "/") if "sample" in r else None
    return out


def key(value):
    return int(value) if re.fullmatch(r"-?\d+", value) else note_name(value)


def piano():
    return melodic("piano", from_names("VCSL/**/JHPiano_Sus*.wav", {"_vl2_": 0.62, "_vl4_": 1.0}),
                   lambda p: float(np.interp(p, [24, 48, 72, 96, 108], [8, 7, 4.5, 2.2, 1.5])), level=0.05, tilt=-0.6)


def electric_piano():
    regions = [r for r in from_sfz("GregSullivan.E-Pianos/**/Wurl*.sfz") if r["path"]]
    notes, layers = [], sorted({int(r.get("hivel", 127)) for r in regions})
    print("  velocity layers", layers)
    for r in regions:
        x = cut_start(read(r["path"]), 0.08)
        root = key(r.get("pitch_keycenter", r.get("key", "60")))
        off = tuning(x, root)
        low, high = (key(r.get(k, r.get("key", d))) for k, d in (("lokey", "0"), ("hikey", "127")))
        x = fade_end(x, 6, 0.3)
        top = np.abs(x).max()
        velocity = int(r.get("hivel", 127)) / 127
        gain = min(0.05 / loudness(x) * top, 0.75)
        print(f"  {root} {low}-{high} v{velocity:.2f} {x.shape[1] / RATE:.2f} s {off * 100:+.0f} cents, gain {gain:.2f}")
        notes.append(Note(unit(x), root + off, velocity, gain=gain, low=low, high=high))
    for layer in {n.velocity for n in notes}:
        same = [n for n in notes if n.velocity == layer]
        min(same, key=lambda n: n.low).low = 0
        max(same, key=lambda n: n.high).high = 127
    return notes


def organ():
    return melodic("organ", from_names("VCSL/**/Pipe Organ/Loud/*.wav", {"Open": 1.0}), 8, share=0.3, level=0.035, loop=True, tilt=-1)


def guitar():
    sounds = [(note_name(p.stem), 1.0, read(p)) for p in files("spanish-classical-guitar/samples/*.flac")]
    return melodic("guitar", sorted(sounds, key=lambda s: s[0])[::3], 5, level=0.05, fade=0.4)


def bass():
    regions = [r for r in from_sfz("electric-bass-YR/Finger*.sfz") if r["path"]]
    sounds = [(key(r.get("pitch_keycenter", r.get("key", "60"))), 1.0, read(r["path"])) for r in regions]
    return melodic("bass", sounds, 5, level=0.07, fade=0.4, offset=0)


def harp():
    return melodic("harp", from_names("VCSL/**/KSHarp*.wav", {"_f": 1.0}), 4.5, level=0.05)


def strings():
    sounds = []
    # Each section plays the range where it sounds best. Pitches are as the files name them.
    for pattern, low, high in (("Cello Section/sus*/*.wav", 0, 42), ("Viola Section/sus*/*.wav", 42, 53), ("Violin Section/sus*/*.wav", 53, 127)):
        by_note = {}
        for path in files("VSCO-2-CE/Strings/" + pattern):
            x = read(path)
            by_note.setdefault(note_name(re.sub(r"_v\d.*", "", path.stem)), []).append((loudness(cut_start(x, 0.3), 2), x))
        for pitch, takes in by_note.items():
            if low <= pitch < high:
                sounds.append((pitch, 1.0, max(takes, key=lambda t: t[0])[1]))
    return melodic("strings", sounds, 5, share=0.3, level=0.045, loop=True, before=25, blend=0.4)


def brass():
    """Makes a section by letting two players share every note, one of them re-pitched."""
    players = []
    for pattern in ("Tenor Trombone/sus/*.wav", "Trumpet/sus/*.wav", "F Horn/sus/*.wav"):
        for path in files("VSCO-2-CE/Brass/" + pattern):
            x = cut_start(read(path), 0.35, before=12)
            pitch = note_name(re.sub(r"_v\d.*", "", path.stem)) + 12
            players.append((pitch + tuning(x, pitch), pattern[:4], x))
    sounds = []
    for root in range(36, 88, 3):
        lead = min(players, key=lambda p: abs(p[0] - root) + (3 if p[1] == "F Ho" else 0))
        other = min((p for p in players if p[2] is not lead[2]), key=lambda p: abs(p[0] - root) + (2.5 if p[1] == lead[1] else 0))
        parts = []
        for (pitch, _, x), side, cents in ((lead, -0.35, -3), (other, 0.35, 4)):
            y = repitch(x, root - pitch + cents / 100)
            parts.append(pan(y / loudness(y), side))
        n = min(p.shape[1] for p in parts)
        sounds.append((root, 1.0, mix(*(p[:, :n] for p in parts))))
    return melodic("brass", sounds, 4.5, share=0.3, level=0.05, loop=True, before=10, offset=0)


def glockenspiel():
    return melodic("bells", from_names("VCSL/**/glock_*.wav", {"_soft_": 0.6, "_loud_": 1.0}), 3.5, level=0.035)


def vibraphone():
    return melodic("vibraphone", from_names("VCSL/**/Vibes_soft*.wav", {"_v1_": 0.6, "_v2_": 1.0}), 6, level=0.05)


def marimba():
    return melodic("marimba", from_names("VCSL/**/Marimba_hit*.wav", {"_soft_": 0.6, "_loud_": 1.0}), 2.5, level=0.05, fade=0.5)


# --- Drums -----------------------------------------------------------------------

PADS = ["kick", "snare", "clap", "closed", "open", "rim", "low tom", "mid tom", "high tom",
        "crash", "ride", "tambourine", "cowbell", "shaker", "claves", "conga"]
LEVELS = [0.9, 0.78, 0.7, 0.42, 0.4, 0.5, 0.7, 0.7, 0.7, 0.5, 0.42, 0.34, 0.34, 0.32, 0.42, 0.5]
SECONDS = [0.9, 0.9, 0.7, 0.25, 1.4, 0.35, 1.5, 1.3, 1.2, 3.5, 3.0, 0.5, 0.6, 0.35, 0.3, 0.7]


def rusty(path, room, *mics):
    parts = []
    for i, mic in enumerate(mics):
        found = read(files(f"karoryfer.big-rusty-drums/Samples/{path.replace('*', mic)}.flac")[0])
        parts.append(found * (1 if i == 0 else room))
    return mix(*parts)


def jazz(path):
    return read(files(f"virtuosity_drums/Samples/{path}")[0])


def analog(name):
    return read(files(f"synthesizer-percussion/samples/{name}.flac")[0])


def hits(pad, layers, level=1.0):
    """`layers` is a list from soft to hard; each is a list of takes that take turns."""
    top = {1: [1.0], 2: [0.6, 1.0], 3: [0.45, 0.85, 1.0]}[len(layers)]
    i = PADS.index(pad)
    out = []
    for velocity, takes in zip(top, layers):
        for x in takes:
            # Shaken sounds swell, so their loudest moment is what must be on the beat.
            if pad in ("shaker", "tambourine"):
                x = cut_start(x, 0.85, before=6, window=8)
            else:
                x = cut_start(x, 0.2, before=1.5)
            x = fade_end(x, SECONDS[i], SECONDS[i] * 0.35)
            out.append(Note(unit(x), i, velocity, gain=LEVELS[i] * level, low=i, high=i))
    return out


def claps(count, spacing, start=0):
    """Several people clapping almost together. The first and loudest is on the beat."""
    takes = files("body_percussion/**/handclap*vl2*.wav")
    parts = []
    for i in range(count):
        x = unit(cut_start(read(takes[(start + i) % len(takes)]), 0.3, before=1))
        parts.append(shift(pan(x, [0, -0.5, 0.5, -0.25, 0.3][i]), i * spacing) * (1 if i == 0 else 0.6))
    return mix(*parts)


def percussion(change=lambda x: x):
    def takes(pattern, at, count=2):
        return [change(pan(read(p), at)) for p in files("virtuosity_drums/Samples/perc/close/" + pattern)[:count]]
    # The second tambourine take has no clear hit.
    return (hits("tambourine", [takes("tambourine/*", -0.3, 3)[::2]])
            + hits("cowbell", [takes("cowbell/*v1*", 0.25), takes("cowbell/*v3*", 0.25)])
            + hits("shaker", [takes("shaker/*1D*", -0.35, 3)])
            + hits("claves", [takes("claves/*v1*", -0.2), takes("claves/*v3*", -0.2)])
            + hits("conga", [takes("conga/*_51_100*", 0.2), takes("conga/*_101_127*", 0.2)]))


def rusty_toms(change=lambda x: brighten(x, 1500, 1.5, cut=50)):
    out = []
    for pad, size, at in (("low tom", 18, 0.35), ("mid tom", 15, 0.1), ("high tom", 14, -0.25)):
        def take(v):
            close = pan(rusty(f"tom_{size}/center/*/t{size}_vl{v}_rr1", 1, "cl"), at)
            room = rusty(f"tom_{size}/center/*/t{size}_vl{v}_rr1", 1, "oh")
            return change(mix(close, room * 0.6))
        out += hits(pad, [[take(2)], [take(6)]])
    return out


def studio_kit():
    def kick(v, r):
        near = brighten(rusty(f"kick_24/kick/*/k_vl{v}_rr{r}", 1, "kick"), 1200, 5, cut=38)
        room = brighten(rusty(f"kick_24/kick/*/k_vl{v}_rr{r}", 1, "oh"), 2500, 1.5, cut=60)
        return drive(mix(unit(near), 0.35 * unit(room)), 1.5)

    def snare(v, r):
        x = rusty(f"snare_14/center/*/sn_center_vl{v}_rr{r}", 1, "oh")
        # Dies away sooner, so the hit stands out from the room.
        return drive(shorten(brighten(x, 2500, 1.4, cut=110), 0.13), 1.4)

    def hat(n, v, r):
        x = pass_filter(rusty(f"hihat_14/{n}/*/ht_{n}_vl{v}_rr{r}", 0.8, "cl", "oh"), 1200, "high")
        return shorten(x, 0.12) if n == "cl" else x

    def cymbal(path, low):
        return brighten(rusty(path, 0.8, "oh", "cl"), 4000, 0.8, cut=low)

    rim = lambda v: shorten(rusty(f"snare_14/sidestick/*/sn_ss_vl{v}_rr1", 1, "oh"), 0.12)
    return (hits("kick", [[kick(v, r) for r in (1, 2)] for v in (4, 9, 14)])
            + hits("snare", [[snare(v, r) for r in (1, 2)] for v in (3, 7, 10)])
            + hits("clap", [[drive(claps(3, 6, s), 2) for s in (0, 2)]])
            + hits("closed", [[hat("cl", v, r) for r in (1, 2)] for v in (2, 4, 6)])
            + hits("open", [[hat("open", 3, 1)], [hat("open", 6, 1)]])
            + hits("rim", [[rim(v)] for v in (2, 4)])
            + rusty_toms()
            + hits("crash", [[cymbal(f"crash_17/cr/*/cr_vl{v}_rr1", 700)] for v in (3, 5)])
            + hits("ride", [[cymbal(f"ride_22/rd/*/rd_vl{v}_rr1", 500)] for v in (4, 9)])
            + percussion())


def analog_kit():
    return (hits("kick", [[analog("Kick04")]])
            + hits("snare", [[analog("Snare09")]])
            + hits("clap", [[analog("Clap01")]])
            + hits("closed", [[pan(analog("ClosedHiHat02-01"), 0.15)]])
            + hits("open", [[pan(analog("OpenHiHat02-01"), 0.15)]])
            + hits("rim", [[shorten(repitch(analog("Claves01"), -9), 0.04)]])
            + hits("low tom", [[pan(analog("LowTom02-01"), 0.35)]])
            + hits("mid tom", [[pan(analog("MidTom02-01"), 0.1)]])
            + hits("high tom", [[pan(analog("HighTom02-01"), -0.25)]])
            + hits("crash", [[analog("Cymbal01-01")]])
            + hits("ride", [[shorten(analog("Cymbal02"), 0.6)]])
            + [n for n in percussion() if PADS[n.low] not in ("shaker", "claves")]
            + hits("shaker", [[pan(analog("Shaker04"), -0.35)]])
            + hits("claves", [[pan(analog("Claves01"), -0.2)]]))


def club_kit():
    def on_top(*parts):
        return mix(*(unit(cut_start(x, 0.2, 1)) * g for x, g in parts))
    beater = lambda: pass_filter(rusty("kick_24/kick/*/k_vl14_rr1", 1, "kick"), 1800, "high")
    kick = drive(brighten(on_top((analog("Kick06"), 1), (shorten(beater(), 0.03), 0.4)), 1500, 0.5, cut=42), 2.2)
    snare = lambda r: drive(brighten(on_top((shorten(rusty(f"snare_14/center/*/sn_center_vl10_rr{r}", 1, "oh"), 0.14), 1),
                                            (analog("Snare14"), 0.6)), 2500, 1.4, cut=130), 2.0)
    clap = lambda s: drive(pass_filter(on_top((claps(5, 7, s), 1), (analog("Clap01"), 0.6)), 500, "high"), 2.0)
    hard = lambda x: drive(x, 1.8)
    crash = pass_filter(rusty("crash_17/cr/*/cr_vl5_rr1", 1, "oh", "cl"), 400, "high")
    return (hits("kick", [[kick]], 0.88)
            + hits("snare", [[snare(1), snare(2)]])
            + hits("clap", [[clap(0), clap(3)]], 1.05)
            + hits("closed", [[pan(pass_filter(analog("ClosedHiHat01-01"), 5000, "high"), 0.1)]])
            + hits("open", [[pan(pass_filter(shorten(analog("OpenHiHat02-01"), 0.2), 5000, "high"), 0.1)]])
            + hits("rim", [[hard(rusty("snare_14/sidestick/*/sn_ss_vl4_rr1", 1, "oh"))]])
            + rusty_toms(lambda x: shorten(hard(x), 0.25))
            + hits("crash", [[crash]])
            + hits("ride", [[pass_filter(rusty("ride_22/rd/*/rd_vl9_rr1", 0.8, "cl", "oh"), 500, "high")]])
            + percussion(hard))


def lofi_kit():
    both = lambda path: [[crush(jazz(path.replace("?", v)))] for v in ("2", "3")]
    return (hits("kick", [[crush(jazz(f"lofi/kick/lofi_kick_snoff_vl{v}_rr1.flac"))] for v in (3, 4)])
            + hits("snare", [[crush(shorten(jazz(f"lofi/snare/lofi_snare_center_vl{v}.flac"), 0.13))] for v in (6, 12)])
            + hits("clap", [[crush(claps(2, 9, s)) for s in (1, 3)]])
            + hits("closed", both("lofi/hh/lofi_hh_closed_vl?_rr1.flac"))
            + hits("open", both("lofi/hh/lofi_hh_open_vl?_rr1.flac"))
            + hits("rim", [[crush(rusty(f"snare_14/sidestick/*/sn_ss_vl{v}_rr1", 1, "oh"))] for v in (2, 4)])
            + hits("low tom", [[crush(repitch(jazz(f"lofi/ltom/lofi_ltom_center_vl{v}.flac"), -4))] for v in (6, 12)])
            + hits("mid tom", [[crush(jazz(f"lofi/ltom/lofi_ltom_center_vl{v}.flac"))] for v in (6, 12)])
            + hits("high tom", [[crush(jazz(f"lofi/htom/lofi_htom_center_vl{v}.flac"))] for v in (6, 12)])
            + hits("crash", both("lofi/crash/lofi_crash_crash_vl?_rr1.flac"), 0.75)
            + hits("ride", both("lofi/ride/lofi_ride_ride_vl?_rr1.flac"), 0.7)
            + percussion(crush))


# --- Writing -----------------------------------------------------------------------

# Instrument, how long a released note takes to fade, and kilobits per second.
ALL = {
    "piano": (piano, 0.5, 160), "electric-piano": (electric_piano, 0.4, 128), "organ": (organ, 0.35, 128),
    "guitar": (guitar, 0.5, 128), "bass": (bass, 0.25, 128), "harp": (harp, 1.6, 128),
    "strings": (strings, 0.7, 128), "brass": (brass, 0.35, 128),
    "bells": (glockenspiel, 2.5, 128), "vibraphone": (vibraphone, 0.8, 128), "marimba": (marimba, 1.2, 128),
    "studio-kit": (studio_kit, 1, 192), "analog-kit": (analog_kit, 1, 192),
    "club-kit": (club_kit, 1, 192), "lofi-kit": (lofi_kit, 1, 160),
}


def write(name, notes, release, kbps):
    gap = int(GAP * RATE)
    row = np.zeros((2, int(FIRST_AT * RATE)))
    click = int(CLICK_AT * RATE)
    row[:, click] = 0.95
    parts, at, zones = [row], row.shape[1], []
    for n in sorted(notes, key=lambda n: (n.low, n.velocity)):
        zones.append([n.low, n.high, round(float(n.root), 3), round(n.velocity, 3), round((at - click) / RATE, 6),
                      round(n.audio.shape[1] / RATE, 6), round(n.loop[0], 6), round(n.loop[1], 6), round(float(n.gain), 3)])
        parts += [n.audio * 0.89, np.zeros((2, gap))]
        at += n.audio.shape[1] + gap
        zones[-1][-1] = round(zones[-1][-1] / 0.89, 3)
    audio = np.concatenate(parts, axis=1)
    command = ["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ac", "2", "-ar", str(RATE), "-i", "-",
               "-codec:a", "libmp3lame", "-b:a", f"{kbps}k", "-map_metadata", "-1", str(SOUNDS / f"{name}.mp3")]
    subprocess.run(command, check=True, input=audio.T.astype("<f4").tobytes())
    size = (SOUNDS / f"{name}.mp3").stat().st_size
    print(f"{name}: {len(zones)} zones, {audio.shape[1] / RATE:.0f} s, {size / 1e6:.1f} MB", flush=True)
    return {"release": release, "zones": zones}


def main():
    SOUNDS.mkdir(parents=True, exist_ok=True)
    if not ONLY:
        # One process each, as they take a while.
        jobs = [subprocess.Popen([sys.executable, "-I", __file__, str(ORIGINALS), name]) for name in ALL]
        if any(job.wait() for job in jobs):
            raise SystemExit("Some instruments failed.")
        write_zones()
        return
    for name in ONLY:
        make, release, kbps = ALL[name]
        print(name, flush=True)
        (SOUNDS / f"{name}.json").write_text(json.dumps(write(name, make(), release, kbps)), "utf8")


def write_zones():
    """Gathers what every process made into the file the app reads."""
    entries = []
    for name in ALL:
        part = SOUNDS / f"{name}.json"
        sound = json.loads(part.read_text("utf8"))
        part.unlink()
        zones = ",\n    ".join(json.dumps(z) for z in sound["zones"])
        entries.append(f'  "{name}": {{ "release": {sound["release"]}, "zones": [\n    {zones}\n  ] }}')
    ZONES.write_text("{\n" + ",\n".join(entries) + "\n}\n", "utf8", newline="\n")


main()
