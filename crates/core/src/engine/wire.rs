//! What the pages receive. The names here are the ones `pages/` reads.

use std::collections::VecDeque;

use serde::Serialize;

use super::{stale, Text};
use crate::market::{Bar, BookMinute, BookRow, Market, PriceSize, Status, Trade, SYMBOLS};
use crate::news::{Calendar, Release};
use crate::orders::Event;
use crate::time::{Ms, SECOND};

/// Prices of the order book the DOM shows on each side.
const LADDER: usize = 60;

/// How things are now. Part of every message about the market.
#[derive(Serialize)]
struct Head {
    ms: Ms,
    status: Status,
    note: String,
    bids: Vec<PriceSize>,
    asks: Vec<PriceSize>,
}

#[derive(Serialize)]
struct Everything<'a> {
    #[serde(rename = "type")]
    kind: &'static str,
    #[serde(flatten)]
    head: Head,
    root: &'a str,
    contract: &'a str,
    run: &'a str,
    tick: f64,
    symbols: [&'static str; SYMBOLS.len()],
    day: [i32; 2],
    big: i32,
    minutes: &'a [Bar],
    trades: &'a VecDeque<Trade>,
    book: &'a VecDeque<BookMinute>,
    events: &'a VecDeque<Event>,
}

#[derive(Serialize)]
struct Update<'a> {
    #[serde(rename = "type")]
    kind: &'static str,
    #[serde(flatten)]
    head: Head,
    trades: Vec<Trade>,
    book: Option<&'a BookRow>,
    events: Vec<Event>,
}

#[derive(Serialize)]
struct News<'a> {
    #[serde(rename = "type")]
    kind: &'static str,
    note: &'a str,
    events: &'a [Release],
}

fn text(message: &impl Serialize) -> Text {
    serde_json::to_string(message).unwrap_or_default().into()
}

fn head(m: &mut Market, now: Ms, recording: &str) -> Head {
    let (bids, asks) = m.book.top(LADDER);
    let (status, note) = match stale(m, now) {
        Some(silent) => {
            let seconds = silent / SECOND;
            let note = format!("nothing received for {seconds} s. Prices may be old, or the market is closed");
            (Status::Stale, note)
        }
        None if m.note.is_empty() => (m.status, recording.to_string()),
        None => (m.status, m.note.clone()),
    };
    Head { ms: m.clock.at(now), status, note, bids, asks }
}

pub fn everything(m: &mut Market, now: Ms, recording: &str) -> Text {
    let head = head(m, now, recording);
    text(&Everything {
        kind: "init",
        head,
        root: m.symbol.root,
        contract: &m.contract,
        run: &m.run,
        tick: m.symbol.tick,
        symbols: SYMBOLS.each_ref().map(|s| s.root),
        day: m.symbol.day,
        big: m.symbol.big,
        minutes: &m.minutes,
        trades: &m.trades,
        book: m.history.minutes(),
        events: m.orders.events(),
    })
}

/// What is new since the last update.
pub fn update(m: &mut Market, now: Ms, recording: &str, book: Option<&BookRow>) -> Text {
    let head = head(m, now, recording);
    text(&Update { kind: "update", head, trades: m.take_unsent(), book, events: m.orders.take_unsent() })
}

pub fn news(c: &Calendar) -> Text {
    text(&News { kind: "news", note: &c.note, events: &c.events })
}
