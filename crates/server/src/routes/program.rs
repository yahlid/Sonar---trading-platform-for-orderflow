//! The program around the pages: what is open, the login, updates, and saving files.

use std::convert::Infallible;

use axum::body::{Body, Bytes};
use axum::extract::{Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use flowdex_core::feeds::rithmic;
use flowdex_core::market::SYMBOLS;
use flowdex_core::storage::{self, Shown, Typed};
use futures_util::stream;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tokio::sync::mpsc::unbounded_channel;

use super::{with_files, Failed, Shared};
use crate::program::Kind;

/// What the start page shows. The password is never part of it.
#[derive(Serialize)]
pub struct Overview {
    #[serde(flatten)]
    login: Shown,
    now: Option<Kind>,
}

pub async fn state(State(p): Shared) -> Json<Overview> {
    Json(Overview { login: p.login.shown(), now: p.now() })
}

#[derive(Deserialize)]
pub struct Open {
    what: Kind,
}

pub async fn open(State(p): Shared, Json(o): Json<Open>) -> Result<Json<Value>, Failed> {
    p.open(o.what).await?;
    Ok(Json(json!({ "url": "/" })))
}

pub async fn login(State(p): Shared, Json(typed): Json<Typed>) -> Result<Json<Overview>, Failed> {
    p.login.write(&typed)?;
    Ok(state(State(p)).await)
}

/// The connection check, line by line as it goes.
pub async fn check(State(p): Shared) -> Response {
    let (say, lines) = unbounded_channel();
    if p.now() == Some(Kind::Live) {
        let _ = say
            .send("Live data is open now, so the login works. To check again, open the simulated market first.".into());
    } else {
        match p.login.read() {
            Ok((login, _)) => {
                tokio::spawn(async move { rithmic::check(&login, &SYMBOLS[0], say).await });
            }
            Err(e) => {
                let _ = say.send(e.to_string());
            }
        }
    }
    let text = stream::unfold(lines, |mut lines| async { lines.recv().await.map(|l| (Ok::<_, Infallible>(l), lines)) });
    ([("content-type", "text/plain; charset=utf-8")], Body::from_stream(text)).into_response()
}

#[derive(Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Wish {
    #[default]
    Nothing,
    Look,
    Get,
}

#[derive(Deserialize)]
pub struct Update {
    #[serde(default)]
    what: Wish,
}

pub async fn update(State(p): Shared, Json(u): Json<Update>) -> Response {
    let Some(updates) = &p.updates else { return StatusCode::NOT_FOUND.into_response() };
    match u.what {
        Wish::Look => updates.look().await,
        Wish::Get => {
            p.update();
            tokio::task::yield_now().await; // it has started, so the answer says so
        }
        Wish::Nothing => {}
    }
    Json(updates.state()).into_response()
}

pub async fn folder(State(p): Shared) -> Json<Value> {
    if let Some(d) = &p.desktop {
        d.show_folder(&p.options.folder);
    }
    Json(json!({}))
}

#[derive(Deserialize)]
pub struct Title {
    light: bool,
}

pub async fn title(State(p): Shared, Json(t): Json<Title>) -> Json<Value> {
    if let Some(d) = &p.desktop {
        d.title(t.light);
    }
    Json(json!({}))
}

#[derive(Deserialize)]
pub struct Notice {
    title: String,
    #[serde(default)]
    text: String,
}

pub async fn notify(State(p): Shared, Json(n): Json<Notice>) -> Json<Value> {
    let short = |s: &str, most| s.chars().take(most).collect::<String>();
    if let Some(d) = &p.desktop {
        d.notify(&short(&n.title, 60), &short(&n.text, 250));
    }
    Json(json!({}))
}

#[derive(Deserialize)]
pub struct Named {
    name: String,
}

/// Saves a picture, table or workspace where the browser would: in Downloads.
pub async fn save(Query(q): Query<Named>, data: Bytes) -> Result<Json<Value>, Failed> {
    let folder = dirs::download_dir().or_else(|| dirs::home_dir().map(|h| h.join("Downloads")));
    let folder = folder.ok_or("Windows did not say where your Downloads folder is.")?;
    let path = with_files(move || storage::save(&folder, &q.name, &data)).await??;
    Ok(Json(json!({ "name": path.file_name().map(|n| n.to_string_lossy()) })))
}
