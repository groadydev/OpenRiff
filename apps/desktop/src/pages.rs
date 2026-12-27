//! Newer versions of the interface, for phones that don't let an app replace itself.
//!
//! Nearly all of OpenRiff is its interface, including the audio engine on phones. An iPhone
//! app can't install a new copy of itself, but it can show newer pages than the ones it came
//! with. This keeps those pages and serves them in place of the built-in ones.

use semver::Version;
use serde::{Deserialize, Serialize};
use std::borrow::Cow;
use std::io::Read;
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex, RwLock};

/// Goes up when pages need something from the app that older apps don't have.
/// `scripts/release.mjs` reads this line.
pub const SHELL: u32 = 1;

/// Pages that fail to start this many times are thrown away.
const TRIES: u32 = 2;

/// What's inside a download, next to the pages.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct About {
    pub version: Version,
    pub shell: u32,
}

#[derive(Serialize, Deserialize)]
struct Current {
    #[serde(flatten)]
    about: About,
    /// How often these pages have been opened without starting properly.
    tries: u32,
}

/// The folder with downloaded pages, and which of them to show.
#[derive(Default)]
pub struct Pages {
    folder: Mutex<Option<PathBuf>>,
    showing: RwLock<Option<PathBuf>>,
}

fn text(e: impl std::fmt::Display) -> String {
    e.to_string()
}

impl Pages {
    fn folder(&self) -> Result<PathBuf, String> {
        self.folder.lock().unwrap().clone().ok_or_else(|| "the app's folder is missing".into())
    }

    fn read(folder: &Path) -> Option<Current> {
        serde_json::from_slice(&std::fs::read(folder.join("current.json")).ok()?).ok()
    }

    fn write(folder: &Path, current: &Current) -> Result<(), String> {
        // Written next to it first, so a crash can't leave half a file.
        let draft = folder.join("current.new");
        std::fs::write(&draft, serde_json::to_vec(current).map_err(text)?).map_err(text)?;
        std::fs::rename(draft, folder.join("current.json")).map_err(text)
    }

    /// Picks what to show. Called as the app starts, with the version it came with.
    pub fn start(&self, folder: PathBuf, built_in: &Version) {
        *self.folder.lock().unwrap() = Some(folder.clone());
        *self.showing.write().unwrap() = None;
        let Some(mut current) = Self::read(&folder) else { return };
        let pages = folder.join(current.about.version.to_string());
        // An app installed since then can be newer than the pages.
        let usable = current.about.version > *built_in && current.about.shell == SHELL && current.tries < TRIES && pages.join("index.html").is_file();
        current.tries += 1;
        if usable && Self::write(&folder, &current).is_ok() {
            *self.showing.write().unwrap() = Some(pages);
        } else {
            let _ = std::fs::remove_dir_all(&folder);
        }
    }

    /// The pages started properly.
    pub fn ready(&self) {
        if self.showing.read().unwrap().is_none() {
            return;
        }
        if let Some((folder, mut current)) = self.folder().ok().and_then(|f| Self::read(&f).map(|c| (f, c))) {
            current.tries = 0;
            let _ = Self::write(&folder, &current);
        }
    }

    /// The version showing, if it isn't the built-in one.
    pub fn version(&self) -> Option<Version> {
        let showing = self.showing.read().unwrap();
        showing.as_ref()?.file_name()?.to_str()?.parse().ok()
    }

    /// Unpacks a download that has already been checked. It shows after `start`.
    pub fn add(&self, download: &[u8], expected: &Version) -> Result<(), String> {
        let folder = self.folder()?;
        let draft = folder.join("unpacking");
        let _ = std::fs::remove_dir_all(&draft);
        std::fs::create_dir_all(&draft).map_err(text)?;
        // `unpack` keeps every file inside the folder.
        tar::Archive::new(flate2::read::GzDecoder::new(download)).unpack(&draft).map_err(|e| format!("Couldn't unpack the update: {e}"))?;
        let about: About = serde_json::from_slice(&std::fs::read(draft.join("openriff.json")).map_err(text)?).map_err(text)?;
        if about.version != *expected || about.shell != SHELL || !draft.join("index.html").is_file() {
            return Err("The update isn't what it says it is.".into());
        }
        let place = folder.join(expected.to_string());
        let _ = std::fs::remove_dir_all(&place);
        std::fs::rename(&draft, &place).map_err(text)?;
        let old = Self::read(&folder);
        Self::write(&folder, &Current { about, tries: 0 })?;
        // The pages on screen may still need their files, so only older ones go.
        let showing = self.showing.read().unwrap().clone();
        if let Some(old) = old.map(|c| folder.join(c.about.version.to_string())) {
            if old != place && Some(&old) != showing.as_ref() {
                let _ = std::fs::remove_dir_all(old);
            }
        }
        Ok(())
    }

    /// `None` when the built-in pages are showing.
    fn get(&self, path: &str) -> Option<Option<Vec<u8>>> {
        let folder = self.showing.read().unwrap().clone()?;
        let path = Path::new(path.trim_start_matches('/'));
        let inside = path.components().all(|c| matches!(c, Component::Normal(_)));
        let mut data = Vec::new();
        let read = inside.then(|| std::fs::File::open(folder.join(path)).ok()).flatten().and_then(|mut f| f.read_to_end(&mut data).ok());
        Some(read.map(|_| data))
    }
}

struct Assets {
    built_in: Box<dyn tauri::Assets<tauri::Wry>>,
    pages: Arc<Pages>,
}

impl tauri::Assets<tauri::Wry> for Assets {
    fn setup(&self, app: &tauri::App<tauri::Wry>) {
        use tauri::Manager;
        self.built_in.setup(app);
        if let Ok(folder) = app.path().app_data_dir() {
            self.pages.start(folder.join("pages"), &app.package_info().version);
        }
        app.manage(self.pages.clone());
    }

    fn get(&self, key: &tauri::utils::assets::AssetKey) -> Option<Cow<'_, [u8]>> {
        match self.pages.get(key.as_ref()) {
            Some(page) => page.map(Cow::Owned),
            None => self.built_in.get(key),
        }
    }

    fn iter(&self) -> Box<tauri::utils::assets::AssetsIter<'_>> {
        self.built_in.iter()
    }

    fn csp_hashes(&self, page: &tauri::utils::assets::AssetKey) -> Box<dyn Iterator<Item = tauri::utils::assets::CspHash<'_>> + '_> {
        self.built_in.csp_hashes(page)
    }
}

/// Puts downloaded pages in front of the built-in ones.
#[cfg_attr(test, allow(dead_code))]
pub fn install(context: &mut tauri::Context<tauri::Wry>) {
    struct Nothing;
    impl tauri::Assets<tauri::Wry> for Nothing {
        fn get(&self, _: &tauri::utils::assets::AssetKey) -> Option<Cow<'_, [u8]>> {
            None
        }
        fn iter(&self) -> Box<tauri::utils::assets::AssetsIter<'_>> {
            Box::new(std::iter::empty())
        }
        fn csp_hashes(&self, _: &tauri::utils::assets::AssetKey) -> Box<dyn Iterator<Item = tauri::utils::assets::CspHash<'_>> + '_> {
            Box::new(std::iter::empty())
        }
    }
    let built_in = context.set_assets(Box::new(Nothing));
    context.set_assets(Box::new(Assets { built_in, pages: Arc::default() }));
}

#[cfg(test)]
mod tests {
    use super::*;

    fn v(text: &str) -> Version {
        text.parse().unwrap()
    }

    fn download(version: &str, shell: u32, page: &str) -> Vec<u8> {
        let mut tar = tar::Builder::new(flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::fast()));
        let about = serde_json::to_vec(&About { version: v(version), shell }).unwrap();
        for (name, data) in [("openriff.json", &about[..]), ("index.html", page.as_bytes()), ("assets/a.js", b"1")] {
            let mut header = tar::Header::new_gnu();
            header.set_size(data.len() as u64);
            header.set_mode(0o644);
            tar.append_data(&mut header, name, data).unwrap();
        }
        tar.into_inner().unwrap().finish().unwrap()
    }

    fn folder(name: &str) -> PathBuf {
        let folder = std::env::temp_dir().join(format!("openriff-pages-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        folder
    }

    #[test]
    fn shows_newer_pages_after_a_restart() {
        let (folder, pages) = (folder("newer"), Pages::default());
        pages.start(folder.clone(), &v("1.0.0"));
        assert_eq!(pages.get("/index.html"), None);
        pages.add(&download("1.1.0", SHELL, "new"), &v("1.1.0")).unwrap();
        // Not before the restart, or the pages on screen would lose their files.
        assert_eq!(pages.get("/index.html"), None);
        pages.start(folder.clone(), &v("1.0.0"));
        pages.ready();
        assert_eq!(pages.version(), Some(v("1.1.0")));
        assert_eq!(pages.get("/index.html"), Some(Some(b"new".to_vec())));
        assert_eq!(pages.get("/assets/a.js"), Some(Some(b"1".to_vec())));
        assert_eq!(pages.get("/missing.js"), Some(None));
        assert_eq!(pages.get("/../current.json"), Some(None));

        pages.add(&download("1.2.0", SHELL, "newest"), &v("1.2.0")).unwrap();
        assert_eq!(pages.get("/index.html"), Some(Some(b"new".to_vec())));
        pages.start(folder.clone(), &v("1.0.0"));
        assert_eq!(pages.get("/index.html"), Some(Some(b"newest".to_vec())));

        // A newer app was installed.
        pages.start(folder.clone(), &v("1.2.0"));
        assert_eq!(pages.version(), None);
        assert!(!folder.exists());
    }

    #[test]
    fn goes_back_when_pages_dont_start() {
        let (folder, pages) = (folder("broken"), Pages::default());
        pages.start(folder.clone(), &v("1.0.0"));
        pages.add(&download("1.1.0", SHELL, "broken"), &v("1.1.0")).unwrap();
        for _ in 0..TRIES {
            pages.start(folder.clone(), &v("1.0.0"));
            assert!(pages.version().is_some());
        }
        pages.start(folder.clone(), &v("1.0.0"));
        assert_eq!(pages.version(), None);
    }

    #[test]
    fn turns_down_the_wrong_pages() {
        let (folder, pages) = (folder("wrong"), Pages::default());
        pages.start(folder.clone(), &v("1.0.0"));
        assert!(pages.add(&download("1.0.5", SHELL, "old"), &v("1.1.0")).is_err());
        assert!(pages.add(&download("1.1.0", SHELL + 1, "needs a newer app"), &v("1.1.0")).is_err());
        assert!(pages.add(b"junk", &v("1.1.0")).is_err());
        pages.start(folder.clone(), &v("1.0.0"));
        assert_eq!(pages.version(), None);
        let _ = std::fs::remove_dir_all(folder);
    }
}
