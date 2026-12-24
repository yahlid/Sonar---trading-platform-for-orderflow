//! Saves the live market to disk, minute by minute, so it can be replayed later.

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

use flate2::write::GzEncoder;
use flate2::Compression;
use serde::Serialize;

use super::recordings::{merge, read_bars, About, Piece};
use super::Problem;
use crate::market::{Bar, Market};
use crate::time::{Ms, HOUR, MINUTE, SECOND};

/// Recording stops when less disk space than this is left.
const SPARE: u64 = 2_000_000_000;

pub struct Recorder {
    pub folder: PathBuf,
    pub note: String,
    on: bool,
    simulated: bool,
    spare: u64,
    /// The market being saved, the last minute that is on disk, and which load its minutes are from.
    market: Option<u64>,
    done: Ms,
    epoch: Option<u64>,
    /// Every invented market is its own recording.
    run: String,
}

/// What to write. Made while the market is locked, written later without holding anything up.
pub struct Job {
    home: PathBuf,
    about: About,
    pieces: Vec<Piece>,
    /// The days before, once after each load.
    bars: Option<Vec<Bar>>,
    spare: u64,
}

impl Recorder {
    pub fn new(folder: PathBuf, on: bool, simulated: bool) -> Self {
        Self {
            folder,
            note: String::new(),
            on,
            simulated,
            spare: SPARE,
            market: None,
            done: 0,
            epoch: None,
            run: String::new(),
        }
    }

    pub fn stop(&mut self, why: &Problem) {
        log::error!("recording stopped: {why}");
        self.on = false;
        self.note = format!("Recording stopped: {why}");
    }

    /// Minutes that are complete and not saved yet, with two seconds of patience for late trades.
    /// `everything` also takes the running minute, before closing.
    pub fn due(&mut self, m: &Market, now: Ms, everything: bool) -> Option<Job> {
        if !self.on {
            return None;
        }
        if self.market != Some(m.id) {
            self.market = Some(m.id);
            self.done = 0;
            self.epoch = None;
            self.run =
                if self.simulated { chrono::Local::now().format("-%Y%m%d-%H%M%S").to_string() } else { String::new() };
        }
        let pieces = self.pieces(m, now, everything);
        let new_bars = self.epoch != Some(m.epoch) && !m.minutes.is_empty();
        if pieces.is_empty() && !new_bars {
            return None;
        }
        self.epoch = if new_bars { Some(m.epoch) } else { self.epoch };
        let bars = new_bars.then(|| m.minutes.clone());
        Some(Job { home: self.home(&m.contract), about: self.about(m), pieces, bars, spare: self.spare })
    }

    fn pieces(&mut self, m: &Market, now: Ms, everything: bool) -> Vec<Piece> {
        let finished = |t: Ms| everything || t + MINUTE + 2 * SECOND <= now;
        let mut out: Vec<Piece> = m
            .history
            .minutes()
            .iter()
            .skip_while(|b| b.ms <= self.done)
            .filter(|b| !b.rows.is_empty() && finished(b.ms))
            .map(|b| Piece { t: b.ms, base: b.base.clone(), rows: b.rows.clone(), trades: vec![], events: vec![] })
            .collect();
        let Some(first) = out.first() else { return out };
        // trades from before the app was opened are not recorded: they may already be there from last time
        let from = if self.done > 0 { first.t } else { first.rows[0].ms };
        let minute = |ms: Ms| ms.div_euclid(MINUTE) * MINUTE;
        let recent = m.trades.iter().rev().take_while(|t| t.ms >= from - 5 * SECOND).count();
        for t in m.trades.iter().skip(m.trades.len() - recent).filter(|t| t.ms >= from) {
            if let Ok(i) = out.binary_search_by_key(&minute(t.ms), |p| p.t) {
                out[i].trades.push(*t);
            }
        }
        let events = m.orders.events();
        let recent = events.iter().rev().take_while(|e| e.said >= from).count();
        for e in events.iter().skip(events.len() - recent) {
            if let Ok(i) = out.binary_search_by_key(&minute(e.said), |p| p.t) {
                out[i].events.push(e.clone());
            }
        }
        self.done = out.last().map_or(self.done, |p| p.t);
        out
    }

    fn home(&self, contract: &str) -> PathBuf {
        let name: String = contract.chars().filter(char::is_ascii_alphanumeric).collect();
        self.folder.join(format!("{}{name}{}", if self.simulated { "simulated-" } else { "" }, self.run))
    }

    fn about(&self, m: &Market) -> About {
        let s = m.symbol;
        About {
            root: s.root.to_string(),
            contract: m.contract.clone(),
            tick: s.tick,
            day: s.day,
            big: s.big,
            simulated: self.simulated,
        }
    }
}

impl Job {
    pub fn write(self) -> Result<(), Problem> {
        fs::create_dir_all(&self.home)?;
        if fs4::available_space(&self.home)? < self.spare {
            return Err("the disk is almost full".into());
        }
        let about = self.home.join("about.json");
        if !about.exists() {
            fs::write(about, serde_json::to_vec(&self.about).map_err(|e| Problem::Wrong(e.to_string()))?)?;
        }
        self.write_bars()?;
        for p in &self.pieces {
            let mut gz = GzEncoder::new(Vec::new(), Compression::new(5));
            serde_json::to_writer(&mut gz, p).map_err(|e| Problem::Wrong(e.to_string()))?;
            append(&self.home.join(format!("{}.gz", p.t.div_euclid(HOUR))), &gz.finish()?)?;
        }
        Ok(())
    }

    fn write_bars(&self) -> Result<(), Problem> {
        let own = self.pieces.iter().filter_map(minute_bar);
        let path = self.home.join("bars.jsonl");
        let Some(days) = &self.bars else { return append(&path, &lines(own)) };
        // days of history: merge with what is there instead of repeating it
        let all = merge(read_bars(&self.home)?.into_iter().chain(days.iter().copied()).chain(own));
        let new = self.home.join("bars.new");
        fs::write(&new, lines(all))?;
        Ok(fs::rename(new, path)?)
    }
}

fn lines<T: Serialize>(rows: impl IntoIterator<Item = T>) -> Vec<u8> {
    let mut out = Vec::new();
    for row in rows {
        if serde_json::to_writer(&mut out, &row).is_ok() {
            out.push(b'\n');
        }
    }
    out
}

fn append(path: &Path, data: &[u8]) -> Result<(), Problem> {
    Ok(OpenOptions::new().create(true).append(true).open(path)?.write_all(data)?)
}

fn minute_bar(p: &Piece) -> Option<Bar> {
    let (first, last) = (p.trades.first()?, p.trades.last()?);
    let prices = || p.trades.iter().map(|t| t.price);
    let volume = |side: fn(i8) -> bool| p.trades.iter().filter(|t| side(t.side)).map(|t| i64::from(t.size)).sum();
    Some(Bar {
        ms: p.t,
        open: first.price,
        high: prices().max()?,
        low: prices().min()?,
        close: last.price,
        volume: volume(|_| true),
        bought: volume(|s| s > 0),
        sold: volume(|s| s < 0),
    })
}

#[cfg(test)]
mod tests;
