//! Plays recordings of real instruments and drums.
//!
//! All of an instrument's recordings sit in one long [`Sample`]. A [`Zone`] says
//! which part of it to play for which notes. The zones come from
//! `apps/web/src/model/sounds.json`, which `tools/sounds/build.py` makes.

use super::{decay, drums, Filter, Patch, Rng, Sound};
use crate::arrangement::Sample;
use std::sync::Arc;

pub(crate) struct Bank {
    pub sample: Arc<Sample>,
    /// Seconds for a released note to fade away.
    pub release: f32,
    pub zones: Vec<Zone>,
}

/// Times are in frames of the sample.
#[derive(Clone, Copy)]
pub(crate) struct Zone {
    /// The notes it is for. In a drum kit these are pads instead.
    pub low: u8,
    pub high: u8,
    /// The hardest note it is for. Zones that are otherwise equal take turns.
    pub velocity: f32,
    /// The recorded pitch.
    pub root: f32,
    pub start: f64,
    pub length: f64,
    /// Where the part that repeats begins, from `start`, and how long it is, or 0 to play once.
    pub loop_start: f64,
    pub loop_length: f64,
    pub gain: f32,
}

/// The longest a drum's tail can be boosted by the Length knob.
const MAX_SWELL: f32 = 4.0;
const DRUM_KITS: std::ops::Range<u32> = 100..200;

pub(super) struct Sampled {
    sample: Arc<Sample>,
    zone: Zone,
    /// Only for drums, which also play on after the note ends.
    pad: Option<usize>,
    at: f64,
    step: f64,
    gain: f32,
    fade_in: f32,
    fade_in_step: f32,
    env: f32,
    release: f32,
    /// How the Length knob bends a drum's tail, per frame.
    bend: f32,
    swell: f32,
    filters: [Filter; 2],
    tone: f32,
}

impl Sound for Sampled {
    fn start(patch: &Patch, pitch: u8, velocity: f32, rate: f32, rng: &mut Rng) -> Option<Self> {
        let bank = patch.bank.as_ref()?;
        let kit = DRUM_KITS.contains(&patch.id);
        let pad = if kit { Some(drums::pad_for(pitch)?) } else { None };
        let set = pad.map(|p| patch.pads[p]).unwrap_or_default();
        let shift = patch.octave as f32 * 12.0;
        let wanted = pad.map_or(pitch as f32 + shift, |p| p as f32);
        let key = wanted.clamp(0.0, 127.0) as u8;

        let fits = |z: &&Zone| (z.low..=z.high).contains(&key);
        let layer = bank.zones.iter().filter(fits).map(|z| z.velocity).filter(|v| *v >= velocity - 1e-6);
        let layer = layer.fold(f32::INFINITY, f32::min);
        let same = |z: &&Zone| fits(z) && z.velocity == layer;
        let count = bank.zones.iter().filter(same).count();
        if count == 0 {
            return None;
        }
        let turn = ((rng.next().abs() * count as f32) as usize).min(count - 1);
        let zone = *bank.zones.iter().filter(same).nth(turn)?;

        let semitones = if kit { set.tune + shift } else { wanted - zone.root };
        let stretch = set.decay + if kit { patch.release * 0.5 } else { 0.0 };
        let attack = if patch.attack > 0.0 { patch.attack_time(0.004) } else { 0.0 };
        let mut filter = Filter::default();
        if patch.tone < 0.0 {
            filter.set(15000.0 * 2f32.powf(patch.tone * 5.0), 1.4, rate);
        } else {
            filter.set(2500.0, 1.4, rate);
        }
        Some(Sampled {
            sample: bank.sample.clone(),
            zone,
            pad,
            at: 0.0,
            step: bank.sample.rate / rate as f64 * 2f64.powf(semitones as f64 / 12.0),
            // A little steeper than linear, so soft notes sit back as real ones do.
            gain: zone.gain * set.level * velocity * (0.55 + 0.45 * velocity),
            fade_in: if attack > 0.0 { 0.0 } else { 1.0 },
            fade_in_step: 1.0 / (attack * rate).max(1.0),
            env: 1.0,
            // The time is to silence, which is about seven times the decay.
            release: decay(patch.release_time(bank.release) / 7.0, rate),
            bend: match stretch {
                s if s < 0.0 => decay(0.6 * 0.04f32.powf(-s), rate),
                s if s > 0.0 => 1.0 / decay(0.35 / s, rate),
                _ => 1.0,
            },
            swell: 1.0,
            filters: [filter; 2],
            tone: patch.tone,
        })
    }

    fn next(&mut self, released: bool) -> [f32; 2] {
        if self.at >= self.zone.length {
            self.env = 0.0;
            return [0.0; 2];
        }
        let from = self.zone.start + self.at;
        let right = self.sample.channels.len().min(2) - 1;
        let mut out = [self.sample.read(0, from), self.sample.read(right, from)];
        self.at += self.step;
        if self.zone.loop_length > 0.0 && self.at >= self.zone.loop_start + self.zone.loop_length {
            self.at -= self.zone.loop_length;
        }
        if self.tone != 0.0 {
            for (x, filter) in out.iter_mut().zip(&mut self.filters) {
                let [low, _, high] = filter.next(*x);
                *x = if self.tone < 0.0 { low } else { *x + high * self.tone * 1.5 };
            }
        }
        if released && self.pad.is_none() {
            self.env *= self.release;
        }
        self.swell = (self.swell * self.bend).min(MAX_SWELL);
        // The end of a recording that was cut short, or boosted, must not click.
        let left = ((self.zone.length - self.at) / (self.step * 256.0)).clamp(0.0, 1.0) as f32;
        let left = if self.zone.loop_length > 0.0 { 1.0 } else { left };
        let g = self.gain * self.env * self.fade_in * self.swell * left;
        self.fade_in = (self.fade_in + self.fade_in_step).min(1.0);
        out.map(|x| x * g)
    }

    fn level(&self) -> f32 {
        self.env * self.swell.min(1.0)
    }

    fn chokes(&self, other: &Self) -> bool {
        matches!(self.pad, Some(3 | 4)) && other.pad == Some(4)
    }
}
