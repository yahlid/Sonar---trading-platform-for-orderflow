//! The orders waiting right now, as the exchange reports them.

use std::collections::BTreeMap;

use serde::Serialize;

use super::{Price, Side, Trade};
use crate::time::{self, Ms};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct PriceSize(pub Price, pub i32);

struct Waiting {
    size: i32,
    /// Exchange time of the last report about these orders.
    reported: f64,
    /// The price has traded through them, and the exchange has not reported them again since.
    gone: bool,
}

type Orders = BTreeMap<Price, Waiting>;

#[derive(Default)]
pub struct LiveBook {
    bids: Orders,
    asks: Orders,
    /// Trades since the last check: time and price, by buyers and by sellers.
    bought: Vec<(f64, Price)>,
    sold: Vec<(f64, Price)>,
    /// Since when buyers and sellers seem to overlap.
    clash: Option<Ms>,
}

impl LiveBook {
    fn side(&mut self, side: Side) -> &mut Orders {
        match side {
            Side::Buy => &mut self.bids,
            Side::Sell => &mut self.asks,
        }
    }

    /// The exchange reports the orders waiting at one price.
    pub fn report(&mut self, side: Side, price: Price, size: i32, reported: f64) {
        if size > 0 {
            self.side(side).insert(price, Waiting { size, reported, gone: false });
        } else {
            self.side(side).remove(&price);
        }
    }

    /// A whole new book from the simulated market, which never reports anything late.
    pub fn replace(&mut self, bids: impl Iterator<Item = (Price, i32)>, asks: impl Iterator<Item = (Price, i32)>) {
        let waiting = |(p, size)| (p, Waiting { size, reported: f64::INFINITY, gone: false });
        self.bids = bids.map(waiting).collect();
        self.asks = asks.map(waiting).collect();
    }

    pub fn clear(&mut self) {
        self.bids.clear();
        self.asks.clear();
        self.bought.clear();
        self.sold.clear();
    }

    pub fn traded(&mut self, t: Trade) {
        match t.side {
            1.. => self.bought.push((t.ms as f64, t.price)),
            0 => {} // says nothing about waiting orders
            _ => self.sold.push((t.ms as f64, t.price)),
        }
    }

    /// A trade at a price means every better order was already used up. Take those away even when the exchange's
    /// own message about them is late or missing. Orders reported after the trade stay.
    pub fn trade_through(&mut self) {
        let bought = std::mem::take(&mut self.bought);
        if let Some(highest) = bought.iter().map(|h| h.1).max() {
            for (&p, w) in self.asks.range_mut(..highest) {
                w.gone |= bought.iter().any(|&(ms, price)| price > p && ms > w.reported);
            }
        }
        let sold = std::mem::take(&mut self.sold);
        if let Some(lowest) = sold.iter().map(|h| h.1).min() {
            for (&p, w) in self.bids.range_mut(lowest + 1..) {
                w.gone |= sold.iter().any(|&(ms, price)| price < p && ms > w.reported);
            }
        }
    }

    /// The best `n` prices with orders to buy and to sell, best first. Buyers and sellers never wait at the same
    /// price, so if two reports disagree the older one is dropped.
    pub fn top(&mut self, n: usize) -> (Vec<PriceSize>, Vec<PriceSize>) {
        let mut bids = self.bids.iter().rev().filter(|(_, w)| !w.gone).peekable();
        let mut asks = self.asks.iter().filter(|(_, w)| !w.gone).peekable();
        let mut overlap = false;
        while let (Some((bid, b)), Some((ask, a))) = (bids.peek(), asks.peek()) {
            if bid < ask {
                break;
            }
            overlap = true;
            let (older_bid, older_ask) = (b.reported <= a.reported, a.reported <= b.reported);
            if older_bid {
                bids.next();
            }
            if older_ask {
                asks.next();
            }
        }
        let first = |(&p, w): (&Price, &Waiting)| PriceSize(p, w.size);
        let out = (bids.take(n).map(first).collect(), asks.take(n).map(first).collect());
        self.clash = overlap.then(|| self.clash.unwrap_or_else(time::now));
        out
    }

    /// How long buyers and sellers have overlapped. Then something was missed.
    pub fn wrong_for(&self) -> Ms {
        self.clash.map_or(0, |since| time::now() - since)
    }

    #[cfg(test)]
    pub(crate) fn set_wrong_since(&mut self, ms: Ms) {
        self.clash = Some(ms);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pairs(l: &[PriceSize]) -> Vec<(Price, i32)> {
        l.iter().map(|x| (x.0, x.1)).collect()
    }

    fn trade(ms: Ms, price: Price, side: i8) -> Trade {
        Trade { ms, price, size: 1, side }
    }

    #[test]
    fn orders_go_when_price_trades_through() {
        let mut b = LiveBook::default();
        for p in [401, 402, 403] {
            b.report(Side::Sell, p, 10, 0.);
        }
        b.report(Side::Buy, 400, 10, 0.);
        b.traded(trade(5, 402, 1)); // a buyer paid 402, so 401 is used up, 402 may have some left
        b.trade_through();
        let (bids, asks) = b.top(5);
        assert_eq!((pairs(&bids), pairs(&asks)), (vec![(400, 10)], vec![(402, 10), (403, 10)]));
        b.report(Side::Sell, 401, 4, 9.); // new orders at 401, reported after the trade
        assert_eq!(b.top(5).1[0], PriceSize(401, 4));
        b.traded(trade(7, 403, 1)); // a trade that arrives late does not remove newer orders
        b.trade_through();
        assert_eq!(pairs(&b.top(5).1), [(401, 4), (403, 10)]);
    }

    #[test]
    fn buy_orders_go_when_price_falls_through() {
        let mut b = LiveBook::default();
        for p in [400, 399, 398] {
            b.report(Side::Buy, p, 10, 0.);
        }
        b.traded(trade(5, 401, 0));
        b.trade_through();
        assert_eq!(b.top(5).0.len(), 3);
        b.traded(trade(6, 398, -1));
        b.trade_through();
        assert_eq!(pairs(&b.top(5).0), [(398, 10)]);
    }

    #[test]
    fn buyers_and_sellers_never_overlap() {
        let mut b = LiveBook::default();
        b.report(Side::Sell, 401, 5, 0.);
        b.report(Side::Sell, 402, 5, 0.);
        b.report(Side::Buy, 401, 7, 50.); // the sell order at 401 is the older report
        let (bids, asks) = b.top(5);
        assert_eq!((pairs(&bids), pairs(&asks)), (vec![(401, 7)], vec![(402, 5)]));
        assert_eq!(b.asks[&401].size, 5); // nothing is deleted, the exchange decides
    }

    #[test]
    fn a_book_that_does_not_add_up_is_noticed() {
        let mut b = LiveBook::default();
        b.report(Side::Buy, 400, 5, 1.);
        b.report(Side::Sell, 401, 5, 1.);
        b.top(5);
        assert_eq!(b.clash, None);
        b.report(Side::Buy, 402, 5, 2.);
        b.top(5);
        let since = b.clash;
        assert!(since.is_some());
        b.top(5);
        assert_eq!(b.clash, since);
        b.report(Side::Buy, 402, 0, 3.);
        b.top(5);
        assert_eq!(b.clash, None);
    }
}
