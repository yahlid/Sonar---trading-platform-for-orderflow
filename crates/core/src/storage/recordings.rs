//! Recordings on disk, and how to read them. Every contract has its own folder:
//!
//!   about.json         market, tick size, simulated or real
//!   bars.jsonl         1-minute bars, one per line
//!   <UTC hour>.gz      one compressed piece per minute: order changes, trades and events
//!
//! A piece is only ever added at the end, so a crash can lose the last minute but never damages the rest.

use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{self, BufRead, BufReader, ErrorKind, Read};
use std::path::Path;

use flate2::bufread::GzDecoder;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

use crate::market::{Bar, BookMinute, BookRow, Trade};
use crate::orders::Event;
use crate::time::Ms;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct About {
    pub root: String,
    pub contract: String,
    pub tick: f64,
    pub day: [i32; 2],
    pub big: i32,
    pub simulated: bool,
}

/// One recorded minute.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Piece {
    pub t: Ms,
    pub base: Vec<i32>,
    pub rows: Vec<BookRow>,
    pub trades: Vec<Trade>,
    pub events: Vec<Event>,
}

/// A recording in the list of the page.
#[derive(Debug, Serialize)]
pub struct Recording {
    #[serde(flatten)]
    pub about: About,
    pub id: String,
    pub hours: Vec<i64>,
    pub bytes: u64,
}

/// Some hours of a recording, in the form the page also gets live data in.
#[derive(Debug, Serialize)]
pub struct Session {
    #[serde(flatten)]
    pub about: About,
    pub minutes: Vec<Bar>,
    pub trades: Vec<Trade>,
    pub book: Vec<BookMinute>,
    pub events: Vec<Event>,
}

/// Only the trades and events, for the signal check. The order book is skipped while reading.
#[derive(Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Marks {
    pub trades: Vec<Trade>,
    pub events: Vec<Event>,
}

pub fn list(folder: &Path) -> Vec<Recording> {
    let Ok(entries) = fs::read_dir(folder) else { return Vec::new() };
    let mut out: Vec<Recording> = entries.flatten().filter_map(|e| recording(&e.path())).collect();
    out.sort_by(|a, b| a.id.cmp(&b.id));
    out
}

fn recording(home: &Path) -> Option<Recording> {
    let about = serde_json::from_slice(&fs::read(home.join("about.json")).ok()?).ok()?;
    let mut files = BTreeMap::new();
    for f in fs::read_dir(home).ok()?.flatten() {
        let hour = f.file_name().to_str().and_then(|n| n.strip_suffix(".gz")?.parse::<i64>().ok());
        if let (Some(hour), Ok(info)) = (hour, f.metadata()) {
            files.insert(hour, info.len());
        }
    }
    let id = home.file_name()?.to_str()?.to_string();
    (!files.is_empty()).then(|| Recording {
        about,
        id,
        bytes: files.values().sum(),
        hours: files.into_keys().collect(),
    })
}

/// Every complete piece of an hour. A cut-off last one is skipped.
fn pieces<T: DeserializeOwned>(path: &Path) -> Vec<T> {
    let raw = fs::read(path).unwrap_or_default();
    let (mut rest, mut out, mut text) = (&raw[..], Vec::with_capacity(60), Vec::new());
    while !rest.is_empty() {
        let mut one = GzDecoder::new(rest);
        text.clear();
        if one.read_to_end(&mut text).is_err() {
            break;
        }
        let Ok(piece) = serde_json::from_slice(&text) else { break };
        out.push(piece);
        rest = one.into_inner();
    }
    out
}

/// The hours of one recording, each read on its own thread. Names are only taken from our own list, so a name
/// from outside cannot lead anywhere else.
fn read<T: DeserializeOwned + Send>(folder: &Path, name: &str, hour: i64, count: i64) -> Option<(Recording, Vec<T>)> {
    let found = list(folder).into_iter().find(|r| r.id == name)?;
    let files: Vec<_> = (hour..hour + count)
        .filter(|h| found.hours.contains(h))
        .map(|h| folder.join(name).join(format!("{h}.gz")))
        .collect();
    let all = std::thread::scope(|s| {
        let readers: Vec<_> = files.iter().map(|f| s.spawn(|| pieces(f))).collect();
        readers.into_iter().flat_map(|r| r.join().unwrap_or_default()).collect()
    });
    Some((found, all))
}

/// None if there is no such recording, or nothing in those hours.
pub fn load(folder: &Path, name: &str, hour: i64, count: i64) -> Option<Session> {
    let (found, mut pieces) = read::<Piece>(folder, name, hour, count)?;
    pieces.retain(|p| !p.rows.is_empty());
    if pieces.is_empty() {
        return None;
    }
    let mut marks = Marks::default();
    for p in &mut pieces {
        marks.trades.append(&mut p.trades);
        marks.events.append(&mut p.events);
    }
    marks.sort();
    let minutes = merge(read_bars(&folder.join(name)).unwrap_or_default());
    Some(Session { about: found.about, minutes, trades: marks.trades, book: stitch(pieces), events: marks.events })
}

pub fn load_marks(folder: &Path, name: &str, hour: i64, count: i64) -> Option<Marks> {
    let (_, pieces) = read::<Marks>(folder, name, hour, count)?;
    let mut all = Marks::default();
    for mut p in pieces {
        all.trades.append(&mut p.trades);
        all.events.append(&mut p.events);
    }
    all.sort();
    Some(all)
}

impl Marks {
    fn sort(&mut self) {
        self.trades.sort_by_key(|t| t.ms);
        self.events.sort_by_key(|e| e.said);
    }
}

pub fn read_bars(home: &Path) -> io::Result<Vec<Bar>> {
    match File::open(home.join("bars.jsonl")) {
        Ok(f) => {
            Ok(BufReader::new(f).lines().map_while(Result::ok).filter_map(|l| serde_json::from_str(&l).ok()).collect())
        }
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(Vec::new()),
        Err(e) => Err(e),
    }
}

/// One bar per minute, oldest first. If a minute was saved more than once, the most complete one counts.
pub fn merge(bars: impl IntoIterator<Item = Bar>) -> Vec<Bar> {
    let mut best: BTreeMap<Ms, Bar> = BTreeMap::new();
    for b in bars {
        best.entry(b.ms).and_modify(|old| *old = if b.volume >= old.volume { b } else { *old }).or_insert(b);
    }
    best.into_values().collect()
}

/// Makes one continuous history. Where the app was closed in between, the first new row clears what was left.
fn stitch(mut pieces: Vec<Piece>) -> Vec<BookMinute> {
    use crate::market::pairs;
    pieces.sort_by_key(|p| (p.t, p.rows[0].ms));
    let mut out: Vec<BookMinute> = Vec::new();
    let mut state: BTreeMap<i32, i32> = pieces.first().map(|p| pairs(&p.base).collect()).unwrap_or_default();
    for mut p in pieces {
        let base: BTreeMap<i32, i32> = pairs(&p.base).collect();
        if base != state {
            let gone = state.keys().filter(|q| !base.contains_key(q)).map(|&q| (q, 0));
            let mut fix: BTreeMap<i32, i32> = gone.collect();
            fix.extend(base.iter().filter(|(q, s)| state.get(q) != Some(s)));
            fix.extend(pairs(&p.rows[0].change));
            p.rows[0].change = fix.into_iter().flat_map(|(q, s)| [q, s]).collect();
        }
        let begins = state.iter().flat_map(|(&q, &s)| [q, s]).collect();
        for (q, s) in p.rows.iter().flat_map(|r| pairs(&r.change)) {
            if s == 0 {
                state.remove(&q);
            } else {
                state.insert(q, s);
            }
        }
        match out.last_mut().filter(|last| last.ms == p.t) {
            Some(last) => last.rows.append(&mut p.rows),
            None => out.push(BookMinute { ms: p.t, base: begins, rows: p.rows }),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn piece(t: Ms, base: &[i32], rows: &[(Ms, &[i32])]) -> Piece {
        let row = |&(ms, change): &(Ms, &[i32])| BookRow { ms, change: change.to_vec(), bid: None, ask: Some(7) };
        Piece { t, base: base.to_vec(), rows: rows.iter().map(row).collect(), trades: vec![], events: vec![] }
    }

    #[test]
    fn closing_and_opening_the_app() {
        let a = piece(60_000, &[5, 1, 7, 3], &[(60_100, &[5, 2])]);
        let b = piece(60_000, &[7, 4], &[(90_000, &[]), (90_100, &[])]);
        let c = piece(120_000, &[7, 4], &[(120_100, &[8, 1])]);
        let out = stitch(vec![c, b, a]);
        assert_eq!(out.iter().map(|m| m.rows.len()).collect::<Vec<_>>(), [3, 1]);
        assert_eq!(out[0].rows[1].change, [5, 0, 7, 4]); // what was left is cleared
        let mut end: BTreeMap<i32, i32> = crate::market::pairs(&out[1].base).collect();
        end.extend(crate::market::pairs(&out[1].rows[0].change));
        assert_eq!(end, BTreeMap::from([(7, 4), (8, 1)]));
    }

    #[test]
    fn the_most_complete_minute_counts() {
        let bar = |ms, volume| Bar { ms, open: 1, high: 1, low: 1, close: 1, volume, bought: 0, sold: 0 };
        assert_eq!(merge([bar(2, 5), bar(1, 9), bar(2, 3), bar(1, 9)]), [bar(1, 9), bar(2, 5)]);
    }
}
