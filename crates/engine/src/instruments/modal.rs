//! Struck and sustained sounds built from sine waves: pianos, organ and mallets.

use super::{decay, pan, pitch_hz, Patch, Rng, Sound};

const PARTIALS: usize = 40;

/// One overtone: frequency relative to the note, level, and seconds to fade to 1/e.
type Overtone = (f32, f32, f32);

struct Def {
    overtones: &'static [Overtone],
    /// How much shorter high notes ring; 0 is not at all.
    shorten: f32,
    attack: f32,
    release: f32,
    /// Speed in Hz and depth of the volume wobble.
    tremolo: (f32, f32),
    /// Whether the wobble moves between left and right.
    sway: bool,
    /// How much duller soft notes are.
    touch: f32,
    gain: f32,
}

const FOREVER: f32 = f32::INFINITY;

const ELECTRIC_PIANO: Def = Def {
    overtones: &[
        (1.0, 1.0, 1.9), (2.0, 0.32, 1.2), (3.0, 0.14, 0.8), (4.0, 0.07, 0.5),
        (7.1, 0.10, 0.12), (14.2, 0.05, 0.06), (1.002, 0.25, 1.6),
    ],
    shorten: 0.4, attack: 0.002, release: 0.12, tremolo: (4.6, 0.25), sway: true, touch: 0.9, gain: 0.22,
};
const ORGAN: Def = Def {
    overtones: &[
        (0.5, 0.55, FOREVER), (1.0, 0.9, FOREVER), (1.5, 0.35, FOREVER), (2.0, 0.6, FOREVER),
        (3.0, 0.3, FOREVER), (4.0, 0.28, FOREVER), (5.0, 0.1, FOREVER), (6.0, 0.12, FOREVER), (8.0, 0.14, FOREVER),
    ],
    shorten: 0.0, attack: 0.006, release: 0.04, tremolo: (6.2, 0.16), sway: true, touch: 0.0, gain: 0.13,
};
const BELLS: Def = Def {
    overtones: &[
        (0.5, 0.4, 3.6), (1.0, 0.8, 3.0), (1.19, 0.35, 2.2), (1.5, 0.25, 1.9), (2.0, 0.7, 1.7),
        (2.51, 0.3, 1.2), (3.01, 0.3, 0.9), (4.1, 0.25, 0.6), (5.43, 0.2, 0.35), (6.8, 0.12, 0.2),
    ],
    shorten: 0.3, attack: 0.001, release: 0.9, tremolo: (0.0, 0.0), sway: false, touch: 0.6, gain: 0.16,
};
const VIBRAPHONE: Def = Def {
    overtones: &[(1.0, 1.0, 2.6), (3.98, 0.28, 0.6), (10.7, 0.12, 0.1)],
    shorten: 0.4, attack: 0.001, release: 0.35, tremolo: (5.0, 0.35), sway: false, touch: 0.6, gain: 0.26,
};
const MARIMBA: Def = Def {
    overtones: &[(1.0, 1.0, 0.38), (3.93, 0.4, 0.09), (9.6, 0.22, 0.035), (16.0, 0.1, 0.015)],
    shorten: 0.5, attack: 0.001, release: 0.25, tremolo: (0.0, 0.0), sway: false, touch: 0.6, gain: 0.42,
};
/// Its overtones depend on the note, so `piano` works them out.
const PIANO: Def = Def {
    overtones: &[],
    shorten: 0.0, attack: 0.0015, release: 0.13, tremolo: (0.0, 0.0), sway: false, touch: 0.9, gain: 0.5,
};

#[derive(Clone, Copy, Default)]
struct Partial {
    /// A point turning around a circle; its height is the sine wave.
    at: [f32; 2],
    turn: [f32; 2],
    fade: f32,
    pans: [f32; 2],
}

pub(super) struct Modal {
    partials: [Partial; PARTIALS],
    count: usize,
    attack: f32,
    fade_in: f32,
    release: f32,
    fade_out: f32,
    tremolo: Option<([f32; 2], [f32; 2], f32, bool)>,
    /// How loud the partials still are, refreshed now and then.
    loud: f32,
    age: u32,
}

/// Overtone `n` of a struck string: stiffness sharpens it, and the hammer's position thins some out.
fn piano(n: usize, hz: f32) -> Overtone {
    let n = n as f32;
    let stiffness = 0.00012 * (hz / 130.0).powf(1.3);
    let ratio = n * (1.0 + stiffness * n * n).sqrt();
    let level = (n * std::f32::consts::PI / 8.2).sin().abs().max(0.06) / n.powf(0.85 + hz / 1600.0);
    let ring = 3.4 * (130.0 / hz).powf(0.62) / (1.0 + 0.16 * (n - 1.0));
    (ratio, level, ring.clamp(0.05, 7.0))
}

fn turning(hz: f32, rate: f32) -> [f32; 2] {
    let (s, c) = (hz / rate * std::f32::consts::TAU).sin_cos();
    [c, s]
}

fn turn(at: &mut [f32; 2], by: [f32; 2], fade: f32) -> f32 {
    let [x, y] = *at;
    *at = [(x * by[0] - y * by[1]) * fade, (x * by[1] + y * by[0]) * fade];
    y
}

impl Sound for Modal {
    fn start(patch: &Patch, pitch: u8, velocity: f32, rate: f32, rng: &mut Rng) -> Option<Self> {
        let def = match patch.id {
            2 => &ELECTRIC_PIANO,
            3 => &ORGAN,
            15 => &BELLS,
            16 => &VIBRAPHONE,
            17 => &MARIMBA,
            _ => &PIANO,
        };
        let hz = pitch_hz(pitch as f32 + patch.octave as f32 * 12.0);
        let tilt = patch.tone * 1.3 - (1.0 - velocity) * def.touch;
        let shorten = (261.6 / hz).powf(def.shorten);
        let mut partials = [Partial::default(); PARTIALS];
        let mut count = 0;
        let mut add = |ratio: f32, level: f32, ring: f32, at: f32| {
            if count == PARTIALS || ratio * hz > rate * 0.45 || ratio * hz > 16000.0 {
                return;
            }
            // Starting at zero height avoids a click.
            let level = level * ratio.max(1.0).powf(tilt) * velocity * def.gain;
            partials[count] = Partial {
                at: [if count % 2 == 0 { level } else { -level }, 0.0],
                turn: turning(ratio * hz, rate),
                fade: if ring.is_finite() { decay(ring, rate) } else { 1.0 },
                pans: pan(at),
            };
            count += 1;
        };
        if patch.id == 1 {
            // Low notes sit to the left, as they do for the player.
            let side = ((pitch as f32 - 64.0) / 90.0).clamp(-0.4, 0.4);
            for n in 1..=30 {
                let (ratio, level, ring) = piano(n, hz);
                add(ratio, level, ring, side);
                // A second string, slightly out of tune, makes the sound alive.
                if n <= 10 {
                    add(ratio * (1.0006 + 0.0002 * rng.next()), level * 0.45, ring * 1.5, -side);
                }
            }
        } else {
            for (i, &(ratio, level, ring)) in def.overtones.iter().enumerate() {
                add(ratio, level, ring * shorten, if i % 2 == 0 { 0.12 } else { -0.12 });
            }
        }
        let (speed, depth) = def.tremolo;
        Some(Modal {
            partials,
            count,
            attack: 0.0,
            fade_in: 1.0 / (patch.attack_time(def.attack) * rate).max(1.0),
            release: 1.0,
            fade_out: decay(patch.release_time(def.release), rate),
            tremolo: (depth > 0.0).then(|| ([1.0, 0.0], turning(speed, rate), depth, def.sway)),
            loud: 1.0,
            age: 0,
        })
    }

    fn next(&mut self, released: bool) -> [f32; 2] {
        let mut out = [0.0; 2];
        for p in &mut self.partials[..self.count] {
            let x = turn(&mut p.at, p.turn, p.fade);
            out[0] += x * p.pans[0];
            out[1] += x * p.pans[1];
        }
        self.attack = (self.attack + self.fade_in).min(1.0);
        if released {
            self.release *= self.fade_out;
        }
        let mut g = [self.attack * self.release; 2];
        if let Some((at, by, depth, sway)) = &mut self.tremolo {
            let w = turn(at, *by, 1.0) * *depth;
            g[0] *= 1.0 + w;
            g[1] *= if *sway { 1.0 - w } else { 1.0 + w };
        }
        self.age = self.age.wrapping_add(1);
        if self.age % 1024 == 0 {
            // Drops partials that have died away, and corrects rounding in the ones that don't fade.
            let size = |p: &Partial| p.at[0].hypot(p.at[1]);
            while self.count > 0 && size(&self.partials[self.count - 1]) < 1e-5 {
                self.count -= 1;
            }
            self.loud = self.partials[..self.count].iter().map(size).sum();
        }
        [out[0] * g[0], out[1] * g[1]]
    }

    fn level(&self) -> f32 {
        self.loud * self.release
    }
}
