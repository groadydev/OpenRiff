//! Runs AI apps that are installed on this computer, so the user can chat with them inside
//! OpenRiff. They use their own sign-in, which OpenRiff never sees.
//!
//! This only passes lines back and forth. `apps/web/src/ai/agents.ts` knows what they mean.

use crate::ai::lock;
use crate::mcp::{self, About, Host, Line};
use serde::Serialize;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::ipc::Channel;
use tauri::State;

/// The apps that can be used: what OpenRiff calls them, their programs, and how to start them
/// for use by another program.
const APPS: &[(&str, &[&str], &[&str])] = &[
    (
        "claude-app",
        &["claude"],
        // It only gets OpenRiff's tools: no files, no commands, and none of the user's own setup.
        &[
            "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--include-partial-messages",
            "--strict-mcp-config", "--tools", "", "--allowedTools", "mcp__openriff", "--setting-sources", "",
            "--disable-slash-commands", "--no-session-persistence",
        ],
    ),
    ("codex", &["codex"], &["app-server"]),
    ("antigravity", &["agy"], &["acp", "--sandbox"]),
    ("gemini-cli", &["gemini"], &["--acp"]),
    ("cursor", &["cursor-agent"], &["acp"]),
    ("copilot", &["copilot"], &["--acp"]),
    ("opencode", &["opencode"], &["acp"]),
    ("goose", &["goose"], &["acp"]),
    ("grok-build", &["grok"], &["agent", "stdio"]),
];

/// Where programs are, including places that apps started from the desktop aren't told about.
fn folders() -> Vec<PathBuf> {
    let mut all: Vec<PathBuf> = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
    if let Some(home) = dirs::home_dir() {
        all.extend([".local/bin", ".bun/bin", ".npm-global/bin", ".opencode/bin", ".grok/bin", ".volta/bin"].map(|p| home.join(p)));
    }
    if cfg!(windows) {
        all.extend(dirs::config_dir().map(|p| p.join("npm")));
        all.extend(dirs::data_local_dir().map(|p| p.join("agy").join("bin")));
    } else {
        all.extend(["/opt/homebrew/bin", "/usr/local/bin"].map(PathBuf::from));
    }
    all
}

fn find(programs: &[&str]) -> Option<PathBuf> {
    let endings: &[&str] = if cfg!(windows) { &[".exe", ".cmd"] } else { &[""] };
    let folders = folders();
    programs.iter().find_map(|name| {
        folders.iter().filter(|f| f.is_absolute()).find_map(|f| endings.iter().map(|e| f.join(format!("{name}{e}"))).find(|p| p.is_file()))
    })
}

/// The Codex app brings its own copy of the program.
fn inside_codex_app() -> Option<PathBuf> {
    #[cfg(windows)]
    {
        const PACKAGES: &str = r"Software\Classes\Local Settings\Software\Microsoft\Windows\CurrentVersion\AppModel\Repository\Packages";
        let packages = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER).open_subkey(PACKAGES).ok()?;
        packages.enum_keys().flatten().filter(|name| name.starts_with("OpenAI.Codex_")).find_map(|name| {
            let root: String = packages.open_subkey(name).ok()?.get_value("PackageRootFolder").ok()?;
            Some(Path::new(&root).join(r"app\resources\codex.exe")).filter(|p| p.is_file())
        })
    }
    #[cfg(not(windows))]
    {
        let apps = [Some(PathBuf::from("/Applications")), dirs::home_dir().map(|h| h.join("Applications"))];
        apps.into_iter().flatten().map(|a| a.join("Codex.app/Contents/Resources/codex")).find(|p| p.is_file())
    }
}

fn program(app: &str) -> Option<PathBuf> {
    let (id, programs, _) = APPS.iter().find(|(id, ..)| *id == app)?;
    find(programs).or_else(|| if *id == "codex" { inside_codex_app() } else { None })
}

/// What a running app has to say.
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub enum Event {
    Line(String),
    /// It wants to use one of OpenRiff's tools.
    Ask(Line),
    /// It has closed. Holds the last of what it complained about.
    End(String),
}

struct Agent {
    child: Mutex<Child>,
    input: Mutex<Option<ChildStdin>>,
    host: Arc<Host>,
    /// Files that are only needed while it runs.
    files: Vec<PathBuf>,
}

impl Agent {
    fn start(mut command: Command, host: Arc<Host>, files: Vec<PathBuf>, tell: impl Fn(Event) + Send + 'static) -> std::io::Result<Arc<Agent>> {
        #[cfg(windows)]
        std::os::windows::process::CommandExt::creation_flags(&mut command, 0x0800_0000); // no console window
        let mut child = command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn()?;
        let (input, output, errors) = (child.stdin.take(), child.stdout.take(), child.stderr.take());
        let agent = Arc::new(Agent { child: Mutex::new(child), input: Mutex::new(input), host, files });
        let complaints = Arc::new(Mutex::new(Vec::new()));
        let heard = complaints.clone();
        std::thread::spawn(move || {
            let Some(mut errors) = errors else { return };
            let mut piece = [0; 1024];
            while let Ok(n @ 1..) = errors.read(&mut piece) {
                let mut all = lock(&heard);
                all.extend(&piece[..n]);
                let extra = all.len().saturating_sub(2000);
                all.drain(..extra);
            }
        });
        std::thread::spawn(move || {
            for line in output.into_iter().flat_map(mcp::lines) {
                tell(Event::Line(line));
            }
            tell(Event::End(String::from_utf8_lossy(&lock(&complaints)).trim().to_string()));
        });
        Ok(agent)
    }

    fn say(&self, line: &str) -> std::io::Result<()> {
        match lock(&self.input).as_mut() {
            Some(input) => input.write_all(format!("{line}\n").as_bytes()).and_then(|()| input.flush()),
            None => Err(std::io::ErrorKind::BrokenPipe.into()),
        }
    }

    fn close(&self, patience: Duration) {
        // Most take this as a goodbye.
        lock(&self.input).take();
        self.host.close();
        std::thread::sleep(patience);
        let mut child = lock(&self.child);
        if !matches!(child.try_wait(), Ok(Some(_))) {
            // The program may have started others that do the actual work.
            #[cfg(windows)]
            {
                let mut command = Command::new("taskkill");
                std::os::windows::process::CommandExt::creation_flags(&mut command, 0x0800_0000);
                let _ = command.args(["/T", "/F", "/PID", &child.id().to_string()]).stdout(Stdio::null()).stderr(Stdio::null()).status();
            }
            let _ = child.kill();
            let _ = child.wait();
        }
        for file in &self.files {
            let _ = std::fs::remove_file(file);
        }
    }
}

#[derive(Default)]
pub struct Agents(Mutex<HashMap<u32, Arc<Agent>>>);

impl Agents {
    pub fn close_all(&self) {
        let all: Vec<_> = lock(&self.0).drain().collect();
        for (_, agent) in all {
            agent.close(Duration::ZERO);
        }
    }
}

/// Lists the apps that are installed. The interface asks once when it starts, so chats from
/// before it was reloaded end here.
#[tauri::command(async)]
pub fn agent_list(state: State<'_, Agents>) -> Vec<&'static str> {
    state.close_all();
    APPS.iter().filter(|(id, ..)| program(id).is_some()).map(|(id, ..)| *id).collect()
}

/// What an app needs to know to reach OpenRiff's tools.
#[derive(Serialize)]
pub struct Opened {
    folder: String,
    command: String,
    args: [String; 2],
}

#[tauri::command(async)]
pub fn agent_open(id: u32, app: String, system: String, about: About, channel: Channel<Event>, state: State<'_, Agents>) -> Result<Opened, String> {
    let (_, _, args) = APPS.iter().find(|(name, ..)| *name == app).ok_or("unknown app")?;
    let program = program(&app).ok_or("It isn't installed on this computer.")?;
    // An empty folder of its own, so it doesn't pick up anything from the user's.
    let folder = dirs::data_local_dir().ok_or("no data folder")?.join("org.openriff.studio").join("assistant");
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;

    let asks = channel.clone();
    let host = Host::open(Box::new(move |line| { let _ = asks.send(Event::Ask(line)); })).map_err(|e| e.to_string())?;
    let name = |what: &str| std::env::temp_dir().join(format!("openriff-{}-{id}-{what}", std::process::id()));
    let mut files = vec![name("tools.json")];
    host.write_meeting(&files[0], about).map_err(|e| e.to_string())?;
    let opened = Opened {
        folder: folder.to_string_lossy().into_owned(),
        command: mcp::mcp_program()?,
        args: ["--mcp".into(), files[0].to_string_lossy().into_owned()],
    };

    let mut command = Command::new(&program);
    command.args(*args).current_dir(&folder).env("PATH", std::env::join_paths(folders()).unwrap_or_else(|_| std::env::var_os("PATH").unwrap_or_default()));
    if app == "claude-app" {
        let servers = serde_json::json!({ "mcpServers": { "openriff": { "command": opened.command, "args": opened.args } } });
        for (option, file, text) in [("--mcp-config", name("servers.json"), servers.to_string()), ("--system-prompt-file", name("prompt.txt"), system)] {
            std::fs::write(&file, text).map_err(|e| e.to_string())?;
            command.arg(option).arg(&file);
            files.push(file);
        }
    }
    let agent = Agent::start(command, host, files, move |event| { let _ = channel.send(event); }).map_err(|e| e.to_string())?;
    lock(&state.0).insert(id, agent);
    Ok(opened)
}

#[tauri::command(async)]
pub fn agent_say(id: u32, line: String, state: State<'_, Agents>) -> Result<(), String> {
    let agent = lock(&state.0).get(&id).cloned().ok_or("It has closed.")?;
    agent.say(&line).map_err(|e| e.to_string())
}

/// Answers a question from `Event::Ask`.
#[tauri::command(async)]
pub fn agent_answer(id: u32, question: u64, line: Option<String>, state: State<'_, Agents>) {
    let agent = lock(&state.0).get(&id).cloned();
    if let Some(agent) = agent {
        agent.host.answer(question, line);
    }
}

#[tauri::command(async)]
pub fn agent_close(id: u32, state: State<'_, Agents>) {
    let agent = lock(&state.0).remove(&id);
    if let Some(agent) = agent {
        agent.close(Duration::from_millis(800));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc::channel;

    /// A program that repeats each line it gets.
    fn echo() -> Command {
        if cfg!(windows) {
            let mut c = Command::new("findstr");
            c.args(["/N", "^"]);
            c
        } else {
            let mut c = Command::new("cat");
            c.arg("-n");
            c
        }
    }

    #[test]
    fn talks_with_a_program_and_cleans_up_after_it() {
        let file = std::env::temp_dir().join(format!("openriff-agent-test-{}", std::process::id()));
        std::fs::write(&file, "x").unwrap();
        let (sender, events) = channel();
        let agent = Agent::start(echo(), Host::open(Box::new(|_| {})).unwrap(), vec![file.clone()], move |e| sender.send(e).unwrap()).unwrap();
        agent.say("höst").unwrap();
        let wait = Duration::from_secs(5);
        // Some programs wait for the end before they write anything.
        lock(&agent.input).take();
        assert!(matches!(events.recv_timeout(wait), Ok(Event::Line(l)) if l.contains("höst")));
        assert!(matches!(events.recv_timeout(wait), Ok(Event::End(_))));
        assert!(agent.say("more").is_err());
        agent.close(Duration::ZERO);
        assert!(!file.exists());
    }

    #[test]
    fn ends_a_program_that_wont_stop() {
        let mut stubborn = Command::new(if cfg!(windows) { "ping" } else { "sleep" });
        if cfg!(windows) { stubborn.args(["-n", "60", "127.0.0.1"]) } else { stubborn.arg("60") };
        let (sender, events) = channel();
        let agent = Agent::start(stubborn, Host::open(Box::new(|_| {})).unwrap(), Vec::new(), move |e| { let _ = sender.send(e); }).unwrap();
        agent.close(Duration::ZERO);
        while !matches!(events.recv_timeout(Duration::from_secs(5)).expect("still running"), Event::End(_)) {}
    }
}
