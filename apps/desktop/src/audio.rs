//! Runs the engine on the sound card and records from its inputs.
//!
//! The output callback owns the [`Engine`]. Other threads reach it through a
//! channel, and read its state from atomics, so it never waits for a lock.

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{FromSample, Sample as _, SampleFormat, SizedSample, Stream, StreamConfig};
use openriff_engine::{Arrangement, Engine, Sample};
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicU32, AtomicU64, AtomicUsize, Ordering};
use std::sync::mpsc::{channel, sync_channel, Receiver, Sender, SyncSender};
use std::sync::Arc;
use std::time::Instant;

const MAX_PEAKS: usize = 256;
const BLOCK: usize = 512;

pub enum Command {
    Arrangement(Box<Arrangement>),
    Play { beat: f64, count_in: f64, seq: u32 },
    Stop { seq: u32 },
    Seek { beat: f64, seq: u32 },
    Cycle { start: f64, end: f64 },
    Metronome(bool),
    NoteOn { track: u32, pitch: u8, velocity: f32 },
    NoteOff { track: u32, pitch: u8 },
    InputTrack(u32),
}

/// What the audio callbacks report back.
struct Shared {
    epoch: Instant,
    beat: AtomicU64,
    seq: AtomicU32,
    peaks: [AtomicU32; MAX_PEAKS],
    peak_count: AtomicUsize,
    /// When the last `Play` reached the speakers, in nanoseconds since `epoch`.
    started: AtomicI64,
    /// Delay between the callback and the speakers.
    delay_nanos: AtomicI64,
    lost: AtomicBool,
    monitor: Monitor,
}

impl Shared {
    fn now(&self) -> i64 {
        self.epoch.elapsed().as_nanos() as i64
    }
}

/// Carries the input to the engine, so singers can hear themselves.
///
/// The input callback writes and the output callback reads. Neither waits for
/// the other: if they get out of step, the reader jumps to the right distance.
struct Monitor {
    gain: AtomicU32,
    /// Sample rate of the open input.
    rate: AtomicU32,
    /// Frames the input delivers at a time.
    chunk: AtomicUsize,
    /// Frames written since the start.
    written: AtomicUsize,
    /// Left and right of the most recent frames.
    frames: Box<[[AtomicU32; 2]]>,
}

const MONITOR_FRAMES: usize = 1 << 15;

impl Monitor {
    fn new() -> Self {
        Monitor {
            gain: AtomicU32::new(0),
            rate: AtomicU32::new(48_000),
            chunk: AtomicUsize::new(0),
            written: AtomicUsize::new(0),
            frames: (0..MONITOR_FRAMES).map(|_| Default::default()).collect(),
        }
    }

    /// Takes interleaved audio with one or two channels.
    fn write(&self, data: &[f32], channels: usize) {
        let mut at = self.written.load(Ordering::Relaxed);
        for frame in data.chunks_exact(channels) {
            let slot = &self.frames[at % MONITOR_FRAMES];
            slot[0].store(frame[0].to_bits(), Ordering::Relaxed);
            slot[1].store(frame[channels - 1].to_bits(), Ordering::Relaxed);
            at += 1;
        }
        self.chunk.store(data.len() / channels, Ordering::Relaxed);
        self.written.store(at, Ordering::Release);
    }

    fn frame(&self, at: usize) -> [f32; 2] {
        let slot = &self.frames[at % MONITOR_FRAMES];
        [0, 1].map(|ch| f32::from_bits(slot[ch].load(Ordering::Relaxed)))
    }
}

/// The output callback's place in the [`Monitor`].
#[derive(Default)]
struct MonitorReader {
    at: f64,
    gain: f32,
    waiting: bool,
}

impl MonitorReader {
    /// Fills both buffers. Returns false, leaving them alone, if there's nothing to hear.
    fn read(&mut self, monitor: &Monitor, rate: f64, l: &mut [f32], r: &mut [f32]) -> bool {
        let wanted = f32::from_bits(monitor.gain.load(Ordering::Relaxed));
        if wanted == 0.0 && self.gain < 1e-4 {
            self.gain = 0.0;
            return false;
        }
        let step = monitor.rate.load(Ordering::Relaxed) as f64 / rate;
        let written = monitor.written.load(Ordering::Acquire) as f64;
        let need = l.len() as f64 * step + 2.0;
        // Far enough behind that the next delivery arrives in time.
        let distance = monitor.chunk.load(Ordering::Relaxed) as f64 + need;
        let behind = written - self.at;
        if behind > distance * 3.0 {
            self.at = written - distance;
            self.waiting = false;
        } else if behind < need || (self.waiting && behind < distance) {
            // Nothing left to play. Stay silent until there's enough again.
            self.waiting = true;
            self.gain = 0.0;
            return false;
        }
        self.waiting = false;
        // The two clocks never quite agree. A tiny change of speed keeps them together.
        let step = step * (1.0 + ((written - self.at - distance) / distance).clamp(-1.0, 1.0) * 0.001);
        for (l, r) in l.iter_mut().zip(r) {
            self.gain += (wanted - self.gain) * 0.002;
            let (a, b) = (monitor.frame(self.at as usize), monitor.frame(self.at as usize + 1));
            let t = self.at.fract() as f32;
            *l = (a[0] + (b[0] - a[0]) * t) * self.gain;
            *r = (a[1] + (b[1] - a[1]) * t) * self.gain;
            self.at += step;
        }
        true
    }
}

struct Recorder {
    /// Dropping the stream ends the capture.
    stream: Option<Stream>,
    chunks: Receiver<Vec<f32>>,
    data: Vec<f32>,
    channels: usize,
    rate: f64,
    /// Whether to store the sound, or only report its level.
    keep: bool,
    /// When the first frame was captured, in nanoseconds since the epoch.
    first: Arc<AtomicI64>,
}

pub struct Take {
    pub rate: f64,
    pub channels: usize,
    /// Seconds from hearing playback start to the first recorded frame.
    pub offset: f64,
    pub interleaved: Vec<f32>,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    beat: f64,
    seq: u32,
    peaks: Vec<f32>,
    input: Vec<f32>,
    input_seconds: f64,
    lost: bool,
}

pub struct Audio {
    pub rate: f64,
    commands: Sender<Command>,
    samples: HashMap<u32, Arc<Sample>>,
    /// The effects the engine has, or will have once its commands arrive.
    effects: HashSet<(u32, u32)>,
    shared: Arc<Shared>,
    recorder: Option<Recorder>,
    _output: Stream,
}

const NOT_STARTED: i64 = i64::MIN;
/// Length of input that each reported level covers.
const INPUT_LEVEL_SECONDS: f64 = 0.01;

impl Audio {
    pub fn open() -> Result<Self, String> {
        let device = cpal::default_host().default_output_device().ok_or("no sound output found")?;
        let supported = device.default_output_config().map_err(|e| e.to_string())?;
        let format = supported.sample_format();
        let config: StreamConfig = supported.into();
        let rate = config.sample_rate as f64;
        let shared = Arc::new(Shared {
            epoch: Instant::now(),
            beat: AtomicU64::new(0),
            seq: AtomicU32::new(0),
            peaks: [const { AtomicU32::new(0) }; MAX_PEAKS],
            peak_count: AtomicUsize::new(0),
            started: AtomicI64::new(0),
            delay_nanos: AtomicI64::new(0),
            lost: AtomicBool::new(false),
            monitor: Monitor::new(),
        });
        let (commands, inbox) = channel();
        // Old arrangements are freed here instead of on the audio thread.
        let (trash, bin) = sync_channel::<Box<Arrangement>>(256);
        std::thread::spawn(move || bin.into_iter().for_each(drop));

        let player = Player { engine: Engine::new(rate), rate, monitor: MonitorReader::default(), inbox, trash, shared: shared.clone() };
        let output = match format {
            SampleFormat::F32 => player.open::<f32>(&device, config),
            SampleFormat::I16 => player.open::<i16>(&device, config),
            SampleFormat::I32 => player.open::<i32>(&device, config),
            SampleFormat::U16 => player.open::<u16>(&device, config),
            other => Err(format!("unsupported output format {other}")),
        }?;
        output.play().map_err(|e| e.to_string())?;
        // Give the first callbacks a moment, so the delay is known.
        std::thread::sleep(std::time::Duration::from_millis(60));
        Ok(Audio { rate, commands, samples: HashMap::new(), effects: HashSet::new(), shared, recorder: None, _output: output })
    }

    pub fn delay(&self) -> f64 {
        self.shared.delay_nanos.load(Ordering::Relaxed) as f64 / 1e9
    }

    pub fn send(&self, command: Command) {
        // Only fails once the stream is gone, which `Status::lost` reports.
        let _ = self.commands.send(command);
    }

    pub fn add_sample(&mut self, id: u32, sample: Sample) {
        self.samples.insert(id, Arc::new(sample));
    }

    pub fn drop_sample(&mut self, id: u32) {
        self.samples.remove(&id);
    }

    /// Builds an arrangement for `openriff_engine::render`.
    pub fn decode(&self, data: &[f64]) -> Result<Arrangement, String> {
        self.decode_with(data, |_, _| false)
    }

    fn decode_with(&self, data: &[f64], running: impl Fn(u32, u32) -> bool) -> Result<Arrangement, String> {
        Arrangement::decode(data, self.rate, |id| self.samples.get(&id).cloned(), running)
            .map_err(|e| format!("bad project data: {e:?}"))
    }

    pub fn set_arrangement(&mut self, data: &[f64]) -> Result<(), String> {
        let next = self.decode_with(data, |track, effect| self.effects.contains(&(track, effect)))?;
        self.effects = next.effect_ids().collect();
        self.send(Command::Arrangement(Box::new(next)));
        Ok(())
    }

    pub fn status(&mut self) -> Status {
        let s = &self.shared;
        // `seq` first: see the matching order in `Player::fill`.
        let seq = s.seq.load(Ordering::Acquire);
        let beat = f64::from_bits(s.beat.load(Ordering::Relaxed));
        let count = s.peak_count.load(Ordering::Relaxed);
        let peaks = s.peaks[..count].iter().map(|p| f32::from_bits(p.swap(0, Ordering::Relaxed))).collect();
        let mut input = Vec::new();
        if let Some(r) = &mut self.recorder {
            let from = r.data.len();
            r.drain();
            let step = (r.rate * INPUT_LEVEL_SECONDS).round() as usize * r.channels;
            // Whole steps only, counted from the start of the take.
            for i in from.div_ceil(step)..r.data.len().div_ceil(step) {
                let part = &r.data[i * step..((i + 1) * step).min(r.data.len())];
                input.push(part.iter().fold(0f32, |m, v| m.max(v.abs())));
            }
            if !r.keep {
                r.data.clear();
            }
        }
        let lost = s.lost.swap(false, Ordering::Relaxed);
        Status { beat, seq, peaks, input, input_seconds: INPUT_LEVEL_SECONDS, lost }
    }

    pub fn set_monitor(&self, gain: f32) {
        self.shared.monitor.gain.store(gain.to_bits(), Ordering::Relaxed);
    }

    /// `channel` counts from 1; 0 takes the first two in stereo.
    pub fn open_input(&mut self, name: &str, channel: usize, keep: bool) -> Result<(), String> {
        self.recorder = None;
        let host = cpal::default_host();
        let device = if name.is_empty() {
            host.default_input_device()
        } else {
            host.input_devices().map_err(|e| e.to_string())?.find(|d| device_name(d).as_deref() == Some(name))
        };
        let device = device.ok_or("no recording input found. Plug one in or pick another in Settings")?;
        let supported = device.default_input_config().map_err(|e| e.to_string())?;
        self.record_from(&device, supported, channel, keep)
    }

    fn record_from(&mut self, device: &cpal::Device, supported: cpal::SupportedStreamConfig, pick: usize, keep: bool) -> Result<(), String> {
        let format = supported.sample_format();
        let config: StreamConfig = supported.into();
        let (tx, chunks) = channel();
        let first = Arc::new(AtomicI64::new(NOT_STARTED));
        let all = config.channels as usize;
        let used = if pick == 0 { 0..all.min(2) } else { pick.min(all) - 1..pick.min(all) };
        let channels = used.len();
        self.shared.monitor.rate.store(config.sample_rate, Ordering::Relaxed);
        let capture = Capture { tx, used, first: first.clone(), shared: self.shared.clone() };
        let stream = match format {
            SampleFormat::F32 => capture.open::<f32>(device, config),
            SampleFormat::I16 => capture.open::<i16>(device, config),
            SampleFormat::I32 => capture.open::<i32>(device, config),
            SampleFormat::U16 => capture.open::<u16>(device, config),
            other => Err(format!("unsupported input format {other}")),
        }?;
        stream.play().map_err(|e| e.to_string())?;
        // Playback should start only once sound is really coming in.
        for _ in 0..150 {
            if first.load(Ordering::Relaxed) != NOT_STARTED {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
        self.recorder = Some(Recorder {
            stream: Some(stream),
            chunks,
            data: Vec::new(),
            channels,
            rate: config.sample_rate as f64,
            keep,
            first,
        });
        Ok(())
    }

    pub fn close_input(&mut self) -> Option<Take> {
        let mut r = self.recorder.take()?;
        r.stream = None;
        r.drain();
        if r.data.is_empty() {
            return None;
        }
        let nanos = r.first.load(Ordering::Relaxed) - self.shared.started.load(Ordering::Relaxed);
        Some(Take { rate: r.rate, channels: r.channels, offset: nanos as f64 / 1e9, interleaved: r.data })
    }
}

impl Recorder {
    fn drain(&mut self) {
        for chunk in self.chunks.try_iter() {
            self.data.extend(chunk);
        }
    }
}

pub fn device_name(device: &cpal::Device) -> Option<String> {
    device.description().ok().map(|d| d.to_string())
}

/// The name and channel count of every input.
pub fn inputs() -> Vec<(String, u16)> {
    let devices = cpal::default_host().input_devices();
    devices.map(|d| d.filter_map(|d| Some((device_name(&d)?, d.default_input_config().map_or(2, |c| c.channels())))).collect()).unwrap_or_default()
}

fn on_error(shared: Arc<Shared>) -> impl FnMut(cpal::Error) + Send + 'static {
    move |e| {
        eprintln!("audio: {e}");
        if !matches!(e.kind(), cpal::ErrorKind::Xrun | cpal::ErrorKind::RealtimeDenied | cpal::ErrorKind::DeviceChanged) {
            shared.lost.store(true, Ordering::Relaxed);
        }
    }
}

struct Player {
    engine: Engine,
    rate: f64,
    monitor: MonitorReader,
    inbox: Receiver<Command>,
    trash: SyncSender<Box<Arrangement>>,
    shared: Arc<Shared>,
}

impl Player {
    fn open<T: SizedSample + FromSample<f32>>(mut self, device: &cpal::Device, config: StreamConfig) -> Result<Stream, String> {
        let channels = config.channels as usize;
        let failed = on_error(self.shared.clone());
        let callback = move |out: &mut [T], info: &cpal::OutputCallbackInfo| {
            let time = info.timestamp();
            let delay = time.playback.saturating_duration_since(time.callback).as_nanos() as i64;
            self.shared.delay_nanos.store(delay, Ordering::Relaxed);
            self.fill(out, channels, delay);
        };
        device.build_output_stream(config, callback, failed, None).map_err(|e| e.to_string())
    }

    fn fill<T: SizedSample + FromSample<f32>>(&mut self, out: &mut [T], channels: usize, delay: i64) {
        let mut seq = None;
        while let Ok(command) = self.inbox.try_recv() {
            match command {
                Command::Arrangement(mut a) => {
                    let old = self.engine.set_arrangement(std::mem::replace(&mut *a, Arrangement::empty(1.0)));
                    *a = old;
                    let _ = self.trash.try_send(a);
                }
                Command::Play { beat, count_in, seq: s } => {
                    self.engine.play(beat, count_in);
                    self.shared.started.store(self.shared.now() + delay, Ordering::Relaxed);
                    seq = Some(s);
                }
                Command::Stop { seq: s } => {
                    self.engine.stop();
                    seq = Some(s);
                }
                Command::Seek { beat, seq: s } => {
                    self.engine.seek(beat);
                    seq = Some(s);
                }
                Command::Cycle { start, end } => self.engine.set_cycle(Some((start, end))),
                Command::Metronome(on) => self.engine.set_metronome(on),
                Command::NoteOn { track, pitch, velocity } => self.engine.note_on(track, pitch, velocity),
                Command::NoteOff { track, pitch } => self.engine.note_off(track, pitch),
                Command::InputTrack(track) => self.engine.set_input_track(Some(track)),
            }
        }

        let (mut l, mut r) = ([0f32; BLOCK], [0f32; BLOCK]);
        for part in out.chunks_mut(BLOCK * channels) {
            let n = part.len() / channels;
            let (mut in_l, mut in_r) = ([0f32; BLOCK], [0f32; BLOCK]);
            let live = self.monitor.read(&self.shared.monitor, self.rate, &mut in_l[..n], &mut in_r[..n]);
            self.engine.process_with_input(&mut l[..n], &mut r[..n], live.then_some((&in_l[..n], &in_r[..n])));
            for (i, frame) in part.chunks_mut(channels).enumerate() {
                if let [only] = frame {
                    *only = T::from_sample(((l[i] + r[i]) * 0.5).clamp(-1.0, 1.0));
                    continue;
                }
                for (ch, s) in frame.iter_mut().enumerate() {
                    let v = match ch { 0 => l[i], 1 => r[i], _ => 0.0 };
                    *s = T::from_sample(v.clamp(-1.0, 1.0));
                }
            }
        }

        let shared = &self.shared;
        let mut count = 0;
        self.engine.take_peaks(|i, v| {
            if let Some(p) = shared.peaks.get(i) {
                if v > f32::from_bits(p.load(Ordering::Relaxed)) {
                    p.store(v.to_bits(), Ordering::Relaxed);
                }
                count = i + 1;
            }
        });
        shared.peak_count.store(count, Ordering::Relaxed);
        shared.beat.store(self.engine.position_beats().to_bits(), Ordering::Relaxed);
        // Last, so whoever sees the new number also sees the new position.
        if let Some(s) = seq {
            shared.seq.store(s, Ordering::Release);
        }
    }
}

struct Capture {
    tx: Sender<Vec<f32>>,
    /// The channels to keep.
    used: std::ops::Range<usize>,
    first: Arc<AtomicI64>,
    shared: Arc<Shared>,
}

impl Capture {
    fn open<T: SizedSample>(self, device: &cpal::Device, config: StreamConfig) -> Result<Stream, String>
    where
        f32: FromSample<T>,
    {
        let failed = on_error(self.shared.clone());
        let (channels, rate) = (config.channels as i64, config.sample_rate as i64);
        let mut frames = 0;
        let mut best = i64::MAX;
        let callback = move |data: &[T], info: &cpal::InputCallbackInfo| {
            let time = info.timestamp();
            let age = time.callback.as_nanos() as i64 - time.capture.as_nanos() as i64;
            let first = self.shared.now() - frames * 1_000_000_000 / rate;
            frames += data.len() as i64 / channels;
            // Every callback gives an estimate of when the take began. Late callbacks
            // only push it later, so the earliest is best. The first ones can come
            // before the device's clock runs, which makes their age nonsense.
            if age.abs() < 1_000_000_000 {
                best = best.min(first - age);
                self.first.store(best, Ordering::Relaxed);
            } else if best == i64::MAX {
                self.first.store(first, Ordering::Relaxed);
            }
            let kept: Vec<f32> =
                data.chunks_exact(channels as usize).flat_map(|f| &f[self.used.clone()]).map(|s| f32::from_sample(*s)).collect();
            self.shared.monitor.write(&kept, self.used.len());
            let _ = self.tx.send(kept);
        };
        device.build_input_stream(config, callback, failed, None).map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Feeds a tone through at another sample rate, in uneven steps like real devices.
    #[test]
    fn monitor_passes_sound_through() {
        let monitor = Monitor::new();
        monitor.rate.store(44_100, Ordering::Relaxed);
        monitor.gain.store(0.5f32.to_bits(), Ordering::Relaxed);
        let mut reader = MonitorReader::default();
        let (mut sent, mut out) = (0usize, Vec::new());
        for round in 0..400 {
            while (sent as f64) < round as f64 * 480.0 * 44_100.0 / 48_000.0 {
                let tone: Vec<f32> = (sent..sent + 441).map(|i| (i as f32 * 440.0 * std::f32::consts::TAU / 44_100.0).sin()).collect();
                monitor.write(&tone, 1);
                sent += 441;
            }
            let (mut l, mut r) = ([0f32; 480], [0f32; 480]);
            reader.read(&monitor, 48_000.0, &mut l, &mut r);
            assert_eq!(l, r);
            out.extend(l);
        }
        let settled = &out[48_000..];
        let peak = settled.iter().fold(0f32, |m, v| m.max(v.abs()));
        assert!((peak - 0.5).abs() < 0.01, "peak {peak}");
        // A gap or jump would show as a step larger than the tone ever makes.
        let step = settled.windows(2).map(|w| (w[1] - w[0]).abs()).fold(0f32, f32::max);
        assert!(step < 0.5 * 440.0 * std::f32::consts::TAU / 48_000.0 * 1.05, "step {step}");
        let crossings = settled.windows(2).filter(|w| w[0] < 0.0 && w[1] >= 0.0).count() as f32;
        assert!((crossings * 48_000.0 / settled.len() as f32 - 440.0).abs() < 2.0);

        monitor.gain.store(0, Ordering::Relaxed);
        let (mut l, mut r) = ([0f32; 9600], [0f32; 9600]);
        let heard = l.chunks_mut(480).zip(r.chunks_mut(480)).map(|(l, r)| reader.read(&monitor, 48_000.0, l, r)).last();
        assert_eq!(heard, Some(false));
    }

    /// Records the sound card's own output (Windows only) and checks that it
    /// arrives complete. Run with `cargo test -- --ignored --nocapture`.
    ///
    /// Timing is only checked roughly: drivers time this kind of capture
    /// differently from a microphone.
    #[test]
    #[ignore = "needs a sound card"]
    fn records_what_was_played() {
        let mut audio = Audio::open().unwrap();
        let device = cpal::default_host().default_output_device().unwrap();
        let config = device.default_output_config().unwrap();
        audio.record_from(&device, config.clone(), 0, true).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(500));
        let quiet = audio.close_input().map_or(0.0, |t| t.interleaved.iter().fold(0f32, |m, v| m.max(v.abs())));
        assert!(quiet < 1e-4, "something else is playing (peak {quiet}). Pause it and run this again");
        // Noise at -60 dB, half a second into the song.
        let mut seed = 1u32;
        let noise: Vec<f32> = (0..audio.rate as usize / 2)
            .map(|_| {
                seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
                (seed as f32 / u32::MAX as f32 - 0.5) * 0.002
            })
            .collect();
        audio.add_sample(1, Sample { rate: audio.rate, channels: vec![noise.clone()] });
        let song = [
            openriff_engine::VERSION, 120.0, 1.0, 4.0, 1.0, 1.0, // project
            1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, // track
            1.0, 1.0, 0.5, 0.0, 0.5, 0.0, 1.0, 0.0, 0.0, // region at beat 1
        ];
        audio.set_arrangement(&song).unwrap();
        audio.record_from(&device, config, 0, true).unwrap();
        audio.send(Command::Play { beat: 0.0, count_in: 0.0, seq: 1 });
        std::thread::sleep(std::time::Duration::from_millis(1500));
        assert!(!audio.status().input.is_empty());
        let take = audio.close_input().unwrap();
        assert_eq!(take.rate, audio.rate);

        let left: Vec<f32> = take.interleaved.chunks_exact(take.channels).map(|f| f[0]).collect();
        let score = |at: usize| left[at..].iter().zip(&noise[..2000]).map(|(a, b)| a * b).sum::<f32>();
        let found = (0..left.len() - 2000).max_by(|a, b| score(*a).total_cmp(&score(*b))).unwrap();
        let error_ms = (found as f64 / take.rate + take.offset - 0.5) * 1000.0;
        println!("peak score {} at {found}, off by {error_ms:.2} ms, delay {:.1} ms", score(found), audio.delay() * 1000.0);
        let worst = left[found..].iter().zip(&noise).map(|(a, b)| (a - b).abs()).fold(0.0, f32::max);
        println!("largest difference {worst}");
        assert!(worst < 2e-4, "the recording has gaps or is damaged");
        assert!(error_ms.abs() < 100.0, "off by {error_ms} ms");
    }
}
