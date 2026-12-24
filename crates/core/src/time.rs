//! Time in milliseconds since 1970, and the hours of the exchange.

use std::time::{SystemTime, UNIX_EPOCH};

use chrono::{DateTime, Datelike, TimeDelta, Timelike, Utc, Weekday};

pub type Ms = i64;

pub const SECOND: Ms = 1_000;
pub const MINUTE: Ms = 60 * SECOND;
pub const HOUR: Ms = 60 * MINUTE;
pub const DAY: Ms = 24 * HOUR;

/// The clock of this computer.
pub fn now() -> Ms {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as Ms)
}

/// Hours between New York and UTC. Summer time: second Sunday of March to first Sunday of November, at 2:00.
fn new_york_offset(at: DateTime<Utc>) -> i64 {
    let nth_sunday = |month: u32, n: u32| {
        let first = at.date_naive().with_day(1).and_then(|d| d.with_month(month)).unwrap_or_default();
        first + TimeDelta::days(i64::from((7 - first.weekday().num_days_from_sunday()) % 7 + 7 * (n - 1)))
    };
    let begins = nth_sunday(3, 2).and_hms_opt(7, 0, 0).unwrap_or_default();
    let ends = nth_sunday(11, 1).and_hms_opt(6, 0, 0).unwrap_or_default();
    if (begins..ends).contains(&at.naive_utc()) {
        -4
    } else {
        -5
    }
}

/// CME futures trade from Sunday 18:00 to Friday 17:00 New York time, with an hour off at 17:00.
/// Holidays are not known here.
pub fn market_open(at: DateTime<Utc>) -> bool {
    let new_york = at + TimeDelta::hours(new_york_offset(at));
    let hour = new_york.hour();
    match new_york.weekday() {
        Weekday::Sat => false,
        Weekday::Sun => hour >= 18,
        Weekday::Fri => hour < 17,
        _ => hour != 17,
    }
}

#[cfg(test)]
mod tests {
    use chrono::TimeZone;

    use super::*;

    #[test]
    fn market_hours() {
        let open = |y, mo, d, h, mi| market_open(Utc.with_ymd_and_hms(y, mo, d, h, mi, 0).unwrap());
        assert!(open(2026, 12, 9, 15, 0)); // Wednesday 10:00 in New York
        assert!(!open(2026, 12, 9, 22, 30)); // the hour off
        assert!(!open(2026, 12, 11, 22, 30)); // Friday after the close
        assert!(!open(2026, 12, 12, 15, 0)); // Saturday
        assert!(!open(2026, 12, 13, 22, 59)); // Sunday, a minute early
        assert!(open(2026, 12, 13, 23, 1));
        assert!(open(2026, 7, 5, 22, 1)); // summer time
        assert!(!open(2026, 7, 5, 21, 59));
    }

    #[test]
    fn summer_time_begins_and_ends_on_the_right_sunday() {
        let offset = |mo, d, h| new_york_offset(Utc.with_ymd_and_hms(2026, mo, d, h, 0, 0).unwrap());
        assert_eq!([offset(3, 8, 6), offset(3, 8, 7), offset(11, 1, 5), offset(11, 1, 6)], [-5, -4, -4, -5]);
    }
}
