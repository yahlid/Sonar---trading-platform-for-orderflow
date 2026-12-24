use std::collections::VecDeque;

use super::{Event, Kind, Place};
use crate::time::{Ms, SECOND};

/// A trade and the size change it caused may be reported this far apart.
pub const WAIT: Ms = 700;
/// How far back we look to say how large an order was and how it went.
const LATELY: Ms = 30 * SECOND;

/// Contracts still without a matching trade or size change.
#[derive(Default)]
struct Open(VecDeque<(Ms, i32)>);

impl Open {
    fn add(&mut self, ms: Ms, n: i32) {
        if n > 0 {
            self.0.push_back((ms, n));
        }
    }

    /// Takes up to `n` contracts, the oldest first.
    fn take(&mut self, n: i32) -> i32 {
        let mut took = 0;
        while let Some(first) = self.0.front_mut().filter(|_| took < n) {
            let k = first.1.min(n - took);
            first.1 -= k;
            took += k;
            if first.1 == 0 {
                self.0.pop_front();
            }
        }
        took
    }

    /// The next one that has waited too long.
    fn overdue(&mut self, ms: Ms) -> Option<i32> {
        self.0.pop_front_if(|x| ms - x.0 > WAIT).map(|x| x.1)
    }
}

/// How an order did in the last half minute.
pub struct Lately {
    pub largest: i32,
    pub filled: i32,
    pub pulled: i32,
}

/// Splits every change at one price into filled, pulled and added contracts.
pub struct Level {
    pub place: Place,
    pub since: Ms,
    pub size: i32,
    pub peak: i32,
    pub filled: i32,
    pub pulled: i32,
    /// Contracts that came back after trades here, and the size shown after each refill.
    pub back: i32,
    pub refills: Vec<i32>,
    /// Last trade here.
    pub hit: Option<Ms>,
    /// The size went down but no trade is known yet, and the other way around.
    drops: Open,
    owed: Open,
    /// Largest sizes lately, and (time, filled, pulled) lately.
    tops: VecDeque<(Ms, i32)>,
    log: VecDeque<(Ms, i32, i32)>,
}

impl Level {
    pub fn new(ms: Ms, place: Place, size: i32) -> Self {
        Self {
            place,
            since: ms,
            size,
            peak: size,
            filled: 0,
            pulled: 0,
            back: 0,
            refills: Vec::new(),
            hit: None,
            drops: Open::default(),
            owed: Open::default(),
            tops: VecDeque::from([(ms, size)]),
            log: VecDeque::new(),
        }
    }

    pub fn event(&self, id: u64, kind: Kind, ms: Ms, ended: Ms) -> Event {
        let (price, side) = self.place;
        Event {
            id,
            kind,
            since: self.since,
            said: ms,
            ended,
            price,
            side,
            size: self.peak,
            filled: self.filled,
            pulled: self.pulled,
            times: None,
            share: None,
            gap: None,
            moved_to: None,
            refills: None,
            sure: None,
        }
    }

    fn count(&mut self, ms: Ms, filled: i32, pulled: i32) {
        self.filled += filled;
        self.pulled += pulled;
        self.log.push_back((ms, filled, pulled));
    }

    pub fn lately(&mut self, ms: Ms) -> Lately {
        // the first one still counts until the next took over
        while self.tops.get(1).is_some_and(|t| t.0 <= ms - LATELY) {
            self.tops.pop_front();
        }
        while self.log.front().is_some_and(|l| l.0 < ms - LATELY) {
            self.log.pop_front();
        }
        Lately {
            largest: self.tops.front().map_or(self.size, |t| t.1),
            filled: self.log.iter().map(|l| l.1).sum(),
            pulled: self.log.iter().map(|l| l.2).sum(),
        }
    }

    pub fn update(&mut self, ms: Ms, size: i32, traded: i32) {
        if traded > 0 {
            self.hit = Some(ms);
            let known = self.drops.take(traded);
            self.count(ms, known, 0);
            self.owed.add(ms, traded - known);
        }
        if size < self.size {
            let drop = self.size - size;
            let known = self.owed.take(drop);
            self.count(ms, known, 0);
            self.drops.add(ms, drop - known);
        } else if size > self.size {
            self.refill(ms, size, size - self.size);
        }
        self.remember(ms, size);
        while let Some(n) = self.drops.overdue(ms) {
            self.count(ms, 0, n);
        }
        while let Some(n) = self.owed.overdue(ms) {
            // traded, but the size never went down: refilled at once
            self.count(ms, n, 0);
            self.refill(ms, size, n);
        }
    }

    fn remember(&mut self, ms: Ms, size: i32) {
        self.size = size;
        self.peak = self.peak.max(size);
        if self.tops.back().is_none_or(|t| t.1 != size) {
            // smaller ones before it no longer matter
            while self.tops.back().is_some_and(|t| t.1 <= size) {
                self.tops.pop_back();
            }
            self.tops.push_back((ms, size));
        }
    }

    /// New orders at a price that was just hit. Never more than what was filled there.
    fn refill(&mut self, ms: Ms, size: i32, n: i32) {
        let n = n.min(self.filled - self.back);
        if n > 0 && self.hit.is_some_and(|hit| ms - hit <= 5 * SECOND) {
            self.back += n;
            if f64::from(n) >= (0.2 * f64::from(self.peak)).max(1.) {
                self.refills.push(size);
            }
        }
    }

    pub fn is_open(&self) -> bool {
        !(self.drops.0.is_empty() && self.owed.0.is_empty())
    }

    /// What left without a trade was pulled.
    pub fn settle(&mut self, ms: Ms) {
        let n = self.drops.take(self.peak);
        self.count(ms, 0, n);
    }
}
