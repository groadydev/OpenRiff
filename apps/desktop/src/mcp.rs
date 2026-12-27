//! Lets AI apps on this computer control OpenRiff through the Model Context Protocol.
//!
//! An AI app starts this same program with `--mcp`. That copy shows no window. It passes
//! lines between the AI app and the OpenRiff that's open, where `apps/web/src/ai/mcp.ts`
//! answers them. The two find each other through a file only the user can read.

use crate::ai::lock;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::ipc::Channel;
use tauri::State;

/// No single message comes close to this.
const MOST: u64 = 16 << 20;

#[derive(Serialize, Deserialize, Default, Clone)]
struct Meeting {
    port: u16,
    token: String,
    /// What to say about OpenRiff while it isn't open, so AI apps can start before it.
    about: About,
}

#[derive(Serialize, Deserialize, Default, Clone)]
pub struct About {
    versions: Vec<String>,
    initialize: Value,
    tools: Value,
}

fn meeting_file() -> Result<PathBuf, String> {
    Ok(dirs::config_dir().ok_or("no settings folder")?.join("org.openriff.studio").join("mcp.json"))
}

fn write_meeting(path: &Path, meeting: &Meeting) -> io::Result<()> {
    if let Some(folder) = path.parent() {
        std::fs::create_dir_all(folder)?;
    }
    let mut options = std::fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    options.open(path)?.write_all(&serde_json::to_vec(meeting)?)
}

/// A line from an AI app, for the interface to answer.
#[derive(Serialize, Clone)]
pub struct Line {
    app: u32,
    id: u64,
    line: String,
}

type Ask = Box<dyn Fn(Line) + Send + Sync>;

/// The side of OpenRiff that's open.
pub struct Host {
    port: u16,
    token: String,
    ask: Ask,
    waiting: Mutex<HashMap<u64, Sender<Option<String>>>>,
    /// `None` once closed.
    apps: Mutex<Option<HashMap<u32, TcpStream>>>,
    count: Mutex<u64>,
}

impl Host {
    pub fn open(ask: Ask) -> io::Result<Arc<Host>> {
        let listener = TcpListener::bind("127.0.0.1:0")?;
        let mut secret = [0; 32];
        getrandom::fill(&mut secret).map_err(io::Error::other)?;
        let host = Arc::new(Host {
            port: listener.local_addr()?.port(),
            token: secret.iter().map(|b| format!("{b:02x}")).collect(),
            ask,
            waiting: Mutex::default(),
            apps: Mutex::new(Some(HashMap::new())),
            count: Mutex::default(),
        });
        let shared = host.clone();
        std::thread::spawn(move || {
            for (app, stream) in (0..).zip(listener.incoming()) {
                let Ok(stream) = stream else { continue };
                match (lock(&shared.apps).as_mut(), stream.try_clone()) {
                    (Some(apps), Ok(copy)) => apps.insert(app, copy),
                    (None, _) => break,
                    _ => continue,
                };
                let host = shared.clone();
                std::thread::spawn(move || {
                    host.serve(app, &stream);
                    let _ = stream.shutdown(Shutdown::Both);
                    if let Some(apps) = lock(&host.apps).as_mut() {
                        apps.remove(&app);
                    }
                });
            }
        });
        Ok(host)
    }

    fn serve(&self, app: u32, stream: &TcpStream) {
        let mut lines = lines(stream);
        // Anyone on this computer can connect, but only the user's own programs can read the token.
        if lines.next().is_none_or(|l| !same(&l, &self.token)) {
            return;
        }
        let out = Mutex::new(stream);
        std::thread::scope(|s| {
            for line in lines {
                let (sender, answer) = channel();
                let id = {
                    let mut count = lock(&self.count);
                    *count += 1;
                    *count
                };
                lock(&self.waiting).insert(id, sender);
                (self.ask)(Line { app, id, line });
                let out = &out;
                // Answers can take a while, and mustn't hold up the next question.
                s.spawn(move || {
                    if let Ok(Some(answer)) = answer.recv() {
                        let _ = lock(out).write_all(format!("{answer}\n").as_bytes());
                    }
                });
            }
        });
    }

    pub fn answer(&self, id: u64, line: Option<String>) {
        if let Some(sender) = lock(&self.waiting).remove(&id) {
            let _ = sender.send(line);
        }
    }

    /// Lets whoever finds this file connect.
    pub fn write_meeting(&self, path: &Path, about: About) -> io::Result<()> {
        write_meeting(path, &Meeting { port: self.port, token: self.token.clone(), about })
    }

    pub fn close(&self) {
        for stream in lock(&self.apps).take().unwrap_or_default().values() {
            let _ = stream.shutdown(Shutdown::Both);
        }
        lock(&self.waiting).clear();
        // Wake the listener, so that it notices.
        let _ = TcpStream::connect(("127.0.0.1", self.port));
    }
}

/// Compares without revealing through timing how much was right.
fn same(a: &str, b: &str) -> bool {
    a.len() == b.len() && a.bytes().zip(b.bytes()).fold(0, |d, (a, b)| d | (a ^ b)) == 0
}

pub fn lines(from: impl Read) -> impl Iterator<Item = String> {
    let mut reader = BufReader::new(from);
    std::iter::from_fn(move || loop {
        let mut line = String::new();
        match reader.by_ref().take(MOST).read_line(&mut line) {
            Ok(n) if n > 0 && line.ends_with('\n') => match line.trim() {
                "" => continue,
                text => return Some(text.to_string()),
            },
            _ => return None,
        }
    })
}

#[derive(Default)]
pub struct Mcp(Mutex<Option<Arc<Host>>>);

#[tauri::command(async)]
pub fn mcp_open(channel: Channel<Line>, about: About, state: State<'_, Mcp>) -> Result<(), String> {
    let mut slot = lock(&state.0);
    if let Some(old) = slot.take() {
        old.close();
    }
    let host = Host::open(Box::new(move |line| { let _ = channel.send(line); })).map_err(|e| e.to_string())?;
    let written = host.write_meeting(&meeting_file()?, about);
    *slot = Some(host);
    written.map_err(|e| format!("Couldn't save how AI apps find OpenRiff: {e}"))
}

#[tauri::command(async)]
pub fn mcp_close(state: State<'_, Mcp>) -> Result<(), String> {
    if let Some(host) = lock(&state.0).take() {
        host.close();
    }
    match std::fs::remove_file(meeting_file()?) {
        Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}

#[tauri::command(async)]
pub fn mcp_answer(id: u64, line: Option<String>, state: State<'_, Mcp>) {
    let host = lock(&state.0).clone();
    if let Some(host) = host {
        host.answer(id, line);
    }
}

/// The program that AI apps should start.
#[tauri::command]
pub fn mcp_program() -> Result<String, String> {
    // An AppImage runs from a temporary place.
    if let Ok(image) = std::env::var("APPIMAGE") {
        return Ok(image);
    }
    Ok(std::env::current_exe().map_err(|e| e.to_string())?.to_string_lossy().into_owned())
}

const CLOSED: &str = "OpenRiff isn't open, or doesn't let AI apps in. Ask the user to open OpenRiff, go to the AI assistant there and turn on \"Let AI apps control OpenRiff\". Then try again.";
/// The id of a greeting repeated by the bridge itself.
const GREETING: &str = "openriff-bridge";

/// The copy that an AI app starts. `O` is where its answers go.
struct Bridge<O> {
    file: PathBuf,
    out: Arc<Mutex<O>>,
    host: Option<TcpStream>,
    /// Questions passed on and not answered yet.
    asked: Arc<Mutex<Vec<Value>>>,
    greeting: Option<Value>,
}

fn say(out: &Mutex<impl Write>, line: &str) {
    let mut out = lock(out);
    let _ = writeln!(out, "{line}").and_then(|()| out.flush());
}

fn closed(id: &Value) -> String {
    json!({ "jsonrpc": "2.0", "id": id, "error": { "code": -32000, "message": CLOSED } }).to_string()
}

impl<O: Write + Send + 'static> Bridge<O> {
    fn meeting(&self) -> Option<Meeting> {
        serde_json::from_slice(&std::fs::read(&self.file).ok()?).ok()
    }

    fn connect(&self) -> Option<TcpStream> {
        let Meeting { port, token, .. } = self.meeting()?;
        let mut host = TcpStream::connect_timeout(&([127, 0, 0, 1], port).into(), Duration::from_millis(500)).ok()?;
        writeln!(host, "{token}").ok()?;
        if let Some(greeting) = &self.greeting {
            writeln!(host, "{greeting}").ok()?;
        }
        let (from, out, asked) = (host.try_clone().ok()?, self.out.clone(), self.asked.clone());
        std::thread::spawn(move || {
            for line in lines(&from) {
                let id = serde_json::from_str::<Value>(&line).ok().and_then(|v| v.get("id").cloned());
                if id.as_ref().is_some_and(|id| id == GREETING) {
                    continue;
                }
                lock(&asked).retain(|a| Some(a) != id.as_ref());
                say(&out, &line);
            }
            let _ = from.shutdown(Shutdown::Both);
            // OpenRiff was closed in the middle of something.
            for id in lock(&asked).drain(..) {
                say(&out, &closed(&id));
            }
        });
        Some(host)
    }

    fn pass(&mut self, line: &str) {
        let message = serde_json::from_str::<Value>(line).unwrap_or_default();
        let id = message.get("id").filter(|id| !id.is_null()).cloned();
        if let Some(id) = &id {
            lock(&self.asked).push(id.clone());
        }
        let sent = |host: &mut Option<TcpStream>| {
            // A closed connection still accepts one write, so look first.
            let alive = host.as_ref().is_some_and(|h| {
                let _ = h.set_nonblocking(true);
                let open = !matches!(h.peek(&mut [0]), Ok(0)) && h.peer_addr().is_ok();
                let _ = h.set_nonblocking(false);
                open
            });
            alive && host.as_mut().is_some_and(|h| writeln!(h, "{line}").is_ok())
        };
        if !sent(&mut self.host) {
            self.host = self.connect();
            if !sent(&mut self.host) {
                self.host = None;
                if let Some(id) = &id {
                    lock(&self.asked).retain(|a| a != id);
                    say(&self.out, &self.alone(&message, id));
                }
            }
        }
        if message["method"] == "initialize" {
            let mut greeting = message;
            greeting["id"] = GREETING.into();
            self.greeting = Some(greeting);
        }
    }

    /// Answers while OpenRiff isn't open.
    fn alone(&self, message: &Value, id: &Value) -> String {
        let About { versions, initialize, tools } = self.meeting().unwrap_or_default().about;
        let result = match message["method"].as_str() {
            Some("initialize") if initialize.is_object() => {
                let mut result = initialize;
                if let Some(wanted) = message["params"]["protocolVersion"].as_str().filter(|v| versions.iter().any(|x| x == v)) {
                    result["protocolVersion"] = wanted.into();
                }
                result
            }
            Some("tools/list") if tools.is_object() => tools,
            Some("tools/call") => json!({ "content": [{ "type": "text", "text": CLOSED }], "isError": true }),
            Some("ping") => json!({}),
            _ => return closed(id),
        };
        json!({ "jsonrpc": "2.0", "id": id, "result": result }).to_string()
    }
}

/// Runs until the AI app closes the connection. `file` is given for a chat inside OpenRiff.
pub fn bridge(file: Option<PathBuf>) {
    let Some(file) = file.or_else(|| meeting_file().ok()) else { return };
    let mut bridge = Bridge { file, out: Arc::new(Mutex::new(io::stdout())), host: None, asked: Arc::default(), greeting: None };
    for line in lines(io::stdin()) {
        bridge.pass(&line);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    #[derive(Clone, Default)]
    struct Out(Arc<Mutex<Vec<u8>>>);
    impl Write for Out {
        fn write(&mut self, b: &[u8]) -> io::Result<usize> {
            lock(&self.0).extend(b);
            Ok(b.len())
        }
        fn flush(&mut self) -> io::Result<()> {
            Ok(())
        }
    }
    impl Out {
        /// Waits for this many answers in all, and returns the last.
        fn answer(&self, count: usize) -> Value {
            let start = Instant::now();
            loop {
                let text = String::from_utf8(lock(&self.0).clone()).unwrap();
                if text.lines().count() >= count {
                    assert_eq!(text.lines().count(), count, "{text}");
                    return serde_json::from_str(text.lines().last().unwrap()).unwrap();
                }
                assert!(start.elapsed() < Duration::from_secs(5), "no answer {count}: {text}");
                std::thread::sleep(Duration::from_millis(5));
            }
        }
    }

    /// Stands in for the interface: repeats the method it was asked.
    fn host() -> Arc<Host> {
        let slot = Arc::new(Mutex::new(None::<Arc<Host>>));
        let shared = slot.clone();
        let host = Host::open(Box::new(move |line: Line| {
            let message: Value = serde_json::from_str(&line.line).unwrap();
            if message["method"] == "hang" {
                return;
            }
            let answer = message.get("id").map(|id| json!({ "jsonrpc": "2.0", "id": id, "result": message["method"] }).to_string());
            let host = lock(&shared).clone().unwrap();
            std::thread::spawn(move || host.answer(line.id, answer));
        }))
        .unwrap();
        *lock(&slot) = Some(host.clone());
        host
    }

    #[test]
    fn passes_messages_whether_or_not_openriff_is_open() {
        let file = std::env::temp_dir().join(format!("openriff-mcp-{}.json", std::process::id()));
        let about = About { versions: vec!["2025-06-18".into()], initialize: json!({ "protocolVersion": "2025-11-25" }), tools: json!({ "tools": [] }) };
        let out = Out::default();
        let mut bridge = Bridge { file: file.clone(), out: Arc::new(Mutex::new(out.clone())), host: None, asked: Arc::default(), greeting: None };

        // Never opened.
        bridge.pass(r#"{"jsonrpc":"2.0","id":1,"method":"tools/list"}"#);
        assert_eq!(out.answer(1)["error"]["code"], -32000);

        // Opened once before, but not now.
        write_meeting(&file, &Meeting { port: 1, token: "old".into(), about: about.clone() }).unwrap();
        bridge.pass(r#"{"jsonrpc":"2.0","id":2,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}"#);
        assert_eq!(out.answer(2)["result"]["protocolVersion"], "2025-06-18");
        bridge.pass(r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#);
        bridge.pass(r#"{"jsonrpc":"2.0","id":3,"method":"tools/call"}"#);
        assert_eq!(out.answer(3)["result"]["isError"], true);

        // Opened while the AI app is running. The repeated greeting stays between the two.
        let first = host();
        write_meeting(&file, &Meeting { port: first.port, token: first.token.clone(), about: about.clone() }).unwrap();
        bridge.pass(r#"{"jsonrpc":"2.0","id":4,"method":"tools/call"}"#);
        assert_eq!(out.answer(4)["result"], "tools/call");

        // Closed in the middle of a question, then opened again.
        bridge.pass(r#"{"jsonrpc":"2.0","id":5,"method":"hang"}"#);
        std::thread::sleep(Duration::from_millis(50));
        first.close();
        assert_eq!(out.answer(5)["error"]["code"], -32000);
        let second = host();
        write_meeting(&file, &Meeting { port: second.port, token: second.token.clone(), about }).unwrap();
        bridge.pass(r#"{"jsonrpc":"2.0","id":6,"method":"ping"}"#);
        assert_eq!(out.answer(6)["result"], "ping");
        second.close();
        std::fs::remove_file(file).unwrap();
    }

    #[test]
    fn turns_away_strangers() {
        let host = host();
        for hello in ["GET / HTTP/1.1\r\nHost: localhost\r\n\r\n", "wrong\n{\"id\":1,\"method\":\"ping\"}\n"] {
            let mut s = TcpStream::connect(("127.0.0.1", host.port)).unwrap();
            s.write_all(hello.as_bytes()).unwrap();
            let mut answer = String::new();
            let _ = s.read_to_string(&mut answer);
            assert_eq!(answer, "");
        }
        host.close();
    }
}
