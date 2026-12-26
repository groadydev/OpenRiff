//! Effects made from delayed copies of the sound.

use super::blocks::{pole_at, Filter, Line, Mix, Shape, Smooth};
use super::{Effect, Params};
use std::f32::consts::{FRAC_1_SQRT_2, TAU};

const LINES: usize = 8;
/// Lengths in milliseconds, picked so their echoes rarely land together.
const LENGTHS: [f32; LINES] = [29.7, 37.1, 41.1, 43.7, 53.3, 59.9, 67.7, 73.1];
const SPREAD: [(f32, f32); 4] = [(4.771, 0.75), (3.595, 0.75), (12.73, 0.625), (9.307, 0.625)];
/// How far the lines drift, in seconds. Keeps long tails from ringing.
const DRIFT: f32 = 0.00012;
const LONGEST_PRE_DELAY: f32 = 0.25;

/// A feedback delay network.
/// Settings: decay (s), size (0 to 1), tone (0 to 1), pre-delay (ms), mix.
pub struct Reverb {
    rate: f32,
    lines: [Line; LINES],
    lengths: [Smooth; LINES],
    feedback: [f32; LINES],
    damping: f32,
    dark: [f32; LINES],
    phase: [f32; LINES],
    pre: [Line; 2],
    pre_delay: Smooth,
    /// Smears the sound before it enters the network.
    spread: [[Line; 4]; 2],
    low_cut: Filter,
    level: Smooth,
    mix: Mix,
}

impl Reverb {
    pub fn new(rate: f32) -> Self {
        Reverb {
            rate,
            lines: LENGTHS.map(|ms| Line::new(ms / 1000.0 * 1.7, rate)),
            lengths: [Smooth::new(0.15, rate); LINES],
            feedback: [0.0; LINES],
            damping: 1.0,
            dark: [0.0; LINES],
            phase: std::array::from_fn(|i| i as f32 / LINES as f32),
            pre: std::array::from_fn(|_| Line::new(LONGEST_PRE_DELAY, rate)),
            pre_delay: Smooth::new(0.1, rate),
            spread: std::array::from_fn(|_| SPREAD.map(|(ms, _)| Line::new(ms * 1.1 / 1000.0, rate))),
            low_cut: Filter::new(Shape::high_pass(130.0, FRAC_1_SQRT_2, rate)),
            level: Smooth::new(0.05, rate),
            mix: Mix::new(rate),
        }
    }
}

impl Effect for Reverb {
    fn configure(&mut self, p: &Params) {
        let decay = p[0].clamp(0.1, 20.0);
        let scale = 0.45 + 1.1 * p[1].clamp(0.0, 1.0);
        let mut kept = 0.0;
        for i in 0..LINES {
            let seconds = LENGTHS[i] / 1000.0 * scale;
            self.lengths[i].set((seconds * self.rate).round());
            // Down by 60 dB after `decay` seconds.
            self.feedback[i] = 10f32.powf(-3.0 * seconds / decay);
            kept += self.feedback[i].powi(2) / LINES as f32;
        }
        self.damping = pole_at(1200.0 * 15f32.powf(p[2].clamp(0.0, 1.0)), self.rate);
        self.pre_delay.set((p[3].clamp(0.0, 240.0) / 1000.0 * self.rate).round());
        // Long tails pile up, so they come in softer.
        self.level.set(0.9 * (1.0 - kept).powf(0.4));
        self.mix.set(p[4]);
    }

    fn process(&mut self, l: &mut [f32], r: &mut [f32]) {
        let depth = DRIFT * self.rate;
        for (l, r) in l.iter_mut().zip(r) {
            let back = self.pre_delay.next();
            let mut input = [*l, *r];
            for (ch, x) in input.iter_mut().enumerate() {
                self.pre[ch].write(self.low_cut.run(ch, *x));
                *x = self.pre[ch].read(back);
                for (line, (ms, g)) in self.spread[ch].iter_mut().zip(SPREAD) {
                    // The right side differs a little, for width.
                    let n = (ms / 1000.0 * self.rate * if ch == 0 { 1.0 } else { 1.07 }) as usize;
                    let old = line.at(n);
                    let v = *x - g * old;
                    line.write(v);
                    *x = old + g * v;
                }
            }

            let mut v = [0f32; LINES];
            for i in 0..LINES {
                self.phase[i] += (0.31 + 0.083 * i as f32) / self.rate;
                if self.phase[i] >= 1.0 {
                    self.phase[i] -= 1.0;
                }
                let out = self.lines[i].read(self.lengths[i].next() + depth * (1.0 + (self.phase[i] * TAU).sin()));
                self.dark[i] += (out - self.dark[i]) * self.damping;
                v[i] = self.dark[i];
            }
            let level = self.level.next();
            let wet_l = (v[0] + v[2] - v[4] + v[6]) * level;
            let wet_r = (v[1] - v[3] + v[5] + v[7]) * level;

            for i in 0..LINES {
                v[i] *= self.feedback[i];
            }
            // Every line feeds every other, without adding or losing energy.
            for half in [4, 2, 1] {
                for i in (0..LINES).filter(|i| i & half == 0) {
                    (v[i], v[i + half]) = (v[i] + v[i + half], v[i] - v[i + half]);
                }
            }
            for i in 0..LINES {
                self.lines[i].write(v[i] * 0.353_553_4 + input[i % 2]);
            }
            let (dry, wet) = self.mix.next();
            *l = *l * dry + wet_l * wet;
            *r = *r * dry + wet_r * wet;
        }
    }

    fn reset(&mut self) {
        self.lines.iter_mut().chain(&mut self.pre).chain(self.spread.iter_mut().flatten()).for_each(Line::reset);
        self.dark = [0.0; LINES];
        self.low_cut.reset();
    }
}

const LONGEST_ECHO: f32 = 4.0;

/// Settings: time (s), feedback (0 to 1), tone (0 to 1), ping-pong (0 or 1), mix.
pub struct Delay {
    rate: f32,
    lines: [Line; 2],
    /// Frames between echoes, before and after a change, and how far along the change is.
    from: usize,
    to: usize,
    next: usize,
    fade: f32,
    feedback: Smooth,
    damping: f32,
    dark: [f32; 2],
    low_cut: Filter,
    ping_pong: bool,
    mix: Mix,
}

impl Delay {
    pub fn new(rate: f32) -> Self {
        Delay {
            rate, lines: std::array::from_fn(|_| Line::new(LONGEST_ECHO, rate)), from: 0, to: 0, next: 0, fade: 1.0,
            feedback: Smooth::new(0.02, rate), damping: 1.0, dark: [0.0; 2],
            low_cut: Filter::new(Shape::high_pass(60.0, FRAC_1_SQRT_2, rate)), ping_pong: false, mix: Mix::new(rate),
        }
    }
}

impl Effect for Delay {
    fn configure(&mut self, p: &Params) {
        // The line is read before it's written, which is one frame already.
        self.next = (p[0].clamp(0.001, LONGEST_ECHO) * self.rate).round() as usize - 1;
        if self.to == 0 {
            (self.from, self.to) = (self.next, self.next);
        }
        self.feedback.set(p[1].clamp(0.0, 0.95));
        self.damping = pole_at(900.0 * 22f32.powf(p[2].clamp(0.0, 1.0)), self.rate);
        self.ping_pong = p[3] >= 0.5;
        self.mix.set(p[4]);
    }

    fn process(&mut self, l: &mut [f32], r: &mut [f32]) {
        let step = 1.0 / (0.03 * self.rate);
        for (l, r) in l.iter_mut().zip(r) {
            if self.fade >= 1.0 && self.next != self.to {
                (self.from, self.to, self.fade) = (self.to, self.next, 0.0);
            }
            self.fade = (self.fade + step).min(1.0);
            let mut echo = [0f32; 2];
            for ch in 0..2 {
                let new = self.lines[ch].at(self.to);
                let v = if self.fade < 1.0 { self.lines[ch].at(self.from) * (1.0 - self.fade) + new * self.fade } else { new };
                self.dark[ch] += (v - self.dark[ch]) * self.damping;
                echo[ch] = self.dark[ch];
            }
            let feedback = self.feedback.next();
            let into = if self.ping_pong {
                [(*l + *r) * 0.5 + echo[1] * feedback, echo[0] * feedback]
            } else {
                [*l + echo[0] * feedback, *r + echo[1] * feedback]
            };
            for ch in 0..2 {
                self.lines[ch].write(self.low_cut.run(ch, into[ch]));
            }
            let (dry, wet) = self.mix.next();
            *l = *l * dry + echo[0] * wet;
            *r = *r * dry + echo[1] * wet;
        }
    }

    fn reset(&mut self) {
        self.lines.iter_mut().for_each(Line::reset);
        self.dark = [0.0; 2];
        self.low_cut.reset();
    }
}

/// Settings: speed (Hz), depth (0 to 1), mix.
pub struct Chorus {
    rate: f32,
    lines: [Line; 2],
    phase: f32,
    speed: f32,
    depth: Smooth,
    mix: Mix,
}

impl Chorus {
    pub fn new(rate: f32) -> Self {
        Chorus { rate, lines: std::array::from_fn(|_| Line::new(0.03, rate)), phase: 0.0, speed: 0.0, depth: Smooth::new(0.05, rate), mix: Mix::new(rate) }
    }
}

impl Effect for Chorus {
    fn configure(&mut self, p: &Params) {
        self.speed = p[0].clamp(0.01, 12.0) / self.rate;
        self.depth.set(p[1].clamp(0.0, 1.0) * 0.004 * self.rate);
        self.mix.set(p[2]);
    }

    fn process(&mut self, l: &mut [f32], r: &mut [f32]) {
        let middle = 0.011 * self.rate;
        for (l, r) in l.iter_mut().zip(r) {
            self.phase = (self.phase + self.speed).fract();
            let depth = self.depth.next();
            let (dry, wet) = self.mix.next();
            for (ch, s) in [l, r].into_iter().enumerate() {
                self.lines[ch].write(*s);
                let voice = |shift: f32| self.lines[ch].read(middle + depth * ((self.phase + shift) * TAU).sin());
                let side = ch as f32 * 0.25;
                let v = (voice(side) + voice(side + 0.5)) * 0.6;
                *s = *s * dry + v * wet;
            }
        }
    }

    fn reset(&mut self) {
        self.lines.iter_mut().for_each(Line::reset);
    }
}
