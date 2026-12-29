"""Turns the original recordings into the app's instruments.

    python fetch.py <folder>    downloads the originals listed in sources.json
    python build.py <folder>    writes apps/web/public/sounds and apps/web/src/model/sounds.json
    python build.py <folder> flute trap-kit    only makes these again, two or more

Needs ffmpeg, and the Python packages numpy and scipy.

Every note is cut to start with its attack, tuned, and brought to an even level.
An instrument becomes one MP3 with all its notes in a row. The MP3 starts with a
click, which the app uses to find out how much silence the decoder added.
"""

import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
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


def tuning(x, pitch, skip=0.08, seconds=1.5, average=False):
    """How far the sound is from `pitch`, in semitones, from its strongest low overtones.

    `average` finds the middle of a vibrato instead of its strongest point.
    """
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
        if average:
            i = a + float((np.arange(b - a) * mag[a:b] ** 2).sum() / (mag[a:b] ** 2).sum())
        strength = mag[a:b].max()
        off += 12 * np.log2(i * RATE / size / middle) * strength
        weight += strength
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
    m = re.search(r"(?:^|[_ -])([A-Ga-g])([#b]?)(-?\d)(?=[_.v-]|$)", text)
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
        points = (0.0, 0.0)
        score = None
        if loop:
            x, start, length, score = add_loop(x[:, : int(seconds * RATE)], fade=blend)
            points = (start, length)
            # A held note is mostly its loop.
            off = tuning(x[:, round(start * RATE) :], pitch, 0, length, average=True)
        else:
            off = tuning(x, pitch)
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


# --- More recorded instruments ----------------------------------------------------


def apart(sounds, gap):
    """Leaves out notes that are closer together than `gap` semitones, to keep the file small."""
    keep = []
    for p in sorted({p for p, _, _ in sounds}):
        if not keep or p - keep[-1] >= gap:
            keep.append(p)
    done, out = set(), []
    for p, v, x in sorted(sounds, key=lambda s: (s[0], s[1])):
        if p in keep and (p, v) not in done:
            done.add((p, v))
            out.append((p, v, x))
    return out


def recorded(pattern, seconds, velocities=None, gap=1, change=None, only=None, **more):
    """An instrument whose files have their notes in their names."""
    def make():
        sounds = []
        for path in files(pattern):
            if only and not re.search(only, path.name):
                continue
            for mark, velocity in (velocities or {"": 1.0}).items():
                if re.search(mark, path.name):
                    sounds.append((note_name(path.stem), velocity, path))
        sounds = [(p, v, read(path)) for p, v, path in apart(sounds, gap)]
        if change:
            sounds = [(p, v, change(x)) for p, v, x in sounds]
        return melodic("", sounds, seconds, **more)
    return make


def held(pattern, seconds=4.0, gap=3, **more):
    """An instrument that sounds for as long as a key is held."""
    return recorded(pattern, seconds, gap=gap, loop=True, **{"share": 0.25, "before": 12, "level": 0.05, "blend": 0.25, **more})


def fading(points):
    """Low notes ring longer than high ones."""
    return lambda p: float(np.interp(p, [q for q, _ in points], [s for _, s in points]))


PIANO = "upright-piano-KW/samples/*.flac"


def felt(x):
    """Felt between hammers and strings takes away the edge of the attack."""
    x = pass_filter(pass_filter(x, 1500, "low", 1), 4500, "low")
    n = ms(14)
    x[:, :n] *= np.linspace(0.2, 1, n)
    return x


def out_of_tune(x):
    """The strings of each note have drifted apart."""
    return brighten(mix(pan(repitch(x, 0.09), -0.4), pan(repitch(x, -0.09), 0.4)), 1800, 0.8)


def ring(x, seconds, decay):
    """Lets a note that was cut short ring on, by repeating its end while it dies away."""
    if x.shape[1] >= seconds * RATE:
        return x
    x, start, length, _ = add_loop(x, first=x.shape[1] / RATE * 0.55, shortest=0.35, fade=0.12)
    a, n = round(start * RATE), round(length * RATE)
    times_more = int(np.ceil((seconds * RATE - a) / n))
    x = np.concatenate([x[:, :a]] + [x[:, a : a + n]] * times_more, axis=1)
    x[:, a:] *= np.exp(-np.arange(x.shape[1] - a) / (decay * RATE))
    return x


def rhodes():
    by_root = {}
    for r in from_sfz("jlearman.jRhodes3c/**/_jRhodes-stereo-looped.sfz"):
        by_root.setdefault(key(r["pitch_keycenter"]), []).append(r)
    sounds = []
    for root, regions in by_root.items():
        regions.sort(key=lambda r: int(r.get("hivel", 127)))
        sounds += [(root, 0.6, read(regions[max(0, len(regions) - 3)]["path"])), (root, 1.0, read(regions[-1]["path"]))]
    long, decay = fading([(29, 5.5), (60, 4.5), (96, 2)]), fading([(29, 3.5), (60, 2.2), (96, 0.8)])
    sounds = [(p, v, ring(x, long(p) + 0.3, decay(p))) for p, v, x in sounds]
    return melodic("rhodes", sounds, long, level=0.05, offset=0, tilt=-0.4)


def picked_bass():
    regions = [r for r in from_sfz("electric-bass-YR/Picked*.sfz") if r["path"]]
    sounds = [(key(r.get("pitch_keycenter", r.get("key", "60"))), 1.0, read(r["path"])) for r in regions]
    return melodic("picked-bass", sounds, 4.5, level=0.07, fade=0.4, offset=0)


def digital_bass():
    return recorded("lately-bass/samples/*.wav", 3, level=0.07, fade=0.4, offset=0)()


def section(kind, seconds, loop=False, **more):
    """Cellos, violas and violins, each where they sound best."""
    def make():
        sounds = {}
        for part, low, high in (("Cello", 0, 43), ("Viola", 43, 55), ("Violin", 55, 127)):
            folder = next(p for p in (ORIGINALS / f"VSCO-2-CE/Strings/{part} Section").iterdir() if p.name.lower().startswith(kind))
            for path in sorted(folder.glob("*_v2*.wav")):
                pitch = note_name(re.sub(r"_v\d.*", "", path.stem))
                if low <= pitch < high:
                    sounds.setdefault(pitch, path)
        return melodic(kind, [(p, 1.0, read(path)) for p, path in sounds.items()], seconds, loop=loop, **more)
    return make


def sax(kind):
    def make():
        text = (files(f"MTG.SoloSax/*/Data/{kind}_f_rr1.txt")[0]).read_text("utf8", "ignore")
        sounds = []
        for body in text.split("<region>")[1:]:
            values = dict(re.findall(r"(\w+)=(\S+)", body))
            path = files(f"MTG.SoloSax/*/Samples/{Path(values['sample']).stem}.flac")[0]
            sounds.append((key(values.get("pitch_keycenter", values.get("key", "60"))), 1.0, path))
        sounds = [(p, v, read(path)) for p, v, path in apart(sounds, 3)]
        return melodic(kind, sounds, 4, loop=True, share=0.25, before=12, level=0.05, blend=0.2)
    return make


def timpani():
    # Measured by hand, as each drum makes the others ring and its fifth is louder than the note itself.
    drums = {"1": 41.46, "2": 46.80, "3": 49.50, "4": 52.47, "5": 54.55}
    notes = []
    for path in files("VCSL/**/Timpani 1/Hit/*.wav"):
        x = cut_start(read(path), 0.1)
        pitch = drums[path.name[7]]
        velocity = 0.6 if "_v2_" in path.name else 1.0
        x = fade_end(x, 3, 1)
        notes.append(Note(unit(x), pitch, velocity, gain=min(0.75, 0.07 / loudness(x) * np.abs(x).max())))
    return spread(notes)


def choir():
    """Many singers: every note is sung by five takes at slightly different pitches and times."""
    takes = [(note_name(p.stem), read(p)) for p in files("legato_vocal_tutorial/**/vowel_a_*.wav")]
    takes = [(p, cut_start(x, 0.2, before=20)) for p, x in takes]
    offset = octave_offset("choir", takes)
    takes = [(p + offset + tuning(x, p + offset, 0.4, 3), x) for p, x in takes]
    rng = np.random.default_rng(4)
    sounds = []
    low, high = min(p for p, _ in takes), max(p for p, _ in takes)
    for root in range(int(low) - 7, int(high) + 8, 4):
        near = sorted(takes, key=lambda t: abs(t[0] - root))[:4]
        parts = []
        for i, side in enumerate((-0.7, -0.35, 0, 0.35, 0.7)):
            pitch, x = near[i % len(near)]
            y = repitch(x, root - pitch + rng.uniform(-0.12, 0.12))
            parts.append(shift(pan(y / loudness(y), side), rng.uniform(0, 45)))
        n = min(p.shape[1] for p in parts)
        sounds.append((root, 1.0, pass_filter(mix(*(p[:, :n] for p in parts)), 7000, "low", 1)))
    return melodic("choir", sounds, 4.5, share=0.25, level=0.045, loop=True, before=30, offset=0, blend=0.5)


# --- Drums made from scratch ---------------------------------------------------------

RNG = np.random.default_rng(1)


def times(seconds):
    return np.arange(int(seconds * RATE)) / RATE


def both(x):
    return np.stack([x, x])


def dies(t, seconds):
    return np.exp(-t / seconds)


def boom(top, low, bend, decay, seconds=1.2, click=0.0):
    """A sine that falls from `top` to `low` hertz, as electronic kicks and toms do."""
    t = times(seconds)
    phase = 2 * np.pi * np.cumsum(low + (top - low) * dies(t, bend)) / RATE
    x = np.sin(phase) * dies(t, decay)
    return both(x + click * RNG.normal(size=len(t)) * dies(t, 0.002))


def hiss(decay, low, high=None, seconds=1.0):
    t = times(seconds)
    x = both(RNG.normal(size=len(t)) * dies(t, decay))
    x = pass_filter(x, low, "high")
    return unit(pass_filter(x, high, "low") if high else x)


def metal(decay, low, seconds=1.5, tune=1.0):
    """Six square waves that don't fit together, the way old drum machines made cymbals."""
    t = times(seconds)
    x = sum(signal.square(2 * np.pi * f * tune * t + i) for i, f in enumerate((205.3, 304.4, 369.6, 522.7, 540.0, 800.0)))
    return unit(pass_filter(both(x * dies(t, decay)), low, "high", 3))


def tone(freq, decay, seconds=0.6, wave=np.sin):
    t = times(seconds)
    return both(wave(2 * np.pi * freq * t) * dies(t, decay))


def machine_clap(tail=0.09):
    t = times(0.7)
    burst = sum((t >= at) * dies(np.maximum(t - at, 0), 0.006) for at in (0, 0.011, 0.022))
    x = both(RNG.normal(size=len(t)) * (burst + 0.6 * (t >= 0.03) * dies(np.maximum(t - 0.03, 0), tail)))
    return unit(pass_filter(pass_filter(x, 750, "high"), 4500, "low", 1))


def machine_bell():
    a, b = (tone(f, 0.13, wave=signal.square) for f in (540, 800))
    return unit(pass_filter(pass_filter(a + b, 400, "high"), 3800, "low"))


def machine_kit(kick, snare, hat, opened, tom, change=lambda x: x, clap=None):
    one = lambda x, at=0.0: [[change(pan(x, at) if at else x)]]
    crash = lambda: mix(metal(0.9, 5000, 3.2), 0.8 * hiss(0.8, 4000, seconds=3.2))
    return (hits("kick", one(kick)) + hits("snare", one(snare)) + hits("clap", one(clap if clap is not None else machine_clap()))
            + hits("closed", one(hat, 0.1)) + hits("open", one(opened, 0.1))
            + hits("rim", one(unit(mix(tone(1700, 0.008), 0.6 * tone(480, 0.012)))))
            + hits("low tom", one(tom(1), 0.3)) + hits("mid tom", one(tom(1.35), 0.05)) + hits("high tom", one(tom(1.8), -0.25))
            + hits("crash", one(crash())) + hits("ride", one(mix(metal(0.7, 6000, 2.5, 1.3), 0.25 * tone(3200, 0.3, 2.5))))
            + hits("tambourine", one(hiss(0.06, 7000), -0.3)) + hits("cowbell", one(machine_bell(), 0.2))
            + hits("shaker", one(hiss(0.03, 6000), -0.35)) + hits("claves", one(tone(2500, 0.025), -0.2))
            + hits("conga", one(boom(400, 330, 0.01, 0.09, 0.5), 0.2)))


def trap_kit():
    kick = drive(boom(230, 48, 0.018, 0.28, 0.9, 0.35), 2.4)
    snare = drive(mix(0.7 * tone(190, 0.06), 0.4 * tone(335, 0.04), 0.9 * hiss(0.09, 1400)), 1.8)
    return machine_kit(kick, snare, metal(0.025, 8000), metal(0.22, 7500), lambda k: boom(150 * k, 82 * k, 0.03, 0.25))


def house_kit():
    kick = drive(mix(boom(290, 52, 0.022, 0.2, 0.8, 0.5), 0.25 * hiss(0.004, 2500)), 1.9)
    snare = drive(mix(0.8 * boom(260, 185, 0.012, 0.08, 0.6), 0.75 * hiss(0.11, 1800, 9000)), 1.5)
    bright = lambda decay: unit(mix(metal(decay, 8000, tune=1.6), 0.7 * hiss(decay, 8500, seconds=1.5)))
    return machine_kit(kick, snare, bright(0.03), bright(0.2), lambda k: boom(170 * k, 95 * k, 0.03, 0.2, 1, 0.1), clap=machine_clap(0.12))


def hard_kit():
    body = drive(boom(420, 55, 0.03, 0.35, 0.9, 0.6), 14)
    kick = drive(pass_filter(brighten(body, 900, 0.8, cut=45), 7000, "low", 1), 2)
    snare = drive(mix(boom(330, 200, 0.012, 0.08, 0.6), 0.9 * hiss(0.13, 1500)), 4)
    return machine_kit(kick, snare, metal(0.03, 7000, tune=1.5), metal(0.2, 6500, tune=1.5),
                       lambda k: boom(200 * k, 95 * k, 0.04, 0.25), lambda x: drive(x, 2.5))


def eighties_kit():
    def gated(x, seconds=0.24):
        """A burst of room that is cut off at once, the sound of the decade."""
        n = int(0.5 * RATE)
        t = np.arange(n) / RATE
        room = both(RNG.normal(size=n) * dies(t, 0.6))
        room[1] = RNG.normal(size=n) * dies(t, 0.6)
        wet = signal.oaconvolve(x, pass_filter(room, 5500, "low", 1), axes=1)[:, : int(0.6 * RATE)]
        gate = np.clip((seconds - np.arange(wet.shape[1]) / RATE) / 0.03, 0, 1)
        return mix(unit(x), 0.55 * unit(wet) * gate)
    snare = [drive(gated(rusty(f"snare_14/center/*/sn_center_vl{v}_rr1", 1, "oh")[:, : int(0.15 * RATE)]), 1.7) for v in (7, 10)]
    kick = drive(mix(unit(boom(210, 58, 0.015, 0.14, 0.6, 0.7)), 0.4 * hiss(0.006, 3000)), 1.6)
    kit = machine_kit(kick, snare[1], metal(0.03, 7500, tune=1.2), metal(0.2, 7000, tune=1.2),
                      lambda k: gated(boom(330 * k, 85 * k, 0.09, 0.3, 0.9, 0.2), 0.45), clap=drive(claps(4, 8), 2))
    return [n for n in kit if PADS[n.low] not in ("snare", "crash", "ride")] + hits("snare", [[snare[0]], [snare[1]]]) + rusty_cymbals()


def chip_kit():
    def noise(rate, decay, seconds=0.6):
        """The noise channel of an old console: random steps, held for a while each."""
        t = times(seconds)
        steps = RNG.choice([-1.0, 1.0], size=int(seconds * rate) + 2)
        level = np.ceil(dies(t, decay) * 15) / 15
        return both(steps[(t * rate).astype(int)] * level)
    def sweep(top, low, decay):
        t = times(0.4)
        phase = np.cumsum(low + (top - low) * dies(t, decay / 3)) / RATE
        steps = np.round(np.abs((phase % 1) * 4 - 2) * 7.5 - 7.5) / 7.5
        return both(steps * np.ceil(dies(t, decay) * 15) / 15)
    kick = sweep(260, 45, 0.09)
    snare = mix(0.6 * noise(11000, 0.07), 0.5 * sweep(300, 150, 0.05))
    pads = {"kick": kick, "snare": snare, "clap": noise(7000, 0.05), "closed": noise(22050, 0.015), "open": noise(22050, 0.1),
            "rim": noise(5000, 0.01, 0.2), "low tom": sweep(220, 70, 0.14), "mid tom": sweep(320, 105, 0.12), "high tom": sweep(440, 150, 0.1),
            "crash": noise(15000, 0.4, 2), "ride": noise(22050, 0.12), "tambourine": noise(18000, 0.04), "cowbell": tone(660, 0.07, wave=signal.square),
            "shaker": noise(20000, 0.025), "claves": tone(1980, 0.03, wave=signal.square), "conga": sweep(380, 240, 0.08)}
    return [n for pad, x in pads.items() for n in hits(pad, [[x]], 0.8)]


# --- More recorded drums ---------------------------------------------------------------


def rusty_cymbals(change=lambda x: x):
    return (hits("crash", [[change(brighten(rusty(f"crash_17/cr/*/cr_vl{v}_rr1", 0.8, "oh", "cl"), 4000, 0.8, cut=700))] for v in (3, 5)])
            + hits("ride", [[change(brighten(rusty(f"ride_22/rd/*/rd_vl{v}_rr1", 0.8, "oh", "cl"), 4000, 0.8, cut=500))] for v in (4, 9)]))


def rusty_kit(kick, snare, hat, toms, rest=lambda x: x):
    """One recorded drum set, treated in different ways for different styles."""
    def hats(n, v, r):
        return hat(pass_filter(rusty(f"hihat_14/{n}/*/ht_{n}_vl{v}_rr{r}", 0.8, "cl", "oh"), 900, "high"), n)
    rims = [[rest(shorten(rusty(f"snare_14/sidestick/*/sn_ss_vl{v}_rr1", 1, "oh"), 0.15))] for v in (2, 4)]
    return (hits("kick", kick) + hits("snare", [[snare(rusty(f"snare_14/center/*/sn_center_vl{v}_rr{r}", 1, "oh")) for r in (1, 2)] for v in (3, 7, 10)])
            + hits("clap", [[rest(drive(claps(3, 7, s), 2)) for s in (0, 2)]])
            + hits("closed", [[hats("cl", v, r) for r in (1, 2)] for v in (2, 4, 6)]) + hits("open", [[hats("open", v, 1)] for v in (3, 6)])
            + hits("rim", rims) + rusty_toms(toms) + rusty_cymbals(rest) + percussion(rest))


def big_kick(near, room, change):
    out = []
    for v in (4, 9, 14):
        close = brighten(rusty(f"kick_24/kick/*/k_vl{v}_rr1", 1, "kick"), 1500, near, cut=40)
        far = pass_filter(rusty(f"kick_24/kick/*/k_vl{v}_rr1", 1, "oh"), 60, "high")
        out.append([change(mix(unit(close), room * unit(far)))])
    return out


def rock_kit():
    snare = lambda x: drive(shorten(brighten(x, 2000, 1.2, cut=120), 0.32), 2.6)
    hat = lambda x, n: shorten(x, 0.16 if n == "cl" else 0.9)
    return rusty_kit(big_kick(7, 0.6, lambda x: drive(x, 2.4)), snare, hat, lambda x: drive(brighten(x, 1800, 1.8, cut=55), 2.2))


def break_kit():
    """Played faster than it was recorded, squashed, and slightly coarse."""
    old = lambda x: drive(pass_filter(crush(repitch(x, 3)), 9000, "low", 1), 2)
    snare = lambda x: old(shorten(brighten(x, 2500, 1.2, cut=150), 0.16))
    return rusty_kit(big_kick(4, 0.8, lambda x: old(shorten(x, 0.16))), snare, lambda x, n: old(shorten(x, 0.1 if n == "cl" else 0.4)), old, old)


def boom_bap_kit():
    dusty = lambda x: drive(pass_filter(crush(repitch(x, -2)), 6500, "low", 1), 2.2)
    snare = lambda x: dusty(mix(unit(shorten(brighten(x, 2000, 1.5, cut=130), 0.11)), 0.35 * hiss(0.05, 1500, 8000)))
    low = boom(110, 56, 0.02, 0.16, 0.5)
    kick = big_kick(3, 0.5, lambda x: dusty(mix(unit(shorten(x, 0.14)), 0.6 * low)))
    return rusty_kit(kick, snare, lambda x, n: dusty(shorten(x, 0.09 if n == "cl" else 0.35)), dusty, dusty)


def jazz_kit():
    def layers(name, marks, change=lambda x: x):
        return [[change(jazz(f"mid/{name.format(m)}.flac"))] for m in marks]
    thin = lambda x: pass_filter(x, 500, "high")
    ride = hits("ride", layers("ride/mid_ride_ride_vl{}_rr1", (1, 3), thin), 1.25)
    return (hits("kick", layers("kick/mid_kick_snon_vl{}_rr1", (1, 2, 4)), 0.75)
            + hits("snare", layers("snare/mid_snare_center_vl{}", (4, 8, 13)), 0.9)
            + hits("clap", [[claps(2, 9, s) for s in (0, 2)]], 0.8)
            + hits("closed", layers("hh/mid_hh_closed_vl{}_rr1", (1, 2, 3), thin)) + hits("open", layers("hh/mid_hh_open_vl{}_rr1", (2, 3), thin))
            + hits("rim", layers("snare/mid_snare_crossstick_vl{}", (5, 10, 15)))
            + hits("low tom", layers("ltom/mid_ltom_center_vl{}", (5, 11), lambda x: repitch(x, -2)))
            + hits("mid tom", layers("ltom/mid_ltom_center_vl{}", (5, 11), lambda x: repitch(x, 2)))
            + hits("high tom", layers("htom/mid_htom_center_vl{}", (5, 11))) + hits("crash", layers("crash/mid_crash_crash_vl{}_rr1", (1, 3), thin))
            + ride + percussion())


def brush_kit():
    def layers(path, marks, *mics):
        low = 50 if "kick" in path else 500
        return [[brighten(rusty(path.replace("?", str(m)), 0.7, *mics), 4000, 0.3, cut=low)] for m in marks]
    snare = [[brighten(rusty(f"snare_14/brush/*/sn_b_vl{v}_rr{r}", 0.7, "oh", "top"), 3000, 0.3, cut=120) for r in (1, 2)] for v in (1, 3, 5)]
    rim = [[rusty(f"snare_14/sidestick/*/sn_ss_vl{v}_rr1", 1, "oh")] for v in (2, 4)]
    return (hits("kick", layers("kick_24_nodamp/kick/*/k_nodamp_vl?_rr1", (2, 4, 6), "kick", "oh"), 0.75)
            + hits("snare", snare, 0.85) + hits("clap", [[claps(2, 9, s) for s in (0, 2)]], 0.7)
            + hits("closed", layers("hihat_14/cl_brush/*/ht_cl_b_vl?_rr1", (2, 4), "cl", "oh"))
            + hits("open", layers("hihat_14/open_brush/*/ht_open_b_vl?_rr1", (2, 4), "cl", "oh"))
            + hits("rim", rim, 0.8) + rusty_toms(lambda x: pass_filter(brighten(x, 1500, 0.4, cut=50), 5000, "low", 1))
            + hits("crash", layers("crash_17/brush/*/cr_b_vl?_rr1", (1, 3), "oh")) + hits("ride", layers("ride_22/brush/*/rd_b_vl?_rr1", (1, 3), "oh", "cl"))
            + percussion())


def vcsl(pattern, at=0.0, count=2, change=lambda x: x):
    """Takes of one hit from the community sample library."""
    return [change(pan(read(p), at)) for p in files(f"VCSL/**/{pattern}")[:count]]


def perc(pattern, at=0.0, count=2):
    return [pan(read(p), at) for p in files(f"virtuosity_drums/Samples/perc/{pattern}")[:count]]


def latin_kit():
    return (hits("kick", [vcsl("Tumba_HitN_v2*"), vcsl("Tumba_HitN_v4*")])
            + hits("snare", [perc("oh/timbales/timb14_vl2*"), perc("oh/timbales/timb14_vl4*")])
            + hits("clap", [[claps(2, 8, s) for s in (0, 2)]])
            + hits("closed", [vcsl("Cabasa1_Hit*", -0.25)]) + hits("open", [vcsl("Guiro_Med*", 0.3, 1)], 0.9)
            + hits("rim", [perc("oh/timbales/timb13_vl2*", 0.2), perc("oh/timbales/timb13_vl5*", 0.2)], 1.1)
            + hits("low tom", [vcsl("Tumba_HitN_v3*", 0.3)]) + hits("mid tom", [vcsl("BongoL_Hit1_v1*", -0.2), vcsl("BongoL_Hit1_v3*", -0.2)])
            + hits("high tom", [vcsl("BongoH_Hit1_v1*", -0.3), vcsl("BongoH_Hit1_v3*", -0.3)])
            + hits("crash", [vcsl("susCymb1_hit_stick_mp*", 0, 1)]) + hits("ride", [vcsl("Agogo_High_v1*", 0.3), vcsl("Agogo_High_v3*", 0.3)])
            + hits("tambourine", [vcsl("Agogo_Low_v1*", 0.3), vcsl("Agogo_Low_v2*", 0.3)], 1.3)
            + [n for n in percussion() if PADS[n.low] in ("cowbell", "shaker", "claves")]
            + hits("conga", [vcsl("Conga_HitN_v1*", 0.15), vcsl("Conga_HitN_v3*", 0.15)], 1.3))


def world_kit():
    return (hits("kick", [vcsl("HDrumL_Hit_v2*"), vcsl("HDrumL_Hit_v3*")]) + hits("snare", [vcsl("Darbuka_4_hit_vl1*"), vcsl("Darbuka_4_hit_vl2*")], 0.9)
            + hits("clap", [[claps(3, 9, s) for s in (0, 2)]])
            + hits("closed", [perc("close/tambourine/*", -0.2, 1)]) + hits("open", [vcsl("sleighbell1_shake1*", 0.2, 1)])
            + hits("rim", [vcsl("Darbuka_3_hit_vl1*", 0.1), vcsl("Darbuka_3_hit_vl2*", 0.1)], 1.2)
            + hits("low tom", [vcsl("HDrumS_Hit_v2*", 0.3), vcsl("HDrumS_Hit_v3*", 0.3)])
            + hits("mid tom", [vcsl("Cajon_hit3_p_*"), vcsl("Cajon_hit3_f*")]) + hits("high tom", [vcsl("Cajon_hit1_mp_*", -0.1), vcsl("Cajon_hit1_fff_*", -0.1)])
            + hits("crash", [vcsl("Triangle1_Hit_v2*", 0.3, 1)], 0.5) + hits("ride", [vcsl("wood_click3_vl2*", 0.3, 1)])
            + [n for n in percussion() if PADS[n.low] in ("tambourine", "shaker")]
            + hits("cowbell", [vcsl("Agogo_High_v2*", 0.25)]) + hits("claves", [vcsl("wood_click2_mp*", -0.2, 1)])
            + hits("conga", [vcsl("Darbuka_1_hit_vl1*", 0.1), vcsl("Darbuka_1_hit_vl2*", 0.1)], 1.4))


def orchestral_kit():
    low = lambda x: repitch(x, -5)
    middle = lambda x: repitch(x, 4)
    return (hits("kick", [vcsl("BDrumNew_hit_v3*"), vcsl("BDrumNew_hit_v7*")])
            + hits("snare", [vcsl("Snare2_HitSN_v3*"), vcsl("Snare2_HitSN_v6*")]) + hits("clap", [vcsl("wood_click3_vl2*", 0, 1)])
            + hits("closed", [vcsl("Triangle1_HitM_v1*", 0.3, 1)]) + hits("open", [vcsl("Triangle1_Hit_v2*", 0.3, 1)])
            + hits("rim", [[shorten(rusty("snare_14/sidestick/*/sn_ss_vl4_rr1", 1, "oh"), 0.15)]])
            + hits("low tom", [vcsl("TomL_HitM_v2*", 0.3, 2, low), vcsl("TomL_HitM_v3*", 0.3, 2, low)], 1.2)
            + hits("mid tom", [vcsl("TomL_HitM_v2*", 0, 2), vcsl("TomL_HitM_v3*", 0, 2)], 1.2)
            + hits("high tom", [vcsl("TomH_HitM_v2*", -0.3), vcsl("TomH_HitM_v3*", -0.3)], 1.2)
            + hits("crash", [vcsl("cymbal_crash2_mp*", 0, 1), vcsl("cymbal_crash2_fff*", 0, 1)], 1.3)
            + hits("ride", [vcsl("susCymb1_hit_stick_pp*", 0.2, 1), vcsl("susCymb1_hit_stick_mp*", 0.2, 1)])
            + hits("cowbell", [vcsl("Sleighbells_Hit*", -0.2)]) + hits("claves", [vcsl("wood_click2_mp*", 0.2, 1)])
            + hits("conga", [vcsl("gong_2_mp*", 0, 1), vcsl("gong_2_f*", 0, 1)], 1.2)
            + [n for n in percussion() if PADS[n.low] in ("tambourine", "shaker")])


SOFT_LOUD = {"60": 0.6, "100": 1.0}
MORE = {
    "upright-piano": (recorded(PIANO, fading([(24, 7), (48, 6), (72, 4), (96, 1.8), (108, 1.2)]), {"vL": 0.6, "vH": 1.0}, level=0.05, tilt=-0.6), 0.45, 112),
    "felt-piano": (recorded(PIANO, fading([(24, 6), (60, 5), (96, 2)]), {"vL": 1.0}, change=felt, level=0.045, tilt=-0.6), 0.6, 112),
    "honky-tonk": (recorded(PIANO, fading([(24, 4), (60, 3.5), (96, 1.5)]), {"vH": 1.0}, change=out_of_tune, level=0.05, tilt=-0.6), 0.3, 128),
    "electric-grand": (recorded("GregSullivan.E-Pianos/CP80/Samples/*.flac", fading([(27, 6), (60, 4.5), (96, 2)]), {"-MP": 0.6, "-F$|-F\\.": 1.0}, gap=6, level=0.05, tilt=-0.4), 0.4, 112),
    "rhodes": (rhodes, 0.35, 112),
    "pianet": (recorded("GregSullivan.E-Pianos/Pianet T/Samples/*.flac", 3.5, {"_P\\.": 0.6, "_FF": 1.0}, gap=6, level=0.05), 0.2, 112),
    "fm-piano": (recorded("fm-piano1/samples/*.flac", fading([(36, 5), (84, 3)]), SOFT_LOUD, gap=6, level=0.05), 0.4, 112),
    "clavinet": (recorded("VCSL/**/Clavisynth/*.wav", 3, level=0.05, fade=0.5), 0.12, 112),
    "harpsichord": (recorded("VCSL/**/Harpsichord, French/Sustains/*.wav", 4, level=0.05), 0.2, 128),
    "chamber-organ": (held("VCSL/**/Renaissance Organ/8'/*.wav", level=0.04), 0.25, 112),
    "accordion": (held("button-accordion-HN/**/*.flac", gap=4, level=0.045), 0.15, 112),
    "acoustic-guitar": (recorded("karoryfer.shinyguitar/Samples/acoustic/*.wav", fading([(40, 5), (76, 2.5)]), {"_vl2": 0.6, "_vl4": 1.0}, gap=3, level=0.05, fade=0.4), 0.4, 112),
    "clean-guitar": (recorded("electric-guitar-FSBS-clean/samples/**/*_01.flac", 5, level=0.05, fade=0.4), 0.3, 112),
    "jazz-guitar": (recorded("electric-guitar-FSBS-jazz/samples/**/*_01.flac", 5, level=0.05, fade=0.4), 0.25, 112),
    "twang-guitar": (recorded("karoryfer.black-and-green-guitars/Samples/green/ord/*_f_rr1.wav", 4.5, gap=3, level=0.05, fade=0.4), 0.3, 112),
    "muted-guitar": (recorded("electric-guitar-FSBS-clean/samples/**/*_01.flac", 0.8, change=lambda x: pass_filter(shorten(cut_start(x, 0.08), 0.11), 3200, "low", 1), level=0.06, fade=0.2), 0.05, 128),
    "crunch-guitar": (recorded("electric-guitar-FSBS-dist2/samples/**/*_01.flac", 5, level=0.05, fade=0.4), 0.12, 128),
    "distorted-guitar": (recorded("electric-guitar-FSBS-dist1/samples/**/*_01.flac", 6, level=0.05, fade=0.4), 0.12, 128),
    "palm-mute-guitar": (recorded("electric-guitar-FSBS-dist1/samples/**/*_01.flac", 0.9, change=lambda x: pass_filter(shorten(cut_start(x, 0.08), 0.13), 2600, "low"), level=0.06, fade=0.2), 0.05, 128),
    "ukulele": (recorded("ukulele1/samples/*.flac", 2.5, level=0.05, fade=0.4), 0.3, 112),
    "banjo": (recorded("ganjo/Common/*.wav", 3, gap=3, level=0.05, fade=0.4), 0.3, 112),
    "strumstick": (recorded("VCSL/**/Strumstick/Finger/*.wav", 4, gap=2, level=0.05), 0.5, 112),
    "picked-bass": (picked_bass, 0.2, 112),
    "bright-bass": (recorded("karoryfer.growlybass/sustain/*.wav", 4.5, {"_f_": 0.7, "_ff_": 1.0}, gap=4, level=0.07, fade=0.4), 0.2, 112),
    "vintage-bass": (recorded("karoryfer.black-and-blue-basses/Samples/babyblue/reg/*.wav", 4.5, {"_f_": 0.7, "_ff_": 1.0}, gap=4, level=0.07, fade=0.4), 0.2, 112),
    "upright-bass": (recorded("dsmolken.double-bass/pizz/*.wav", 3.5, {"_mb": 0.65, "_fb": 1.0}, level=0.07, fade=0.4), 0.2, 112),
    "digital-bass": (digital_bass, 0.12, 128),
    "violin": (held("VSCO-2-CE/Strings/Solo Violin/**/*.wav"), 0.25, 112),
    "cello": (held("karoryfer-bigcat.cello/Samples/sus/*_f_d.wav"), 0.3, 112),
    "contrabass": (held("VSCO-2-CE/Strings/Solo Contrabass/**/*.wav", level=0.06), 0.35, 112),
    "staccato-strings": (section("spic", 1.2, level=0.06, share=0.2, before=6, fade=0.4), 0.3, 128),
    "pizzicato": (section("pizz", 1.5, level=0.06, fade=0.6), 0.5, 128),
    "tremolo-strings": (section("trem", 4, loop=True, share=0.3, level=0.045, before=25, blend=0.4), 0.5, 112),
    "trumpet": (held("VSCO-2-CE/Brass/Trumpet/susvib/*_v2_*.wav"), 0.15, 112),
    "muted-trumpet": (held("VSCO-2-CE/Brass/Trumpet/harmonM-sus/*_v3_*.wav"), 0.15, 112),
    "trombone": (held("VSCO-2-CE/Brass/Tenor Trombone/sus/*.wav"), 0.15, 112),
    "french-horn": (held("VSCO-2-CE/Brass/F Horn/sus/*.wav", only=r"_v3_|_[DF]4_"), 0.3, 112),
    "tuba": (held("VSCO-2-CE/Brass/Tuba/sus/*.wav", level=0.06), 0.15, 112),
    "timpani": (timpani, 1.5, 128),
    "flute": (held("VSCO-2-CE/Woodwinds/Flute/susvib/*.wav"), 0.15, 112),
    "piccolo": (held("VSCO-2-CE/Woodwinds/Piccolo/Sus/*.wav", level=0.04), 0.15, 112),
    "recorder": (held("VCSL/**/Baroque Alto Recorder/SusVib/*.wav", level=0.045), 0.12, 112),
    "oboe": (held("VSCO-2-CE/Woodwinds/Oboe/Vib/*.wav"), 0.15, 112),
    "clarinet": (held("VSCO-2-CE/Woodwinds/Clarinet/susLong/*.wav", only=r"^(?!.*F#5)"), 0.15, 112),
    "bassoon": (held("VSCO-2-CE/Woodwinds/Bassoon/vib/*.wav"), 0.15, 112),
    "soprano-sax": (sax("sop"), 0.12, 112), "alto-sax": (sax("alt"), 0.12, 112), "bari-sax": (sax("bar"), 0.12, 112),
    "tenor-sax": (held("VCSL/**/Tenor Saxophone/Vibrato/*.wav"), 0.12, 112),
    "harmonica": (held("VCSL/**/Harmonica-Hohner*/**/*.wav"), 0.12, 112),
    "kalimba": (recorded("VCSL/**/Kalimba, Kenya/*.wav", 3, only=r"^(?!.*_k15_)", gap=2, level=0.05), 0.8, 112),
    "handpan": (recorded("hang-D-minor/samples/*.flac", 4, {"_03": 0.6, "_05": 1.0}, level=0.05), 1.5, 112),
    "steel-drums": (recorded("jlearman.SteelDrum/flac/*.flac", 2.5, gap=3, level=0.05), 0.6, 112),
    "balafon": (recorded("VCSL/**/Balafon/**/*.wav", 1.5, {"_vl1": 0.6, "_vl3": 1.0}, level=0.05, fade=0.5), 0.6, 128),
    "zither": (recorded("VCSL/**/Dan Tranh/**/*.wav", 4, gap=3, level=0.05), 0.8, 112),
    "erhu": (held("aliexpress-erhu/Samples/sus/*.wav"), 0.15, 112),
    "psaltery": (held("VCSL/**/LongBow/*.wav", level=0.04), 1.0, 112),
    "bagpipes": (held("bagpipe/samples/small/*.flac", only="^(?!drone)", gap=2), 0.08, 112),
    "ocarina": (held("ocarina1/samples/*.flac", only=r"^(?!F#4)"), 0.12, 112),
    "choir": (choir, 0.6, 128),
    "voice": (held("legato_vocal_tutorial/**/vowel_a_*.wav", gap=3), 0.2, 112),
    "synth-choir": (held("synth-pad-choir/samples/*.flac", level=0.045, blend=0.4), 0.8, 112),
    "string-machine": (held("synth-strings-1/samples/*.flac", level=0.045, blend=0.4), 0.6, 112),
    "synth-brass": (held("synth-brass-1/samples/*.flac"), 0.3, 112),
    "xylophone": (recorded("VCSL/**/Xylophone/**/*.wav", 1.2, {"_pp_": 0.6, "_ff_": 1.0}, level=0.045, fade=0.4), 0.8, 128),
    "tubular-bells": (recorded("VCSL/**/Tubular Bells 1/*.wav", 5, level=0.045), 3.0, 112),
    "hand-chimes": (recorded("VCSL/**/Hand Chimes/*.wav", 4, level=0.045), 1.5, 112),
    "glass-harmonica": (held("VCSL/**/Wine Glasses/**/*.wav", level=0.04, blend=0.4), 1.2, 112),
    "rock-kit": (rock_kit, 1, 160), "jazz-kit": (jazz_kit, 1, 160), "brush-kit": (brush_kit, 1, 160), "trap-kit": (trap_kit, 1, 160),
    "house-kit": (house_kit, 1, 160), "hard-kit": (hard_kit, 1, 160), "break-kit": (break_kit, 1, 160), "boom-bap-kit": (boom_bap_kit, 1, 160),
    "eighties-kit": (eighties_kit, 1, 160), "chip-kit": (chip_kit, 1, 128), "latin-kit": (latin_kit, 1, 160), "world-kit": (world_kit, 1, 160),
    "orchestral-kit": (orchestral_kit, 1, 160),
}


# --- Writing -----------------------------------------------------------------------

# Instrument, how long a released note takes to fade, and kilobits per second.
ALL = {
    "piano": (piano, 0.5, 160), "electric-piano": (electric_piano, 0.4, 128), "organ": (organ, 0.35, 128),
    "guitar": (guitar, 0.5, 128), "bass": (bass, 0.25, 128), "harp": (harp, 1.6, 128),
    "strings": (strings, 0.7, 128), "brass": (brass, 0.35, 128),
    "bells": (glockenspiel, 2.5, 128), "vibraphone": (vibraphone, 0.8, 128), "marimba": (marimba, 1.2, 128),
    "studio-kit": (studio_kit, 1, 192), "analog-kit": (analog_kit, 1, 192),
    "club-kit": (club_kit, 1, 192), "lofi-kit": (lofi_kit, 1, 160),
    **MORE,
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
    if len(ONLY) == 1:
        make, release, kbps = ALL[ONLY[0]]
        (SOUNDS / f"{ONLY[0]}.json").write_text(json.dumps(write(ONLY[0], make(), release, kbps)), "utf8")
        return
    # One process each, as they take a while, but not so many that the computer gets slow.
    def build(name):
        done = subprocess.run([sys.executable, "-I", __file__, str(ORIGINALS), name], capture_output=True, text=True)
        print(name, done.stdout, done.stderr, sep="\n", flush=True)
        return done.returncode == 0
    names = ONLY or list(ALL)
    with ThreadPoolExecutor(6) as pool:
        failed = [name for name, good in zip(names, pool.map(build, names)) if not good]
    write_zones(set(names) - set(failed))
    if failed:
        raise SystemExit(f"These failed: {', '.join(failed)}")


def write_zones(made):
    """Puts what every process made into the file the app reads, beside what was there."""
    sounds = json.loads(ZONES.read_text("utf8")) if ZONES.exists() else {}
    for name in made:
        part = SOUNDS / f"{name}.json"
        sounds[name] = json.loads(part.read_text("utf8"))
        part.unlink()
    entries = []
    for name in ALL:
        if name in sounds:
            zones = ",\n    ".join(json.dumps(z) for z in sounds[name]["zones"])
            entries.append(f'  "{name}": {{ "release": {sounds[name]["release"]}, "zones": [\n    {zones}\n  ] }}')
    ZONES.write_text("{\n" + ",\n".join(entries) + "\n}\n", "utf8", newline="\n")


main()
