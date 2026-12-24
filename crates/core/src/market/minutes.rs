use std::collections::HashMap;

use super::{Bar, Price, Trade};
use crate::time::MINUTE;

/// Labels each minute by its start. Rithmic's marker is taken as the end of the minute, unless the overlapping
/// trades clearly show it is the start.
pub fn align_minutes<'a>(bars: &[Bar], trades: impl IntoIterator<Item = &'a Trade>) -> Vec<Bar> {
    let mut ranges: HashMap<i64, (Price, Price)> = HashMap::new();
    for t in trades {
        let r = ranges.entry(t.ms.div_euclid(MINUTE)).or_insert((t.price, t.price));
        *r = (r.0.min(t.price), r.1.max(t.price));
    }
    let fits = |shift: i64| {
        bars.iter().filter(|b| ranges.get(&(b.ms - shift).div_euclid(MINUTE)) == Some(&(b.low, b.high))).count()
    };
    let shift = if fits(0) > fits(MINUTE) { 0 } else { MINUTE };
    bars.iter().map(|b| Bar { ms: b.ms - shift, ..*b }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn labels_follow_the_trades() {
        const T: i64 = 1_767_625_200_000;
        let bars = [Bar { ms: T, open: 5, high: 9, low: 4, close: 6, volume: 1, bought: 0, sold: 0 }];
        let inside = [(5, 4), (9, 9)].map(|(ms, price)| Trade { ms: T + ms, price, size: 1, side: 1 });
        assert_eq!(align_minutes(&bars, &inside)[0].ms, T);
        assert_eq!(align_minutes(&bars, &[])[0].ms, T - MINUTE);
    }
}
