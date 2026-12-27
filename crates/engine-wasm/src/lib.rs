//! Plain C functions around the engine, called from JavaScript.
//! Used by `engine-worklet.js` for playback and `render.worker.ts` for export.

use openriff_engine::{Arrangement, Engine, Sample};
use std::collections::HashMap;
use std::sync::Arc;

pub struct Host {
    engine: Engine,
    samples: HashMap<u32, Arc<Sample>>,
    pending: Option<Sample>,
    left: Vec<f32>,
    right: Vec<f32>,
    peaks: Vec<f32>,
    input: Vec<f64>,
    /// Live sound to play through the input track.
    live: [Vec<f32>; 2],
}

#[no_mangle]
pub extern "C" fn or_new(sample_rate: f64, max_frames: usize) -> *mut Host {
    Box::into_raw(Box::new(Host {
        engine: Engine::new(sample_rate),
        samples: HashMap::new(),
        pending: None,
        left: vec![0.0; max_frames],
        right: vec![0.0; max_frames],
        peaks: Vec::new(),
        input: Vec::new(),
        live: [vec![0.0; max_frames], vec![0.0; max_frames]],
    }))
}

/// Makes room for a sample; JavaScript then fills each channel in place.
#[no_mangle]
pub extern "C" fn or_sample_begin(h: &mut Host, channels: usize, frames: usize, rate: f64) {
    h.pending = Some(Sample { rate, channels: vec![vec![0.0; frames]; channels] });
}

#[no_mangle]
pub extern "C" fn or_sample_channel(h: &mut Host, channel: usize) -> *mut f32 {
    h.pending
        .as_mut()
        .and_then(|s| s.channels.get_mut(channel))
        .map_or(std::ptr::null_mut(), |c| c.as_mut_ptr())
}

#[no_mangle]
pub extern "C" fn or_sample_commit(h: &mut Host, id: u32) {
    if let Some(s) = h.pending.take() {
        h.samples.insert(id, Arc::new(s));
    }
}

#[no_mangle]
pub extern "C" fn or_sample_remove(h: &mut Host, id: u32) {
    h.samples.remove(&id);
}

/// Returns where to write `len` numbers before calling `or_arrangement_commit`.
#[no_mangle]
pub extern "C" fn or_arrangement_begin(h: &mut Host, len: usize) -> *mut f64 {
    h.input.resize(len, 0.0);
    h.input.as_mut_ptr()
}

/// Returns 1 if the arrangement was accepted.
#[no_mangle]
pub extern "C" fn or_arrangement_commit(h: &mut Host) -> u32 {
    let samples = &h.samples;
    let rate = h.engine.sample_rate();
    match Arrangement::decode(&h.input, rate, |id| samples.get(&id).cloned(), |t, e| h.engine.has_effect(t, e)) {
        Ok(a) => {
            h.engine.set_arrangement(a);
            1
        }
        Err(_) => 0,
    }
}

#[no_mangle]
pub extern "C" fn or_play(h: &mut Host, beat: f64, count_in: f64) {
    h.engine.play(beat, count_in);
}

#[no_mangle]
pub extern "C" fn or_stop(h: &mut Host) {
    h.engine.stop();
}

#[no_mangle]
pub extern "C" fn or_seek(h: &mut Host, beat: f64) {
    h.engine.seek(beat);
}

/// An empty range turns the cycle off.
#[no_mangle]
pub extern "C" fn or_set_cycle(h: &mut Host, start: f64, end: f64) {
    h.engine.set_cycle(Some((start, end)));
}

#[no_mangle]
pub extern "C" fn or_set_metronome(h: &mut Host, on: u32) {
    h.engine.set_metronome(on != 0);
}

#[no_mangle]
pub extern "C" fn or_note_on(h: &mut Host, track: u32, pitch: u32, velocity: f32) {
    h.engine.note_on(track, pitch as u8, velocity);
}

#[no_mangle]
pub extern "C" fn or_note_off(h: &mut Host, track: u32, pitch: u32) {
    h.engine.note_off(track, pitch as u8);
}

#[no_mangle]
pub extern "C" fn or_set_input_track(h: &mut Host, track: u32) {
    h.engine.set_input_track(Some(track));
}

/// Where to write a channel of live sound before calling `or_process` with `live` set.
#[no_mangle]
pub extern "C" fn or_input(h: &mut Host, channel: u32) -> *mut f32 {
    h.live[channel.min(1) as usize].as_mut_ptr()
}

#[no_mangle]
pub extern "C" fn or_process(h: &mut Host, frames: usize, live: u32) {
    let n = frames.min(h.left.len());
    let input = (live != 0).then(|| (&h.live[0][..n], &h.live[1][..n]));
    h.engine.process_with_input(&mut h.left[..n], &mut h.right[..n], input);
}

#[no_mangle]
pub extern "C" fn or_output(h: &Host, channel: u32) -> *const f32 {
    if channel == 0 { h.left.as_ptr() } else { h.right.as_ptr() }
}

/// Frames the sound lags behind the position.
#[no_mangle]
pub extern "C" fn or_delay(h: &Host) -> usize {
    h.engine.delay()
}

#[no_mangle]
pub extern "C" fn or_position(h: &Host) -> f64 {
    h.engine.position_beats()
}

#[no_mangle]
pub extern "C" fn or_playing(h: &Host) -> u32 {
    h.engine.is_playing() as u32
}

/// Collects peak levels and returns how many there are.
#[no_mangle]
pub extern "C" fn or_peaks_take(h: &mut Host) -> usize {
    let peaks = &mut h.peaks;
    peaks.clear();
    h.engine.take_peaks(|_, v| peaks.push(v));
    peaks.len()
}

#[no_mangle]
pub extern "C" fn or_peaks(h: &Host) -> *const f32 {
    h.peaks.as_ptr()
}
