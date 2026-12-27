//! The effects on a track, between its sound and its volume fader.
//!
//! Each effect has a number and up to [`MAX_PARAMS`] settings in real units.
//! `apps/web/src/model/effects.ts` lists the same effects and settings.

mod blocks;
mod dynamics;
pub(crate) mod master;
mod space;
mod tone;

use crate::CHUNK;

pub(crate) const MAX_PARAMS: usize = 10;
pub(crate) type Params = [f32; MAX_PARAMS];

/// The number of the effect that finishes the whole mix.
pub(crate) const MASTER: u32 = 10;

/// Time an effect takes to switch on or off.
const SWITCH_SECONDS: f32 = 0.01;
/// Silence after which a chain rests. Longer than the longest echo.
const REST_SECONDS: f32 = 5.0;

pub(crate) trait Effect: Send {
    /// Takes new settings without interrupting the sound. Must not allocate.
    fn configure(&mut self, params: &Params);
    fn process(&mut self, l: &mut [f32], r: &mut [f32]);
    /// Forgets everything heard so far.
    fn reset(&mut self);
}

/// Makes an effect. Unknown numbers give `None`.
pub(crate) fn create(kind: u32, params: &Params, rate: f32) -> Option<Box<dyn Effect>> {
    let mut effect: Box<dyn Effect> = match kind {
        1 => Box::new(tone::Eq::new(rate)),
        2 => Box::new(dynamics::Compressor::new(rate)),
        3 => Box::new(dynamics::Gate::new(rate)),
        4 => Box::new(space::Reverb::new(rate)),
        5 => Box::new(space::Delay::new(rate)),
        6 => Box::new(space::Chorus::new(rate)),
        7 => Box::new(tone::Distortion::new(rate)),
        8 => Box::new(tone::Amp::new(rate)),
        9 => Box::new(dynamics::DeEsser::new(rate)),
        MASTER => Box::new(master::Master::new(rate)),
        _ => return None,
    };
    effect.configure(params);
    Some(effect)
}

pub(crate) struct Slot {
    pub id: u32,
    pub kind: u32,
    pub on: bool,
    pub params: Params,
    /// `None` until it's taken over from the arrangement before.
    pub effect: Option<Box<dyn Effect>>,
    /// 1 when fully on, 0 when fully off.
    pub wet: f32,
}

#[derive(Default)]
pub(crate) struct Chain {
    pub slots: Vec<Slot>,
    /// Frames of silence so far.
    quiet: usize,
}

impl Chain {
    /// Continues where `old` was, for the effects both have.
    pub fn take_over(&mut self, old: &mut Chain) {
        self.quiet = 0;
        for slot in &mut self.slots {
            match old.slots.iter_mut().find(|s| s.id == slot.id && s.effect.is_some()) {
                Some(prev) => {
                    std::mem::swap(&mut slot.effect, &mut prev.effect);
                    slot.wet = prev.wet;
                    if let Some(e) = &mut slot.effect {
                        e.configure(&slot.params);
                    }
                }
                None => slot.wet = 0.0,
            }
        }
    }

    pub fn process(&mut self, l: &mut [f32], r: &mut [f32], rate: f32) {
        if self.slots.is_empty() {
            return;
        }
        let silent = l.iter().chain(r.iter()).all(|v| *v == 0.0);
        if silent && self.quiet as f32 > REST_SECONDS * rate {
            return;
        }
        let step = 1.0 / (SWITCH_SECONDS * rate);
        for slot in &mut self.slots {
            let target = if slot.on { 1.0 } else { 0.0 };
            let Some(effect) = &mut slot.effect else { continue };
            if slot.wet == target {
                if slot.on {
                    effect.process(l, r);
                }
                continue;
            }
            let (mut dry_l, mut dry_r) = ([0f32; CHUNK], [0f32; CHUNK]);
            dry_l[..l.len()].copy_from_slice(l);
            dry_r[..r.len()].copy_from_slice(r);
            let wet = slot.wet;
            let at = |i: usize| if slot.on { (wet + step * (i + 1) as f32).min(1.0) } else { (wet - step * (i + 1) as f32).max(0.0) };
            // What goes in fades too, or an echo of the abrupt start would click later.
            for i in 0..l.len() {
                l[i] *= at(i);
                r[i] *= at(i);
            }
            effect.process(l, r);
            for i in 0..l.len() {
                l[i] = dry_l[i] + (l[i] - dry_l[i]) * at(i);
                r[i] = dry_r[i] + (r[i] - dry_r[i]) * at(i);
            }
            slot.wet = at(l.len() - 1);
            if slot.wet == 0.0 {
                effect.reset();
            }
        }
        let faint = l.iter().chain(r.iter()).all(|v| v.abs() < 1e-5);
        self.quiet = if silent && faint { self.quiet + l.len() } else { 0 };
    }
}

#[cfg(test)]
mod tests;
