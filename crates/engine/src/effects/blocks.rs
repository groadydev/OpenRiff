//! Small parts the effects are made of.

use std::f64::consts::TAU;

pub fn db(v: f32) -> f32 {
    10f32.powf(v / 20.0)
}

/// How far a one-pole filter moves per frame to settle in about `seconds`.
pub fn pole(seconds: f32, rate: f32) -> f32 {
    1.0 - (-1.0 / (seconds * rate)).exp()
}

/// The same for a low-pass at `hz`.
pub fn pole_at(hz: f32, rate: f32) -> f32 {
    1.0 - (-std::f32::consts::TAU * hz.min(rate * 0.45) / rate).exp()
}

/// A value that glides to where it's set. The first setting applies at once.
#[derive(Clone, Copy)]
pub struct Smooth {
    now: f32,
    target: f32,
    speed: f32,
}

impl Smooth {
    pub fn new(seconds: f32, rate: f32) -> Self {
        Smooth { now: f32::NAN, target: 0.0, speed: pole(seconds, rate) }
    }

    pub fn set(&mut self, target: f32) {
        self.target = target;
        if self.now.is_nan() {
            self.now = target;
        }
    }

    pub fn moving(&self) -> bool {
        self.now != self.target
    }

    #[inline]
    pub fn next(&mut self) -> f32 {
        if self.now != self.target {
            self.now += (self.target - self.now) * self.speed;
            if (self.target - self.now).abs() <= 1e-5 * self.target.abs().max(1.0) {
                self.now = self.target;
            }
        }
        self.now
    }
}

/// Blends an effect with the untouched sound. Both are at full level at 0.5.
pub struct Mix(Smooth);

impl Mix {
    pub fn new(rate: f32) -> Self {
        Mix(Smooth::new(0.02, rate))
    }

    pub fn set(&mut self, mix: f32) {
        self.0.set(mix.clamp(0.0, 1.0));
    }

    /// Gains for the untouched sound and the effect.
    #[inline]
    pub fn next(&mut self) -> (f32, f32) {
        let m = self.0.next();
        ((2.0 - 2.0 * m).min(1.0), (2.0 * m).min(1.0))
    }
}

/// The five coefficients of a second-order filter.
#[derive(Clone, Copy)]
pub struct Shape([f64; 5]);

/// Filter designs from Robert Bristow-Johnson's Audio EQ Cookbook.
impl Shape {
    pub const FLAT: Shape = Shape([1.0, 0.0, 0.0, 0.0, 0.0]);

    fn angle(hz: f32, q: f32, rate: f32) -> (f64, f64) {
        let w = TAU * hz.min(rate * 0.45) as f64 / rate as f64;
        (w.cos(), w.sin() / (2.0 * q as f64))
    }

    fn of(b0: f64, b1: f64, b2: f64, a0: f64, a1: f64, a2: f64) -> Self {
        Shape([b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0])
    }

    pub fn low_pass(hz: f32, q: f32, rate: f32) -> Self {
        let (c, a) = Self::angle(hz, q, rate);
        Self::of((1.0 - c) / 2.0, 1.0 - c, (1.0 - c) / 2.0, 1.0 + a, -2.0 * c, 1.0 - a)
    }

    pub fn high_pass(hz: f32, q: f32, rate: f32) -> Self {
        let (c, a) = Self::angle(hz, q, rate);
        Self::of((1.0 + c) / 2.0, -1.0 - c, (1.0 + c) / 2.0, 1.0 + a, -2.0 * c, 1.0 - a)
    }

    /// Changes only the phase, like a low-pass and high-pass twice over added together.
    pub fn all_pass(hz: f32, q: f32, rate: f32) -> Self {
        let (c, a) = Self::angle(hz, q, rate);
        Self::of(1.0 - a, -2.0 * c, 1.0 + a, 1.0 + a, -2.0 * c, 1.0 - a)
    }

    pub fn peak(hz: f32, q: f32, gain_db: f32, rate: f32) -> Self {
        let (c, a) = Self::angle(hz, q, rate);
        let g = 10f64.powf(gain_db as f64 / 40.0);
        Self::of(1.0 + a * g, -2.0 * c, 1.0 - a * g, 1.0 + a / g, -2.0 * c, 1.0 - a / g)
    }

    /// Raises or lowers everything below `hz`, or above it if `high`.
    pub fn shelf(hz: f32, gain_db: f32, high: bool, rate: f32) -> Self {
        let (c, a) = Self::angle(hz, std::f32::consts::FRAC_1_SQRT_2, rate);
        let g = 10f64.powf(gain_db as f64 / 40.0);
        let s = 2.0 * g.sqrt() * a;
        let c = if high { -c } else { c };
        let flip = if high { -1.0 } else { 1.0 };
        Self::of(
            g * ((g + 1.0) - (g - 1.0) * c + s),
            flip * 2.0 * g * ((g - 1.0) - (g + 1.0) * c),
            g * ((g + 1.0) - (g - 1.0) * c - s),
            (g + 1.0) + (g - 1.0) * c + s,
            flip * -2.0 * ((g - 1.0) + (g + 1.0) * c),
            (g + 1.0) + (g - 1.0) * c - s,
        )
    }
}

/// A second-order filter for two channels.
#[derive(Clone, Copy)]
pub struct Filter {
    pub shape: Shape,
    memory: [[f64; 2]; 2],
}

impl Filter {
    pub fn new(shape: Shape) -> Self {
        Filter { shape, memory: [[0.0; 2]; 2] }
    }

    #[inline]
    pub fn run(&mut self, ch: usize, x: f32) -> f32 {
        let [b0, b1, b2, a1, a2] = self.shape.0;
        let (x, m) = (x as f64, &mut self.memory[ch]);
        let y = b0 * x + m[0];
        m[0] = b1 * x - a1 * y + m[1];
        m[1] = b2 * x - a2 * y;
        y as f32
    }

    pub fn reset(&mut self) {
        self.memory = [[0.0; 2]; 2];
    }
}

/// Runs a distorting function at four times the sample rate, which keeps the
/// overtones it adds from folding back as false notes.
pub struct Oversampled {
    up: [Filter; 2],
    down: [Filter; 2],
}

impl Oversampled {
    pub fn new(rate: f32) -> Self {
        // Two filters in a row that together make a 4th-order Butterworth.
        let pair = [0.5412, 1.3066].map(|q| Filter::new(Shape::low_pass((rate * 0.42).min(19_000.0), q, rate * 4.0)));
        Oversampled { up: pair, down: pair }
    }

    #[inline]
    pub fn run(&mut self, ch: usize, x: f32, f: impl Fn(f32) -> f32) -> f32 {
        let mut out = 0.0;
        for i in 0..4 {
            let v = if i == 0 { x * 4.0 } else { 0.0 };
            let v = self.up.iter_mut().fold(v, |v, filter| filter.run(ch, v));
            out = self.down.iter_mut().fold(f(v), |v, filter| filter.run(ch, v));
        }
        out
    }

    pub fn reset(&mut self) {
        self.up.iter_mut().chain(&mut self.down).for_each(Filter::reset);
    }
}

/// Close to `tanh`, but much quicker.
#[inline]
pub fn soft_clip(x: f32) -> f32 {
    let x = x.clamp(-3.0, 3.0);
    x * (27.0 + x * x) / (27.0 + 9.0 * x * x)
}

/// Remembers recent sound.
pub struct Line {
    data: Vec<f32>,
    at: usize,
}

impl Line {
    pub fn new(seconds: f32, rate: f32) -> Self {
        Line { data: vec![0.0; ((seconds * rate) as usize + 4).next_power_of_two()], at: 0 }
    }

    #[inline]
    pub fn write(&mut self, x: f32) {
        self.at = (self.at + 1) & (self.data.len() - 1);
        self.data[self.at] = x;
    }

    /// The value written `back` writes ago; 0 is the latest.
    #[inline]
    pub fn at(&self, back: usize) -> f32 {
        self.data[self.at.wrapping_sub(back) & (self.data.len() - 1)]
    }

    #[inline]
    pub fn read(&self, back: f32) -> f32 {
        let whole = back as usize;
        let (a, b) = (self.at(whole), self.at(whole + 1));
        a + (b - a) * (back - whole as f32)
    }

    pub fn reset(&mut self) {
        self.data.fill(0.0);
    }
}
