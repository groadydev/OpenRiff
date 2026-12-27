//! Finishes a whole mix: evens it out, warms it up, and makes it loud without distorting.

use super::blocks::{db, pole, soft_clip, Filter, Line, Oversampled, Shape, Smooth};
use super::{Effect, Params};
use std::f32::consts::{FRAC_1_SQRT_2, PI};

/// How far the sound lags behind, so the limiter can see peaks coming.
/// `MASTER_DELAY` in `apps/web/src/model/master.ts` is the same.
pub const DELAY_SECONDS: f32 = 0.005;

pub fn delay_frames(rate: f32) -> usize {
    (DELAY_SECONDS * rate).round() as usize
}

/// Frames between filter updates while a knob moves.
const STEP: usize = 32;
/// The three bands meet at these frequencies.
const SPLITS: [f32; 2] = [140.0, 3000.0];
/// Bass below this stays in the middle, where it's strongest.
const MONO_BELOW: f32 = 120.0;

/// Turns down one band when it gets loud.
struct Band {
    /// In dB, for a mix that has been brought to about -18 LUFS.
    threshold: f32,
    level: f32,
    detect: f32,
    attack: f32,
    release: f32,
    reduction: f32,
}

impl Band {
    fn new(threshold: f32, attack: f32, release: f32, rate: f32) -> Self {
        Band { threshold, level: 0.0, detect: pole(0.01, rate), attack: pole(attack, rate), release: pole(release, rate), reduction: 0.0 }
    }

    #[inline]
    fn gain(&mut self, l: f32, r: f32, glue: f32) -> f32 {
        self.level += (0.5 * (l * l + r * r) - self.level) * self.detect;
        let over = (10.0 * self.level.max(1e-12).log10() - self.threshold + 3.0).max(0.0);
        // 2:1, easing in over the first 6 dB.
        let wanted = glue * if over < 6.0 { over * over / 24.0 } else { (over - 3.0) * 0.5 };
        let speed = if wanted > self.reduction { self.attack } else { self.release };
        self.reduction += (wanted - self.reduction) * speed;
        db(-self.reduction)
    }
}

/// Settings: level into the chain (dB), low, body, high (dB), glue, warmth (0 to 1),
/// width (0 to 2), loudness (dB), ceiling (dB).
pub struct Master {
    rate: f32,
    trim: Smooth,
    tone: [Smooth; 3],
    glue: Smooth,
    warmth: Smooth,
    width: Smooth,
    since: usize,
    rumble: Filter,
    eq: [Filter; 3],
    /// Low-pass and high-pass at each split, twice over, for a flat sum.
    splits: [[Filter; 4]; 2],
    /// Gives the low band the same phase as the other two.
    align: Filter,
    bands: [Band; 3],
    warm: Oversampled,
    side: Filter,
    limiter: Limiter,
}

impl Master {
    pub fn new(rate: f32) -> Self {
        let flat = Filter::new(Shape::FLAT);
        let (low, high) = (|hz| Filter::new(Shape::low_pass(hz, FRAC_1_SQRT_2, rate)), |hz| Filter::new(Shape::high_pass(hz, FRAC_1_SQRT_2, rate)));
        let glide = Smooth::new(0.02, rate / STEP as f32);
        let knob = Smooth::new(0.02, rate);
        Master {
            rate, trim: knob, tone: [glide; 3], glue: knob, warmth: knob, width: knob, since: 0,
            rumble: high(25.0), eq: [flat; 3],
            splits: SPLITS.map(|hz| [low(hz), low(hz), high(hz), high(hz)]),
            align: Filter::new(Shape::all_pass(SPLITS[1], FRAC_1_SQRT_2, rate)),
            bands: [Band::new(-23.0, 0.03, 0.2, rate), Band::new(-23.0, 0.02, 0.15, rate), Band::new(-33.0, 0.005, 0.08, rate)],
            warm: Oversampled::new(rate), side: high(MONO_BELOW), limiter: Limiter::new(rate),
        }
    }

    fn update_tone(&mut self) {
        let [low, body, high] = self.tone.each_mut().map(Smooth::next);
        self.eq[0].shape = Shape::shelf(100.0, low, false, self.rate);
        self.eq[1].shape = Shape::peak(350.0, 0.7, body, self.rate);
        self.eq[2].shape = Shape::shelf(6000.0, high, true, self.rate);
    }
}

impl Effect for Master {
    fn configure(&mut self, p: &Params) {
        self.trim.set(db(p[0].clamp(-60.0, 60.0)));
        for (tone, v) in self.tone.iter_mut().zip(&p[1..4]) {
            tone.set(v.clamp(-12.0, 12.0));
        }
        if !self.tone.iter().any(Smooth::moving) {
            self.update_tone();
        }
        self.glue.set(p[4].clamp(0.0, 1.0));
        self.warmth.set(p[5].clamp(0.0, 1.0));
        self.width.set(p[6].clamp(0.0, 2.0));
        self.limiter.gain.set(db(p[7].clamp(-24.0, 36.0)));
        self.limiter.ceiling = db(p[8].clamp(-12.0, 0.0));
    }

    fn process(&mut self, out_l: &mut [f32], out_r: &mut [f32]) {
        for (out_l, out_r) in out_l.iter_mut().zip(out_r) {
            if self.since == 0 && self.tone.iter().any(Smooth::moving) {
                self.update_tone();
            }
            self.since = (self.since + 1) % STEP;
            let (trim, glue, warmth, width) = (self.trim.next(), self.glue.next(), self.warmth.next(), self.width.next());

            let mut parts = [[0f32; 2]; 3];
            for (ch, x) in [*out_l, *out_r].into_iter().enumerate() {
                let x = self.eq.iter_mut().fold(self.rumble.run(ch, x * trim), |x, f| f.run(ch, x));
                let mut split = |at: usize, x: f32| {
                    let [a, b, c, d] = &mut self.splits[at];
                    (b.run(ch, a.run(ch, x)), d.run(ch, c.run(ch, x)))
                };
                let (low, rest) = split(0, x);
                let (mid, high) = split(1, rest);
                (parts[0][ch], parts[1][ch], parts[2][ch]) = (self.align.run(ch, low), mid, high);
            }
            let (mut l, mut r) = (0.0, 0.0);
            for ([a, b], band) in parts.into_iter().zip(&mut self.bands) {
                let g = band.gain(a, b, glue);
                l += a * g;
                r += b * g;
            }

            if warmth > 0.0 {
                let drive = 1.0 + 2.5 * warmth;
                // Only what the drive adds goes through the oversampling, so the rest stays untouched.
                l += self.warm.run(0, l, |v| soft_clip(v * drive) / drive - v);
                r += self.warm.run(1, r, |v| soft_clip(v * drive) / drive - v);
            }

            let (middle, side) = (0.5 * (l + r), 0.5 * (l - r));
            let side = self.side.run(0, side) * width;
            (*out_l, *out_r) = self.limiter.run(middle + side, middle - side);
        }
    }

    fn reset(&mut self) {
        let filters = [&mut self.rumble, &mut self.align, &mut self.side].into_iter();
        filters.chain(&mut self.eq).chain(self.splits.as_flattened_mut()).for_each(Filter::reset);
        self.bands.iter_mut().for_each(|b| (b.level, b.reduction) = (0.0, 0.0));
        self.warm.reset();
        self.limiter.reset();
    }
}

/// Points looked at on each side when estimating the wave between two samples.
const REACH: usize = 6;
const BETWEEN: usize = 3;

/// Never lets the sound past the ceiling, not even between samples.
struct Limiter {
    gain: Smooth,
    ceiling: f32,
    delay: usize,
    window: usize,
    lines: [Line; 2],
    between: [[f32; REACH * 2]; BETWEEN],
    /// Highest point between the last two samples.
    last_between: f32,
    /// Candidates for the lowest gain in the window, as a ring: when, and how low.
    lowest: Vec<(u64, f32)>,
    first: usize,
    count: usize,
    now: u64,
    release: f32,
    held: f32,
    /// The latest gains and their sum, for a smooth average.
    recent: Vec<f32>,
    at: usize,
    sum: f64,
}

impl Limiter {
    fn new(rate: f32) -> Self {
        let delay = delay_frames(rate);
        let window = delay + 1 - REACH;
        let between = std::array::from_fn(|k| {
            let offset = (k + 1) as f32 / (BETWEEN + 1) as f32;
            let mut taps: [f32; REACH * 2] = std::array::from_fn(|i| {
                let x = i as f32 - (REACH - 1) as f32 - offset;
                let sinc = if x == 0.0 { 1.0 } else { (PI * x).sin() / (PI * x) };
                sinc * (0.5 + 0.5 * (PI * x / (REACH as f32 + 0.5)).cos())
            });
            let sum: f32 = taps.iter().sum();
            taps.iter_mut().for_each(|t| *t /= sum);
            taps
        });
        Limiter {
            gain: Smooth::new(0.02, rate), ceiling: 1.0, delay, window,
            lines: [Line::new(DELAY_SECONDS * 1.1, rate), Line::new(DELAY_SECONDS * 1.1, rate)],
            between, last_between: 0.0, lowest: vec![(0, 1.0); window], first: 0, count: 0, now: 0,
            release: pole(0.1, rate), held: 1.0, recent: vec![1.0; window], at: 0, sum: window as f64,
        }
    }

    #[inline]
    fn run(&mut self, l: f32, r: f32) -> (f32, f32) {
        let gain = self.gain.next();
        self.lines[0].write(l * gain);
        self.lines[1].write(r * gain);
        // The sample `REACH` back, and the wave right before and after it.
        let mut after = 0f32;
        let mut peak = 0f32;
        for line in &self.lines {
            peak = peak.max(line.at(REACH).abs());
            for taps in &self.between {
                let v: f32 = taps.iter().enumerate().map(|(i, t)| t * line.at(REACH * 2 - 1 - i)).sum();
                after = after.max(v.abs());
            }
        }
        let highest = peak.max(after).max(self.last_between);
        self.last_between = after;
        let wanted = if highest > self.ceiling { self.ceiling / highest } else { 1.0 };

        let size = self.window;
        while self.count > 0 && self.lowest[(self.first + self.count - 1) % size].1 >= wanted {
            self.count -= 1;
        }
        if self.count > 0 && self.lowest[self.first].0 + size as u64 <= self.now {
            self.first = (self.first + 1) % size;
            self.count -= 1;
        }
        self.lowest[(self.first + self.count) % size] = (self.now, wanted);
        self.count += 1;
        self.now += 1;

        let low = self.lowest[self.first].1;
        self.held = if low < self.held { low } else { self.held + (low - self.held) * self.release };
        self.sum += (self.held - self.recent[self.at]) as f64;
        self.recent[self.at] = self.held;
        self.at = (self.at + 1) % size;
        let g = (self.sum / size as f64) as f32;
        let out = |line: &Line| (line.at(self.delay) * g).clamp(-self.ceiling, self.ceiling);
        (out(&self.lines[0]), out(&self.lines[1]))
    }

    fn reset(&mut self) {
        self.lines.iter_mut().for_each(Line::reset);
        self.recent.fill(1.0);
        (self.sum, self.held, self.last_between, self.count, self.at) = (self.window as f64, 1.0, 0.0, 0, 0);
    }
}
