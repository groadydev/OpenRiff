//! Effects that change the colour of the sound.

use super::blocks::{db, soft_clip, Filter, Mix, Oversampled, Shape, Smooth};
use super::{Effect, Params};

const BUTTERWORTH: f32 = std::f32::consts::FRAC_1_SQRT_2;
/// Frames between filter updates while a knob moves.
const STEP: usize = 32;

/// Settings: low cut (Hz, 20 is off), low (dB), middle (dB), middle frequency (Hz), high (dB).
pub struct Eq {
    rate: f32,
    params: [Smooth; 5],
    bands: [Filter; 4],
    since: usize,
}

impl Eq {
    pub fn new(rate: f32) -> Self {
        let glide = Smooth::new(0.02, rate / STEP as f32);
        Eq { rate, params: [glide; 5], bands: [Filter::new(Shape::FLAT); 4], since: 0 }
    }

    fn update(&mut self) {
        let [cut, low, mid, mid_hz, high] = self.params.each_mut().map(Smooth::next);
        let rate = self.rate;
        self.bands[0].shape = if cut <= 20.5 { Shape::FLAT } else { Shape::high_pass(cut, BUTTERWORTH, rate) };
        self.bands[1].shape = Shape::shelf(110.0, low, false, rate);
        self.bands[2].shape = Shape::peak(mid_hz, 0.9, mid, rate);
        self.bands[3].shape = Shape::shelf(7000.0, high, true, rate);
    }
}

impl Effect for Eq {
    fn configure(&mut self, p: &Params) {
        let limits = [(20.0, 1000.0), (-24.0, 24.0), (-24.0, 24.0), (100.0, 12_000.0), (-24.0, 24.0)];
        for (i, (lo, hi)) in limits.into_iter().enumerate() {
            self.params[i].set(p[i].clamp(lo, hi));
        }
        if !self.params.iter().any(Smooth::moving) {
            self.update();
        }
    }

    fn process(&mut self, l: &mut [f32], r: &mut [f32]) {
        for (l, r) in l.iter_mut().zip(r) {
            if self.since == 0 && self.params.iter().any(Smooth::moving) {
                self.update();
            }
            self.since = (self.since + 1) % STEP;
            for band in &mut self.bands {
                *l = band.run(0, *l);
                *r = band.run(1, *r);
            }
        }
    }

    fn reset(&mut self) {
        self.bands.iter_mut().for_each(Filter::reset);
    }
}

/// Settings: drive (dB), character (0 warm, 1 hard, 2 fuzz), tone (0 to 1), level (dB), mix.
pub struct Distortion {
    rate: f32,
    drive: Smooth,
    character: u32,
    level: Smooth,
    mix: Mix,
    shaper: Oversampled,
    /// Removes the offset that uneven distortion adds.
    block: Filter,
    tone: Filter,
}

impl Distortion {
    pub fn new(rate: f32) -> Self {
        Distortion {
            rate, drive: Smooth::new(0.02, rate), character: 0, level: Smooth::new(0.02, rate), mix: Mix::new(rate),
            shaper: Oversampled::new(rate), block: Filter::new(Shape::high_pass(20.0, BUTTERWORTH, rate)), tone: Filter::new(Shape::FLAT),
        }
    }
}

/// Clips one side harder than the other.
fn fuzz(x: f32) -> f32 {
    soft_clip(x * 2.5 + 0.9).max(-0.55)
}

/// Two tubes in a row, the first one leaning to one side.
fn tubes(x: f32) -> f32 {
    soft_clip(soft_clip(x * 0.5 + 0.2) * 2.2)
}

impl Effect for Distortion {
    fn configure(&mut self, p: &Params) {
        let drive = p[0].clamp(0.0, 60.0);
        self.drive.set(db(drive));
        self.character = p[1].round() as u32;
        self.tone.shape = Shape::low_pass(900.0 * 20f32.powf(p[2].clamp(0.0, 1.0)), BUTTERWORTH, self.rate);
        // Turning up the drive should add grit more than loudness.
        self.level.set(db(p[3].clamp(-36.0, 24.0) - 15.0 * (1.0 - (-drive / 15.0).exp())));
        self.mix.set(p[4]);
    }

    fn process(&mut self, l: &mut [f32], r: &mut [f32]) {
        let character = self.character;
        // Silence has to stay silent.
        let rest = fuzz(0.0);
        for (l, r) in l.iter_mut().zip(r) {
            let (drive, level, (dry, wet)) = (self.drive.next(), self.level.next(), self.mix.next());
            for (ch, s) in [l, r].into_iter().enumerate() {
                let y = self.shaper.run(ch, *s * drive, |v| match character {
                    0 => soft_clip(v),
                    1 => v.clamp(-0.8, 0.8),
                    _ => fuzz(v) - rest,
                });
                let y = self.tone.run(ch, self.block.run(ch, y));
                *s = *s * dry + y * level * wet;
            }
        }
    }

    fn reset(&mut self) {
        self.shaper.reset();
        self.block.reset();
        self.tone.reset();
    }
}

/// Settings: gain (0 to 1), bass, middle, treble (dB), cabinet (0 guitar, 1 bass, 2 none), level (dB).
pub struct Amp {
    rate: f32,
    gain: Smooth,
    level: Smooth,
    /// Thins the lows before distorting, so they stay tight.
    tighten: Filter,
    shaper: Oversampled,
    block: Filter,
    tone: [Filter; 3],
    cabinet: [Filter; 5],
}

impl Amp {
    pub fn new(rate: f32) -> Self {
        let flat = Filter::new(Shape::FLAT);
        Amp {
            rate, gain: Smooth::new(0.02, rate), level: Smooth::new(0.02, rate),
            tighten: flat, shaper: Oversampled::new(rate), block: Filter::new(Shape::high_pass(20.0, BUTTERWORTH, rate)),
            tone: [flat; 3], cabinet: [flat; 5],
        }
    }
}

impl Effect for Amp {
    fn configure(&mut self, p: &Params) {
        let rate = self.rate;
        let gain = p[0].clamp(0.0, 1.0);
        let bass_amp = p[4].round() == 1.0;
        self.gain.set(db(4.0 + 46.0 * gain));
        self.level.set(db(p[5].clamp(-36.0, 24.0) - 8.0 - 10.0 * gain));
        self.tighten.shape = Shape::high_pass(if bass_amp { 35.0 } else { 70.0 + 80.0 * gain }, BUTTERWORTH, rate);
        self.tone[0].shape = Shape::shelf(150.0, p[1].clamp(-24.0, 24.0), false, rate);
        self.tone[1].shape = Shape::peak(if bass_amp { 500.0 } else { 700.0 }, 0.7, p[2].clamp(-24.0, 24.0), rate);
        self.tone[2].shape = Shape::shelf(2200.0, p[3].clamp(-24.0, 24.0), true, rate);
        // Speakers in a box: no deep lows, a bump, some bite, then a steep drop.
        let shapes = match p[4].round() as u32 {
            0 => [
                Shape::high_pass(75.0, 0.9, rate), Shape::peak(420.0, 0.8, -3.0, rate), Shape::peak(2700.0, 1.0, 5.0, rate),
                Shape::low_pass(5000.0, 0.5412, rate), Shape::low_pass(5000.0, 1.3066, rate),
            ],
            1 => [
                Shape::high_pass(38.0, 0.9, rate), Shape::peak(95.0, 0.9, 3.0, rate), Shape::peak(800.0, 0.8, -2.0, rate),
                Shape::low_pass(3800.0, 0.5412, rate), Shape::low_pass(3800.0, 1.3066, rate),
            ],
            _ => [Shape::FLAT; 5],
        };
        self.cabinet.iter_mut().zip(shapes).for_each(|(f, s)| f.shape = s);
    }

    fn process(&mut self, l: &mut [f32], r: &mut [f32]) {
        let rest = tubes(0.0);
        for (l, r) in l.iter_mut().zip(r) {
            let (gain, level) = (self.gain.next(), self.level.next());
            for (ch, s) in [l, r].into_iter().enumerate() {
                let x = self.tighten.run(ch, *s) * gain;
                let y = self.shaper.run(ch, x, |v| tubes(v) - rest);
                let mut y = self.block.run(ch, y);
                for f in self.tone.iter_mut().chain(&mut self.cabinet) {
                    y = f.run(ch, y);
                }
                *s = y * level;
            }
        }
    }

    fn reset(&mut self) {
        self.shaper.reset();
        let filters = [&mut self.tighten, &mut self.block].into_iter();
        filters.chain(&mut self.tone).chain(&mut self.cabinet).for_each(Filter::reset);
    }
}
