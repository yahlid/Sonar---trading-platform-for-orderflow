use super::*;
use crate::time::HOUR;

const T0: Ms = 1_798_000_000_000 / HOUR * HOUR;

/// Feeds a written-down order of events, one step per 100 ms.
struct Script {
    orders: Orders,
    ms: Ms,
    book: SignedBook,
}

type Sizes<'a> = &'a [(Price, i32)];
type Trades<'a> = &'a [(Price, i32, i8)];

impl Script {
    fn new() -> Self {
        let mut s = Self { orders: Orders::default(), ms: T0, book: SignedBook::new() };
        let book: Vec<_> = (80..120).map(|p| (p, if p < 100 { -10 } else { 10 })).collect();
        s.go(&book, &[], 1);
        s
    }

    fn go(&mut self, sizes: Sizes, trades: Trades, steps: usize) -> &mut Self {
        let mut new = self.book.clone();
        let mut change = Vec::new();
        for &(p, s) in sizes {
            if new.get(&p).copied().unwrap_or(0) != s {
                change.extend([p, s]);
            }
            if s == 0 {
                new.remove(&p);
            } else {
                new.insert(p, s);
            }
        }
        self.ms += 100;
        let ms = self.ms;
        let trades: Vec<_> = trades.iter().map(|&(price, size, side)| Trade { ms, price, size, side }).collect();
        self.orders.step(ms, &self.book, &new, &change, &trades);
        self.book = new;
        for _ in 1..steps {
            self.ms += 100;
            self.orders.step(self.ms, &self.book, &self.book, &[], &[]);
        }
        self
    }

    fn events(&self) -> Vec<Event> {
        self.orders.events.iter().cloned().collect()
    }

    fn last(&self) -> Event {
        self.orders.events.back().cloned().expect("an event")
    }

    fn kinds(&self) -> Vec<Kind> {
        self.orders.events.iter().map(|e| e.kind).collect()
    }

    fn kinds_but_stay(&self) -> Vec<Kind> {
        self.kinds().into_iter().filter(|k| *k != Kind::Stay).collect()
    }
}

#[test]
fn big_order_placed_then_pulled() {
    let mut s = Script::new();
    s.go(&[(105, 80)], &[], 20).go(&[(105, 0)], &[], 10);
    assert_eq!(s.kinds(), [Kind::Add, Kind::Pull]);
    let (add, pull) = (&s.events()[0], &s.events()[1]);
    assert_eq!((add.price, add.side, add.size, add.times), (105, 1, 80, Some(8.)));
    assert_eq!((pull.id, pull.filled, pull.pulled, pull.gap), (add.id, 0, 80, Some(5)));
    assert_eq!(pull.ended - pull.since, 2000); // how long it was there
}

#[test]
fn big_order_used_up_by_trades() {
    let mut s = Script::new();
    s.go(&[(100, 60)], &[], 20);
    for left in [40, 20, 0] {
        s.go(&[(100, left)], &[(100, 20, 1)], 2);
    }
    s.go(&[], &[], 10);
    assert_eq!(s.kinds(), [Kind::Add, Kind::Fill]);
    assert_eq!((s.last().filled, s.last().pulled), (60, 0));
}

#[test]
fn trade_reported_before_or_after_the_size_change() {
    for trade_first in [true, false] {
        let mut s = Script::new();
        s.go(&[(100, 60)], &[], 20);
        let mut parts: [(Sizes, Trades); 2] = [(&[], &[(100, 60, 1)]), (&[(100, 0)], &[])];
        if !trade_first {
            parts.reverse();
        }
        for (sizes, trades) in parts {
            s.go(sizes, trades, 4);
        }
        s.go(&[], &[], 10);
        assert_eq!(s.kinds(), [Kind::Add, Kind::Fill], "trade first: {trade_first}");
    }
}

#[test]
fn pulled_just_before_the_price_goes_through_stays_pulled() {
    let mut s = Script::new();
    s.go(&[(102, 60)], &[], 20).go(&[(102, 0)], &[], 2);
    s.go(&[(100, 0), (101, 0), (102, -10)], &[(100, 10, 1), (101, 10, 1), (103, 5, 1)], 10);
    assert_eq!(s.kinds(), [Kind::Add, Kind::Pull]);
}

#[test]
fn trades_without_a_known_side_count_too() {
    for (p, size) in [(100, 60), (99, -60)] {
        let mut s = Script::new();
        s.go(&[(p, size)], &[], 20).go(&[(p, 0)], &[(p, 60, 0)], 10);
        assert_eq!(s.kinds(), [Kind::Add, Kind::Fill]);
    }
}

#[test]
fn part_filled_part_pulled_is_split() {
    let mut s = Script::new();
    s.go(&[(100, 80)], &[], 20).go(&[(100, 60)], &[(100, 20, 1)], 10).go(&[(100, 0)], &[], 10);
    let end = s.last();
    assert_eq!((end.kind, end.filled, end.pulled), (Kind::Pull, 20, 60));
}

#[test]
fn what_happened_long_ago_does_not_decide() {
    let mut s = Script::new();
    s.go(&[(100, 300)], &[], 20);
    for size in [240, 180, 130, 90, 80] {
        s.go(&[(100, size)], &[], 400); // slowly made smaller, a step every 40 s
    }
    assert_eq!(s.kinds_but_stay(), [Kind::Add]); // still large, so not gone
    s.go(&[(100, 40)], &[(100, 40, 1)], 1).go(&[(100, 0)], &[(100, 40, 1)], 10);
    let end = s.last();
    assert_eq!((end.kind, end.size, end.share, end.pulled), (Kind::Fill, 80, Some(100), 220));
}

#[test]
fn order_that_slowly_becomes_ordinary_is_no_event() {
    let mut s = Script::new();
    s.go(&[(105, 80)], &[], 20);
    for size in [60, 45, 30, 20, 15, 12] {
        s.go(&[(105, size)], &[], 400);
    }
    assert_eq!(s.kinds_but_stay(), [Kind::Add, Kind::Out]);
}

#[test]
fn short_flash_and_small_orders_are_ignored() {
    assert!(Script::new().go(&[(105, 80)], &[], 4).go(&[(105, 0)], &[], 20).kinds().is_empty());
    assert!(Script::new().go(&[(105, 20)], &[], 30).kinds().is_empty());
}

#[test]
fn moved_order_is_a_hint_only() {
    let mut s = Script::new();
    s.go(&[(105, 80)], &[], 20).go(&[(105, 0), (107, 82)], &[], 30);
    let seen: Vec<_> = s.events().iter().map(|e| (e.kind, e.price, e.moved_to)).collect();
    assert_eq!(seen, [(Kind::Add, 105, None), (Kind::Pull, 105, Some(107)), (Kind::Add, 107, None)]);
}

#[test]
fn persistent() {
    assert_eq!(Script::new().go(&[(105, 80)], &[], 3100).kinds(), [Kind::Add, Kind::Stay]);
}

#[test]
fn iceberg() {
    let mut s = Script::new();
    for _ in 0..9 {
        s.go(&[(100, 0)], &[(100, 10, 1)], 1).go(&[(100, 10)], &[], 8); // shows 10, is hit for 10, shows 10 again
    }
    let ice: Vec<_> = s.events().into_iter().filter(|e| e.kind == Kind::Ice).collect();
    assert_eq!(ice.iter().map(|e| e.sure).collect::<Vec<_>>(), [Some(1), Some(2), Some(3)]); // surer with every refill
    assert!(ice.iter().all(|e| e.id == ice[0].id)); // one event
    assert_eq!((ice[2].size, ice[2].refills), (10, Some(7)));
}

#[test]
fn refill_between_two_reports() {
    let mut s = Script::new();
    for _ in 0..9 {
        s.go(&[], &[(100, 10, 1)], 9); // the size never even looks smaller
    }
    assert_eq!(s.last().kind, Kind::Ice);
}

#[test]
fn trades_that_empty_a_price_are_no_iceberg() {
    let mut s = Script::new();
    s.go(&[(100, 50)], &[], 2);
    for left in [40, 30, 20, 10, 0] {
        s.go(&[(100, left)], &[(100, 10, 1)], 9);
    }
    assert!(!s.kinds().contains(&Kind::Ice));
}

#[test]
fn lost_book_closes_everything_without_guessing() {
    let mut s = Script::new();
    s.go(&[(105, 80)], &[], 20);
    s.orders.step(s.ms + 100, &s.book, &SignedBook::new(), &[105, 0], &[]);
    assert_eq!(s.kinds(), [Kind::Add, Kind::Out]);
}

#[test]
fn nothing_is_counted_twice() {
    let (mut dice, mut s) = (crate::feeds::Dice::new(4), Script::new());
    for _ in 0..4000 {
        let p = dice.whole(95, 105);
        let side = if p < 100 { -1 } else { 1 };
        let old = s.book.get(&p).map_or(0, |v| v.abs());
        let new = [5, 10, 15, 40, 90][dice.whole(0, 5) as usize];
        let hit = if dice.chance(0.4) { dice.whole(0, old + 1) } else { 0 };
        let trades = [(p, hit, side as i8)];
        s.go(&[(p, new * side)], if hit > 0 { &trades } else { &[] }, 1);
    }
    assert!(s.events().len() > 20);
    assert!(s.events().iter().all(|e| e.filled >= 0 && e.pulled >= 0));
}
