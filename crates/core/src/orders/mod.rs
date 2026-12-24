//! What happens to the large waiting orders: placed, filled, pulled, refilled.
//!
//! The exchange feed used here gives the total size waiting at each price, not single orders. So everything in here
//! is worked out from two facts: how the size at a price changed, and how much traded there at that moment.
//!   - size went down and the same amount traded there   -> filled
//!   - size went down and nothing traded there           -> pulled (canceled or moved)
//!   - it traded there and the size came back            -> refilled, possibly an iceberg order
//!
//! Nothing here knows who placed an order or why.

mod event;
mod level;
mod refills;
mod usual;
mod walls;

use std::collections::{BTreeMap, VecDeque};

pub use event::{Event, Kind};
use level::Level;
use refills::Refill;
use usual::UsualSize;
use walls::Wall;

use crate::market::{Price, SignedBook, Trade};
use crate::time::Ms;

/// Events kept in memory.
const KEPT: usize = 20_000;

/// Orders at one price: `side` is -1 for orders to buy, 1 for orders to sell.
type Place = (Price, i32);

#[derive(Default)]
pub struct Orders {
    count: u64,
    events: VecDeque<Event>,
    unsent: Vec<Event>,
    usual: UsualSize,
    /// Large orders being followed, and prices that were just hit.
    walls: BTreeMap<Place, Wall>,
    refills: BTreeMap<Place, Refill>,
}

/// One new state of the book, and what traded on the way there.
struct Moment<'a> {
    ms: Ms,
    old: &'a SignedBook,
    new: &'a SignedBook,
    change: &'a [i32],
    traded: BTreeMap<Place, i32>,
    bid: Price,
    ask: Price,
}

impl Moment<'_> {
    fn traded_at(&self, place: &Place) -> i32 {
        self.traded.get(place).copied().unwrap_or(0)
    }

    /// The price has reached these orders or gone past them.
    fn reached(&self, (p, side): Place) -> bool {
        if side > 0 {
            self.bid >= p
        } else {
            self.ask <= p
        }
    }
}

fn size_at(book: &SignedBook, (p, side): Place) -> i32 {
    book.get(&p).copied().unwrap_or(0) * side
}

/// Adds up the trades at each price. A buyer takes sell orders, a seller takes buy orders.
fn add_up(old: &SignedBook, trades: &[Trade]) -> BTreeMap<Place, i32> {
    let mut out = BTreeMap::new();
    for t in trades {
        let side = match t.side {
            0 if old.get(&t.price).is_some_and(|&s| s < 0) => -1,
            0 => 1,
            s => i32::from(s),
        };
        *out.entry((t.price, side)).or_insert(0) += t.size;
    }
    out
}

impl Orders {
    /// All versions of all events, oldest first.
    pub fn events(&self) -> &VecDeque<Event> {
        &self.events
    }

    /// The events since the last call.
    pub fn take_unsent(&mut self) -> Vec<Event> {
        std::mem::take(&mut self.unsent)
    }

    fn next_id(&mut self) -> u64 {
        self.count += 1;
        self.count
    }

    fn say(&mut self, e: Event) {
        if self.events.len() == KEPT {
            self.events.pop_front();
        }
        self.events.push_back(e.clone());
        self.unsent.push(e);
    }

    /// The book went from `old` to `new`; `change` lists the prices that differ, `trades` what traded meanwhile.
    pub fn step(&mut self, ms: Ms, old: &SignedBook, new: &SignedBook, change: &[i32], trades: &[Trade]) {
        if new.is_empty() {
            return self.lost_the_book(ms);
        }
        if change.is_empty() && trades.is_empty() && self.walls.is_empty() && self.refills.is_empty() {
            return;
        }
        let bid = new.iter().rev().find(|(_, &s)| s < 0);
        let ask = new.iter().find(|(_, &s)| s > 0);
        let (Some((&bid, _)), Some((&ask, _))) = (bid, ask) else { return };
        self.usual.measure(ms, new, (bid + ask).div_euclid(2));
        if self.usual.big() <= 0. {
            return;
        }
        let now = Moment { ms, old, new, change, traded: add_up(old, trades), bid, ask };
        self.find_walls(&now);
        self.follow_walls(&now);
        self.follow_refills(&now);
    }

    /// The connection was lost. Close everything without guessing.
    fn lost_the_book(&mut self, ms: Ms) {
        for (_, w) in std::mem::take(&mut self.walls) {
            if w.told {
                self.say(w.event(Kind::Out, ms, ms));
            }
        }
        self.refills.clear();
    }
}

#[cfg(test)]
mod tests;
