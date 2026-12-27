//! The immutable description of a song that the engine plays.
//!
//! The app sends it as a flat list of `f64`, which is quick to produce in
//! TypeScript and needs no parser on the audio thread. The encoder is
//! `apps/web/src/audio/encode.ts`; change both together and bump `VERSION`.

use crate::effects::{self, master, Chain, Slot, MASTER, MAX_PARAMS};
use crate::instruments::{self, Bank, Instrument, Pad, Patch, Zone, PADS};
use std::sync::Arc;

pub const VERSION: f64 = 5.0;

/// Decoded audio, one buffer per channel, at its own sample rate.
pub struct Sample {
    pub rate: f64,
    pub channels: Vec<Vec<f32>>,
}

impl Sample {
    /// Reads channel `ch` at a fractional frame with cubic interpolation.
    pub(crate) fn read(&self, ch: usize, at: f64) -> f32 {
        let data = &self.channels[ch];
        let base = at.floor();
        let frac = (at - base) as f32;
        let i = base as i64;
        let get = |i: i64| if i < 0 { 0.0 } else { data.get(i as usize).copied().unwrap_or(0.0) };
        if frac == 0.0 {
            return get(i);
        }
        let (a, b, c, d) = (get(i - 1), get(i), get(i + 1), get(i + 2));
        let c1 = 0.5 * (c - a);
        let c2 = a - 2.5 * b + 2.0 * c - 0.5 * d;
        let c3 = 0.5 * (d - a) + 1.5 * (b - c);
        ((c3 * frac + c2) * frac + c1) * frac + b
    }
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub(crate) enum TrackKind {
    Audio,
    Midi,
}

/// `start` and `length` are frames on the timeline; the rest is in seconds.
pub(crate) struct AudioRegion {
    pub sample: Arc<Sample>,
    pub start: i64,
    pub length: i64,
    pub clip_start: f64,
    pub clip_length: f64,
    pub phase: f64,
    pub gain: f32,
    pub fade_in: f64,
    pub fade_out: f64,
}

pub(crate) struct Note {
    pub start: i64,
    pub length: u32,
    pub pitch: u8,
    pub velocity: f32,
}

/// Per-track state that survives edits to the arrangement.
pub(crate) struct TrackState {
    /// `None` on audio tracks.
    pub instrument: Option<Box<dyn Instrument>>,
    pub chain: Chain,
    /// Smoothed left/right gain; `None` until the track first plays.
    pub gains: Option<[f32; 2]>,
    pub peak: f32,
}

pub(crate) struct Track {
    pub id: u32,
    pub kind: TrackKind,
    pub gain: f32,
    pub pan: f32,
    pub audible: bool,
    pub patch: Patch,
    pub regions: Vec<AudioRegion>,
    /// Sorted by start, with loops already unrolled.
    pub notes: Vec<Note>,
    pub state: TrackState,
}

pub struct Arrangement {
    pub(crate) frames_per_beat: f64,
    pub(crate) click_beats: f64,
    pub(crate) clicks_per_bar: u32,
    pub(crate) master_gain: f32,
    /// Effects on the whole mix, before the master volume.
    pub(crate) master: Chain,
    pub(crate) tracks: Vec<Track>,
}

#[derive(Debug, PartialEq)]
pub enum DecodeError {
    Truncated,
    BadVersion,
    BadValue,
}

struct Reader<'a>(std::slice::Iter<'a, f64>);

impl Reader<'_> {
    fn num(&mut self) -> Result<f64, DecodeError> {
        let v = *self.0.next().ok_or(DecodeError::Truncated)?;
        if v.is_finite() { Ok(v) } else { Err(DecodeError::BadValue) }
    }

    fn positive(&mut self) -> Result<f64, DecodeError> {
        self.num().and_then(|v| if v > 0.0 { Ok(v) } else { Err(DecodeError::BadValue) })
    }
}

impl Arrangement {
    pub fn empty(sample_rate: f64) -> Self {
        Arrangement {
            frames_per_beat: sample_rate * 0.5,
            click_beats: 1.0,
            clicks_per_bar: 4,
            master_gain: 1.0,
            master: Chain::default(),
            tracks: Vec::new(),
        }
    }

    /// How many frames the finished mix lags behind the timeline.
    pub fn delay(&self, sample_rate: f64) -> usize {
        let on = self.master.slots.iter().any(|s| s.kind == MASTER && s.on);
        if on { master::delay_frames(sample_rate as f32) } else { 0 }
    }

    /// The effects in this arrangement, by track and effect id. Track 0 is the whole mix.
    pub fn effect_ids(&self) -> impl Iterator<Item = (u32, u32)> + '_ {
        let tracks = self.tracks.iter().flat_map(|t| t.state.chain.slots.iter().map(|s| (t.id, s.id)));
        tracks.chain(self.master.slots.iter().map(|s| (0, s.id)))
    }

    /// Builds an arrangement. Regions whose sample isn't loaded are skipped.
    ///
    /// Effects need a lot of memory. `running` tells which ones the engine will
    /// already have when it gets this arrangement, so they aren't made again.
    pub fn decode(
        data: &[f64],
        sample_rate: f64,
        sample: impl Fn(u32) -> Option<Arc<Sample>>,
        running: impl Fn(u32, u32) -> bool,
    ) -> Result<Self, DecodeError> {
        let mut r = Reader(data.iter());
        if r.num()? != VERSION {
            return Err(DecodeError::BadVersion);
        }
        let frames_per_beat = 60.0 / r.positive()? * sample_rate;
        let click_beats = r.positive()?;
        let clicks_per_bar = r.positive()?.max(1.0) as u32;
        let master_gain = r.num()? as f32;
        let master = read_chain(&mut r, sample_rate as f32, |effect| running(0, effect))?;
        let track_count = r.num()? as usize;
        let mut tracks = Vec::new();
        for _ in 0..track_count {
            let id = r.num()? as u32;
            let kind = if r.num()? == 0.0 { TrackKind::Audio } else { TrackKind::Midi };
            let gain = r.num()? as f32;
            let pan = r.num()?.clamp(-1.0, 1.0) as f32;
            let audible = r.num()? != 0.0;
            let patch = if kind == TrackKind::Midi { read_patch(&mut r, &sample)? } else { Patch::default() };
            let chain = read_chain(&mut r, sample_rate as f32, |effect| running(id, effect))?;
            let region_count = r.num()? as usize;
            let mut regions = Vec::new();
            let mut notes = Vec::new();
            for _ in 0..region_count {
                match kind {
                    TrackKind::Audio => {
                        let source = sample(r.num()? as u32);
                        let start = (r.num()? * frames_per_beat).round() as i64;
                        let length = (r.num()? * sample_rate).round() as i64;
                        let clip_start = r.num()?;
                        let clip_length = r.positive()?;
                        let phase = r.num()?.max(0.0);
                        let gain = r.num()? as f32;
                        let (fade_in, fade_out) = (r.num()?, r.num()?);
                        if let Some(sample) = source.filter(|s| !s.channels.is_empty()) {
                            regions.push(AudioRegion {
                                sample, start, length, clip_start, clip_length, phase, gain,
                                fade_in, fade_out,
                            });
                        }
                    }
                    TrackKind::Midi => read_notes(&mut r, frames_per_beat, &mut notes)?,
                }
            }
            notes.sort_by_key(|n| n.start);
            let instrument = (kind == TrackKind::Midi).then(|| instruments::create(&patch, sample_rate as f32));
            let state = TrackState { instrument, chain, gains: None, peak: 0.0 };
            tracks.push(Track { id, kind, gain, pan, audible, patch, regions, notes, state });
        }
        Ok(Arrangement { frames_per_beat, click_beats, clicks_per_bar, master_gain, master, tracks })
    }
}

fn read_chain(r: &mut Reader, rate: f32, running: impl Fn(u32) -> bool) -> Result<Chain, DecodeError> {
    let mut chain = Chain::default();
    for _ in 0..r.num()? as usize {
        let id = r.num()? as u32;
        let kind = r.num()? as u32;
        let on = r.num()? != 0.0;
        let count = r.num()? as usize;
        if count > MAX_PARAMS {
            return Err(DecodeError::BadValue);
        }
        let mut params = [0.0; MAX_PARAMS];
        for p in &mut params[..count] {
            *p = r.num()? as f32;
        }
        let effect = if running(id) { None } else { effects::create(kind, &params, rate) };
        chain.slots.push(Slot { id, kind, on, params, effect, wet: if on { 1.0 } else { 0.0 } });
    }
    Ok(chain)
}

fn read_patch(r: &mut Reader, sample: impl Fn(u32) -> Option<Arc<Sample>>) -> Result<Patch, DecodeError> {
    let mut patch = Patch { id: r.num()? as u32, ..Patch::default() };
    let mut knob = || r.num().map(|v| v.clamp(-1.0, 1.0) as f32);
    (patch.tone, patch.attack, patch.release) = (knob()?, knob()?, knob()?);
    patch.octave = r.num()?.clamp(-4.0, 4.0) as i32;
    let count = r.num()? as usize;
    if count > PADS {
        return Err(DecodeError::BadValue);
    }
    for pad in &mut patch.pads[..count] {
        *pad = Pad {
            level: r.num()?.clamp(0.0, 4.0) as f32,
            tune: r.num()?.clamp(-24.0, 24.0) as f32,
            decay: r.num()?.clamp(-1.0, 1.0) as f32,
        };
    }
    let count = r.num()? as usize;
    if count > 0 {
        patch.sampled = true;
        let source = sample(r.num()? as u32).filter(|s| !s.channels.is_empty());
        let release = r.positive()? as f32;
        let rate = source.as_ref().map_or(1.0, |s| s.rate);
        let mut zones = Vec::new();
        for _ in 0..count {
            let mut pitch = || r.num().map(|v| v.clamp(0.0, 127.0));
            zones.push(Zone {
                low: pitch()? as u8,
                high: pitch()? as u8,
                root: pitch()? as f32,
                velocity: r.num()? as f32,
                start: r.num()?.max(0.0) * rate,
                length: r.positive()? * rate,
                loop_start: r.num()?.max(0.0) * rate,
                loop_length: r.num()?.max(0.0) * rate,
                gain: r.num()? as f32,
            });
        }
        patch.bank = source.map(|sample| Arc::new(Bank { sample, release, zones }));
    }
    Ok(patch)
}

/// Reads one MIDI region and unrolls its loop into timeline notes.
fn read_notes(r: &mut Reader, fpb: f64, out: &mut Vec<Note>) -> Result<(), DecodeError> {
    let start = r.num()?;
    let length = r.num()?;
    let clip_start = r.num()?;
    let clip_length = r.positive()?;
    let phase = r.num()?.max(0.0) % clip_length;
    let count = r.num()? as usize;
    // Guards against a corrupt project unrolling forever.
    let repeats = (((length + phase) / clip_length).ceil().max(0.0) as usize).min(100_000);
    for _ in 0..count {
        let pitch = r.num()?.clamp(0.0, 127.0) as u8;
        let at = r.num()? - clip_start;
        let duration = r.num()?;
        let velocity = r.num()?.clamp(0.0, 1.0) as f32;
        if at < -1e-9 || at >= clip_length - 1e-9 {
            continue;
        }
        let duration = duration.min(clip_length - at);
        for k in 0..repeats {
            let from = at + k as f64 * clip_length - phase;
            if from < -1e-9 {
                continue;
            }
            if from >= length - 1e-9 {
                break;
            }
            let duration = duration.min(length - from);
            out.push(Note {
                start: ((start + from) * fpb).round() as i64,
                length: (duration * fpb).round().max(1.0) as u32,
                pitch,
                velocity,
            });
        }
    }
    Ok(())
}
