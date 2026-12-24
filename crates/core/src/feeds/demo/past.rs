use chrono::{DateTime, Datelike, Timelike, Weekday};

use super::Simulator;
use crate::market::{Bar, Price};
use crate::time::{Ms, DAY, MINUTE};

const DAYS: Ms = 12;

/// Minutes of the days before, ending at the price the market starts with.
pub fn minutes(s: &mut Simulator, end: Ms) -> Vec<Bar> {
    let last = end / MINUTE * MINUTE;
    let (mut price, mut bars) = (0, Vec::new());
    let wild = if s.thick < 0.5 { 2.6 } else { 1. };
    for ms in (last - DAYS * DAY..=last).step_by(MINUTE as usize) {
        let Some(hour) = trading_hour(ms) else { continue };
        let busy = if (14.5..21.).contains(&hour) { 2.6 } else { 1. };
        let path = walk(s, price, 2.6 * busy * wild);
        price = path[path.len() - 1];
        let volume = (s.dice.between(150., 420.) * busy * s.pace) as i64;
        let tilt = 0.5 + f64::from(price - path[0]) * 0.01 * s.thick + s.dice.gauss(0., 0.06);
        let bought = (volume as f64 * tilt.clamp(0.2, 0.8)) as i64;
        bars.push(Bar {
            ms,
            open: path[0],
            high: path.iter().copied().max().unwrap_or(price),
            low: path.iter().copied().min().unwrap_or(price),
            close: price,
            volume,
            bought,
            sold: volume - bought,
        });
    }
    let shift = s.best_bid() - price;
    for b in &mut bars {
        for p in [&mut b.open, &mut b.high, &mut b.low, &mut b.close] {
            *p += shift;
        }
    }
    bars
}

fn walk(s: &mut Simulator, from: Price, step: f64) -> [Price; 7] {
    let mut path = [from; 7];
    for i in 1..path.len() {
        path[i] = path[i - 1] + s.dice.gauss(-f64::from(from) * 0.0004, step).round() as Price;
    }
    path
}

/// The hour in UTC, or None while the market is closed.
fn trading_hour(ms: Ms) -> Option<f64> {
    let at = DateTime::from_timestamp_millis(ms)?;
    let hour = f64::from(at.hour()) + f64::from(at.minute()) / 60.;
    let closed = match at.weekday() {
        Weekday::Sat => true,
        Weekday::Sun => hour < 23.,
        Weekday::Fri => hour >= 22.,
        _ => (22. ..23.).contains(&hour),
    };
    (!closed).then_some(hour)
}
