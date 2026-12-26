//! Everything that turns notes into sound.
//!
//! A track holds one [`Instrument`]. The built-in ones are all [`Poly`]: a pool
//! of voices around a kind of [`Sound`]. Anything else that can play notes,
//! such as a plugin, only has to implement the same trait.
//!
//! Real instruments and drums are recordings ([`sampler`]). Synthesizers are
//! calculated as they play ([`synth`]).
//!
//! Nothing here allocates after [`create`], so it is safe on the audio thread.

mod drums;
mod sampler;
mod synth;

pub(crate) use sampler::{Bank, Zone};
use std::sync::Arc;

pub(crate) const PADS: usize = drums::PADS;
const VOICES: usize = 32;

/// Which instrument a track uses, and how its knobs are set.
#[derive(Clone)]
pub(crate) struct Patch {
    /// Numbered in `apps/web/src/model/instruments.ts`.
    pub id: u32,
    /// Knobs from -1 to 1, where 0 is the instrument's own sound.
    pub tone: f32,
    pub attack: f32,
    pub release: f32,
    pub octave: i32,
    /// Only drum kits use these.
    pub pads: [Pad; PADS],
    /// Whether it plays recordings.
    pub sampled: bool,
    /// The recordings, once they are loaded.
    pub bank: Option<Arc<Bank>>,
}

#[derive(Clone, Copy)]
pub(crate) struct Pad {
    pub level: f32,
    /// Semitones.
    pub tune: f32,
    /// -1 to 1.
    pub decay: f32,
}

impl Default for Pad {
    fn default() -> Self {
        Pad { level: 1.0, tune: 0.0, decay: 0.0 }
    }
}

impl Default for Patch {
    fn default() -> Self {
        Patch { id: 0, tone: 0.0, attack: 0.0, release: 0.0, octave: 0, pads: [Pad::default(); PADS], sampled: false, bank: None }
    }
}

impl Patch {
    /// Applies the Attack knob to a time in seconds.
    fn attack_time(&self, seconds: f32) -> f32 {
        seconds * 8f32.powf(self.attack) + self.attack.max(0.0).powi(2) * 0.8
    }

    fn release_time(&self, seconds: f32) -> f32 {
        seconds * 8f32.powf(self.release)
    }
}

pub(crate) trait Instrument: Send {
    /// Takes over new knob settings without interrupting notes.
    fn configure(&mut self, patch: &Patch);
    /// Starts a note `delay` frames from now. It ends by itself after `length`
    /// frames, or at `note_off` if there is no length.
    fn note_on(&mut self, pitch: u8, velocity: f32, delay: u32, length: Option<u32>);
    fn note_off(&mut self, pitch: u8);
    /// Releases every note that came from a region.
    fn release_sequenced(&mut self);
    /// Adds the sound to both buffers.
    fn render(&mut self, left: &mut [f32], right: &mut [f32]);
}

pub(crate) fn create(patch: &Patch, rate: f32) -> Box<dyn Instrument> {
    if patch.sampled {
        Box::new(Poly::<sampler::Sampled>::new(patch, rate))
    } else {
        Box::new(Poly::<synth::Synth>::new(patch, rate))
    }
}

/// The sound of a single note.
trait Sound: Send + Sized {
    /// `None` if this pitch has no sound.
    fn start(patch: &Patch, pitch: u8, velocity: f32, rate: f32, rng: &mut Rng) -> Option<Self>;
    fn next(&mut self, released: bool) -> [f32; 2];
    /// Roughly how loud it is now, for choosing which voice to reuse.
    fn level(&self) -> f32;
    /// Whether this new note silences `other`, as a closed hi-hat does an open one.
    fn chokes(&self, _other: &Self) -> bool {
        false
    }
}

struct Voice<S> {
    pitch: u8,
    /// Frames until the note starts.
    delay: u32,
    /// Frames until release; `None` while a key is held live.
    remaining: Option<u32>,
    released: bool,
    age: u32,
    /// Frames of fade-out left once another note has choked this one.
    choke: Option<u32>,
    sound: S,
}

struct Poly<S> {
    patch: Patch,
    rate: f32,
    rng: Rng,
    voices: Vec<Voice<S>>,
}

const CHOKE_FRAMES: u32 = 400;

impl<S: Sound> Poly<S> {
    fn new(patch: &Patch, rate: f32) -> Self {
        Poly { patch: patch.clone(), rate, rng: Rng(0x9e37_79b9), voices: Vec::with_capacity(VOICES) }
    }
}

impl<S: Sound> Instrument for Poly<S> {
    fn configure(&mut self, patch: &Patch) {
        self.patch = patch.clone();
    }

    fn note_on(&mut self, pitch: u8, velocity: f32, delay: u32, length: Option<u32>) {
        let Some(sound) = S::start(&self.patch, pitch, velocity, self.rate, &mut self.rng) else {
            return;
        };
        for v in &mut self.voices {
            if v.choke.is_none() && sound.chokes(&v.sound) {
                v.choke = Some(delay + CHOKE_FRAMES);
            }
        }
        if self.voices.len() == VOICES {
            // Reuse the quietest voice, but not one that is only just starting.
            let fresh = (self.rate * 0.05) as u32;
            let loudness = |v: &Voice<S>| v.sound.level() + if v.age < fresh { 10.0 } else { 0.0 };
            let quietest = (0..VOICES)
                .min_by(|a, b| loudness(&self.voices[*a]).total_cmp(&loudness(&self.voices[*b])));
            self.voices.swap_remove(quietest.unwrap_or(0));
        }
        self.voices.push(Voice {
            pitch, delay, remaining: length, released: false, age: 0, choke: None, sound,
        });
    }

    fn note_off(&mut self, pitch: u8) {
        for v in self.voices.iter_mut().filter(|v| v.pitch == pitch && v.remaining.is_none()) {
            v.released = true;
        }
    }

    fn release_sequenced(&mut self) {
        for v in self.voices.iter_mut().filter(|v| v.remaining.is_some()) {
            v.released = true;
        }
    }

    fn render(&mut self, left: &mut [f32], right: &mut [f32]) {
        let mut i = 0;
        while i < self.voices.len() {
            let v = &mut self.voices[i];
            let skip = (v.delay as usize).min(left.len());
            v.delay -= skip as u32;
            for (l, r) in left[skip..].iter_mut().zip(&mut right[skip..]) {
                match &mut v.remaining {
                    Some(0) => v.released = true,
                    Some(left) => *left -= 1,
                    None => {}
                }
                let [mut a, mut b] = v.sound.next(v.released);
                if let Some(left) = &mut v.choke {
                    let g = (*left as f32 / CHOKE_FRAMES as f32).min(1.0);
                    (a, b) = (a * g, b * g);
                    *left = left.saturating_sub(1);
                }
                v.age = v.age.saturating_add(1);
                *l += a;
                *r += b;
            }
            let over = v.age > 0 && (v.sound.level() < 1e-4 || v.choke == Some(0));
            if over {
                self.voices.swap_remove(i);
            } else {
                i += 1;
            }
        }
    }
}

/// A small, fast random generator. Renders must repeat exactly, so it always starts the same.
struct Rng(u32);

impl Rng {
    /// Between -1 and 1.
    fn next(&mut self) -> f32 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 17;
        self.0 ^= self.0 << 5;
        self.0 as i32 as f32 / i32::MAX as f32
    }
}

fn pitch_hz(pitch: f32) -> f32 {
    440.0 * 2f32.powf((pitch - 69.0) / 12.0)
}

/// Per-frame multiplier that falls to 1/e over `seconds`.
fn decay(seconds: f32, rate: f32) -> f32 {
    (-1.0 / (seconds.max(1e-4) * rate)).exp()
}

/// A resonant filter that stays stable while its cutoff moves.
#[derive(Clone, Copy, Default)]
struct Filter {
    state: [f32; 2],
    coefs: [f32; 3],
    damping: f32,
}

impl Filter {
    /// `damping` is 2 for no resonance and closer to 0 for more.
    fn set(&mut self, hz: f32, damping: f32, rate: f32) {
        let g = (std::f32::consts::PI * (hz / rate).clamp(1e-4, 0.45)).tan();
        let a = 1.0 / (1.0 + g * (g + damping));
        self.coefs = [a, g * a, g * g * a];
        self.damping = damping;
    }

    /// Returns the low, band and high parts.
    fn next(&mut self, x: f32) -> [f32; 3] {
        let [s1, s2] = self.state;
        let v3 = x - s2;
        let band = self.coefs[0] * s1 + self.coefs[1] * v3;
        let low = s2 + self.coefs[1] * s1 + self.coefs[2] * v3;
        self.state = [2.0 * band - s1, 2.0 * low - s2];
        [low, band, x - self.damping * band - low]
    }
}

/// Rounds off the jump in a sawtooth to keep aliasing down.
fn saw(phase: f32, step: f32) -> f32 {
    let blep = if phase < step {
        let t = phase / step;
        t + t - t * t - 1.0
    } else if phase > 1.0 - step {
        let t = (phase - 1.0) / step;
        t * t + t + t + 1.0
    } else {
        0.0
    };
    2.0 * phase - 1.0 - blep
}

fn advance(phase: &mut f32, step: f32) {
    *phase += step;
    if *phase >= 1.0 {
        *phase -= 1.0;
    }
}

/// Left and right gain for a position from -1 to 1.
fn pan(at: f32) -> [f32; 2] {
    [(1.0 - at).min(1.0), (1.0 + at).min(1.0)]
}
