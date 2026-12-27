//! What the AI assistant needs from the system: requests to AI services, signing in, and a
//! safe place for the key.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, ErrorKind, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering::SeqCst};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::State;
use ureq::tls::{RootCerts, TlsConfig, TlsProvider};

/// Computers use the system's own encryption and list of trusted sites. On phones those can't
/// be reached from here, so the app brings its own.
#[cfg(desktop)]
fn tls() -> TlsConfig {
    TlsConfig::builder().provider(TlsProvider::NativeTls).root_certs(RootCerts::PlatformVerifier).build()
}
#[cfg(mobile)]
fn tls() -> TlsConfig {
    TlsConfig::builder().provider(TlsProvider::Rustls).root_certs(RootCerts::WebPki).build()
}

#[derive(Default)]
pub struct Ai {
    /// Requests under way, with a switch to stop each.
    requests: Arc<Mutex<HashMap<u32, Arc<AtomicBool>>>>,
    /// Waits for the browser to come back from signing in.
    login: Mutex<Option<TcpListener>>,
    /// Changes when a new sign-in starts or the current one is cancelled.
    login_number: Arc<AtomicU32>,
}

pub fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

fn json(value: serde_json::Value) -> InvokeResponseBody {
    InvokeResponseBody::Json(value.to_string())
}

pub type Headers = Vec<(String, String)>;

pub fn send(url: &str, method: &str, headers: &Headers, body: Option<&str>) -> Result<ureq::http::Response<ureq::Body>, String> {
    // Local AIs often only listen on the older kind of address, and Windows spends two
    // seconds finding that out.
    if url.contains("://localhost") {
        if let Ok(answer) = send_to(&url.replacen("://localhost", "://127.0.0.1", 1), method, headers, body) {
            return Ok(answer);
        }
    }
    send_to(url, method, headers, body)
}

fn send_to(url: &str, method: &str, headers: &Headers, body: Option<&str>) -> Result<ureq::http::Response<ureq::Body>, String> {
    let local = url.contains("://127.0.0.1") || url.contains("://localhost");
    let wait = if local { Duration::from_millis(700) } else { Duration::from_secs(20) };
    let config = ureq::Agent::config_builder().tls_config(tls()).http_status_as_error(false).timeout_connect(Some(wait)).build();
    let mut request = ureq::http::Request::builder().method(method).uri(url);
    for (name, value) in headers {
        request = request.header(name, value);
    }
    let agent = ureq::Agent::new_with_config(config);
    let answer = match body {
        Some(body) => agent.run(request.body(body).map_err(|e| e.to_string())?),
        None => agent.run(request.body(()).map_err(|e| e.to_string())?),
    };
    answer.map_err(|e| e.to_string())
}

/// Sends a request and passes the answer on piece by piece: first the status, then the
/// content as it arrives, then that it's done.
#[tauri::command]
pub fn http_request(id: u32, url: String, method: String, headers: Headers, body: Option<String>, channel: Channel<InvokeResponseBody>, state: State<'_, Ai>) -> Result<(), String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("unsupported address".into());
    }
    let stopped = Arc::new(AtomicBool::new(false));
    lock(&state.requests).insert(id, stopped.clone());
    let requests = state.requests.clone();
    std::thread::spawn(move || {
        let run = || -> Result<(), String> {
            let answer = send(&url, &method, &headers, body.as_deref())?;
            let kind = answer.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or_default();
            let _ = channel.send(json(serde_json::json!({ "status": answer.status().as_u16(), "type": kind })));
            let mut reader = answer.into_body().into_reader();
            let mut piece = [0; 16384];
            while !stopped.load(SeqCst) {
                match reader.read(&mut piece) {
                    Ok(0) => break,
                    Ok(n) => channel.send(InvokeResponseBody::Raw(piece[..n].to_vec())).map_err(|e| e.to_string())?,
                    Err(e) if e.kind() == ErrorKind::Interrupted => {}
                    Err(e) => return Err(e.to_string()),
                }
            }
            Ok(())
        };
        let _ = channel.send(json(match run() {
            Ok(()) => serde_json::json!({ "done": true }),
            Err(e) => serde_json::json!({ "error": e }),
        }));
        lock(&requests).remove(&id);
    });
    Ok(())
}

#[tauri::command]
pub fn http_cancel(id: u32, state: State<'_, Ai>) {
    if let Some(stopped) = lock(&state.requests).get(&id) {
        stopped.store(true, SeqCst);
    }
}

#[tauri::command]
pub fn open_link(url: String, _app: tauri::AppHandle) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("unsupported address".into());
    }
    #[cfg(desktop)]
    let opened = open::that_detached(url);
    #[cfg(mobile)]
    let opened = tauri_plugin_opener::OpenerExt::opener(&_app).open_url(url, None::<&str>);
    opened.map_err(|e| format!("Couldn't open your browser: {e}"))
}

/// Starts listening for the browser to come back, and returns the port.
#[tauri::command]
pub fn login_open(state: State<'_, Ai>) -> Result<u16, String> {
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    state.login_number.fetch_add(1, SeqCst);
    *lock(&state.login) = Some(listener);
    Ok(port)
}

/// Returns what the sign-in page put in the address.
#[tauri::command]
pub async fn login_wait(state: State<'_, Ai>) -> Result<String, String> {
    let listener = lock(&state.login).take().ok_or("no sign-in has started")?;
    let current = state.login_number.clone();
    let number = current.load(SeqCst);
    let wait = move || wait_for_browser(&listener, Duration::from_secs(600), || current.load(SeqCst) == number);
    tauri::async_runtime::spawn_blocking(wait).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn login_cancel(state: State<'_, Ai>) {
    state.login_number.fetch_add(1, SeqCst);
    lock(&state.login).take();
}

fn wait_for_browser(listener: &TcpListener, most: Duration, wanted: impl Fn() -> bool) -> Result<String, String> {
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let start = Instant::now();
    while wanted() {
        match listener.accept() {
            Ok((stream, _)) => {
                if let Some(query) = answer_browser(stream) {
                    return Ok(query);
                }
            }
            Err(_) if start.elapsed() > most => return Err("The sign-in took too long. Try again.".into()),
            Err(_) => std::thread::sleep(Duration::from_millis(100)),
        }
    }
    Err("The sign-in was cancelled.".into())
}

const DONE: &str = "<!doctype html><meta charset=utf-8><title>OpenRiff</title><style>body{display:grid;place-content:center;height:90vh;background:#000;color:#fff;font:18px system-ui;text-align:center}</style><h1>Back to OpenRiff</h1><p>You can close this page.";

fn answer_browser(mut stream: TcpStream) -> Option<String> {
    stream.set_nonblocking(false).ok()?;
    stream.set_read_timeout(Some(Duration::from_secs(3))).ok()?;
    let mut lines = BufReader::new(stream.try_clone().ok()?.take(16384)).lines();
    let first = lines.next()?.ok()?;
    // Read the rest too, or the browser may think the connection broke.
    lines.map_while(Result::ok).take_while(|l| !l.is_empty()).for_each(drop);
    let query = first.strip_prefix("GET /callback?").and_then(|r| r.split(' ').next()).map(String::from);
    let (status, page) = if query.is_some() { ("200 OK", DONE) } else { ("404 Not Found", "") };
    let _ = write!(stream, "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{page}", page.len());
    query
}

#[cfg(not(target_os = "android"))]
mod keys {
    fn entry() -> Result<keyring::Entry, keyring::Error> {
        keyring::Entry::new("OpenRiff", "AI assistant")
    }

    pub fn save(key: &str) -> Result<(), String> {
        match entry().and_then(|e| if key.is_empty() { e.delete_credential() } else { e.set_password(key) }) {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(format!("Couldn't use the system's password store: {e}")),
        }
    }

    pub fn load() -> Result<String, String> {
        match entry().and_then(|e| e.get_password()) {
            Err(keyring::Error::NoEntry) => Ok(String::new()),
            other => other.map_err(|e| format!("Couldn't use the system's password store: {e}")),
        }
    }
}

/// Android keeps each app's files away from other apps, and OpenRiff's aren't backed up.
#[cfg(target_os = "android")]
mod keys {
    use tauri::Manager;

    fn place(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
        let folder = app.path().app_data_dir().map_err(|e| e.to_string())?;
        std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
        Ok(folder.join("ai-key"))
    }

    pub fn save(app: &tauri::AppHandle, key: &str) -> Result<(), String> {
        let place = place(app)?;
        let done = if key.is_empty() { std::fs::remove_file(place) } else { std::fs::write(place, key) };
        match done {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(format!("Couldn't save the key: {e}")),
            _ => Ok(()),
        }
    }

    pub fn load(app: &tauri::AppHandle) -> Result<String, String> {
        match std::fs::read_to_string(place(app)?) {
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(String::new()),
            other => other.map_err(|e| format!("Couldn't read the key: {e}")),
        }
    }
}

/// Keeps the key somewhere safe on this device. An empty key removes it.
#[tauri::command(async)]
pub fn key_save(key: String, _app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(target_os = "android")]
    return keys::save(&_app, &key);
    #[cfg(not(target_os = "android"))]
    keys::save(&key)
}

#[tauri::command(async)]
pub fn key_load(_app: tauri::AppHandle) -> Result<String, String> {
    #[cfg(target_os = "android")]
    return keys::load(&_app);
    #[cfg(not(target_os = "android"))]
    keys::load()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catches_the_browser_coming_back() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        let visit = |path: &'static str| {
            std::thread::spawn(move || {
                let mut s = TcpStream::connect(address).unwrap();
                write!(s, "GET {path} HTTP/1.1\r\nHost: localhost\r\n\r\n").unwrap();
                let mut answer = String::new();
                s.read_to_string(&mut answer).unwrap();
                answer
            })
        };
        let icon = visit("/favicon.ico");
        std::thread::sleep(Duration::from_millis(50));
        let back = visit("/callback?code=abc&state=x");
        assert_eq!(wait_for_browser(&listener, Duration::from_secs(5), || true).unwrap(), "code=abc&state=x");
        assert!(icon.join().unwrap().starts_with("HTTP/1.1 404"));
        assert!(back.join().unwrap().contains("Back to OpenRiff"));
        assert!(wait_for_browser(&listener, Duration::from_secs(5), || false).is_err());
    }
}
