use crate::market::{Price, SignedBook};
use crate::time::{Ms, SECOND};

/// Prices on each side that decide what counts as large.
const NEAR: i32 = 200;

/// Large: more than 97% of the prices near the market, and at least three times the usual size.
/// Averaged over about a minute.
#[derive(Default)]
pub struct UsualSize {
    big: f64,
    measured: Option<Ms>,
}

impl UsualSize {
    pub fn big(&self) -> f64 {
        self.big
    }

    pub fn measure(&mut self, ms: Ms, book: &SignedBook, middle: Price) {
        if self.measured.is_some_and(|at| ms - at < 10 * SECOND) {
            return;
        }
        let mut near: Vec<i32> = book.range(middle - NEAR..=middle + NEAR).map(|(_, s)| s.abs()).collect();
        if near.len() < 10 {
            return;
        }
        near.sort_unstable();
        let usual = near[near.len() / 2];
        let big = near[(near.len() as f64 * 0.97) as usize].max(3 * usual).max(5);
        let weight = if self.measured.is_none() { 1. } else { 0.2 };
        self.big += (f64::from(big) - self.big) * weight;
        self.measured = Some(ms);
    }
}

/// How many times larger than the average of the 10 prices on each side.
pub fn times(book: &SignedBook, p: Price) -> f64 {
    let around: Vec<f64> =
        book.range(p - 10..=p + 10).filter(|(&q, _)| q != p).map(|(_, s)| f64::from(s.abs())).collect();
    if around.is_empty() {
        return 0.;
    }
    let average = around.iter().sum::<f64>() / around.len() as f64;
    let size = f64::from(book.get(&p).map_or(0, |s| s.abs()));
    (size / average * 10.).round() / 10.
}
