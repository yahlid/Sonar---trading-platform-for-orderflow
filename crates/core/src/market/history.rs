//! How the waiting orders changed over time. This is what the heatmap draws.

use std::collections::{BTreeMap, VecDeque};

use serde_tuple::{Deserialize_tuple, Serialize_tuple};

use super::Price;
use crate::time::{Ms, MINUTE, SECOND};

/// Minutes that are kept.
const KEPT: usize = 240;
/// Recent minutes keep every change, older ones two states per second.
const FINE: usize = 10;

/// Size waiting at each price. Orders to buy are negative, orders to sell positive.
pub type SignedBook = BTreeMap<Price, i32>;

/// What changed at one moment. Books and changes are flat lists: price, size, price, size…
#[derive(Clone, Debug, PartialEq, Eq, Serialize_tuple, Deserialize_tuple)]
pub struct BookRow {
    pub ms: Ms,
    pub change: Vec<i32>,
    pub bid: Option<Price>,
    pub ask: Option<Price>,
}

/// One minute: the book as it began, and every change after that.
#[derive(Clone, Debug, PartialEq, Eq, Serialize_tuple, Deserialize_tuple)]
pub struct BookMinute {
    pub ms: Ms,
    pub base: Vec<i32>,
    pub rows: Vec<BookRow>,
}

/// A new state of the book, compared with the one before.
pub struct Step {
    pub ms: Ms,
    pub book: SignedBook,
    pub change: Vec<i32>,
}

#[derive(Default)]
pub struct BookHistory {
    minutes: VecDeque<BookMinute>,
    /// The book as last recorded.
    shown: SignedBook,
}

pub fn flat(book: &SignedBook) -> Vec<i32> {
    book.iter().flat_map(|(&p, &s)| [p, s]).collect()
}

pub fn pairs(flat: &[i32]) -> impl Iterator<Item = (Price, i32)> + '_ {
    flat.as_chunks::<2>().0.iter().map(|x| (x[0], x[1]))
}

impl BookHistory {
    pub fn shown(&self) -> &SignedBook {
        &self.shown
    }

    pub fn minutes(&self) -> &VecDeque<BookMinute> {
        &self.minutes
    }

    #[cfg(test)]
    pub(crate) fn set_minutes(&mut self, minutes: Vec<BookMinute>) {
        self.minutes = minutes.into();
    }

    fn last(&self) -> Ms {
        self.minutes.back().and_then(|m| m.rows.last()).map_or(0, |r| r.ms)
    }

    pub fn compare(&self, ms: Ms, book: SignedBook) -> Step {
        let mut change = Vec::new();
        for (&p, &s) in &book {
            if self.shown.get(&p) != Some(&s) {
                change.extend([p, s]);
            }
        }
        for &p in self.shown.keys() {
            if !book.contains_key(&p) {
                change.extend([p, 0]);
            }
        }
        Step { ms: ms.max(self.last() + 1), book, change }
    }

    pub fn record(&mut self, step: Step, (bid, ask): (Option<Price>, Option<Price>)) -> Option<BookRow> {
        if step.change.is_empty() && step.ms - self.last() < SECOND {
            return None; // a quiet book still reports once a second
        }
        let minute = step.ms.div_euclid(MINUTE) * MINUTE;
        if self.minutes.back().is_none_or(|m| m.ms != minute) {
            self.begin(minute);
        }
        let row = BookRow { ms: step.ms, change: step.change, bid, ask };
        if let Some(m) = self.minutes.back_mut() {
            m.rows.push(row.clone());
        }
        self.shown = step.book;
        Some(row)
    }

    fn begin(&mut self, ms: Ms) {
        if self.minutes.len() == KEPT {
            self.minutes.pop_front();
        }
        self.minutes.push_back(BookMinute { ms, base: flat(&self.shown), rows: Vec::with_capacity(600) });
        if let Some(old) = self.minutes.len().checked_sub(1 + FINE).and_then(|i| self.minutes.get_mut(i)) {
            old.rows = thin(&old.rows);
        }
    }
}

/// Merges rows into half-second steps. Each step is stamped with its last change, so an order never shows early.
pub fn thin(rows: &[BookRow]) -> Vec<BookRow> {
    rows.chunk_by(|a, b| a.ms.div_euclid(500) == b.ms.div_euclid(500))
        .filter_map(|part| {
            let last = part.last()?;
            let change: SignedBook = part.iter().flat_map(|r| pairs(&r.change)).collect();
            Some(BookRow { change: flat(&change), ..*last })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn row(ms: Ms, change: &[i32], bid: Price, ask: Price) -> BookRow {
        BookRow { ms, change: change.to_vec(), bid: Some(bid), ask: Some(ask) }
    }

    fn snap(h: &mut BookHistory, ms: Ms, book: &[(Price, i32)]) -> Option<BookRow> {
        let step = h.compare(ms, book.iter().copied().collect());
        h.record(step, (Some(400), Some(401)))
    }

    #[test]
    fn only_changes_are_kept() {
        let mut h = BookHistory::default();
        assert_eq!(snap(&mut h, 60_000, &[(400, -5), (399, -7), (401, 4)]).unwrap().change, [399, -7, 400, -5, 401, 4]);
        assert!(snap(&mut h, 60_100, &[(400, -5), (399, -7), (401, 4)]).is_none()); // nothing changed
        assert_eq!(snap(&mut h, 60_200, &[(400, -5), (401, 9)]).unwrap().change, [401, 9, 399, 0]);
        assert!(snap(&mut h, 61_300, &[(400, -5), (401, 9)]).unwrap().change.is_empty()); // still there, once a second
        snap(&mut h, 120_000, &[(400, -5), (402, 1)]);
        assert_eq!(h.minutes().iter().map(|m| m.ms).collect::<Vec<_>>(), [60_000, 120_000]);
        assert_eq!(h.minutes()[1].base, [400, -5, 401, 9]); // the book as the minute began
    }

    #[test]
    fn older_history_is_merged_not_lost() {
        let rows = [
            row(1000, &[5, 1], 4, 5),
            row(1100, &[5, 2, 6, 3], 4, 5),
            row(1499, &[6, 0], 4, 6),
            row(1500, &[7, 8], 3, 6),
        ];
        assert_eq!(thin(&rows), [row(1499, &[5, 2, 6, 0], 4, 6), row(1500, &[7, 8], 3, 6)]);
        let mut h = BookHistory::default();
        for k in 0..(FINE as i32 + 2) * 600 {
            snap(&mut h, 600_000 + Ms::from(k) * 100, &[(400, -k - 1)]);
        }
        assert_eq!(h.minutes().iter().take(3).map(|m| m.rows.len()).collect::<Vec<_>>(), [120, 120, 600]);
    }
}
