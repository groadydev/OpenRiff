//! Classic synthesizer sounds: oscillators through a filter.

use super::{advance, decay, pan, pitch_hz, saw, Filter, Patch, Rng, Sound};

const OSCS: usize = 5;
/// The filter and vibrato are refreshed this often, in frames.
const CONTROL: u32 = 16;

#[derive(Clone, Copy, PartialEq)]
enum Wave {
    Saw,
    Square,
    Sine,
}

#[derive(Clone, Copy)]
struct Def {
    wave: Wave,
    oscs: usize,
    /// Spread between the outermost oscillators and the note, in cents.
    detune: f32,
    width: f32,
    /// Level of a sine one octave down.
    sub: f32,
    /// Filter cutoff: a fixed part, a part that follows the note, and a part that follows loudness.
    cutoff: f32,
    track: f32,
    env: f32,
    damping: f32,
    attack: f32,
    decay: f32,
    sustain: f32,
    release: f32,
    /// In cents.
    vibrato: f32,
    /// Semitones the note falls from as it starts.
    drop: f32,
    gain: f32,
}

const CLASSIC: Def = Def {
    wave: Wave::Saw, oscs: 2, detune: 2.6, width: 0.0, sub: 0.0,
    cutoff: 300.0, track: 1.5, env: 5000.0, damping: 1.2,
    attack: 0.004, decay: 0.35, sustain: 0.55, release: 0.09,
    vibrato: 0.0, drop: 0.0, gain: 0.28,
};

fn def(id: u32) -> Def {
    match id {
        7 => Def { // Synth bass
            oscs: 1, sub: 0.6, cutoff: 120.0, env: 2200.0, damping: 0.7,
            attack: 0.003, decay: 0.28, sustain: 0.5, release: 0.07, gain: 0.42, ..CLASSIC
        },
        8 => Def { // Sub bass
            wave: Wave::Sine, oscs: 1, cutoff: 8000.0, damping: 2.0,
            attack: 0.003, decay: 0.9, sustain: 0.3, release: 0.12, drop: 12.0, gain: 0.45, ..CLASSIC
        },
        9 => Def { // Saw lead
            oscs: 3, detune: 9.0, width: 0.5, cutoff: 1200.0, track: 3.0, damping: 0.9,
            decay: 0.4, sustain: 0.75, release: 0.12, vibrato: 12.0, gain: 0.26, ..CLASSIC
        },
        10 => Def { // Square lead
            wave: Wave::Square, oscs: 2, detune: 4.0, width: 0.2, cutoff: 900.0, track: 3.0, env: 2500.0,
            decay: 0.4, sustain: 0.8, release: 0.1, vibrato: 14.0, gain: 0.2, ..CLASSIC
        },
        11 => Def { // Warm pad
            oscs: 5, detune: 14.0, width: 1.0, cutoff: 350.0, track: 1.0, env: 1400.0, damping: 1.4,
            attack: 0.6, decay: 1.5, sustain: 0.8, release: 1.1, gain: 0.45, ..CLASSIC
        },
        12 => Def { // Pluck
            oscs: 3, detune: 8.0, width: 0.7, cutoff: 250.0, env: 6500.0, damping: 0.9,
            attack: 0.002, decay: 0.17, sustain: 0.0, release: 0.17, gain: 0.42, ..CLASSIC
        },
        13 => Def { // Strings
            oscs: 5, detune: 10.0, width: 0.8, cutoff: 700.0, track: 2.5, env: 1600.0, damping: 1.6,
            attack: 0.16, decay: 1.0, sustain: 0.85, release: 0.35, vibrato: 8.0, gain: 0.3, ..CLASSIC
        },
        14 => Def { // Brass
            oscs: 3, detune: 6.0, width: 0.4, cutoff: 250.0, track: 1.2, env: 3800.0, damping: 1.3,
            attack: 0.045, decay: 0.35, sustain: 0.75, release: 0.12, vibrato: 6.0, gain: 0.34, ..CLASSIC
        },
        _ => CLASSIC,
    }
}

pub(super) struct Synth {
    def: Def,
    rate: f32,
    velocity: f32,
    hz: f32,
    tone: f32,
    gain: f32,
    /// Step multiplier for vibrato and the starting drop.
    bend: f32,
    phases: [f32; OSCS],
    steps: [f32; OSCS],
    pans: [[f32; 2]; OSCS],
    sub_phase: f32,
    filters: [Filter; 2],
    /// Gain change per frame while the note fades in, then the later stages' multipliers.
    attack: f32,
    decay: f32,
    release: f32,
    attacking: bool,
    level: f32,
    age: u32,
}

impl Sound for Synth {
    fn start(patch: &Patch, pitch: u8, velocity: f32, rate: f32, rng: &mut Rng) -> Option<Self> {
        let def = def(patch.id);
        let hz = pitch_hz(pitch as f32 + patch.octave as f32 * 12.0);
        let mut phases = [0.0; OSCS];
        let mut steps = [0.0; OSCS];
        let mut pans = [[1.0; 2]; OSCS];
        for i in 0..def.oscs {
            // Spreads the oscillators evenly from -1 to 1.
            let at = if def.oscs == 1 { 0.0 } else { 2.0 * i as f32 / (def.oscs - 1) as f32 - 1.0 };
            phases[i] = if def.oscs > 2 { rng.next().abs().min(0.999) } else { i as f32 * 0.5 };
            steps[i] = (hz * 2f32.powf(at * def.detune / 1200.0) / rate).min(0.45);
            pans[i] = pan(at * def.width);
        }
        Some(Synth {
            rate, velocity, hz, phases, steps, pans,
            tone: 2f32.powf(patch.tone * 2.5),
            gain: def.gain * velocity / (def.oscs as f32).sqrt() * 0.7,
            bend: 1.0,
            sub_phase: 0.0,
            filters: [Filter::default(); 2],
            attack: 1.0 / (patch.attack_time(def.attack).max(0.001) * rate),
            decay: 1.0 - decay(def.decay, rate),
            release: decay(patch.release_time(def.release), rate),
            attacking: true,
            level: 0.0,
            age: 0,
            def,
        })
    }

    fn next(&mut self, released: bool) -> [f32; 2] {
        let d = &self.def;
        if released {
            self.attacking = false;
            self.level *= self.release;
        } else if self.attacking {
            self.level += self.attack;
            if self.level >= 1.0 {
                self.level = 1.0;
                self.attacking = false;
            }
        } else {
            self.level += (d.sustain - self.level) * self.decay;
        }
        if self.age % CONTROL == 0 {
            let loud = self.velocity * self.level * self.level;
            let cutoff = (d.cutoff + self.hz * d.track + d.env * loud) * self.tone;
            self.filters[0].set(cutoff, d.damping, self.rate);
            self.filters[1].coefs = self.filters[0].coefs;
            self.filters[1].damping = d.damping;
            let t = self.age as f32 / self.rate;
            let vibrato = (t * 5.5 * std::f32::consts::TAU).sin() * (t / 0.5).min(1.0) * d.vibrato / 100.0;
            self.bend = 2f32.powf((vibrato + d.drop * (-t / 0.02).exp()) / 12.0);
        }
        self.age = self.age.wrapping_add(1);

        let mut mix = [0.0; 2];
        for i in 0..d.oscs {
            let step = (self.steps[i] * self.bend).min(0.45);
            let phase = &mut self.phases[i];
            let x = match d.wave {
                Wave::Saw => saw(*phase, step),
                Wave::Square => saw(*phase, step) - saw((*phase + 0.5).fract(), step),
                Wave::Sine => {
                    // Slightly squashed, so small speakers can hear it too.
                    let s = (*phase * std::f32::consts::TAU).sin();
                    s * 1.5 / (1.0 + 0.5 * s.abs())
                }
            };
            advance(phase, step);
            mix[0] += x * self.pans[i][0];
            mix[1] += x * self.pans[i][1];
        }
        if d.sub > 0.0 {
            let x = (self.sub_phase * std::f32::consts::TAU).sin() * d.sub;
            advance(&mut self.sub_phase, self.steps[0] * 0.5);
            mix = [mix[0] + x, mix[1] + x];
        }
        let g = self.level * self.gain;
        [self.filters[0].next(mix[0])[0] * g, self.filters[1].next(mix[1])[0] * g]
    }

    fn level(&self) -> f32 {
        if self.attacking { 1.0 } else { self.level }
    }
}
