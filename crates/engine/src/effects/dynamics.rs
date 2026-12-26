//! Effects that react to how loud the sound is.

use super::blocks::{db, pole, Smooth};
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
