use std::collections::HashMap;

use super::Dice;
use crate::market::{Market, Price, Trade};
use crate::time::Ms;

/// Prices with orders on each side.
const DEPTH: i32 = 300;

/// A big order. `reserve` is hidden: it refills from that.
#[derive(Clone, Copy, Default)]
struct Wall {
    shown: i32,
    reserve: i32,
}

/// Invents trades and waiting orders that look like a real market.
pub struct Simulator {
    pub dice: Dice,
    /// How many contracts wait at a price (1 = normal), and how busy trading is.
    pub thick: f64,
    pub pace: f64,
    /// The best bid. The best ask is one tick above it.
    bid: Price,
    anchor: f64,
    drift: f64,
    /// Contracts a hidden order shows at a time.
    lot: i32,
    /// The usual size of each price, the small orders there now, and the big ones.
    usual: HashMap<Price, f64>,
    small: HashMap<Price, i32>,
    walls: HashMap<Price, Wall>,
}

impl Simulator {
    pub fn new(m: &Market, dice: Dice) -> Self {
        let (bid, thick) = (m.to_ticks(m.symbol.demo_price), m.symbol.demo_thick);
        Self {
            dice,
            thick,
            pace: if thick < 0.5 { 2. } else { 1. },
            bid,
            anchor: f64::from(bid),
            drift: 0.,
            lot: (60. * thick.sqrt()).round() as i32,
            usual: HashMap::new(),
            small: HashMap::new(),
            walls: HashMap::new(),
        }
    }

    pub fn best_bid(&self) -> Price {
        self.bid
    }

    /// Ticks from the market.
    fn away(&self, p: Price) -> i32 {
        (self.bid - p).max(p - self.bid - 1)
    }

    /// Small orders at a price.
    fn waiting(&mut self, p: Price) -> i32 {
        if let Some(&n) = self.small.get(&p) {
            return n;
        }
        let n = self.normal(p);
        self.small.insert(p, n);
        n
    }

    /// Each price has its own usual size, and round numbers attract more.
    fn normal(&mut self, p: Price) -> i32 {
        let dice = &mut self.dice;
        let usual = *self
            .usual
            .entry(p)
            .or_insert_with(|| dice.log_normal(0., 0.3) * if p.rem_euclid(20) == 0 { 1.9 } else { 1. });
        let depth = 6. + 20. * (1. - (-f64::from(self.away(p)) / 7.).exp());
        ((depth * self.thick * usual * self.dice.between(0.8, 1.2)).round() as i32).max(1)
    }

    /// The time from `ms` on: trades, then a new book.
    pub fn step(&mut self, m: &mut Market, ms: Ms, seconds: f64) {
        self.trade(m, ms, seconds);
        self.publish(m);
    }

    pub fn trade(&mut self, m: &mut Market, ms: Ms, seconds: f64) {
        let up = self.lean(seconds);
        let burst = if self.dice.chance(0.02 * seconds) { 6. } else { 1. };
        let count = self.dice.exponential(2.4 * self.pace * seconds * burst) + self.dice.part();
        let mut prints = Vec::new();
        for _ in 0..count as usize {
            let size = self.dice.pareto(1.35);
            let side = if self.dice.chance(up) { 1 } else { -1 };
            let size = if size <= 240. { size as i32 } else { self.dice.whole(60, 240) };
            self.market_order(side, size, &mut prints);
        }
        let between = seconds * 1000. / prints.len().max(1) as f64;
        for (i, &(price, size, side)) in prints.iter().enumerate() {
            m.trade(Trade { ms: ms + (i as f64 * between) as Ms, price, size, side });
        }
        self.change_small_orders(seconds);
        self.place_wall(seconds);
        self.change_walls(seconds);
    }

    /// How likely the next trade is a buy. Prices drift, and are slowly pulled back to where they came from.
    fn lean(&mut self, seconds: f64) -> f64 {
        self.drift = self.drift * (1. - 0.02 * seconds) + self.dice.gauss(0., 0.06) * seconds.sqrt();
        let off = f64::from(self.bid) - self.anchor;
        self.anchor += off * 0.0005 * seconds;
        let off = f64::from(self.bid) - self.anchor;
        1. / (1. + (-self.drift * 1.6 + off * 0.002 * self.thick).exp())
    }

    /// Takes the orders waiting at the best price, then the next. The price moves when a level is gone.
    fn market_order(&mut self, side: i8, mut n: i32, prints: &mut Vec<(Price, i32, i8)>) {
        for _ in 0..8 {
            let p = if side > 0 { self.bid + 1 } else { self.bid };
            let small = self.waiting(p);
            let mut wall = self.walls.get(&p).copied().unwrap_or_default();
            let took = n.min(small + wall.shown);
            if took > 0 {
                prints.push((p, took, side));
            }
            wall.shown -= (took - small).max(0);
            if wall.shown <= 0 && wall.reserve > 0 {
                wall.shown = self.lot.min(wall.reserve);
                wall.reserve -= self.lot;
                self.drift -= f64::from(side) * 0.12; // buyers or sellers give up against it
            }
            let left = (small - took).max(0);
            n -= took;
            if left + wall.shown <= 0 {
                self.walls.remove(&p);
                self.bid += Price::from(side);
                let size = (f64::from(self.dice.whole(3, 10)) * self.thick).round() as i32;
                self.small.insert(p, size.max(1));
            } else {
                self.small.insert(p, left);
                if let Some(w) = self.walls.get_mut(&p) {
                    *w = wall;
                }
            }
            if n <= 0 {
                return;
            }
        }
    }

    /// A price `d` ticks away on a random side, and whether that is below the market.
    fn place(&mut self, d: i32) -> (Price, bool) {
        let below = self.dice.chance(0.5);
        (if below { self.bid - d } else { self.bid + 1 + d }, below)
    }

    /// Orders come and go, mostly near the price.
    fn change_small_orders(&mut self, seconds: f64) {
        for _ in 0..(40. * seconds + self.dice.part()) as usize {
            let d = self.dice.exponential(14.) as i32;
            let (p, _) = self.place(d);
            let size = f64::from(self.waiting(p)) * 0.4 + f64::from(self.normal(p)) * 0.6;
            self.small.insert(p, (size.round() as i32).max(1));
        }
    }

    /// Big orders are placed away from the price. Half of them pick a round one, some spread over several.
    fn place_wall(&mut self, seconds: f64) {
        if !self.dice.chance(0.13 * seconds) {
            return;
        }
        let (far, mode) = if self.thick < 1. { (260., 20.) } else { (110., 10.) };
        let d = self.dice.triangular(4., far, mode) as i32;
        let (mut p, below) = self.place(d);
        if self.dice.chance(0.5) {
            p = (f64::from(p) / 20.).round() as Price * 20;
        }
        let size = self.dice.log_normal(4.3, 0.65).clamp(25., 420.) * self.thick.sqrt();
        let prices = if self.dice.chance(0.3) { self.dice.whole(2, 9) } else { 1 };
        for i in 0..prices {
            let q = if below { p - i } else { p + i };
            if if below { q < self.bid - 1 } else { q > self.bid + 2 } {
                let part = if i > 0 { self.dice.between(0.4, 0.9) } else { 1. };
                let reserve = if self.dice.chance(0.25) { 4 * self.lot } else { 0 };
                self.walls.insert(q, Wall { shown: (size * part) as i32, reserve });
            }
        }
    }

    /// Big orders are sometimes changed, and often pulled when the price gets close.
    fn change_walls(&mut self, seconds: f64) {
        let (bid, thick, dice) = (self.bid, self.thick, &mut self.dice);
        self.walls.retain(|&p, wall| {
            let d = (bid - p).max(p - bid - 1);
            if d > 290 || dice.chance(if d <= 2 { 0.06 } else { 0.0018 } * seconds) {
                return false;
            }
            if dice.chance(0.006 * seconds) {
                let size = (f64::from(wall.shown) * dice.between(0.6, 1.4)) as i32;
                wall.shown = size.max((20. * thick).round() as i32);
            }
            true
        });
    }

    fn publish(&mut self, m: &mut Market) {
        let bid = self.bid;
        let mut size = |p| self.waiting(p).max(1) + self.walls.get(&p).map_or(0, |w| w.shown);
        let bids: Vec<_> = (bid - DEPTH + 1..=bid).map(|p| (p, size(p))).collect();
        let asks: Vec<_> = (bid + 1..=bid + DEPTH).map(|p| (p, size(p))).collect();
        m.book.replace(bids.into_iter(), asks.into_iter());
        m.fresh = crate::time::now();
    }
}
