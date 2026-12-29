//! Classic synthesizer sounds: oscillators through a filter.

use super::{advance, decay, pan, pitch_hz, saw, Filter, Patch, Rng, Sound};

const OSCS: usize = 7;
/// Drawbars of an organ: multiples of the note's frequency.
const BARS: [f32; 9] = [0.5, 1.5, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 8.0];
/// The filter and vibrato are refreshed this often, in frames.
const CONTROL: u32 = 16;

#[derive(Clone, Copy, PartialEq)]
enum Wave {
    Saw,
    Square,
    Triangle,
    Sine,
    /// Sines at the frequencies of an organ's drawbars.
    Organ([f32; 9]),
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
    /// How much of the wave a square is up, from 0 to 1.
    pulse: f32,
    /// A sine that bends the oscillators' phase: its frequency as a multiple of the note's, how
    /// strongly, the seconds until it has died away, and the share that stays.
    fm: [f32; 4],
    /// Level of noise.
    noise: f32,
    /// Removes what is below this, in Hz.
    thin: f32,
    /// How hard the sound is pushed into distortion.
    drive: f32,
    /// Moves the filter up and down: times per second, and octaves.
    wobble: [f32; 2],
    /// Moves the filter one way: octaves per second, and the most octaves.
    sweep: [f32; 2],
    /// Makes single random ticks, as dust on a record does, this many times per second.
    dust: f32,
    /// Semitones the note falls from as it starts.
    drop: f32,
    gain: f32,
}

const CLASSIC: Def = Def {
    wave: Wave::Saw, oscs: 2, detune: 2.6, width: 0.0, sub: 0.0,
    cutoff: 300.0, track: 1.5, env: 5000.0, damping: 1.2,
    attack: 0.004, decay: 0.35, sustain: 0.55, release: 0.09,
    vibrato: 0.0, pulse: 0.5, fm: [0.0; 4], noise: 0.0, thin: 0.0, drive: 0.0,
    wobble: [0.0; 2], sweep: [0.0; 2], dust: 0.0, drop: 0.0, gain: 0.28,
};

/// Plain sines with a filter that lets everything through.
const PURE: Def = Def { wave: Wave::Sine, oscs: 1, cutoff: 16000.0, env: 0.0, damping: 2.0, ..CLASSIC };
const ORGAN: Def = Def {
    oscs: 1, cutoff: 5500.0, track: 0.0, env: 0.0, damping: 1.6,
    attack: 0.004, decay: 1.0, sustain: 1.0, release: 0.05, vibrato: 7.0, ..CLASSIC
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
        // --- Basses
        60 => Def { // 808 bass
            attack: 0.002, decay: 1.6, sustain: 0.0, release: 0.1, drop: 19.0, drive: 1.6, cutoff: 5000.0, gain: 0.35, ..PURE
        },
        61 => Def { // Reese bass
            oscs: 3, detune: 22.0, width: 0.35, sub: 0.5, cutoff: 480.0, track: 1.2, env: 250.0, damping: 1.1,
            attack: 0.01, decay: 1.0, sustain: 0.9, release: 0.12, drive: 1.2, wobble: [0.35, 0.5], gain: 0.56, ..CLASSIC
        },
        62 => Def { // Acid bass
            oscs: 1, cutoff: 160.0, track: 1.0, env: 3800.0, damping: 0.16,
            attack: 0.002, decay: 0.2, sustain: 0.12, release: 0.05, drive: 1.8, gain: 0.3, ..CLASSIC
        },
        63 => Def { // Growl bass
            oscs: 2, detune: 5.0, fm: [1.0, 3.2, 0.35, 0.5], cutoff: 260.0, track: 2.0, env: 3000.0, damping: 0.45,
            attack: 0.03, decay: 0.3, sustain: 0.6, release: 0.06, drive: 3.0, sub: 0.6, gain: 0.44, ..PURE
        },
        64 => Def { // FM bass
            fm: [2.0, 2.4, 0.12, 0.12], decay: 0.35, sustain: 0.45, attack: 0.002, release: 0.07, drive: 0.8, gain: 0.34, ..PURE
        },
        // --- Leads
        65 => Def { // Supersaw
            oscs: 7, detune: 19.0, width: 1.0, cutoff: 2600.0, track: 4.0, env: 6000.0, damping: 1.4, thin: 120.0,
            attack: 0.005, decay: 0.8, sustain: 0.85, release: 0.22, gain: 0.42, ..CLASSIC
        },
        66 => Def { // Soft lead
            wave: Wave::Triangle, oscs: 2, detune: 3.0, cutoff: 1500.0, track: 3.0, env: 800.0, damping: 1.6,
            attack: 0.02, decay: 0.5, sustain: 0.85, release: 0.15, vibrato: 14.0, gain: 0.23, ..CLASSIC
        },
        67 => Def { // Whistle lead
            attack: 0.03, decay: 0.5, sustain: 0.9, release: 0.12, vibrato: 22.0, noise: 0.015, gain: 0.3, ..PURE
        },
        68 => Def { // Chip lead
            wave: Wave::Square, oscs: 1, pulse: 0.25, cutoff: 14000.0, env: 0.0, damping: 2.0,
            attack: 0.001, decay: 0.3, sustain: 0.65, release: 0.02, vibrato: 10.0, gain: 0.2, ..CLASSIC
        },
        69 => Def { // Chip triangle
            wave: Wave::Triangle, oscs: 1, cutoff: 12000.0, env: 0.0, damping: 2.0,
            attack: 0.001, decay: 0.3, sustain: 1.0, release: 0.01, gain: 0.23, ..CLASSIC
        },
        70 => Def { // Rave stab
            oscs: 5, detune: 10.0, width: 0.8, pulse: 0.35, wave: Wave::Square, cutoff: 700.0, track: 2.0, env: 7000.0, damping: 0.7,
            attack: 0.001, decay: 0.24, sustain: 0.1, release: 0.16, drive: 1.4, thin: 150.0, gain: 0.72, ..CLASSIC
        },
        71 => Def { // Hard lead
            oscs: 3, detune: 10.0, width: 0.5, cutoff: 1600.0, track: 3.0, env: 5000.0, damping: 0.5,
            attack: 0.003, decay: 0.5, sustain: 0.8, release: 0.1, drive: 5.0, thin: 140.0, gain: 0.40, ..CLASSIC
        },
        72 => Def { // Dark bell
            fm: [3.5, 2.2, 0.9, 0.0], oscs: 2, detune: 4.0, width: 0.6, cutoff: 5000.0,
            attack: 0.002, decay: 0.75, sustain: 0.0, release: 0.6, gain: 0.44, ..PURE
        },
        73 => Def { // Soft pluck
            wave: Wave::Triangle, oscs: 3, detune: 7.0, width: 0.8, cutoff: 500.0, track: 2.0, env: 2600.0, damping: 1.4,
            attack: 0.002, decay: 0.3, sustain: 0.0, release: 0.3, gain: 0.39, ..CLASSIC
        },
        // --- Pads
        74 => Def { // Air pad
            oscs: 5, detune: 16.0, width: 1.0, cutoff: 1800.0, track: 2.0, env: 1500.0, damping: 1.7, thin: 350.0, noise: 0.12,
            attack: 0.9, decay: 2.0, sustain: 0.85, release: 1.6, gain: 0.34, ..CLASSIC
        },
        75 => Def { // Dark pad
            oscs: 5, detune: 12.0, width: 1.0, sub: 0.25, cutoff: 180.0, track: 1.0, env: 300.0, damping: 1.5,
            attack: 0.9, decay: 2.0, sustain: 0.9, release: 1.6, wobble: [0.12, 0.5], gain: 0.62, ..CLASSIC
        },
        76 => Def { // Glass pad
            fm: [4.0, 0.9, 2.5, 0.35], oscs: 5, detune: 9.0, width: 1.0,
            attack: 0.5, decay: 2.5, sustain: 0.7, release: 1.8, gain: 0.4, ..PURE
        },
        77 => Def { // Sweep pad
            oscs: 5, detune: 15.0, width: 1.0, cutoff: 200.0, track: 1.0, env: 200.0, damping: 0.6, sweep: [0.7, 4.0],
            attack: 0.4, decay: 2.0, sustain: 0.9, release: 1.2, gain: 0.4, ..CLASSIC
        },
        // --- Organs and keys
        78 => Def { // Jazz organ
            wave: Wave::Organ([0.8, 0.8, 0.8, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]), gain: 0.3, ..ORGAN
        },
        79 => Def { // Rock organ
            wave: Wave::Organ([0.8, 0.7, 0.8, 0.6, 0.3, 0.35, 0.2, 0.2, 0.35]), drive: 2.2, vibrato: 11.0, gain: 0.26, ..ORGAN
        },
        80 => Def { // House organ
            wave: Wave::Organ([0.7, 0.0, 1.0, 0.0, 0.55, 0.0, 0.0, 0.25, 0.0]), attack: 0.002, decay: 0.28, sustain: 0.35, vibrato: 0.0, gain: 0.29, ..ORGAN
        },
        81 => Def { // Music box
            fm: [7.0, 0.55, 0.12, 0.0], attack: 0.001, decay: 0.75, sustain: 0.0, release: 0.9, gain: 0.28, ..PURE
        },
        82 => Def { // Celesta
            fm: [4.0, 0.7, 0.35, 0.0], attack: 0.002, decay: 0.6, sustain: 0.0, release: 0.5, gain: 0.29, ..PURE
        },
        // --- Effects and textures. These sound nearly the same on every key.
        83 => Def { // Riser
            oscs: 0, noise: 0.8, cutoff: 260.0, track: 0.0, env: 0.0, damping: 0.45, sweep: [0.75, 6.0],
            attack: 4.0, decay: 1.0, sustain: 1.0, release: 0.08, gain: 0.3, ..CLASSIC
        },
        84 => Def { // Fall
            oscs: 0, noise: 0.9, cutoff: 14000.0, track: 0.0, env: 0.0, damping: 0.6, sweep: [-1.4, 7.0],
            attack: 0.002, decay: 1.4, sustain: 0.0, release: 0.8, gain: 0.34, ..CLASSIC
        },
        85 => Def { // Impact
            noise: 0.5, cutoff: 5000.0, track: 0.0, sweep: [-6.0, 6.0], drop: 30.0, drive: 2.5,
            attack: 0.001, decay: 0.8, sustain: 0.0, release: 1.0, gain: 0.5, ..PURE
        },
        86 => Def { // Vinyl noise
            oscs: 0, noise: 0.012, dust: 9.0, cutoff: 5500.0, track: 0.0, env: 0.0, damping: 1.8, thin: 300.0,
            attack: 0.2, decay: 1.0, sustain: 1.0, release: 0.3, gain: 0.4, ..CLASSIC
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
    fm_phase: f32,
    bars: [f32; BARS.len()],
    /// What a filter for the lows holds.
    lows: [f32; 2],
    rng: Rng,
    dust: f32,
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
            let at = if def.oscs <= 1 { 0.0 } else { 2.0 * i as f32 / (def.oscs - 1) as f32 - 1.0 };
            phases[i] = if def.oscs > 2 { rng.next().abs().min(0.999) } else { i as f32 * 0.5 };
            steps[i] = (hz * 2f32.powf(at * def.detune / 1200.0) / rate).min(0.45);
            // The biggest stacks keep the middle louder, so they stay in tune.
            let level = if def.oscs == OSCS && at.abs() > 0.01 { 0.75 - 0.35 * at.abs() } else { 1.0 };
            pans[i] = pan(at * def.width).map(|x| x * level);
        }
        Some(Synth {
            rate, velocity, hz, phases, steps, pans,
            tone: 2f32.powf(patch.tone * 2.5),
            gain: def.gain * velocity / (def.oscs.max(1) as f32).sqrt() * 0.7,
            bend: 1.0,
            sub_phase: 0.0,
            fm_phase: 0.0,
            bars: [0.0; BARS.len()],
            lows: [0.0; 2],
            // Never zero, which it couldn't get away from.
            rng: Rng((rng.next().to_bits()) | 1),
            dust: 0.0,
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
            let t = self.age as f32 / self.rate;
            let sweep = (d.sweep[0] * t).clamp(-d.sweep[1], d.sweep[1]);
            let wobble = (t * d.wobble[0] * std::f32::consts::TAU).sin() * d.wobble[1];
            let cutoff = (d.cutoff + self.hz * d.track + d.env * loud) * self.tone * 2f32.powf(sweep + wobble);
            self.filters[0].set(cutoff, d.damping, self.rate);
            self.filters[1].coefs = self.filters[0].coefs;
            self.filters[1].damping = d.damping;
            let vibrato = (t * 5.5 * std::f32::consts::TAU).sin() * (t / 0.5).min(1.0) * d.vibrato / 100.0;
            self.bend = 2f32.powf((vibrato + d.drop * (-t / 0.02).exp()) / 12.0);
        }
        self.age = self.age.wrapping_add(1);

        let mut mix = [0.0; 2];
        let mut push = 0.0;
        if d.fm[1] > 0.0 {
            let [ratio, amount, fade, stays] = d.fm;
            let t = self.age as f32 / self.rate;
            // High notes get less, or they would turn into noise.
            let less = (800.0 / self.hz).min(1.0) * (0.4 + 0.6 * self.velocity);
            push = (self.fm_phase * std::f32::consts::TAU).sin() * amount * less * (stays + (1.0 - stays) * (-t / fade).exp()) / std::f32::consts::TAU;
            advance(&mut self.fm_phase, (self.hz * ratio / self.rate * self.bend).min(0.45));
        }
        for i in 0..d.oscs {
            let step = (self.steps[i] * self.bend).min(0.45);
            let phase = &mut self.phases[i];
            let x = match d.wave {
                Wave::Saw => saw(*phase, step),
                Wave::Square => saw(*phase, step) - saw((*phase + d.pulse).fract(), step),
                Wave::Triangle => 1.6 * (1.0 - 4.0 * (*phase - 0.5).abs()),
                Wave::Organ(levels) => {
                    let mut sum = 0.0;
                    for ((p, times), level) in self.bars.iter_mut().zip(BARS).zip(levels) {
                        if level > 0.0 && step * times < 0.45 {
                            sum += (*p * std::f32::consts::TAU).sin() * level;
                            advance(p, step * times);
                        }
                    }
                    sum
                }
                Wave::Sine => {
                    // Slightly squashed, so small speakers can hear it too.
                    let s = ((*phase + push) * std::f32::consts::TAU).sin();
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
        if d.noise > 0.0 {
            mix = mix.map(|x| x + self.rng.next() * d.noise);
        }
        if d.dust > 0.0 {
            if self.rng.next().abs() < d.dust / self.rate {
                self.dust = self.rng.next();
            }
            mix = mix.map(|x| x + self.dust);
            self.dust *= 0.8;
        }
        let g = self.level * self.gain;
        let mut out = [self.filters[0].next(mix[0])[0], self.filters[1].next(mix[1])[0]];
        if d.thin > 0.0 {
            let step = (std::f32::consts::TAU * d.thin / self.rate).min(1.0);
            for (x, low) in out.iter_mut().zip(&mut self.lows) {
                *low += (*x - *low) * step;
                *x -= *low;
            }
        }
        if d.drive > 0.0 {
            out = out.map(|x| (x * (1.0 + d.drive)).tanh());
        }
        out.map(|x| x * g)
    }

    fn level(&self) -> f32 {
        if self.attacking { 1.0 } else { self.level }
    }
}
