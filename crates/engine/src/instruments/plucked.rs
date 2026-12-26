//! Plucked strings: a burst of noise circling a delay line (Karplus-Strong).

use super::{decay, pan, pitch_hz, Patch, Rng, Sound};

/// Long enough for 24 Hz at 96 kHz.
const LINE: usize = 4096;

struct Def {
    /// Seconds the string rings, for middle C.
    ring: f32,
    /// How fast overtones die, up to 0.5.
    damping: f32,
    /// Where along the string it is plucked.
    position: f32,
    /// How hard the pick is; higher is brighter.
    bright: f32,
    release: f32,
    gain: f32,
}

const GUITAR: Def = Def { ring: 3.2, damping: 0.34, position: 0.17, bright: 0.55, release: 0.12, gain: 0.6 };
const HARP: Def = Def { ring: 4.5, damping: 0.22, position: 0.4, bright: 0.35, release: 0.8, gain: 0.55 };
const BASS: Def = Def { ring: 4.0, damping: 0.5, position: 0.23, bright: 0.16, release: 0.08, gain: 0.8 };

pub(super) struct Plucked {
    line: [f32; LINE],
    length: usize,
    at: usize,
    /// Loop loss per pass, overtone damping, and the fine-tuning filter.
    keep: f32,
    damping: f32,
    tune: f32,
    last: f32,
    tuned: [f32; 2],
    attack: f32,
    fade_in: f32,
    release: f32,
    fade_out: f32,
    pans: [f32; 2],
    gain: f32,
    /// Peak of the current pass, and of the one before.
    peak: f32,
    loud: f32,
}

impl Sound for Plucked {
    fn start(patch: &Patch, pitch: u8, velocity: f32, rate: f32, rng: &mut Rng) -> Option<Self> {
        let def = match patch.id {
            5 => &HARP,
            6 => &BASS,
            _ => &GUITAR,
        };
        let mut hz = pitch_hz(pitch as f32 + patch.octave as f32 * 12.0).min(rate / 8.0);
        while rate / hz > (LINE - 2) as f32 {
            hz *= 2.0;
        }
        // The damping filter delays by `damping` frames; the tuning filter makes up the rest.
        let exact = rate / hz - def.damping;
        let length = (exact - 0.1).floor();
        let rest = exact - length;

        let mut line = [0.0; LINE];
        let n = length as usize;
        let soft = (def.bright * 2f32.powf(patch.tone * 2.0) * (0.35 + 0.65 * velocity)).min(1.0);
        let mut low = 0.0;
        for x in &mut line[..n] {
            low += (rng.next() - low) * soft;
            *x = low;
        }
        // Plucking at one spot silences the overtones that stand still there.
        let gap = ((n as f32 * def.position) as usize).max(1);
        let burst = line;
        for i in 0..n {
            line[i] -= burst[(i + n - gap) % n];
        }
        let mean = line[..n].iter().sum::<f32>() / n as f32;
        let power = line[..n].iter().map(|x| (x - mean).powi(2)).sum::<f32>() / n as f32;
        let scale = 0.35 / power.sqrt().max(1e-6);
        for x in &mut line[..n] {
            *x = (*x - mean) * scale;
        }

        let ring = def.ring * (261.6 / hz).powf(0.35);
        Some(Plucked {
            line,
            length: n,
            at: 0,
            keep: (-1.0 / (ring * 0.45 * hz)).exp(),
            damping: def.damping,
            tune: (1.0 - rest) / (1.0 + rest),
            last: 0.0,
            tuned: [0.0; 2],
            attack: 0.0,
            fade_in: 1.0 / (patch.attack_time(0.0008) * rate).max(1.0),
            release: 1.0,
            fade_out: decay(patch.release_time(def.release), rate),
            pans: pan(((pitch as f32 - 60.0) / 120.0).clamp(-0.25, 0.25)),
            gain: def.gain * velocity,
            peak: 0.0,
            loud: 1.0,
        })
    }

    fn next(&mut self, released: bool) -> [f32; 2] {
        let x = self.line[self.at];
        let damped = ((1.0 - self.damping) * x + self.damping * self.last) * self.keep;
        self.last = x;
        let [before, after] = self.tuned;
        let y = self.tune * (damped - after) + before;
        self.tuned = [damped, y];
        self.line[self.at] = y;
        self.peak = self.peak.max(x.abs());
        self.at += 1;
        if self.at == self.length {
            self.at = 0;
            self.loud = std::mem::take(&mut self.peak);
        }
        self.attack = (self.attack + self.fade_in).min(1.0);
        if released {
            self.release *= self.fade_out;
        }
        let g = x * self.attack * self.release * self.gain;
        [g * self.pans[0], g * self.pans[1]]
    }

    fn level(&self) -> f32 {
        self.loud * self.release
    }
}
