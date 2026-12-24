use axum::extract::{Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde_json::{Map, Value};
use tidemark_core::storage::{self, Change, Journal, Recording, Settings};

use super::{with_files, Failed, Shared};

pub async fn recordings(State(p): Shared) -> Result<Json<Vec<Recording>>, Failed> {
    let folder = p.recordings();
    Ok(Json(with_files(move || storage::list(&folder)).await?))
}

#[derive(Deserialize)]
pub struct Wanted {
    #[serde(default)]
    of: String,
    hour: i64,
    #[serde(default = "four")]
    count: i64,
    /// Only trades and events, for the signal check.
    marks: Option<String>,
}

fn four() -> i64 {
    4
}

/// Up to four hours of one recording.
pub async fn recording(State(p): Shared, Query(q): Query<Wanted>) -> Result<Response, Failed> {
    let folder = p.recordings();
    let count = q.count.clamp(1, 4);
    let found = with_files(move || {
        if q.marks.is_some_and(|m| !m.is_empty()) {
            storage::load_marks(&folder, &q.of, q.hour, count).map(|m| serde_json::to_vec(&m))
        } else {
            storage::load(&folder, &q.of, q.hour, count).map(|s| serde_json::to_vec(&s))
        }
    });
    Ok(match found.await? {
        Some(Ok(text)) => ([("content-type", "application/json")], text).into_response(),
        _ => StatusCode::NOT_FOUND.into_response(),
    })
}

pub async fn journal(State(p): Shared) -> Result<Json<Vec<Value>>, Failed> {
    let journal = Journal::new(&p.recordings());
    Ok(Json(with_files(move || journal.read()).await??))
}

pub async fn change_journal(State(p): Shared, Json(change): Json<Change>) -> Result<Json<Vec<Value>>, Failed> {
    static ONE_AT_A_TIME: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    let _turn = ONE_AT_A_TIME.lock().await;
    let journal = Journal::new(&p.recordings());
    Ok(Json(with_files(move || journal.change(change)).await??))
}

/// Two windows may save at the same moment.
static SAVING: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

pub async fn settings(State(p): Shared) -> Result<Json<Map<String, Value>>, Failed> {
    let settings = Settings::new(p.home());
    Ok(Json(with_files(move || settings.read()).await?))
}

#[derive(Deserialize)]
pub struct Kind {
    kind: String,
}

pub async fn change_settings(State(p): Shared, Query(q): Query<Kind>, Json(value): Json<Value>) -> Result<(), Failed> {
    let _turn = SAVING.lock().await;
    let settings = Settings::new(p.home());
    Ok(with_files(move || settings.write(&q.kind, &value)).await??)
}
