//! All addresses:
//!
//!   GET  /  /start  /ui/…                       the pages
//!   GET  /ws                                    live data
//!   GET  /recordings  /recording                saved sessions
//!   GET  /journal            POST /journal      the trades you wrote down
//!                            POST /settings     how you set up the pages; GET / has it inside
//!   GET  /program/state      POST /program/…    the program around the pages

mod files;
mod live;
mod program;

use std::sync::Arc;

use axum::extract::{DefaultBodyLimit, State};
use axum::http::StatusCode;
use axum::middleware::from_fn;
use axum::response::{IntoResponse, Redirect, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use flowdex_core::storage::{Problem, Settings};
use serde_json::json;

use crate::guard::local_only;
use crate::pages;
use crate::program::Program;

type Shared = State<Arc<Program>>;

/// A problem, as the page shows it.
pub struct Failed(Problem);

impl<T: Into<Problem>> From<T> for Failed {
    fn from(e: T) -> Self {
        Self(e.into())
    }
}

impl IntoResponse for Failed {
    fn into_response(self) -> Response {
        let code = match self.0 {
            Problem::Disk(_) => StatusCode::INTERNAL_SERVER_ERROR,
            Problem::Wrong(_) => StatusCode::BAD_REQUEST,
        };
        log::warn!("{}", self.0);
        (code, Json(json!({ "error": self.0.to_string() }))).into_response()
    }
}

/// Runs work with files on a thread that nobody else waits for.
async fn with_files<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> Result<T, Failed> {
    tokio::task::spawn_blocking(work).await.map_err(|_| Failed("It failed unexpectedly.".into()))
}

pub fn all(p: Arc<Program>) -> Router {
    Router::new()
        .route("/", get(chart))
        .route("/start", get(start))
        .route("/ui/{*path}", get(pages::ui))
        .route("/ws", get(live::socket))
        .route("/recordings", get(files::recordings))
        .route("/recording", get(files::recording))
        .route("/journal", get(files::journal).post(files::change_journal))
        .route("/settings", post(files::change_settings).layer(DefaultBodyLimit::max(16 << 20)))
        .route("/program/state", get(program::state))
        .route("/program/open", post(program::open))
        .route("/program/login", post(program::login))
        .route("/program/check", post(program::check))
        .route("/program/update", post(program::update))
        .route("/program/folder", post(program::folder))
        .route("/program/title", post(program::title))
        .route("/program/notify", post(program::notify))
        .route("/program/save", post(program::save).layer(DefaultBodyLimit::max(64 << 20)))
        .layer(from_fn(local_only))
        .with_state(p)
}

/// The charts, or the start page when nothing is open yet.
async fn chart(State(p): Shared) -> Result<Response, Failed> {
    if p.engine().is_none() {
        return Ok(Redirect::to("/start").into_response());
    }
    let settings = Settings::new(p.home());
    let settings = with_files(move || settings.read()).await?;
    Ok(pages::charts(p.desktop.is_some(), settings).into_response())
}

async fn start(State(p): Shared) -> impl IntoResponse {
    pages::page("start.html", p.desktop.is_some())
}

#[cfg(test)]
mod tests;
