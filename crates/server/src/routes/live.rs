use std::time::Duration;

use axum::extract::ws::{Message, Utf8Bytes, WebSocket, WebSocketUpgrade};
use axum::extract::State;
use axum::http::StatusCode;
use axum::response::Response;
use serde::Deserialize;
use tidemark_core::engine::Engine;
use tokio::time::timeout;

use super::Shared;

const PATIENCE: Duration = Duration::from_secs(10);

/// The only thing a page can ask for here.
#[derive(Deserialize)]
struct Ask {
    symbol: String,
}

pub async fn socket(State(p): Shared, up: WebSocketUpgrade) -> Result<Response, StatusCode> {
    let engine = p.engine().ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
    Ok(up.on_upgrade(|socket| async move { follow(socket, &engine).await }))
}

/// Passes on everything new until the page, or the market, is closed.
async fn follow(mut socket: WebSocket, engine: &Engine) {
    let mut news = engine.join();
    loop {
        tokio::select! {
            text = news.recv() => {
                let Some(text) = text else { return };
                let message = Message::Text(Utf8Bytes::from(&*text));
                if !matches!(timeout(PATIENCE, socket.send(message)).await, Ok(Ok(()))) {
                    return;
                }
            }
            asked = socket.recv() => match asked {
                Some(Ok(Message::Text(text))) => {
                    if let Ok(ask) = serde_json::from_str::<Ask>(&text) {
                        engine.select(&ask.symbol).await;
                    }
                }
                Some(Ok(_)) => {}
                None | Some(Err(_)) => return,
            }
        }
    }
}
