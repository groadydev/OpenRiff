//! The OpenRiff app. On computers it plays sound itself and works with other AI apps. On
//! phones the interface does the sound, as in the browser.

#[cfg(desktop)]
mod agents;
mod ai;
#[cfg(desktop)]
mod audio;
#[cfg(desktop)]
mod commands;
#[cfg(desktop)]
mod mcp;
#[cfg(any(mobile, test))]
mod pages;
mod update;

#[cfg(desktop)]
use std::str::FromStr;
#[cfg(desktop)]
use tauri::ipc::{InvokeBody, Request};

#[cfg(desktop)]
fn header<T: FromStr>(request: &Request, name: &str) -> Result<T, String> {
    let value = request.headers().get(name).and_then(|v| v.to_str().ok()).and_then(|v| v.parse().ok());
    value.ok_or_else(|| format!("missing {name}"))
}

#[cfg(desktop)]
fn body<'a>(request: &'a Request) -> Result<&'a [u8], String> {
    match request.body() {
        InvokeBody::Raw(bytes) => Ok(bytes),
        InvokeBody::Json(_) => Err("expected binary data".into()),
    }
}

/// Asks where to save a file. Returns false if cancelled.
#[cfg(desktop)]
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

/// Collects a file for `save_file`, piece by piece. Android can't pass on binary data, and
/// one long text would take too much memory.
#[cfg(mobile)]
#[tauri::command(async)]
fn save_piece(piece: String, first: bool, app: tauri::AppHandle) -> Result<(), String> {
    use base64::Engine;
    use std::io::Write;
    let data = base64::engine::general_purpose::STANDARD.decode(piece).map_err(|e| e.to_string())?;
    let file = std::fs::OpenOptions::new().create(true).write(true).truncate(first).append(!first).open(collected(&app)?);
    file.and_then(|mut f| f.write_all(&data)).map_err(|e| format!("Couldn't save the file: {e}"))
}

#[cfg(mobile)]
fn collected(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    let folder = tauri::Manager::path(app).app_cache_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    Ok(folder.join("saving"))
}

/// Asks where to save the file from `save_piece`. Returns false if cancelled.
#[cfg(mobile)]
#[tauri::command(async)]
fn save_file(name: String, app: tauri::AppHandle) -> Result<bool, String> {
    use tauri_plugin_dialog::DialogExt;
    use tauri_plugin_fs::{FsExt, OpenOptions};
    let collected = collected(&app)?;
    let place = app.dialog().file().set_file_name(name).blocking_save_file();
    let saved = place.map(|place| {
        let mut options = OpenOptions::new();
        options.write(true).create(true).truncate(true);
        let mut file = app.fs().open(place, options)?;
        std::io::copy(&mut std::fs::File::open(&collected)?, &mut file)
    });
    let _ = std::fs::remove_file(&collected);
    match saved {
        None => Ok(false),
        Some(Ok(_)) => Ok(true),
        Some(Err(e)) => Err(format!("Couldn't save the file: {e}")),
    }
}

/// Undoes JavaScript's `encodeURIComponent`, since headers only carry ASCII.
#[cfg(desktop)]
fn percent_decode(text: &str) -> String {
    let mut out = Vec::new();
    let mut bytes = text.bytes();
    while let Some(b) = bytes.next() {
        let hex = |b: Option<u8>| b.and_then(|b| (b as char).to_digit(16)).unwrap_or(0) as u8;
        out.push(if b == b'%' { hex(bytes.next()) << 4 | hex(bytes.next()) } else { b });
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Tells the interface which system it's on before anything else runs.
fn platform() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    let script = format!("window.__OPENRIFF_PLATFORM__ = '{}'", update::SYSTEM);
    tauri::plugin::Builder::new("platform").js_init_script(script).build()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // An AI app started this to reach the OpenRiff that's open.
    #[cfg(desktop)]
    if std::env::args().nth(1).as_deref() == Some("--mcp") {
        return mcp::bridge(std::env::args_os().nth(2).map(Into::into));
    }

    #[allow(unused_mut)]
    let mut context = tauri::generate_context!();
    let builder = tauri::Builder::default().plugin(platform()).manage(ai::Ai::default()).manage(update::Found::default());

    #[cfg(desktop)]
    let builder = {
        use commands::*;
        builder
            .plugin(tauri_plugin_updater::Builder::new().build())
            .manage(Shared::default())
            .manage(agents::Agents::default())
            .manage(mcp::Mcp::default())
            .invoke_handler(tauri::generate_handler![
                audio_open, audio_status, audio_add_sample, audio_drop_sample, audio_set_arrangement,
                audio_play, audio_stop, audio_seek, audio_set_cycle, audio_set_metronome, audio_note_on,
                audio_note_off, audio_inputs, audio_open_input, audio_set_monitor, audio_close_input, audio_render, save_file,
                ai::http_request, ai::http_cancel, ai::open_link, ai::login_open, ai::login_wait, ai::login_cancel, ai::key_save, ai::key_load,
                agents::agent_list, agents::agent_open, agents::agent_say, agents::agent_answer, agents::agent_close,
                mcp::mcp_open, mcp::mcp_close, mcp::mcp_answer, mcp::mcp_program,
                update::app_version, update::app_ready, update::update_check, update::update_install, update::update_restart,
            ])
    };

    #[cfg(mobile)]
    let builder = {
        pages::install(&mut context);
        let builder = builder
            .plugin(tauri_plugin_dialog::init())
            .plugin(tauri_plugin_fs::init())
            .plugin(tauri_plugin_opener::init())
            .invoke_handler(tauri::generate_handler![
                save_piece, save_file,
                ai::http_request, ai::http_cancel, ai::open_link, ai::login_open, ai::login_wait, ai::login_cancel, ai::key_save, ai::key_load,
                update::app_version, update::app_ready, update::update_check, update::update_install, update::update_restart,
            ]);
        #[cfg(target_os = "android")]
        let builder = builder.plugin(update::installer());
        builder
    };

    builder.build(context).expect("OpenRiff couldn't start").run(|_app, _event| {
        #[cfg(desktop)]
        if let tauri::RunEvent::Exit = _event {
            use tauri::Manager;
            _app.state::<agents::Agents>().close_all();
        }
    });
}

#[cfg(all(test, desktop))]
mod tests {
    #[test]
    fn decodes_file_names() {
        assert_eq!(super::percent_decode("H%C3%B6st%20%26%20v%C3%A5r.wav"), "Höst & vår.wav");
    }
}
