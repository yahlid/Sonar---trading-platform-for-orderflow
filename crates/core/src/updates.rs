//! Updates for the installed program. A new version is a release of the GitHub project. Tidemark asks GitHub for the
//! newest one and sends nothing about you. It installs only when you say so.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use reqwest::header::ACCEPT;
use reqwest::StatusCode;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::fs::{self, File};
use tokio::io::AsyncWriteExt;

use crate::net;

const URL: &str = "https://api.github.com/repos/yahlid/Sonar---trading-platform-for-orderflow/releases/latest";
const EVERY: Duration = Duration::from_secs(6 * 3600);
const BIGGEST: u64 = 300 << 20;
const DAMAGED: &str = "The download arrived damaged, so it was not installed. Try again.";
const NOT_FINISHED: &str = "The download did not finish. Check your internet connection and try again.";
const NOT_FOUND_OUT: &str = "Could not look for updates. Check your internet connection and try again later.";

/// version.json: this version, and what is new in it.
#[derive(Clone, Debug, Deserialize)]
pub struct About {
    pub version: String,
    pub new: Vec<String>,
}

impl About {
    pub fn this() -> Self {
        serde_json::from_str(include_str!("../../../version.json"))
            .expect("version.json is part of the program and tested")
    }
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    body: Option<String>,
    assets: Vec<Asset>,
}

#[derive(Clone, Deserialize)]
struct Asset {
    name: String,
    #[serde(default)]
    size: u64,
    digest: Option<String>,
    #[serde(default)]
    browser_download_url: String,
}

#[derive(Clone, Debug, PartialEq)]
struct Newer {
    version: String,
    notes: Vec<String>,
    size: u64,
    url: String,
    sha256: String,
}

/// What the page shows.
#[derive(Debug, Serialize)]
pub struct State {
    pub version: String,
    /// What is new in this version.
    pub here: Vec<String>,
    pub new: Option<Offer>,
    /// How much of the download is here, while there is one.
    pub percent: Option<u64>,
    pub error: &'static str,
    /// GitHub has answered at least once.
    pub asked: bool,
}

#[derive(Debug, Serialize)]
pub struct Offer {
    pub version: String,
    pub notes: Vec<String>,
    pub mb: u64,
}

#[derive(Default)]
struct Now {
    new: Option<Newer>,
    percent: Option<u64>,
    error: &'static str,
    asked: bool,
}

fn number(version: &str) -> Option<[u32; 3]> {
    let parts: Vec<u32> = version
        .strip_prefix('v')
        .unwrap_or(version)
        .split('.')
        .map(|p| p.parse().ok().filter(|_| p.len() <= 6 && p.bytes().all(|b| b.is_ascii_digit())))
        .collect::<Option<_>>()?;
    parts.try_into().ok()
}

/// What GitHub says about the newest release, or None if it is not newer. An error if anything about it is odd.
fn newest(r: &Release, version: &str, only_github: bool) -> Result<Option<Newer>, &'static str> {
    let (theirs, ours) =
        (number(&r.tag_name).ok_or("not a version number")?, number(version).ok_or("not a version number")?);
    if theirs <= ours {
        return Ok(None);
    }
    let file = r.assets.iter().find(|a| a.name.ends_with(".exe")).ok_or("the release has no setup file")?;
    let sha256 = file.digest.as_deref().and_then(|d| d.strip_prefix("sha256:")).unwrap_or_default();
    let is_hash = sha256.len() == 64 && sha256.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'));
    let from_github = !only_github || file.browser_download_url.starts_with("https://github.com/");
    if !is_hash || !(1..=BIGGEST).contains(&file.size) || !from_github {
        return Err("the setup file of the release cannot be checked");
    }
    let notes = r.body.iter().flat_map(|b| b.lines()).map(str::trim).filter(|l| !l.is_empty());
    Ok(Some(Newer {
        version: r.tag_name.trim_start_matches('v').to_string(),
        notes: notes.map(|l| l.strip_prefix("- ").unwrap_or(l).chars().take(300).collect()).take(12).collect(),
        size: file.size,
        url: file.browser_download_url.clone(),
        sha256: sha256.to_string(),
    }))
}

pub struct Updates {
    about: About,
    folder: PathBuf,
    url: String,
    only_github: bool,
    now: Mutex<Now>,
}

impl Updates {
    /// `url` is only for tests: another place to ask.
    pub fn new(about: About, folder: PathBuf, url: Option<String>) -> Self {
        let only_github = url.is_none();
        Self { about, folder, url: url.unwrap_or_else(|| URL.to_string()), only_github, now: Mutex::default() }
    }

    fn now(&self) -> MutexGuard<'_, Now> {
        self.now.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn state(&self) -> State {
        let now = self.now();
        let offer = |n: &Newer| Offer {
            version: n.version.clone(),
            notes: n.notes.clone(),
            mb: (n.size + 500_000) / 1_000_000,
        };
        State {
            version: self.about.version.clone(),
            here: self.about.new.clone(),
            new: now.new.as_ref().map(offer),
            percent: now.percent,
            error: now.error,
            asked: now.asked,
        }
    }

    /// Looks now and then, as long as the program runs.
    pub async fn run(&self) {
        let _ = fs::remove_dir_all(&self.folder).await; // the setup file of the last update
        loop {
            self.look().await;
            tokio::time::sleep(EVERY).await;
        }
    }

    /// Asks GitHub for the newest version.
    pub async fn look(&self) {
        if self.now().percent.is_some() {
            return; // downloading it already
        }
        let found = self.ask().await;
        let mut now = self.now();
        match found {
            Ok(new) => {
                log::info!("newest version: {}", new.as_ref().map_or("this one", |n| &n.version));
                *now = Now { new, percent: now.percent, error: "", asked: true };
            }
            Err(e) => {
                log::warn!("could not look for updates: {e}");
                now.error = NOT_FOUND_OUT;
            }
        }
    }

    async fn ask(&self) -> Result<Option<Newer>, String> {
        let plain = |e: reqwest::Error| e.without_url().to_string();
        let request = net::client(20).map_err(plain)?.get(&self.url).header(ACCEPT, "application/vnd.github+json");
        let answer = request.send().await.map_err(plain)?;
        if answer.status() == StatusCode::NOT_FOUND {
            return Ok(None); // nothing released yet
        }
        let release: Release = answer.error_for_status().map_err(plain)?.json().await.map_err(plain)?;
        Ok(newest(&release, &self.about.version, self.only_github)?)
    }

    /// Takes the newest version for downloading. None if there is none, or if that is happening already.
    fn begin(&self) -> Option<Newer> {
        let mut now = self.now();
        if now.percent.is_some() {
            return None;
        }
        let new = now.new.clone()?;
        now.percent = Some(0);
        now.error = "";
        Some(new)
    }

    /// Downloads the setup file. Returns it only if it is exactly the file GitHub announced.
    pub async fn fetch(&self) -> Option<PathBuf> {
        let new = self.begin()?;
        match self.download(&new).await {
            Ok(file) => {
                log::info!("downloaded version {}", new.version);
                Some(file)
            }
            Err(e) => {
                log::warn!("the update failed: {e}");
                let mut now = self.now();
                now.percent = None;
                now.error = e;
                None
            }
        }
    }

    async fn download(&self, new: &Newer) -> Result<PathBuf, &'static str> {
        fs::create_dir_all(&self.folder).await.map_err(|_| NOT_FINISHED)?;
        let part = self.folder.join("setup.part");
        let got = self.receive(new, &part).await.map_err(|_| NOT_FINISHED);
        if got != Ok(true) {
            let _ = fs::remove_file(&part).await;
            got?;
            return Err(DAMAGED);
        }
        let done = self.folder.join("Tidemark Setup.exe");
        fs::rename(part, &done).await.map_err(|_| NOT_FINISHED)?;
        Ok(done)
    }

    /// True if what arrived is the announced file.
    async fn receive(&self, new: &Newer, to: &Path) -> Result<bool, Box<dyn std::error::Error + Send + Sync>> {
        let mut answer = net::client(1800)?.get(&new.url).send().await?.error_for_status()?;
        let (mut file, mut sha, mut had) = (File::create(to).await?, Sha256::new(), 0);
        while let Some(data) = answer.chunk().await? {
            had += data.len() as u64;
            if had > new.size {
                return Ok(false);
            }
            file.write_all(&data).await?;
            sha.update(&data);
            self.now().percent = Some(had * 100 / new.size);
        }
        file.sync_all().await?;
        let hash: String = sha.finalize().iter().map(|b| format!("{b:02x}")).collect();
        Ok(had == new.size && hash == new.sha256)
    }
}

#[cfg(test)]
mod tests;
