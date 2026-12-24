//! Exchange time. Trades and orders share it, so a trade lands on the book it hit.

use crate::time::{Ms, SECOND};

/// Learns from every trade how far the clock of this computer is off.
#[derive(Default)]
pub struct ExchangeClock {
    /// Smallest delay in the half minute before, and in this one.
    before: Option<Ms>,
    lately: Option<Ms>,
    since: Ms,
}

impl ExchangeClock {
    /// Note the exchange time of a trade that just arrived.
    pub fn heard(&mut self, exchange: Ms, now: Ms) {
        if now - self.since > 30 * SECOND {
            self.before = self.lately.take();
            self.since = now;
        }
        let delay = now - exchange;
        self.lately = Some(self.lately.map_or(delay, |d| d.min(delay)));
    }

    /// Exchange time at the moment that is `now` on this computer.
    pub fn at(&self, now: Ms) -> Ms {
        now - self.before.into_iter().chain(self.lately).min().unwrap_or(0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn follows_the_exchange() {
        let mut c = ExchangeClock::default();
        for (k, delay) in [90, 40, 70].into_iter().enumerate() {
            let at = 1_000_000 + 100 * k as Ms;
            c.heard(at, at + 5_000 + delay); // this computer runs 5 s fast
        }
        assert_eq!(c.at(1_006_040), 1_001_000);
    }
}
