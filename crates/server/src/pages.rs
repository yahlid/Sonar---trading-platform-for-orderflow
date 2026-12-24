//! The files of `ui/`. They are packed into the program; while developing they are read from the disk, so a change
//! shows after a reload.

use std::borrow::Cow;

use axum::extract::Path;
use axum::http::header::CONTENT_TYPE;
use axum::http::StatusCode;
use axum::response::{Html, IntoResponse, Response};
use serde_json::{Map, Value};

type Bytes = Cow<'static, [u8]>;

#[cfg(not(debug_assertions))]
fn file(path: &str) -> Option<Bytes> {
    static UI: include_dir::Dir = include_dir::include_dir!("$CARGO_MANIFEST_DIR/../../ui");
    UI.get_file(path).map(|f| f.contents().into())
}

#[cfg(debug_assertions)]
use include_dir as _; // only the finished program carries the pages inside

#[cfg(debug_assertions)]
fn file(path: &str) -> Option<Bytes> {
    let inside = std::path::Path::new(path).components().all(|c| matches!(c, std::path::Component::Normal(_)));
    let ui = std::path::Path::new(concat!(env!("CARGO_MANIFEST_DIR"), "/../../ui"));
    inside.then(|| std::fs::read(ui.join(path)).ok()).flatten().map(Cow::Owned)
}

fn kind(path: &str) -> &'static str {
    match path.rsplit('.').next() {
        Some("html") => "text/html; charset=utf-8",
        Some("js") => "text/javascript; charset=utf-8",
        Some("css") => "text/css; charset=utf-8",
        Some("woff2") => "font/woff2",
        _ => "application/octet-stream",
    }
}

pub async fn ui(Path(path): Path<String>) -> Response {
    match file(&path) {
        Some(data) => ([(CONTENT_TYPE, kind(&path))], data.into_owned()).into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

/// A whole page. Inside the program's own window it is marked, so that it asks the program to save files.
pub fn page(name: &str, in_window: bool) -> Html<String> {
    let html = file(name).map(|f| String::from_utf8_lossy(&f).into_owned()).unwrap_or_default();
    Html(if in_window { html.replacen("<html ", "<html data-desktop ", 1) } else { html })
}

/// The charts, with the settings already inside: the page needs them before it can draw anything.
pub fn charts(in_window: bool, settings: Map<String, Value>) -> Html<String> {
    const EMPTY: &str = r#"type="application/json">{}<"#;
    let Html(html) = page("index.html", in_window);
    let settings = Value::from(settings).to_string().replace('<', "\\u003c"); // nothing in them can end the script tag
    Html(html.replacen(EMPTY, &format!(r#"type="application/json">{settings}<"#), 1))
}
