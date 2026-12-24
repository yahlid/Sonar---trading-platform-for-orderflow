use std::sync::Arc;

use serde_json::{json, Value};
use tokio::io::AsyncReadExt;
use tokio::net::TcpListener;

use super::*;

/// A pretend GitHub that serves one release.
struct GitHub {
    release: Mutex<Option<Value>>,
    sent: Mutex<Vec<u8>>,
}

impl GitHub {
    fn answer(&self, path: &str) -> (&'static str, Vec<u8>) {
        if path == "/setup.exe" {
            return ("200 OK", self.sent.lock().unwrap().clone());
        }
        match &*self.release.lock().unwrap() {
            Some(r) => ("200 OK", r.to_string().into_bytes()),
            None => ("404 Not Found", Vec::new()),
        }
    }
}

fn hash(data: &[u8]) -> String {
    Sha256::digest(data).iter().map(|b| format!("{b:02x}")).collect()
}

struct Setting {
    github: Arc<GitHub>,
    updates: Updates,
    file: Vec<u8>,
    home: tempfile::TempDir,
    server: tokio::task::JoinHandle<()>,
}

async fn setting() -> Setting {
    let file = b"setup".repeat(60_000);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = format!("http://{}", listener.local_addr().unwrap());
    let release = json!({"tag_name": "v1.10.0", "body": "- Faster\r\n\r\n- Nicer\n", "assets": [{"name": "notes.txt"}, {
        "name": "Tidemark.Setup.exe", "size": file.len(), "digest": format!("sha256:{}", hash(&file)),
        "browser_download_url": format!("{address}/setup.exe")}]});
    let github = Arc::new(GitHub { release: Mutex::new(Some(release)), sent: Mutex::new(file.clone()) });
    let answers = github.clone();
    let server = tokio::spawn(async move {
        while let Ok((mut socket, _)) = listener.accept().await {
            let mut raw = [0; 4096];
            let n = socket.read(&mut raw).await.unwrap_or(0);
            let request = String::from_utf8_lossy(&raw[..n]).to_string();
            let (status, body) = answers.answer(request.split(' ').nth(1).unwrap_or(""));
            let head = format!("HTTP/1.1 {status}\r\ncontent-length: {}\r\nconnection: close\r\n\r\n", body.len());
            let _ = socket.write_all(head.as_bytes()).await;
            let _ = socket.write_all(&body).await;
        }
    });
    let home = tempfile::tempdir().unwrap();
    let about = About { version: "1.9.0".into(), new: vec![] };
    let updates = Updates::new(about, home.path().join("update"), Some(format!("{address}/latest")));
    Setting { github, updates, file, home, server }
}

fn left_behind(s: &Setting) -> usize {
    std::fs::read_dir(s.home.path().join("update")).unwrap().count()
}

#[tokio::test]
async fn downloads_exactly_the_announced_file() {
    let s = setting().await;
    s.updates.look().await;
    let offer = s.updates.state().new.unwrap();
    assert_eq!((offer.version.as_str(), offer.notes), ("1.10.0", vec!["Faster".to_string(), "Nicer".to_string()]));
    assert_eq!(std::fs::read(s.updates.fetch().await.unwrap()).unwrap(), s.file);
    assert!(s.updates.fetch().await.is_none()); // not twice
}

#[tokio::test]
async fn refuses_a_damaged_or_changed_file() {
    let s = setting().await;
    let n = s.file.len();
    for bad in [[&s.file[..n - 5], b"evil!"].concat(), s.file[..n - 1].to_vec(), [&s.file[..], b"x"].concat(), vec![]] {
        *s.github.sent.lock().unwrap() = bad;
        s.updates.look().await;
        assert!(s.updates.fetch().await.is_none());
        assert!(s.updates.state().error.contains("damaged"));
        assert_eq!(left_behind(&s), 0);
    }
    s.github.sent.lock().unwrap().clone_from(&s.file); // and the next try works
    assert!(s.updates.fetch().await.is_some());
}

#[tokio::test]
async fn says_nothing_when_there_is_nothing_newer() {
    let s = setting().await;
    for tag in ["v1.9.0", "v1.8.99", "v0.10.0"] {
        s.github.release.lock().unwrap().as_mut().unwrap()["tag_name"] = json!(tag);
        s.updates.look().await;
        let state = s.updates.state();
        assert!(state.new.is_none() && state.error.is_empty() && state.asked);
    }
    *s.github.release.lock().unwrap() = None;
    s.updates.look().await;
    assert!(s.updates.state().new.is_none() && s.updates.state().error.is_empty());
}

#[tokio::test]
async fn no_internet() {
    let s = setting().await;
    s.server.abort();
    let _ = s.server.await;
    s.updates.look().await;
    assert!(s.updates.state().error.contains("internet") && s.updates.state().new.is_none());
}

#[test]
fn only_a_checkable_file_from_github() {
    let good = "https://github.com/x/y/releases/download/v2/s.exe";
    let ask = |tag: &str, change: Value| {
        let mut asset = json!({"name": "s.exe", "size": 5, "digest": format!("sha256:{}", hash(b"setup")), "browser_download_url": good});
        for (k, v) in change.as_object().unwrap() {
            asset[k] = v.clone();
        }
        let release: Release =
            serde_json::from_value(json!({"tag_name": tag, "body": null, "assets": [asset]})).unwrap();
        newest(&release, "1.0.0", true)
    };
    assert_eq!(ask("v1.10.0", json!({})).unwrap().unwrap().url, good);
    for bad in [
        json!({"digest": null}),
        json!({"digest": "md5:1"}),
        json!({"size": 0}),
        json!({"size": 1u64 << 40}),
        json!({"browser_download_url": "https://github.com.evil.example/s.exe"}),
        json!({"browser_download_url": "http://127.0.0.1/s.exe"}),
        json!({"name": "x.zip"}),
    ] {
        assert!(ask("v1.10.0", bad).is_err());
    }
    assert!(ask("nightly", json!({})).is_err());
}

#[test]
fn the_version_file() {
    let about = About::this();
    assert!(number(&about.version).is_some() && !about.version.starts_with('v'));
    assert!(!about.new.is_empty() && about.new.iter().all(|n| !n.is_empty()));
}
