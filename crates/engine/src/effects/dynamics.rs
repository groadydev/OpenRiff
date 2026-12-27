//! Effects that react to how loud the sound is.

use super::blocks::{db, pole, Filter, Shape, Smooth};
use super::{Effect, Params};

const FLOOR: f32 = 1e-6;

/// Settings: threshold (dB), ratio, attack (ms), release (ms), make-up gain (dB).
pub struct Compressor {
    rate: f32,
    threshold: f32,
    ratio: f32,
    attack: f32,
    release: f32,
    makeup: Smooth,
    /// How much it's turning down right now, in dB.
    reduction: f32,
}

impl Compressor {
    pub fn new(rate: f32) -> Self {
        Compressor { rate, threshold: 0.0, ratio: 1.0, attack: 1.0, release: 1.0, makeup: Smooth::new(0.02, rate), reduction: 0.0 }
    }
}

const KNEE: f32 = 6.0;

impl Effect for Compressor {
    fn configure(&mut self, p: &Params) {
        self.threshold = p[0].clamp(-60.0, 0.0);
        self.ratio = p[1].clamp(1.0, 30.0);
        self.attack = pole(p[2].clamp(0.05, 200.0) / 1000.0, self.rate);
        self.release = pole(p[3].clamp(5.0, 2000.0) / 1000.0, self.rate);
        self.makeup.set(db(p[4].clamp(-24.0, 24.0)));
    }

    fn process(&mut self, l: &mut [f32], r: &mut [f32]) {
        let slope = 1.0 - 1.0 / self.ratio;
        for (l, r) in l.iter_mut().zip(r) {
            let level = 20.0 * l.abs().max(r.abs()).max(FLOOR).log10();
            let over = level - self.threshold;
            // Eases in around the threshold.
            let wanted = if over <= -KNEE / 2.0 {
                0.0
            } else if over < KNEE / 2.0 {
                slope * (over + KNEE / 2.0).powi(2) / (2.0 * KNEE)
            } else {
                slope * over
            };
            let speed = if wanted > self.reduction { self.attack } else { self.release };
            self.reduction += (wanted - self.reduction) * speed;
            let g = db(-self.reduction) * self.makeup.next();
            *l *= g;
            *r *= g;
        }
    }

    fn reset(&mut self) {
        self.reduction = 0.0;
    }
}

/// Settings: threshold (dB), release (ms), how far to turn down (dB).
pub struct Gate {
    rate: f32,
    open_at: f32,
    close_at: f32,
    closed: f32,
    attack: f32,
    release: f32,
    fall: f32,
    level: f32,
    gain: f32,
    /// Frames left before it may close.
    hold: f32,
}

const HOLD_SECONDS: f32 = 0.04;

impl Gate {
    pub fn new(rate: f32) -> Self {
        Gate {
            rate, open_at: 0.0, close_at: 0.0, closed: 0.0, attack: pole(0.0007, rate), release: 1.0,
            fall: pole(0.015, rate), level: 0.0, gain: 0.0, hold: 0.0,
        }
    }
}

impl Effect for Gate {
    fn configure(&mut self, p: &Params) {
        let threshold = p[0].clamp(-90.0, 0.0);
        self.open_at = db(threshold);
        // A little lower, so it doesn't flutter around the threshold.
        self.close_at = db(threshold - 4.0);
        self.release = pole(p[1].clamp(5.0, 2000.0) / 1000.0, self.rate);
        self.closed = if p[2] <= -79.9 { 0.0 } else { db(p[2].min(0.0)) };
    }

    fn process(&mut self, l: &mut [f32], r: &mut [f32]) {
        for (l, r) in l.iter_mut().zip(r) {
            let now = l.abs().max(r.abs());
            self.level = if now > self.level { now } else { self.level + (now - self.level) * self.fall };
            if self.level >= self.open_at || (self.hold > 0.0 && self.level >= self.close_at) {
                self.hold = HOLD_SECONDS * self.rate;
            } else {
                self.hold = (self.hold - 1.0).max(0.0);
            }
            let (target, speed) = if self.hold > 0.0 { (1.0, self.attack) } else { (self.closed, self.release) };
            self.gain += (target - self.gain) * speed;
            *l *= self.gain;
            *r *= self.gain;
        }
    }

    fn reset(&mut self) {
        (self.level, self.gain, self.hold) = (0.0, 0.0, 0.0);
    }
}

/// Settings: frequency (Hz), sensitivity (0 to 1), most it turns down (dB).
pub struct DeEsser {
    rate: f32,
    /// Splits off the highs so that both parts add up again: low-pass twice, high-pass twice.
    split: [Filter; 4],
    /// How strong the highs must be next to the rest, as a share of the whole.
    limit: f32,
    range: f32,
    fall: f32,
    levels: [f32; 2],
    attack: f32,
    release: f32,
    reduction: f32,
}

impl DeEsser {
    pub fn new(rate: f32) -> Self {
        DeEsser {
            rate, split: [Filter::new(Shape::FLAT); 4], limit: 1.0, range: 0.0, fall: pole(0.01, rate), levels: [0.0; 2],
            attack: pole(0.001, rate), release: pole(0.05, rate), reduction: 0.0,
        }
    }
}

impl Effect for DeEsser {
    fn configure(&mut self, p: &Params) {
        let (hz, q) = (p[0].clamp(2000.0, 12_000.0), std::f32::consts::FRAC_1_SQRT_2);
        let (low, high) = (Shape::low_pass(hz, q, self.rate), Shape::high_pass(hz, q, self.rate));
        self.split.iter_mut().zip([low, low, high, high]).for_each(|(f, s)| f.shape = s);
        self.limit = db(-2.0 - 16.0 * p[1].clamp(0.0, 1.0));
        self.range = p[2].clamp(0.0, 24.0);
    }

    fn process(&mut self, l: &mut [f32], r: &mut [f32]) {
        for (l, r) in l.iter_mut().zip(r) {
            let [a, b, c, d] = &mut self.split;
            let mut split = |ch: usize, x: f32| (b.run(ch, a.run(ch, x)), d.run(ch, c.run(ch, x)));
            let ((ll, hl), (lr, hr)) = (split(0, *l), split(1, *r));
            // Comparing the highs with the whole makes it work at any level.
            for (level, now) in self.levels.iter_mut().zip([hl * hl + hr * hr, *l * *l + *r * *r]) {
                *level += (now - *level) * self.fall;
            }
            let [high, all] = self.levels;
            let over = 10.0 * (high.max(1e-12) / (all.max(1e-9) * self.limit * self.limit)).log10();
            let wanted = over.clamp(0.0, self.range);
            let speed = if wanted > self.reduction { self.attack } else { self.release };
            self.reduction += (wanted - self.reduction) * speed;
            let cut = db(-self.reduction);
            *l = ll + hl * cut;
            *r = lr + hr * cut;
        }
    }

    fn reset(&mut self) {
        self.split.iter_mut().for_each(Filter::reset);
        (self.levels, self.reduction) = ([0.0; 2], 0.0);
    }
}
