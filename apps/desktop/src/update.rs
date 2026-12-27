//! Finding and installing new versions.
//!
//! Every release has a `latest.json` that says where each system's download is. Downloads are
//! signed, and one that doesn't match the public key in `tauri.conf.json` is never opened.
//! Computers run the new installer, Android asks to install the new app, and iPhones get
//! newer pages (see `pages.rs`).

use serde::Serialize;
use tauri::ipc::Channel;
use tauri::AppHandle;

/// The system OpenRiff is on. Building with `OPENRIFF_LIKE_IOS` set makes an Android app that
/// updates like an iPhone, to try that without one.
pub const SYSTEM: &str = if option_env!("OPENRIFF_LIKE_IOS").is_some() { "ios" } else { std::env::consts::OS };

#[derive(Serialize)]
pub struct Offer {
    version: String,
    notes: String,
    /// Where to get it, when the app can't install this one itself.
    page: Option<String>,
}

/// The version that's running.
#[tauri::command]
pub fn app_version(app: AppHandle) -> String {
    current(&app).to_string()
}

/// The interface has started properly.
#[tauri::command]
pub fn app_ready(_app: AppHandle) {
    #[cfg(mobile)]
    tauri::Manager::state::<std::sync::Arc<crate::pages::Pages>>(&_app).ready();
}

fn current(app: &AppHandle) -> semver::Version {
    #[cfg(mobile)]
    if let Some(version) = tauri::Manager::state::<std::sync::Arc<crate::pages::Pages>>(app).version() {
        return version;
    }
    app.package_info().version.clone()
}

#[cfg(desktop)]
pub use computer::*;
#[cfg(mobile)]
pub use phone::*;

#[cfg(desktop)]
mod computer {
    use super::*;
    use std::sync::Mutex;
    use tauri::State;
    use tauri_plugin_updater::{Update, UpdaterExt};

    /// The update that was found last.
    #[derive(Default)]
    pub struct Found(Mutex<Option<Update>>);

    #[tauri::command]
    pub async fn update_check(app: AppHandle, found: State<'_, Found>) -> Result<Option<Offer>, String> {
        let update = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())?;
        let offer = update.as_ref().map(|u| Offer { version: u.version.clone(), notes: u.body.clone().unwrap_or_default(), page: None });
        *crate::ai::lock(&found.0) = update;
        Ok(offer)
    }

    /// Downloads and installs. On Windows the installer closes the app and opens the new one.
    #[tauri::command]
    pub async fn update_install(progress: Channel<f64>, found: State<'_, Found>) -> Result<(), String> {
        let update = crate::ai::lock(&found.0).clone().ok_or("no update was found")?;
        let mut done = 0;
        let step = |size: usize, total: Option<u64>| {
            done += size;
            let _ = progress.send(total.map_or(0.0, |t| done as f64 / t as f64));
        };
        update.download_and_install(step, || ()).await.map_err(|e| e.to_string())
    }

    #[tauri::command]
    pub fn update_restart(app: AppHandle) {
        app.request_restart();
    }
}

/// Checks that a download was made by whoever holds the release key, for this version.
#[cfg(any(mobile, test))]
fn verify(data: &[u8], signature: &str, key: &str, version: &semver::Version) -> Result<(), String> {
    use base64::Engine;
    let decode = |text: &str| -> Result<String, String> {
        let bytes = base64::engine::general_purpose::STANDARD.decode(text.trim()).map_err(|e| e.to_string())?;
        String::from_utf8(bytes).map_err(|e| e.to_string())
    };
    let key = minisign_verify::PublicKey::decode(&decode(key)?).map_err(|e| e.to_string())?;
    let signature = minisign_verify::Signature::decode(&decode(signature)?).map_err(|e| e.to_string())?;
    key.verify(data, &signature, true).map_err(|_| "The update isn't signed by OpenRiff, so it wasn't installed.")?;
    // Without this, an old release could be passed off as a new one.
    let signed = signature.trusted_comment().split('\t').find_map(|f| f.strip_prefix("version:"));
    if signed.and_then(|v| v.parse().ok()).as_ref() != Some(version) {
        return Err("The update isn't the version it says it is, so it wasn't installed.".into());
    }
    Ok(())
}

#[cfg(mobile)]
mod phone {
    use super::*;
    use crate::ai::lock;
    use crate::pages::{Pages, SHELL};
    use semver::Version;
    use serde::Deserialize;
    use std::collections::HashMap;
    use std::io::Read;
    use std::sync::{Arc, Mutex};
    use tauri::{Manager, State};

    #[derive(Deserialize)]
    struct Latest {
        version: Version,
        #[serde(default)]
        notes: String,
        platforms: HashMap<String, Download>,
    }

    #[derive(Deserialize, Clone)]
    struct Download {
        url: String,
        signature: String,
        /// Which app the pages need. Only for iPhones.
        shell: Option<u32>,
        /// Where to get the app itself.
        page: Option<String>,
    }

    #[derive(Default)]
    pub struct Found(Mutex<Option<(Version, Download)>>);

    fn setting(app: &AppHandle, name: &str) -> Option<String> {
        let value = &app.config().plugins.0.get("updater")?[name];
        value.as_str().or_else(|| value[0].as_str()).map(String::from)
    }

    fn get(url: &str, step: impl Fn(f64)) -> Result<Vec<u8>, String> {
        let agent = vec![("User-Agent".to_string(), "OpenRiff".to_string())];
        let answer = crate::ai::send(url, "GET", &agent, None)?;
        if !answer.status().is_success() {
            return Err(format!("the server answered {}", answer.status()));
        }
        let size: Option<f64> = answer.headers().get("content-length").and_then(|v| v.to_str().ok()).and_then(|v| v.parse().ok());
        let (mut data, mut piece) = (Vec::new(), vec![0; 65536]);
        let mut reader = answer.into_body().into_reader();
        loop {
            match reader.read(&mut piece).map_err(|e| e.to_string())? {
                0 => return Ok(data),
                n => data.extend_from_slice(&piece[..n]),
            }
            step(size.map_or(0.0, |s| data.len() as f64 / s));
        }
    }

    #[tauri::command(async)]
    pub fn update_check(app: AppHandle, found: State<'_, Found>) -> Result<Option<Offer>, String> {
        let address = setting(&app, "endpoints").ok_or("no address for updates")?;
        let latest: Latest = serde_json::from_slice(&get(&address, |_| ())?).map_err(|e| e.to_string())?;
        *lock(&found.0) = None;
        let Some(download) = latest.platforms.get(SYSTEM) else { return Ok(None) };
        if latest.version <= current(&app) {
            return Ok(None);
        }
        let by_hand = SYSTEM == "ios" && download.shell != Some(SHELL);
        let page = if by_hand { download.page.clone() } else { None };
        *lock(&found.0) = Some((latest.version.clone(), download.clone()));
        Ok(Some(Offer { version: latest.version.to_string(), notes: latest.notes, page }))
    }

    #[tauri::command(async)]
    pub fn update_install(app: AppHandle, progress: Channel<f64>, found: State<'_, Found>) -> Result<(), String> {
        let (version, download) = lock(&found.0).clone().ok_or("no update was found")?;
        let data = get(&download.url, |part| {
            let _ = progress.send(part);
        })?;
        let key = setting(&app, "pubkey").ok_or("no key for updates")?;
        verify(&data, &download.signature, &key, &version)?;
        if SYSTEM == "ios" {
            return app.state::<Arc<Pages>>().add(&data, &version);
        }
        #[cfg(target_os = "android")]
        open_installer(&app, &data)?;
        Ok(())
    }

    /// Hands the new app to Android, which asks before installing it.
    #[cfg(target_os = "android")]
    fn open_installer(app: &AppHandle, data: &[u8]) -> Result<(), String> {
        let folder = app.path().app_cache_dir().map_err(|e| e.to_string())?;
        std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
        let file = folder.join("update.apk");
        std::fs::write(&file, data).map_err(|e| e.to_string())?;
        app.state::<Installer>().0.run_mobile_plugin::<()>("install", serde_json::json!({ "path": file })).map_err(|e| e.to_string())
    }

    /// Switches to the newer pages. The interface reloads itself afterwards.
    #[tauri::command]
    pub fn update_restart(app: AppHandle) -> Result<(), String> {
        let folder = app.path().app_data_dir().map_err(|e| e.to_string())?;
        app.state::<Arc<Pages>>().start(folder.join("pages"), &app.package_info().version);
        Ok(())
    }

    /// The part written in Kotlin, in `gen/android/app/src/main/java/org/openriff/studio`.
    #[cfg(target_os = "android")]
    struct Installer(tauri::plugin::PluginHandle<tauri::Wry>);

    #[cfg(target_os = "android")]
    pub fn installer() -> tauri::plugin::TauriPlugin<tauri::Wry> {
        tauri::plugin::Builder::new("installer")
            .setup(|app, api| {
                app.manage(Installer(api.register_android_plugin("org.openriff.studio", "InstallerPlugin")?));
                Ok(())
            })
            .build()
    }
}

#[cfg(test)]
mod tests {
    // Made with `tauri signer` for this test only, with a key that no longer exists.
    const KEY: &str = include_str!("../testdata/key.pub");
    const SIGNATURE: &str = include_str!("../testdata/update.txt.sig");
    const DATA: &[u8] = include_bytes!("../testdata/update.txt");

    #[test]
    fn only_takes_what_the_release_key_signed() {
        let check = |data: &[u8], version: &str| super::verify(data, SIGNATURE, KEY, &version.parse().unwrap());
        assert_eq!(check(DATA, "1.2.3"), Ok(()));
        assert!(check(b"something else", "1.2.3").unwrap_err().contains("signed"));
        assert!(check(DATA, "1.2.4").unwrap_err().contains("version"));
    }
}
