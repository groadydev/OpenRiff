//! The OpenRiff audio engine.
//!
//! This crate has no dependencies and does no I/O, so the browser (through
//! WebAssembly) and the desktop app (natively) run exactly the same code.
//!
//! Anything that allocates happens in [`Arrangement::decode`], which can run on
//! any thread. [`Engine::set_arrangement`] and [`Engine::process`] are safe to
//! call from a real-time audio callback.

mod arrangement;
mod effects;
mod instruments;

pub use arrangement::{Arrangement, DecodeError, Sample, VERSION};
use arrangement::{AudioRegion, Track, TrackKind};
use instruments::Instrument;

/// Largest number of frames mixed in one pass.
const CHUNK: usize = 256;
/// Fade applied when the transport stops, to avoid a click.
const STOP_FADE_SECONDS: f32 = 0.005;

#[derive(Clone, Copy, PartialEq, Debug)]
enum Transport {
    Stopped,
    Playing,
    /// Fading out; holds the current gain.
    Stopping(f32),
}

struct Click {
    phase: f32,
    step: f32,
    level: f32,
}

pub struct Engine {
    sample_rate: f64,
    arrangement: Arrangement,
    transport: Transport,
    /// Playhead in frames. Negative during a count-in at the project start.
    position: i64,
    /// Tracks stay silent before this frame (used for the count-in).
    audible_from: i64,
    /// Where to go once the stop fade is over, so a jump can't click.
    after_stop: Option<i64>,
    /// Cycle range in beats.
    cycle: Option<(f64, f64)>,
    metronome: bool,
    click: Click,
    master_gain: f32,
    master_peak: [f32; 2],
    left: Vec<f32>,
    right: Vec<f32>,
    /// Whether anything has played yet.
    used: bool,
    /// The track that live input plays through.
    input_track: Option<u32>,
}

impl Engine {
    pub fn new(sample_rate: f64) -> Self {
        Engine {
            sample_rate,
            arrangement: Arrangement::empty(sample_rate),
            transport: Transport::Stopped,
            position: 0,
            audible_from: i64::MIN,
            after_stop: None,
            cycle: None,
            metronome: false,
            click: Click { phase: 0.0, step: 0.0, level: 0.0 },
            master_gain: 1.0,
            master_peak: [0.0; 2],
            left: vec![0.0; CHUNK],
            right: vec![0.0; CHUNK],
            used: false,
            input_track: None,
        }
    }

    pub fn sample_rate(&self) -> f64 {
        self.sample_rate
    }

    /// Swaps in a new arrangement and returns the old one, so a real-time
    /// caller can free it on another thread. Sounding notes carry over.
    pub fn set_arrangement(&mut self, mut next: Arrangement) -> Arrangement {
        let old = &mut self.arrangement;
        for track in &mut next.tracks {
            if let Some(prev) = old.tracks.iter_mut().find(|t| t.id == track.id) {
                // A changed instrument starts fresh; otherwise its notes keep sounding.
                let same = track.patch.id == prev.patch.id && track.patch.sampled == prev.patch.sampled;
                let mut chain = std::mem::take(&mut track.state.chain);
                chain.take_over(&mut prev.state.chain);
                std::mem::swap(&mut track.state, &mut prev.state);
                // What's left of the old chain goes back with the old arrangement.
                prev.state.chain = std::mem::replace(&mut track.state.chain, chain);
                if !same {
                    std::mem::swap(&mut track.state.instrument, &mut prev.state.instrument);
                }
                if let Some(i) = &mut track.state.instrument {
                    i.configure(&track.patch);
                }
            }
        }
        if self.used {
            next.master.take_over(&mut old.master);
        } else {
            // Nothing to glide from yet.
            self.master_gain = next.master_gain;
        }
        // Keep the playhead on the same beat when the tempo changes.
        if next.frames_per_beat != old.frames_per_beat {
            let ratio = next.frames_per_beat / old.frames_per_beat;
            self.position = (self.position as f64 * ratio).round() as i64;
            if self.audible_from != i64::MIN {
                self.audible_from = (self.audible_from as f64 * ratio).round() as i64;
            }
        }
        std::mem::replace(&mut self.arrangement, next)
    }

    /// Whether an effect is in use, for `Arrangement::decode`.
    pub fn has_effect(&self, track: u32, effect: u32) -> bool {
        self.arrangement.effect_ids().any(|ids| ids == (track, effect))
    }

    /// How many frames the sound lags behind the position, because of the master.
    pub fn delay(&self) -> usize {
        self.arrangement.delay(self.sample_rate)
    }

    /// Chooses the track that live input plays through, with its effects and volume.
    pub fn set_input_track(&mut self, track: Option<u32>) {
        self.input_track = track;
    }

    fn to_frames(&self, beats: f64) -> i64 {
        (beats * self.arrangement.frames_per_beat).round() as i64
    }

    /// Starts playback at `beat`, after `count_in` beats of metronome only.
    pub fn play(&mut self, beat: f64, count_in: f64) {
        self.release_all();
        self.position = self.to_frames(beat - count_in);
        self.audible_from = if count_in > 0.0 { self.to_frames(beat) } else { i64::MIN };
        self.transport = Transport::Playing;
        self.after_stop = None;
    }

    pub fn stop(&mut self) {
        if self.transport == Transport::Playing {
            self.transport = Transport::Stopping(1.0);
            self.release_all();
        }
    }

    pub fn seek(&mut self, beat: f64) {
        let to = self.to_frames(beat);
        if let Transport::Stopping(_) = self.transport {
            self.after_stop = Some(to);
            return;
        }
        self.release_all();
        self.position = to;
        self.audible_from = i64::MIN;
    }

    pub fn set_cycle(&mut self, range: Option<(f64, f64)>) {
        self.cycle = range.filter(|(a, b)| b > a);
    }

    pub fn set_metronome(&mut self, on: bool) {
        self.metronome = on;
    }

    pub fn is_playing(&self) -> bool {
        self.transport == Transport::Playing
    }

    pub fn position_beats(&self) -> f64 {
        self.position as f64 / self.arrangement.frames_per_beat
    }

    /// Plays a note right away, e.g. from a MIDI keyboard.
    pub fn note_on(&mut self, track: u32, pitch: u8, velocity: f32) {
        if let Some(i) = self.instrument(track) {
            i.note_on(pitch, velocity, 0, None);
        }
    }

    pub fn note_off(&mut self, track: u32, pitch: u8) {
        if let Some(i) = self.instrument(track) {
            i.note_off(pitch);
        }
    }

    fn instrument(&mut self, track: u32) -> Option<&mut Box<dyn Instrument>> {
        self.arrangement.tracks.iter_mut().find(|t| t.id == track)?.state.instrument.as_mut()
    }

    fn release_all(&mut self) {
        for t in &mut self.arrangement.tracks {
            if let Some(i) = &mut t.state.instrument {
                i.release_sequenced();
            }
        }
    }

    /// Peak levels since the last call: master left/right, then one per track.
    pub fn take_peaks(&mut self, mut each: impl FnMut(usize, f32)) {
        each(0, std::mem::take(&mut self.master_peak[0]));
        each(1, std::mem::take(&mut self.master_peak[1]));
        for (i, t) in self.arrangement.tracks.iter_mut().enumerate() {
            each(i + 2, std::mem::take(&mut t.state.peak));
        }
    }

    /// Fills both buffers with the next frames of output.
    pub fn process(&mut self, out_l: &mut [f32], out_r: &mut [f32]) {
        self.process_with_input(out_l, out_r, None);
    }

    /// The same, with live input of the same length to play through a track.
    pub fn process_with_input(&mut self, out_l: &mut [f32], out_r: &mut [f32], input: Option<(&[f32], &[f32])>) {
        self.used = true;
        let total = out_l.len().min(out_r.len());
        let mut done = 0;
        while done < total {
            let mut n = (total - done).min(CHUNK);
            if self.transport == Transport::Playing {
                if self.position < self.audible_from {
                    n = n.min((self.audible_from - self.position) as usize);
                }
                if let Some((start, end)) = self.cycle {
                    let (start, end) = (self.to_frames(start), self.to_frames(end));
                    if self.position == end && end > start {
                        self.release_all();
                        self.position = start;
                    }
                    if self.position < end {
                        n = n.min((end - self.position) as usize);
                    }
                }
            }
            let range = done..done + n;
            let part = input.map(|(l, r)| (&l[range.clone()], &r[range.clone()]));
            self.chunk(&mut out_l[range.clone()], &mut out_r[range], part);
            done += n;
        }
    }

    fn chunk(&mut self, out_l: &mut [f32], out_r: &mut [f32], input: Option<(&[f32], &[f32])>) {
        let n = out_l.len();
        out_l.fill(0.0);
        out_r.fill(0.0);
        let rate = self.sample_rate as f32;
        let running = self.transport != Transport::Stopped;
        let sequencing = self.transport == Transport::Playing && self.position >= self.audible_from;
        let pos = self.position;
        // About 5 ms, so volume moves don't zipper.
        let smooth = 1.0 - (-1.0 / (0.005 * rate)).exp();

        for track in &mut self.arrangement.tracks {
            let (l, r) = (&mut self.left[..n], &mut self.right[..n]);
            l.fill(0.0);
            r.fill(0.0);
            if track.kind == TrackKind::Audio && running && pos >= self.audible_from {
                for region in &track.regions {
                    mix_region(region, pos, self.sample_rate, l, r);
                }
                if let Transport::Stopping(mut g) = self.transport {
                    for (a, b) in l.iter_mut().zip(r.iter_mut()) {
                        *a *= g;
                        *b *= g;
                        g = (g - 1.0 / (STOP_FADE_SECONDS * rate)).max(0.0);
                    }
                }
            }
            if track.kind == TrackKind::Midi {
                if sequencing {
                    trigger_notes(track, pos, n);
                }
                if let Some(i) = &mut track.state.instrument {
                    i.render(l, r);
                }
            }
            if let Some((in_l, in_r)) = input.filter(|_| self.input_track == Some(track.id)) {
                l.iter_mut().zip(in_l).for_each(|(a, b)| *a += b);
                r.iter_mut().zip(in_r).for_each(|(a, b)| *a += b);
            }
            track.state.chain.process(l, r, rate);
            mix_track(track, l, r, out_l, out_r, smooth);
        }

        self.arrangement.master.process(out_l, out_r, rate);
        for (a, b) in out_l.iter_mut().zip(out_r.iter_mut()) {
            self.master_gain += (self.arrangement.master_gain - self.master_gain) * smooth;
            *a *= self.master_gain;
            *b *= self.master_gain;
            self.master_peak[0] = self.master_peak[0].max(a.abs());
            self.master_peak[1] = self.master_peak[1].max(b.abs());
        }

        self.clicks(out_l, out_r);

        match self.transport {
            Transport::Playing => self.position += n as i64,
            Transport::Stopping(g) => {
                self.position += n as i64;
                let g = g - n as f32 / (STOP_FADE_SECONDS * rate);
                self.transport = Transport::Stopping(g);
                if g <= 0.0 {
                    self.transport = Transport::Stopped;
                    self.audible_from = i64::MIN;
                    self.position = self.after_stop.take().unwrap_or(self.position);
                }
            }
            Transport::Stopped => {}
        }
    }

    fn clicks(&mut self, out_l: &mut [f32], out_r: &mut [f32]) {
        let rate = self.sample_rate as f32;
        let n = out_l.len() as i64;
        // The clicks skip the master, so they wait for it.
        let position = self.position - self.delay() as i64;
        let audible = self.metronome || position < self.audible_from;
        let mut start = None;
        if self.transport == Transport::Playing && audible {
            let step = self.arrangement.click_beats * self.arrangement.frames_per_beat;
            let mut k = (position as f64 / step).floor() as i64;
            loop {
                let at = (k as f64 * step).round() as i64;
                if at >= position + n {
                    break;
                }
                if at >= position {
                    let accent = k.rem_euclid(self.arrangement.clicks_per_bar as i64) == 0;
                    start = Some(((at - position) as usize, accent));
                }
                k += 1;
            }
        }
        let decay = (-1.0 / (0.012 * rate)).exp();
        for (i, (a, b)) in out_l.iter_mut().zip(out_r.iter_mut()).enumerate() {
            if let Some((_, accent)) = start.filter(|(at, _)| *at == i) {
                let hz = if accent { 1760.0 } else { 1174.7 };
                self.click = Click { phase: 0.0, step: hz / rate, level: 0.4 };
            }
            if self.click.level > 1e-4 {
                let s = (self.click.phase * std::f32::consts::TAU).sin() * self.click.level;
                self.click.phase = (self.click.phase + self.click.step).fract();
                self.click.level *= decay;
                *a += s;
                *b += s;
            }
        }
    }
}

/// Renders a stretch of the arrangement faster than real time.
pub fn render(
    arrangement: Arrangement,
    sample_rate: f64,
    start_beat: f64,
    frames: usize,
) -> (Vec<f32>, Vec<f32>) {
    let mut engine = Engine::new(sample_rate);
    engine.set_arrangement(arrangement);
    engine.play(start_beat, 0.0);
    let delay = engine.delay();
    let (mut l, mut r) = (vec![0.0; frames + delay], vec![0.0; frames + delay]);
    engine.process(&mut l, &mut r);
    (l.split_off(delay), r.split_off(delay))
}

fn trigger_notes(track: &mut Track, pos: i64, n: usize) {
    let Some(instrument) = &mut track.state.instrument else { return };
    let first = track.notes.partition_point(|note| note.start < pos);
    for note in &track.notes[first..] {
        if note.start >= pos + n as i64 {
            break;
        }
        let delay = (note.start - pos) as u32;
        instrument.note_on(note.pitch, note.velocity, delay, Some(note.length));
    }
}

fn mix_track(
    track: &mut Track,
    l: &[f32],
    r: &[f32],
    out_l: &mut [f32],
    out_r: &mut [f32],
    smooth: f32,
) {
    let gain = if track.audible { track.gain } else { 0.0 };
    let target = [gain * (1.0 - track.pan).min(1.0), gain * (1.0 + track.pan).min(1.0)];
    let state = &mut track.state;
    let mut gains = state.gains.unwrap_or(target);
    let mut peak = state.peak;
    for i in 0..l.len() {
        gains[0] += (target[0] - gains[0]) * smooth;
        gains[1] += (target[1] - gains[1]) * smooth;
        let (a, b) = (l[i] * gains[0], r[i] * gains[1]);
        peak = peak.max(a.abs()).max(b.abs());
        out_l[i] += a;
        out_r[i] += b;
    }
    state.gains = Some(gains);
    state.peak = peak;
}

fn mix_region(region: &AudioRegion, pos: i64, rate: f64, l: &mut [f32], r: &mut [f32]) {
    let from = (region.start - pos).max(0);
    let to = (region.start + region.length - pos).min(l.len() as i64);
    if from >= to {
        return;
    }
    let sample = &*region.sample;
    let same_rate = (sample.rate - rate).abs() < 0.01;
    let right = sample.channels.len().min(2) - 1;
    for i in from..to {
        let t = (pos + i - region.start) as f64 / rate;
        // Nudged so rounding can't push the first frame to the end of a loop.
        let local = (region.phase + t + 1e-9) % region.clip_length;
        let mut at = (region.clip_start + local) * sample.rate;
        if same_rate {
            at = at.round();
        }
        let left_in = (pos + i - region.start) as f64 / rate;
        let left_out = (region.start + region.length - pos - i) as f64 / rate;
        let mut g = region.gain;
        if left_in < region.fade_in {
            g *= (left_in / region.fade_in) as f32;
        }
        if left_out < region.fade_out {
            g *= (left_out / region.fade_out) as f32;
        }
        l[i as usize] += sample.read(0, at) * g;
        r[i as usize] += sample.read(right, at) * g;
    }
}

#[cfg(test)]
mod tests;
