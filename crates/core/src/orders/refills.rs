//! Prices that are hit and fill up again and again: possibly an iceberg order.

use super::{size_at, Event, Kind, Level, Moment, Orders, Place};
use crate::time::{Ms, MINUTE};

/// Without a trade for this long a refilling price starts over.
const QUIET: Ms = MINUTE;

pub struct Refill {
    level: Level,
    /// Only once it was said, with how sure that was.
    said: Option<(u64, u8)>,
}

impl Refill {
    fn quiet_for(&self, ms: Ms) -> Ms {
        self.level.hit.map_or(0, |hit| ms - hit)
    }

    /// How much this looks like an iceberg, from 1 to 3. 0: not at all.
    fn sure(&self, big: f64) -> u8 {
        let (n, filled, peak) = (self.level.refills.len(), f64::from(self.level.filled), f64::from(self.level.peak));
        if n < 2 || filled < big || filled < 2.5 * peak {
            return 0;
        }
        // an iceberg tends to show the same size again each time
        let mut sizes = self.level.refills.clone();
        sizes.sort_unstable();
        let usual = f64::from(sizes[n / 2]);
        let near = |r: &&i32| (f64::from(**r) - usual).abs() <= (0.2 * usual).max(1.);
        let same = sizes.iter().filter(near).count() as f64 / n as f64;
        match n {
            7.. if filled >= 5. * peak && same >= 0.75 => 3,
            4.. if filled >= 3.5 * peak && same >= 0.5 => 2,
            _ => 1,
        }
    }
}

impl Orders {
    pub(super) fn follow_refills(&mut self, now: &Moment) {
        for &place in now.traded.keys() {
            let before = size_at(now.old, place);
            if before > 0 {
                self.refills
                    .entry(place)
                    .or_insert_with(|| Refill { level: Level::new(now.ms, place, before), said: None });
            }
        }
        let places: Vec<Place> = self.refills.keys().copied().collect();
        for place in places {
            let Some(mut r) = self.refills.remove(&place) else { continue };
            if self.follow_refill(now, &mut r) {
                self.refills.insert(place, r);
            }
        }
    }

    /// False when there is nothing more to follow.
    fn follow_refill(&mut self, now: &Moment, r: &mut Refill) -> bool {
        let (ms, place) = (now.ms, r.level.place);
        let (size, traded) = (size_at(now.new, place).max(0), now.traded_at(&place));
        if traded == 0 && size == r.level.size && !r.level.is_open() && r.quiet_for(ms) <= QUIET {
            return true;
        }
        r.level.update(ms, size, traded);
        if r.quiet_for(ms) > QUIET || now.reached(place) && !r.level.is_open() {
            return false;
        }
        let sure = r.sure(self.usual.big());
        if sure > r.said.map_or(0, |s| s.1) {
            let id = r.said.map_or_else(|| self.next_id(), |s| s.0);
            r.said = Some((id, sure));
            let event = r.level.event(id, Kind::Ice, ms, 0);
            self.say(Event { refills: Some(r.level.refills.len()), sure: Some(sure), ..event });
        }
        true
    }
}
