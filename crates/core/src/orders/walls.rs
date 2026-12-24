//! Large orders, from the moment they appear until they are filled, pulled or ordinary again.

use super::level::{Lately, WAIT};
use super::{size_at, usual, Event, Kind, Level, Moment, Orders, Place};
use crate::market::{pairs, Price};
use crate::time::{Ms, MINUTE, SECOND};

/// Orders that are gone sooner are ignored.
const STAY: Ms = SECOND;
/// After this long a large order counts as persistent.
const LASTS: Ms = 5 * MINUTE;

pub struct Wall {
    id: u64,
    level: Level,
    /// It appeared inside the part of the book that was visible before, so it was really placed then.
    placed: bool,
    times: f64,
    pub told: bool,
    stayed: bool,
    low: Option<Low>,
}

/// From when it was no longer large: the size before, and how close the price had come.
#[derive(Clone, Copy)]
struct Low {
    since: Ms,
    size: i32,
    gap: i32,
}

enum Next {
    Keep,
    Forget,
}

impl Wall {
    pub fn event(&self, kind: Kind, ms: Ms, ended: Ms) -> Event {
        self.level.event(self.id, kind, ms, ended)
    }
}

impl Orders {
    pub(super) fn find_walls(&mut self, now: &Moment) {
        let changed: Vec<(Price, i32)> = if now.old.is_empty() {
            now.new.iter().map(|(&p, &s)| (p, s)).collect()
        } else {
            pairs(now.change).collect()
        };
        let is_new =
            |&(place, size): &(Place, i32)| f64::from(size) >= self.usual.big() && !self.walls.contains_key(&place);
        let found: Vec<(Place, i32)> =
            changed.into_iter().map(|(p, s)| ((p, s.signum()), s.abs())).filter(is_new).collect();
        let visible = now.old.first_key_value().zip(now.old.last_key_value()).map(|(a, b)| (*a.0, *b.0));
        for (place, size) in found {
            let wall = Wall {
                id: self.next_id(),
                level: Level::new(now.ms, place, size),
                placed: visible.is_some_and(|(lowest, highest)| lowest < place.0 && place.0 < highest),
                times: usual::times(now.new, place.0),
                told: false,
                stayed: false,
                low: None,
            };
            self.walls.insert(place, wall);
        }
    }

    pub(super) fn follow_walls(&mut self, now: &Moment) {
        let places: Vec<Place> = self.walls.keys().copied().collect();
        for place in places {
            let Some(mut wall) = self.walls.remove(&place) else { continue };
            if let Next::Keep = self.follow(now, &mut wall) {
                self.walls.insert(place, wall);
            }
        }
    }

    /// `w` is taken out of the list while this runs.
    fn follow(&mut self, now: &Moment, w: &mut Wall) -> Next {
        let (ms, place) = (now.ms, w.level.place);
        let size = size_at(now.new, place);
        let in_view = now.new.first_key_value().is_some_and(|(&p, _)| p <= place.0)
            && now.new.last_key_value().is_some_and(|(&p, _)| place.0 <= p);
        if size <= 0 && !now.reached(place) && !in_view {
            return self.lose(w, ms);
        }
        w.level.update(ms, size.max(0), now.traded_at(&place));
        let Lately { largest, .. } = w.level.lately(ms);
        let (large, still) = (f64::from(largest), f64::from(w.level.size));
        if !w.told && (!w.placed || ms - w.level.since >= STAY) && still >= 0.65 * large {
            w.told = true;
            let kind = if w.placed { Kind::Add } else { Kind::There };
            self.say(Event { size: largest, times: Some(w.times), ..w.event(kind, ms, 0) });
        }
        if w.low.is_none() && large < 0.5 * self.usual.big() {
            return self.lose(w, ms); // it slowly became an ordinary size
        }
        if still >= (0.35 * large).min(self.usual.big()) {
            w.low = None; // still a large order, or most of it
            if w.told && w.placed && !w.stayed && ms - w.level.since >= LASTS {
                w.stayed = true;
                self.say(Event { size: w.level.size, ..w.event(Kind::Stay, ms, 0) });
            }
            return Next::Keep;
        }
        let low = *w.low.get_or_insert_with(|| {
            let gap = if place.1 > 0 { place.0 - now.ask } else { now.bid - place.0 };
            Low { since: ms, size: largest, gap: gap.max(0) }
        });
        if ms - low.since <= WAIT {
            return Next::Keep; // a late trade may still explain it
        }
        self.end(w, low, ms);
        Next::Forget
    }

    fn lose(&mut self, w: &Wall, ms: Ms) -> Next {
        if w.told {
            self.say(w.event(Kind::Out, ms, ms));
        }
        Next::Forget
    }

    /// It is gone: filled or pulled?
    fn end(&mut self, w: &mut Wall, low: Low, ms: Ms) {
        w.level.settle(ms);
        if !w.told {
            return;
        }
        // small changes from long ago say nothing about how it ended
        let Lately { filled, pulled, .. } = w.level.lately(ms);
        let share = (100. * f64::from(filled) / f64::from((filled + pulled).max(1))).round() as i32;
        let kind = if filled >= pulled { Kind::Fill } else { Kind::Pull };
        let mut e = Event { size: low.size, share: Some(share), ..w.event(kind, ms, low.since) };
        if kind == Kind::Pull {
            e.gap = Some(low.gap);
            e.moved_to = self.moved_to(w.level.place, low);
        }
        self.say(e);
    }

    /// An order of about the same size that appeared close by at the same moment.
    fn moved_to(&self, (p, side): Place, low: Low) -> Option<i32> {
        self.walls
            .values()
            .find(|v| {
                let (q, d) = v.level.place;
                d == side
                    && (q - p).abs() <= 12
                    && v.placed
                    && (v.level.since - low.since).abs() <= SECOND
                    && f64::from((v.level.peak - low.size).abs()) <= 0.25 * f64::from(low.size)
            })
            .map(|v| v.level.place.0)
    }
}
