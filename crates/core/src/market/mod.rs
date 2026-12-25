//! One market: its trades, the orders waiting now, and how those orders changed over time.

mod clock;
mod history;
mod live_book;
mod minutes;
mod symbols;

use std::collections::VecDeque;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use serde::{Deserialize, Serialize};
use serde_tuple::{Deserialize_tuple, Serialize_tuple};

pub use clock::ExchangeClock;
pub use history::{pairs, BookHistory, BookMinute, BookRow, SignedBook};
pub use live_book::{LiveBook, PriceSize};
pub use minutes::align_minutes;
pub use symbols::{symbol, Symbol, SYMBOLS};

use crate::orders::Orders;
use crate::time::{self, Ms};

/// Prices are whole ticks everywhere: 100.25 is 401 in a market that moves by 0.25.
pub type Price = i32;

/// Trades kept in memory.
pub const MAX_TRADES: usize = 400_000;
/// Prices recorded on each side of the market.
const DEPTH: usize = 300;

/// Which side was in a hurry: a buyer took waiting sell orders, or the other way around.
/// For waiting orders: orders to buy (below the price) or to sell (above it).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Side {
    Buy,
    Sell,
}

/// One trade. `side` is 1 for a buyer in a hurry, -1 for a seller, 0 when the exchange did not say.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize_tuple, Deserialize_tuple)]
pub struct Trade {
    pub ms: Ms,
    pub price: Price,
    pub size: i32,
    pub side: i8,
}

/// One minute of trading.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize_tuple, Deserialize_tuple)]
pub struct Bar {
    pub ms: Ms,
    pub open: Price,
    pub high: Price,
    pub low: Price,
    pub close: Price,
    pub volume: i64,
    pub bought: i64,
    pub sold: i64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Connecting,
    Demo,
    Live,
    Offline,
    Stale,
}

pub struct Market {
    /// Every market that is opened has its own number, also the same one opened again.
    pub id: u64,
    pub symbol: &'static Symbol,
    pub contract: String,
    pub trades: VecDeque<Trade>,
    pub minutes: Vec<Bar>,
    pub book: LiveBook,
    pub history: BookHistory,
    pub orders: Orders,
    pub clock: ExchangeClock,
    pub status: Status,
    pub note: String,
    /// When the exchange last sent anything.
    pub fresh: Ms,
    /// Goes up when everybody has to load everything again.
    pub epoch: u64,
    /// An invented market has a name of its own, because the next one has other prices. Empty for a real one.
    pub run: String,
    /// While one update of the book still arrives in several parts, nothing is recorded until this moment.
    hold_until: Ms,
    /// Trades nobody was told about yet, and trades since the last recorded step.
    unsent: Vec<Trade>,
    tape: Vec<Trade>,
}

pub type SharedMarket = Arc<Mutex<Market>>;

/// A feed that crashed while it had the market must not take the rest of the program with it.
pub fn lock(m: &SharedMarket) -> MutexGuard<'_, Market> {
    m.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Market {
    pub fn new(symbol: &'static Symbol) -> Self {
        static COUNT: AtomicU64 = AtomicU64::new(1);
        Self {
            id: COUNT.fetch_add(1, Ordering::Relaxed),
            symbol,
            contract: symbol.root.to_string(),
            trades: VecDeque::new(),
            minutes: Vec::new(),
            book: LiveBook::default(),
            history: BookHistory::default(),
            orders: Orders::default(),
            clock: ExchangeClock::default(),
            status: Status::Connecting,
            note: String::new(),
            fresh: time::now(),
            epoch: 0,
            run: String::new(),
            hold_until: 0,
            unsent: Vec::new(),
            tape: Vec::new(),
        }
    }

    pub fn shared(self) -> SharedMarket {
        Arc::new(Mutex::new(self))
    }

    pub fn to_ticks(&self, price: f64) -> Price {
        (price / self.symbol.tick).round() as Price
    }

    pub fn trade(&mut self, t: Trade) {
        if self.trades.len() == MAX_TRADES {
            self.trades.pop_front();
        }
        self.trades.push_back(t);
        self.unsent.push(t);
        self.tape.push(t);
        self.book.traded(t);
    }

    /// Wait up to a second for the rest of an update of the book, or stop waiting.
    pub fn hold(&mut self, more_to_come: bool) {
        self.hold_until = if more_to_come { time::now() + time::SECOND } else { 0 };
    }

    /// The trades since the last call.
    pub fn take_unsent(&mut self) -> Vec<Trade> {
        std::mem::take(&mut self.unsent)
    }

    /// Everybody loads everything again.
    pub fn reload(&mut self) {
        self.epoch += 1;
    }

    /// Records what changed in the book since the last call.
    pub fn snap(&mut self, ms: Ms) -> Option<BookRow> {
        if time::now() < self.hold_until {
            return None;
        }
        self.book.trade_through();
        let (bids, asks) = self.book.top(DEPTH);
        let tape = std::mem::take(&mut self.tape);
        if bids.is_empty() && asks.is_empty() && self.history.shown().is_empty() {
            return None;
        }
        let book: SignedBook = bids
            .iter()
            .rev()
            .map(|&PriceSize(p, s)| (p, -s))
            .chain(asks.iter().map(|&PriceSize(p, s)| (p, s)))
            .collect();
        let best = (bids.first().map(|b| b.0), asks.first().map(|a| a.0));
        let step = self.history.compare(ms, book);
        self.orders.step(step.ms, self.history.shown(), &step.book, &step.change, &tape);
        self.history.record(step, best)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const T: Ms = 1_767_625_200_000;

    pub fn nq() -> Market {
        Market::new(symbol("NQ").unwrap())
    }

    fn trade(ms: Ms, price: Price, size: i32, side: i8) -> Trade {
        Trade { ms, price, size, side }
    }

    #[test]
    fn a_removed_block_is_recorded_as_empty() {
        let mut m = nq();
        m.book.report(Side::Sell, 401, 50, T as f64);
        m.book.report(Side::Sell, 402, 5, T as f64);
        m.book.report(Side::Buy, 400, 5, T as f64);
        m.snap(T + 10);
        m.trade(trade(T + 20, 402, 50, 1));
        let row = m.snap(T + 30).unwrap();
        assert_eq!((row.change, row.bid, row.ask), (vec![401, 0], Some(400), Some(402)));
    }

    #[test]
    fn half_received_book_is_not_recorded() {
        let mut m = nq();
        m.hold(true);
        m.book.report(Side::Buy, 400, 5, 0.);
        assert!(m.snap(1000).is_none());
        m.hold(false);
        m.book.report(Side::Sell, 401, 4, 0.);
        assert_eq!(m.snap(1100).unwrap().change, [400, -5, 401, 4]);
    }

    #[test]
    fn trades_and_bars_are_written_as_plain_lists() {
        assert_eq!(serde_json::to_string(&trade(5, 401, 3, -1)).unwrap(), "[5,401,3,-1]");
        assert_eq!(serde_json::from_str::<Trade>("[5,401,3,-1]").unwrap(), trade(5, 401, 3, -1));
    }
}
