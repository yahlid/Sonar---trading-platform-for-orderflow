//! Economic calendar: this week's scheduled releases from Forex Factory's public weekly file.

use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use chrono::DateTime;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::sync::watch;

use crate::net;
use crate::time::{self, Ms, MINUTE};

const URL: &str = "https://nfs.faireconomy.media/ff_calendar_thisweek.json";
/// The file changes rarely; be a polite guest.
const REFRESH: Ms = 4 * 60 * MINUTE;
const RETRY: Ms = 30 * MINUTE;

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Release {
    #[serde(rename = "t")]
    pub ms: Ms,
    pub title: String,
    pub country: String,
    pub impact: String,
    pub forecast: String,
    pub previous: String,
    pub actual: String,
}

#[derive(Clone, Debug, Default, Serialize)]
pub struct Calendar {
    pub note: String,
    pub events: Vec<Release>,
}

/// The last download, kept so that opening Tidemark often does not download often.
#[derive(Serialize, Deserialize)]
struct Cache {
    /// Seconds since 1970.
    at: f64,
    rows: Value,
}

fn text(row: &Value, key: &str, most: usize) -> String {
    let s = match row.get(key) {
        Some(Value::String(s)) => s.clone(),
        Some(Value::Number(n)) => n.to_string(),
        _ => String::new(),
    };
    s.chars().take(most).collect()
}

/// Rows without a title or a certain time are left out.
pub fn parse(rows: &Value) -> Vec<Release> {
    let release = |r: &Value| {
        let ms = DateTime::parse_from_rfc3339(r.get("date")?.as_str()?).ok()?.timestamp_millis();
        let part = |key| text(r, key, 24);
        Some(Release {
            ms,
            title: text(r, "title", 120),
            country: part("country"),
            impact: part("impact"),
            forecast: part("forecast"),
            previous: part("previous"),
            actual: part("actual"),
        })
        .filter(|r| !r.title.is_empty())
    };
    let mut out: Vec<_> = rows.as_array().into_iter().flatten().filter_map(release).collect();
    out.sort_by_key(|r| r.ms);
    out
}

/// Keeps the calendar up to date. Whoever holds the receiver sees the newest one.
pub fn start(cache: PathBuf, enabled: bool) -> watch::Receiver<Arc<Calendar>> {
    let note = if enabled { "" } else { "Calendar download is off" };
    let (tell, seen) = watch::channel(Arc::new(Calendar { note: note.to_string(), events: Vec::new() }));
    if enabled {
        tokio::spawn(run(cache, tell));
    }
    seen
}

async fn run(cache: PathBuf, tell: watch::Sender<Arc<Calendar>>) {
    let mut wait = 0;
    if let Some(saved) = tokio::fs::read(&cache).await.ok().and_then(|raw| serde_json::from_slice::<Cache>(&raw).ok()) {
        let age = time::now() - (saved.at * 1000.) as Ms;
        wait = (REFRESH - age).clamp(0, REFRESH);
        tell.send_replace(Arc::new(Calendar { note: String::new(), events: parse(&saved.rows) }));
    }
    while !tell.is_closed() {
        tokio::time::sleep(Duration::from_millis(wait as u64)).await;
        wait = match download().await {
            Ok((rows, events)) => {
                keep(&cache, rows).await;
                tell.send_replace(Arc::new(Calendar { note: String::new(), events }));
                REFRESH
            }
            Err(e) => {
                log::warn!("calendar unavailable: {e}");
                let note = "Could not refresh the calendar; retrying in 30 minutes".to_string();
                let events = tell.borrow().events.clone();
                tell.send_replace(Arc::new(Calendar { note, events }));
                RETRY
            }
        };
    }
}

async fn download() -> Result<(Value, Vec<Release>), String> {
    let ask = async { net::client(20)?.get(URL).send().await?.error_for_status()?.json::<Value>().await };
    let rows = ask.await.map_err(|e| e.without_url().to_string())?;
    let events = parse(&rows);
    if events.is_empty() {
        return Err("no events in the file".to_string());
    }
    Ok((rows, events))
}

async fn keep(path: &PathBuf, rows: Value) {
    let saved = Cache { at: time::now() as f64 / 1000., rows };
    if let Err(e) = tokio::fs::write(path, serde_json::to_vec(&saved).unwrap_or_default()).await {
        log::warn!("the calendar could not be kept: {e}");
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn only_complete_rows() {
        let good = json!({"title": "CPI m/m", "country": "USD", "date": "2026-01-05T08:30:00-05:00", "impact": "High", "forecast": "0.3%"});
        let mut later = good.clone();
        later["date"] = json!("Tentative");
        let out = parse(&json!([good, {"title": "no date"}, "junk", later]));
        assert_eq!(out.len(), 1);
        let r = &out[0];
        assert_eq!(
            (r.ms, r.title.as_str(), r.forecast.as_str(), r.previous.as_str()),
            (1_767_619_800_000, "CPI m/m", "0.3%", "")
        );
        assert!(parse(&json!({"error": 1})).is_empty());
    }
}
