use axum::body::{to_bytes, Body};
use axum::http::Request;
use tower::ServiceExt;

use super::*;
use crate::Options;

struct App {
    program: Arc<Program>,
    _home: tempfile::TempDir,
}

fn app() -> App {
    let home = tempfile::tempdir().unwrap();
    let options = Options { folder: home.path().into(), news: false, ..Options::default() };
    App { program: Program::new(options, None, false), _home: home }
}

impl App {
    async fn ask(&self, r: Request<Body>) -> (StatusCode, String, axum::http::HeaderMap) {
        let answer = all(self.program.clone()).oneshot(r).await.unwrap();
        let (status, headers) = (answer.status(), answer.headers().clone());
        let body = to_bytes(answer.into_body(), 1 << 24).await.unwrap();
        (status, String::from_utf8_lossy(&body).into_owned(), headers)
    }

    async fn get(&self, path: &str) -> (StatusCode, String, axum::http::HeaderMap) {
        self.ask(Request::get(path).header("host", "localhost:8431").body(Body::empty()).unwrap()).await
    }

    async fn post(&self, path: &str, body: &str) -> (StatusCode, String) {
        let r = Request::post(path)
            .header("host", "localhost:8431")
            .header("origin", "http://localhost:8431")
            .header("content-type", "application/json");
        let (status, text, _) = self.ask(r.body(Body::from(body.to_string())).unwrap()).await;
        (status, text)
    }
}

#[tokio::test]
async fn other_websites_are_turned_away() {
    let app = app();
    let from = |origin: &str, host: &str| {
        Request::post("/program/open")
            .header("host", host)
            .header("origin", origin)
            .header("content-type", "application/json")
    };
    let body = || Body::from(r#"{"what":"demo"}"#);
    for (origin, host) in [
        ("https://evil.example", "localhost:8431"),
        ("http://localhost:9000", "localhost:8431"),
        ("http://evil.example", "evil.example"),
        ("null", "localhost:8431"),
    ] {
        assert_eq!(app.ask(from(origin, host).body(body()).unwrap()).await.0, StatusCode::FORBIDDEN, "{origin} {host}");
    }
    let no_origin = Request::get("/ws").header("host", "localhost:8431").body(Body::empty()).unwrap();
    assert_eq!(app.ask(no_origin).await.0, StatusCode::FORBIDDEN);
    assert_eq!(app.program.now(), None);
}

#[tokio::test]
async fn pages_and_their_rules() {
    let app = app();
    assert_eq!(app.get("/").await.0, StatusCode::SEE_OTHER); // nothing open yet
    assert_eq!(app.post("/program/open", r#"{"what":"demo"}"#).await.0, StatusCode::OK);
    let (status, html, headers) = app.get("/").await;
    assert!(status == StatusCode::OK && html.contains("<title>Tidemark</title>") && !html.contains("data-desktop"));
    let rules = headers["content-security-policy"].to_str().unwrap();
    assert!(rules.contains("connect-src 'self' ws://localhost:8431") && !rules.contains("unsafe"));
    let (_, _, headers) = app.get("/ui/indicators/worker.js").await;
    assert_eq!(headers["content-security-policy"], "default-src 'none'; script-src 'self' 'unsafe-eval'");
    for outside in ["/ui/../Cargo.toml", "/ui/..%2FCargo.toml", "/ui/nothing.js"] {
        assert_eq!(app.get(outside).await.0, StatusCode::NOT_FOUND, "{outside}");
    }
    app.program.close().await;
}

#[tokio::test]
async fn the_login_never_comes_back() {
    let app = app();
    assert!(app.post("/program/open", r#"{"what":"live"}"#).await.1.contains("Still empty"));
    let login = r#"{"user":"me","password":"hunter2","system_name":"S","url":"a.example:443","app_name":"abcd","app_version":"1.0"}"#;
    let (status, text) = app.post("/program/login", login).await;
    assert!(status == StatusCode::OK && text.contains(r#""filled":true"#) && !text.contains("hunter2"));
    assert!(!app.get("/program/state").await.1.contains("hunter2"));
    assert_eq!(app.program.first_page().await, "/start");
}

#[tokio::test]
async fn the_journal_and_recordings() {
    let app = app();
    assert_eq!(
        app.post("/journal", r#"{"put":{"id":"a","n":1}}"#).await,
        (StatusCode::OK, r#"[{"id":"a","n":1}]"#.into())
    );
    let (status, text) = app.post("/journal", r#"{"put":{"n":1}}"#).await;
    assert!(status == StatusCode::BAD_REQUEST && text.contains("error"));
    assert_eq!(app.get("/journal").await.1, r#"[{"id":"a","n":1}]"#);
    assert_eq!(app.get("/recordings").await.1, "[]");
    assert_eq!(app.get("/recording?of=../x&hour=1").await.0, StatusCode::NOT_FOUND);
    assert_eq!(app.get("/recording?of=x").await.0, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn settings_are_kept() {
    let app = app();
    assert_eq!(app.post("/program/open", r#"{"what":"demo"}"#).await.0, StatusCode::OK);
    assert!(app.get("/").await.1.contains(r#"<script id="saved" type="application/json">{}</script>"#));
    assert_eq!(app.post("/settings?kind=state", r#"{"note":"</script>"}"#).await.0, StatusCode::OK);
    let inside = r#"type="application/json">{"state":{"note":"\u003c/script>"}}</script>"#;
    assert!(app.get("/").await.1.contains(inside));
    assert_eq!(app.post("/settings?kind=login", "{}").await.0, StatusCode::BAD_REQUEST);
    app.program.close().await;
}
