//! Drum kits, built from pitched thumps, filtered noise and metallic ringing.

use super::{advance, decay, pan, Filter, Patch, Rng, Sound};

pub(super) const PADS: usize = 16;

/// Which pad a General MIDI drum note plays. The order matches `PADS` in
/// `apps/web/src/model/instruments.ts`.
pub(super) fn pad_for(pitch: u8) -> Option<usize> {
    Some(match pitch {
        35 | 36 => 0,
        38 | 40 => 1,
        39 => 2,
        42 | 44 => 3,
        46 => 4,
        37 => 5,
        41 | 43 => 6,
        45 | 47 => 7,
        48 | 50 => 8,
        49 | 52 | 55 | 57 => 9,
        51 | 53 | 59 => 10,
        54 | 58 => 11,
        56 => 12,
        69 | 70 | 82 => 13,
        75..=77 => 14,
        60..=64 => 15,
        _ => return None,
    })
}

#[derive(Clone, Copy)]
struct Def {
    /// The thump: pitch, how many times higher it starts, how fast it falls, level and ring.
    hz: f32,
    sweep: f32,
    sweep_time: f32,
    tone: f32,
    ring: f32,
    /// A second pitch, relative to the first.
    second: f32,
    second_level: f32,
    /// Noise: level, length, filter frequency, resonance, and which part of the filter is used.
    noise: f32,
    length: f32,
    color: f32,
    damping: f32,
    band: usize,
    /// Level of the metallic ringing that is mixed into the noise.
    metal: f32,
    /// Extra bursts before the main one, as in a clap.
    bursts: u32,
    drive: f32,
    pan: f32,
    gain: f32,
}

const LOW: usize = 0;
const BAND: usize = 1;
const HIGH: usize = 2;

const SILENT: Def = Def {
    hz: 100.0, sweep: 0.0, sweep_time: 0.03, tone: 0.0, ring: 0.1, second: 1.0, second_level: 0.0,
    noise: 0.0, length: 0.1, color: 1000.0, damping: 1.4, band: BAND, metal: 0.0, bursts: 0,
    drive: 0.0, pan: 0.0, gain: 1.0,
};

/// The analog-style kit, which the other kits are variations of.
const KIT: [Def; PADS] = [
    // Kick
    Def { hz: 49.0, sweep: 3.2, sweep_time: 0.022, tone: 1.0, ring: 0.34, noise: 0.12, length: 0.006, color: 2500.0, band: LOW, drive: 0.6, gain: 0.85, ..SILENT },
    // Snare
    Def { hz: 182.0, sweep: 0.5, sweep_time: 0.012, tone: 0.55, ring: 0.075, second: 1.81, second_level: 0.4, noise: 0.75, length: 0.11, color: 1900.0, damping: 1.7, band: HIGH, gain: 0.6, ..SILENT },
    // Clap
    Def { noise: 2.0, length: 0.1, color: 1250.0, damping: 0.75, band: BAND, bursts: 3, gain: 0.62, ..SILENT },
    // Closed hi-hat
    Def { noise: 0.5, length: 0.028, color: 7600.0, damping: 1.0, band: HIGH, metal: 0.7, pan: 0.2, gain: 0.42, ..SILENT },
    // Open hi-hat
    Def { noise: 0.5, length: 0.24, color: 7200.0, damping: 1.0, band: HIGH, metal: 0.7, pan: 0.2, gain: 0.4, ..SILENT },
    // Rimshot
    Def { hz: 830.0, tone: 0.8, ring: 0.014, second: 2.1, second_level: 0.6, noise: 0.4, length: 0.006, color: 3000.0, pan: -0.15, gain: 0.55, ..SILENT },
    // Low, mid and high tom
    Def { hz: 82.0, sweep: 0.7, sweep_time: 0.045, tone: 1.0, ring: 0.26, noise: 0.12, length: 0.03, color: 900.0, pan: 0.35, gain: 0.7, ..SILENT },
    Def { hz: 118.0, sweep: 0.7, sweep_time: 0.04, tone: 1.0, ring: 0.22, noise: 0.12, length: 0.03, color: 1200.0, pan: 0.1, gain: 0.66, ..SILENT },
    Def { hz: 168.0, sweep: 0.7, sweep_time: 0.035, tone: 1.0, ring: 0.18, noise: 0.12, length: 0.03, color: 1500.0, pan: -0.25, gain: 0.62, ..SILENT },
    // Crash
    Def { noise: 0.8, length: 0.75, color: 4200.0, damping: 1.4, band: HIGH, metal: 0.5, pan: -0.3, gain: 0.42, ..SILENT },
    // Ride
    Def { hz: 3100.0, tone: 0.1, ring: 0.3, second: 1.47, second_level: 0.7, noise: 0.22, length: 0.55, color: 6000.0, band: HIGH, metal: 0.55, pan: 0.35, gain: 0.7, ..SILENT },
    // Tambourine
    Def { noise: 0.8, length: 0.09, color: 8200.0, damping: 0.6, band: HIGH, metal: 0.4, bursts: 1, pan: -0.3, gain: 0.34, ..SILENT },
    // Cowbell
    Def { hz: 562.0, tone: 0.7, ring: 0.11, second: 1.504, second_level: 0.8, drive: 1.5, pan: 0.25, gain: 0.42, ..SILENT },
    // Shaker
    Def { noise: 1.0, length: 0.045, color: 6200.0, damping: 0.9, band: BAND, bursts: 1, pan: -0.35, gain: 0.55, ..SILENT },
    // Claves
    Def { hz: 2480.0, tone: 0.9, ring: 0.026, pan: -0.2, gain: 0.5, ..SILENT },
    // Conga
    Def { hz: 205.0, sweep: 0.25, sweep_time: 0.015, tone: 1.0, ring: 0.14, second: 1.55, second_level: 0.2, noise: 0.2, length: 0.008, color: 1800.0, pan: 0.2, gain: 0.6, ..SILENT },
];

fn def(kit: u32, pad: usize) -> Def {
    let d = KIT[pad];
    match (kit, pad) {
        // Studio kit: natural drums with shorter lows and more air.
        (100, 0) => Def { hz: 58.0, sweep: 1.6, sweep_time: 0.014, ring: 0.15, second: 1.6, second_level: 0.22, noise: 0.5, length: 0.012, color: 3200.0, drive: 0.2, ..d },
        (100, 1) => Def { hz: 196.0, ring: 0.09, noise: 0.95, length: 0.15, color: 1300.0, band: HIGH, ..d },
        (100, 3 | 4) => Def { noise: 0.8, metal: 0.45, color: 6400.0, length: d.length * 1.25, ..d },
        (100, 6..=8) => Def { sweep: 0.3, noise: 0.35, length: 0.05, ring: d.ring * 1.2, second: 1.52, second_level: 0.25, ..d },
        (100, 9 | 10) => Def { metal: d.metal * 0.7, length: d.length * 1.4, ..d },
        // Club kit: hard and tight.
        (102, 0) => Def { hz: 52.0, sweep: 6.5, sweep_time: 0.018, ring: 0.21, noise: 0.35, length: 0.004, color: 5000.0, drive: 2.5, gain: 0.75, ..d },
        (102, 1) => Def { hz: 215.0, sweep: 1.4, ring: 0.05, noise: 1.0, length: 0.13, color: 2600.0, drive: 0.8, gain: 0.5, ..d },
        (102, 2) => Def { color: 1700.0, length: 0.16, bursts: 4, ..d },
        (102, 3 | 4) => Def { metal: 1.0, noise: 0.35, color: 9000.0, length: d.length * 0.8, ..d },
        // Lo-fi kit: dark and dusty.
        (103, 0) => Def { hz: 62.0, sweep: 1.4, ring: 0.17, noise: 0.35, length: 0.02, color: 900.0, drive: 1.6, gain: 0.72, ..d },
        (103, 1) => Def { hz: 165.0, ring: 0.07, noise: 1.1, length: 0.09, color: 1700.0, damping: 1.0, band: BAND, drive: 1.0, gain: 0.72, ..d },
        (103, 3 | 4 | 9 | 10) => Def { color: 4300.0, damping: 0.7, band: BAND, length: d.length * 0.8, gain: d.gain * 1.9, ..d },
        _ => d,
    }
}

/// Clashing square waves that make cymbals sound like metal.
const METAL_HZ: [f32; 6] = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];
const BURST_SECONDS: f32 = 0.011;

pub(super) struct Drum {
    def: Def,
    pad: usize,
    rate: f32,
    rng: Rng,
    phases: [f32; 2],
    step: f32,
    sweep: f32,
    sweep_fade: f32,
    tone: f32,
    tone_fade: f32,
    noise: f32,
    noise_fade: f32,
    burst: f32,
    burst_fade: f32,
    metal: [f32; 6],
    metal_step: f32,
    filter: Filter,
    gain: f32,
    pans: [f32; 2],
    age: u32,
}

impl Sound for Drum {
    fn start(patch: &Patch, pitch: u8, velocity: f32, rate: f32, rng: &mut Rng) -> Option<Self> {
        let pad = pad_for(pitch)?;
        let set = patch.pads[pad];
        let def = def(patch.id, pad);
        let tune = 2f32.powf((set.tune / 12.0) + patch.octave as f32);
        let stretch = 4f32.powf(set.decay) * 2f32.powf(patch.release);
        let mut filter = Filter::default();
        // Softer hits are also darker.
        let color = def.color * tune * 2f32.powf(patch.tone * 1.2) * (0.75 + 0.25 * velocity);
        filter.set(color, def.damping, rate);
        Some(Drum {
            pad,
            rate,
            rng: Rng((rng.next().to_bits() | 1) ^ 0x5bd1_e995),
            phases: [0.0; 2],
            step: def.hz * tune / rate,
            sweep: def.sweep,
            sweep_fade: decay(def.sweep_time, rate),
            tone: def.tone,
            tone_fade: decay(def.ring * stretch, rate),
            noise: def.noise.max(def.metal),
            noise_fade: decay(def.length * stretch, rate),
            burst: 1.0,
            burst_fade: decay(BURST_SECONDS * 0.4, rate),
            metal: [0.0, 0.3, 0.6, 0.1, 0.8, 0.45],
            metal_step: tune * 2.0 / rate,
            filter,
            gain: def.gain * set.level * velocity,
            pans: pan(def.pan),
            age: 0,
            def,
        })
    }

    fn next(&mut self, _released: bool) -> [f32; 2] {
        let d = &self.def;
        let mut out = 0.0;
        if self.tone > 1e-5 {
            let step = (self.step * (1.0 + self.sweep)).min(0.4);
            let wave = |p: f32| (p * std::f32::consts::TAU).sin();
            out += (wave(self.phases[0]) + wave(self.phases[1]) * d.second_level) * self.tone;
            advance(&mut self.phases[0], step);
            advance(&mut self.phases[1], (step * d.second).min(0.45));
            self.sweep *= self.sweep_fade;
            self.tone *= self.tone_fade;
        }
        if self.noise > 1e-5 {
            let mut x = self.rng.next() * d.noise;
            if d.metal > 0.0 {
                let mut m = 0.0;
                for (phase, hz) in self.metal.iter_mut().zip(METAL_HZ) {
                    m += if *phase < 0.5 { 1.0 } else { -1.0 };
                    advance(phase, hz * self.metal_step);
                }
                x += m / 3.0 * d.metal;
            }
            // Quick bursts first, then the long one.
            let spacing = (BURST_SECONDS * self.rate) as u32;
            if self.age < d.bursts * spacing {
                if self.age % spacing == 0 {
                    self.burst = 0.8;
                }
                x *= self.burst;
                self.burst *= self.burst_fade;
            } else {
                x *= self.noise / d.noise.max(d.metal);
                self.noise *= self.noise_fade;
            }
            out += self.filter.next(x)[d.band];
        }
        self.age = self.age.wrapping_add(1);
        if d.drive > 0.0 {
            let k = 1.0 + d.drive;
            out = (out * k).tanh() / k.tanh();
        }
        out *= self.gain;
        [out * self.pans[0], out * self.pans[1]]
    }

    fn level(&self) -> f32 {
        self.tone.max(self.noise)
    }

    fn chokes(&self, other: &Self) -> bool {
        matches!(self.pad, 3 | 4) && other.pad == 4
    }
}
