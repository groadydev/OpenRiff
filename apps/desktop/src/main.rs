// No console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod audio;

use audio::{Audio, Command, Status};
use openriff_engine::Sample;
use std::str::FromStr;
use std::sync::{Mutex, MutexGuard};
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::State;

/// `None` until the interface asks for the sound card.
#[derive(Default)]
struct Shared(Mutex<Option<Audio>>);

impl Shared {
    fn lock(&self) -> MutexGuard<'_, Option<Audio>> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn with<T>(&self, f: impl FnOnce(&mut Audio) -> T) -> Result<T, String> {
        self.lock().as_mut().map(f).ok_or_else(|| "audio isn't running".into())
    }

    fn send(&self, command: Command) -> Result<(), String> {
        self.with(|a| a.send(command))
    }
}

fn header<T: FromStr>(request: &Request, name: &str) -> Result<T, String> {
    let value = request.headers().get(name).and_then(|v| v.to_str().ok()).and_then(|v| v.parse().ok());
    value.ok_or_else(|| format!("missing {name}"))
}

fn body<'a>(request: &'a Request) -> Result<&'a [u8], String> {
    match request.body() {
        InvokeBody::Raw(bytes) => Ok(bytes),
        InvokeBody::Json(_) => Err("expected binary data".into()),
    }
}

fn doubles(bytes: &[u8]) -> Vec<f64> {
    bytes.chunks_exact(8).map(|b| f64::from_le_bytes(b.try_into().unwrap())).collect()
}

#[derive(serde::Serialize)]
struct Info {
    rate: f64,
    delay: f64,
}

#[tauri::command(async)]
fn audio_open(state: State<'_, Shared>) -> Result<Info, String> {
    let mut slot = state.lock();
    // Let go of the old stream first when the page reloads.
    *slot = None;
    let audio = slot.insert(Audio::open()?);
    Ok(Info { rate: audio.rate, delay: audio.delay() })
}

#[tauri::command(async)]
fn audio_status(state: State<'_, Shared>) -> Result<Status, String> {
    state.with(|a| a.status())
}

/// The body is every channel after the other, as 32-bit floats.
#[tauri::command(async)]
fn audio_add_sample(request: Request<'_>, state: State<'_, Shared>) -> Result<(), String> {
    let (id, rate, count) = (header(&request, "id")?, header(&request, "rate")?, header::<usize>(&request, "channels")?);
    let bytes = body(&request)?;
    let size = bytes.len() / count.max(1);
    if count == 0 || size == 0 {
        return Err("empty sample".into());
    }
    let channel = |b: &[u8]| b.chunks_exact(4).map(|v| f32::from_le_bytes(v.try_into().unwrap())).collect();
    let sample = Sample { rate, channels: bytes.chunks_exact(size).map(channel).collect() };
    state.with(|a| a.add_sample(id, sample))
}

#[tauri::command(async)]
fn audio_drop_sample(id: u32, state: State<'_, Shared>) -> Result<(), String> {
    state.with(|a| a.drop_sample(id))
}

#[tauri::command(async)]
fn audio_set_arrangement(request: Request<'_>, state: State<'_, Shared>) -> Result<(), String> {
    let data = doubles(body(&request)?);
    state.with(|a| a.set_arrangement(&data))?
}

#[tauri::command(async)]
fn audio_play(beat: f64, count_in: f64, seq: u32, state: State<'_, Shared>) -> Result<(), String> {
    state.send(Command::Play { beat, count_in, seq })
}

#[tauri::command(async)]
fn audio_stop(seq: u32, state: State<'_, Shared>) -> Result<(), String> {
    state.send(Command::Stop { seq })
}

#[tauri::command(async)]
fn audio_seek(beat: f64, seq: u32, state: State<'_, Shared>) -> Result<(), String> {
    state.send(Command::Seek { beat, seq })
}

#[tauri::command(async)]
fn audio_set_cycle(start: f64, end: f64, state: State<'_, Shared>) -> Result<(), String> {
    state.send(Command::Cycle { start, end })
}

#[tauri::command(async)]
fn audio_set_metronome(on: bool, state: State<'_, Shared>) -> Result<(), String> {
    state.send(Command::Metronome(on))
}

#[tauri::command(async)]
fn audio_note_on(track: u32, pitch: u8, velocity: f32, state: State<'_, Shared>) -> Result<(), String> {
    state.send(Command::NoteOn { track, pitch, velocity })
}

#[tauri::command(async)]
fn audio_note_off(track: u32, pitch: u8, state: State<'_, Shared>) -> Result<(), String> {
    state.send(Command::NoteOff { track, pitch })
}

#[tauri::command(async)]
fn audio_inputs() -> Vec<(String, u16)> {
    audio::inputs()
}

#[tauri::command(async)]
fn audio_open_input(device: String, channel: usize, keep: bool, state: State<'_, Shared>) -> Result<(), String> {
    state.with(|a| a.open_input(&device, channel, keep))?
}

#[tauri::command(async)]
fn audio_set_monitor(gain: f32, track: u32, state: State<'_, Shared>) -> Result<(), String> {
    state.with(|a| {
        a.send(Command::InputTrack(track));
        a.set_monitor(gain);
    })
}

/// Returns three doubles (rate, channel count, offset), then each channel as 32-bit floats.
#[tauri::command(async)]
fn audio_close_input(state: State<'_, Shared>) -> Result<Response, String> {
    let Some(take) = state.with(|a| a.close_input())? else { return Ok(Response::new(Vec::new())) };
    let mut out = Vec::with_capacity(24 + take.interleaved.len() * 4);
    for v in [take.rate, take.channels.min(2) as f64, take.offset] {
        out.extend(v.to_le_bytes());
    }
    for ch in 0..take.channels.min(2) {
        for frame in take.interleaved.chunks_exact(take.channels) {
            out.extend(frame[ch].to_le_bytes());
        }
    }
    Ok(Response::new(out))
}

/// Returns the left channel, then the right.
#[tauri::command(async)]
fn audio_render(request: Request<'_>, state: State<'_, Shared>) -> Result<Response, String> {
    let (start, frames) = (header(&request, "start")?, header(&request, "frames")?);
    let data = doubles(body(&request)?);
    // The lock is released before rendering, so playback stays in control.
    let (arrangement, rate) = state.with(|a| (a.decode(&data), a.rate))?;
    let (l, r) = openriff_engine::render(arrangement?, rate, start, frames);
    Ok(Response::new(l.iter().chain(&r).flat_map(|v| v.to_le_bytes()).collect::<Vec<u8>>()))
}

/// Asks where to save a file. Returns false if cancelled.
#[tauri::command]
async fn save_file(request: Request<'_>, window: tauri::WebviewWindow) -> Result<bool, String> {
    let name: String = header(&request, "name")?;
    let data = body(&request)?.to_vec();
    let name = percent_decode(&name);
    let mut dialog = rfd::AsyncFileDialog::new().set_parent(&window).set_file_name(&name);
    if let Some((_, extension)) = name.rsplit_once('.') {
        dialog = dialog.add_filter(extension, &[extension]);
    }
    let Some(file) = dialog.save_file().await else { return Ok(false) };
    std::fs::write(file.path(), data).map_err(|e| format!("Couldn't save the file: {e}"))?;
    Ok(true)
}

/// Undoes JavaScript's `encodeURIComponent`, since headers only carry ASCII.
fn percent_decode(text: &str) -> String {
    let mut out = Vec::new();
    let mut bytes = text.bytes();
    while let Some(b) = bytes.next() {
        let hex = |b: Option<u8>| b.and_then(|b| (b as char).to_digit(16)).unwrap_or(0) as u8;
        out.push(if b == b'%' { hex(bytes.next()) << 4 | hex(bytes.next()) } else { b });
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn main() {
    tauri::Builder::default()
        .manage(Shared::default())
        .invoke_handler(tauri::generate_handler![
            audio_open, audio_status, audio_add_sample, audio_drop_sample, audio_set_arrangement,
            audio_play, audio_stop, audio_seek, audio_set_cycle, audio_set_metronome, audio_note_on,
            audio_note_off, audio_inputs, audio_open_input, audio_set_monitor, audio_close_input, audio_render, save_file,
        ])
        .run(tauri::generate_context!())
        .expect("OpenRiff couldn't start");
}

#[cfg(test)]
mod tests {
    #[test]
    fn decodes_file_names() {
        assert_eq!(super::percent_decode("H%C3%B6st%20%26%20v%C3%A5r.wav"), "Höst & vår.wav");
    }
}
