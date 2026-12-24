//! Trades and minutes from before Tidemark was opened. They come over a connection of their own, only while loading.

use std::time::Duration;

use tokio::time::timeout;

use super::fault::Fault;
use super::messages::{self as api, Service, TickBar, TimeBar};
use super::session::{went, Packet, Session};
use crate::market::{align_minutes, lock, Bar, Market, Price, SharedMarket, Status, Trade, MAX_TRADES};
use crate::storage::Login;
use crate::time::{Ms, DAY, HOUR, SECOND};

/// Rithmic sends at most this many ticks at a time.
const PAGE: usize = 10_000;
const MOST_PAGES: usize = 1_000;
const PATIENCE: Duration = Duration::from_secs(20);

/// How far back to load.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Reach {
    pub hours: f64,
    pub days: f64,
}

/// One contract, and how large its smallest price step is.
#[derive(Clone)]
pub struct Contract {
    pub name: String,
    pub exchange: &'static str,
    pub tick: f64,
}

impl Contract {
    fn ticks(&self, price: f64) -> Price {
        (price / self.tick).round() as Price
    }
}

/// Fills the market with its past. The market says how that went.
pub async fn load(login: Login, m: SharedMarket, contract: Contract, reach: Reach, end: Ms) {
    if let Err(e) = try_load(&login, &m, &contract, reach, end).await {
        log::warn!("history failed: {e:?}");
        let why = e.quote().unwrap_or_else(|| e.explain(&login.system_name).what);
        say(&mut lock(&m), format!("Past trades unavailable ({why}); showing live only"));
    }
}

/// While the live connection is down, that is the more important thing to say.
fn say(m: &mut Market, note: String) {
    if m.status != Status::Offline {
        m.note = note;
    }
}

async fn try_load(login: &Login, m: &SharedMarket, c: &Contract, reach: Reach, end: Ms) -> Result<(), Fault> {
    let mut session = Session::open(login, Service::History).await?;
    let minutes = session.minutes(c, end - (reach.days * DAY as f64) as Ms, end).await.unwrap_or_else(|e| {
        log::warn!("minute history failed: {e:?}");
        Vec::new()
    });
    if !minutes.is_empty() {
        let mut m = lock(m);
        m.minutes = align_minutes(&minutes, &[]);
        m.reload();
    }
    let past = session.ticks(c, end - (reach.hours * HOUR as f64) as Ms, end).await;
    session.close().await;
    join(m, past?, &minutes);
    Ok(())
}

/// Live trades own everything from the first live one onward, so nothing counts twice.
pub(super) fn join(m: &SharedMarket, mut past: Vec<Trade>, minutes: &[Bar]) {
    let mut m = lock(m);
    if let Some(first) = m.trades.front().map(|t| t.ms) {
        past.retain(|t| t.ms < first);
    }
    let note = if past.is_empty() { "No past trades returned; showing live only" } else { "" };
    say(&mut m, note.to_string());
    past.extend(&m.trades);
    past.drain(..past.len().saturating_sub(MAX_TRADES));
    m.trades = past.into();
    m.minutes = align_minutes(minutes, &m.trades);
    m.reload();
}

/// Rithmic counts in whole seconds here.
fn index(ms: Ms) -> i32 {
    ms.div_euclid(SECOND) as i32
}

impl Session {
    async fn next_in_time(&mut self) -> Result<Packet, Fault> {
        timeout(PATIENCE, self.next()).await.unwrap_or(Err(Fault::NoAnswer))
    }

    /// One-minute bars, oldest first. Rithmic may stop early, so it asks again until nothing more comes.
    pub async fn minutes(&mut self, c: &Contract, from: Ms, to: Ms) -> Result<Vec<Bar>, Fault> {
        let (mut start, finish, mut bars) = (index(from), index(to), Vec::new());
        for _ in 0..MOST_PAGES {
            let mark = self.mark();
            let request = api::TimeBarsRequest {
                template_id: <api::TimeBarsRequest as api::Template>::ID,
                user_msg: vec![mark.clone()],
                symbol: c.name.clone(),
                exchange: c.exchange.to_string(),
                bar_type: api::MINUTE_BAR,
                bar_type_period: 1,
                start_index: start,
                finish_index: finish,
                time_order: api::OLDEST_FIRST,
            };
            self.send(&request).await?;
            let mut last = None;
            while let Some(b) = self.piece::<TimeBar>(&mark, |b| b.rq_handler_rp_code.is_empty()).await? {
                last = b.marker.or(last);
                bars.extend(bar(c, &b));
            }
            match last {
                Some(marker) if marker < finish => start = marker + 1,
                _ => break,
            }
        }
        bars.sort_unstable();
        Ok(bars)
    }

    /// Every single trade, oldest first.
    pub async fn ticks(&mut self, c: &Contract, from: Ms, to: Ms) -> Result<Vec<Trade>, Fault> {
        let (mut start, finish, mut trades) = (index(from), index(to), Vec::new());
        for _ in 0..MOST_PAGES {
            let mark = self.mark();
            let request = api::TicksRequest {
                template_id: <api::TicksRequest as api::Template>::ID,
                user_msg: vec![mark.clone()],
                symbol: c.name.clone(),
                exchange: c.exchange.to_string(),
                bar_type: api::TICK_BAR,
                bar_sub_type: api::REGULAR,
                bar_type_specifier: "1".to_string(),
                start_index: start,
                finish_index: finish,
                user_max_count: PAGE as i32,
                time_order: api::OLDEST_FIRST,
            };
            self.send(&request).await?;
            let mut page = Vec::with_capacity(PAGE);
            while let Some(t) = self.piece::<TickBar>(&mark, |t| t.rq_handler_rp_code.is_empty()).await? {
                page.push(t);
            }
            let full = page.len() >= PAGE;
            page.retain(|t| !t.data_bar_ssboe.is_empty());
            page.sort_by_key(|t| (t.data_bar_ssboe[0], t.data_bar_usecs.first().copied()));
            let last = page.last().map(|t| t.data_bar_ssboe[0]);
            let next = last.filter(|_| full).map(|last| {
                // the last second may be cut off: leave it out here and begin the next page with it
                if page[0].data_bar_ssboe[0] < last {
                    page.retain(|t| t.data_bar_ssboe[0] < last);
                    last
                } else {
                    log::warn!("more than {PAGE} trades in one second, some are missing");
                    last + 1
                }
            });
            trades.extend(page.iter().filter_map(|t| trade(c, t)));
            match next {
                Some(second) if second <= finish => start = second,
                _ => break,
            }
        }
        Ok(trades)
    }

    /// One row of an answer that has many. None after the last one.
    async fn piece<T: api::Template>(&mut self, mark: &str, is_last: fn(&T) -> bool) -> Result<Option<T>, Fault> {
        loop {
            let packet = self.next_in_time().await?;
            if packet.template != T::ID {
                continue;
            }
            let answer = packet.answer();
            if answer.user_msg.first().is_some_and(|m| m != mark) {
                continue;
            }
            if went(&answer.rp_code)?.is_some() {
                return Ok(None);
            }
            return Ok(packet.open::<T>().filter(|row| !is_last(row)));
        }
    }
}

fn bar(c: &Contract, b: &TimeBar) -> Option<Bar> {
    let close = b.close_price.filter(|p| *p != 0.)?;
    let price = |p: Option<f64>| c.ticks(p.filter(|p| *p != 0.).unwrap_or(close));
    Some(Bar {
        ms: Ms::from(b.marker?) * SECOND,
        open: price(b.open_price),
        high: price(b.high_price),
        low: price(b.low_price),
        close: c.ticks(close),
        volume: b.volume.unwrap_or(0) as i64,
        bought: b.ask_volume.unwrap_or(0) as i64,
        sold: b.bid_volume.unwrap_or(0) as i64,
    })
}

fn trade(c: &Contract, t: &TickBar) -> Option<Trade> {
    let (bought, sold) = (t.ask_volume.unwrap_or(0), t.bid_volume.unwrap_or(0));
    let size = t.volume.filter(|v| *v > 0).unwrap_or(bought + sold);
    let price = t.close_price.filter(|p| *p != 0.)?;
    let ms =
        Ms::from(*t.data_bar_ssboe.first()?) * SECOND + Ms::from(t.data_bar_usecs.first().copied().unwrap_or(0)) / 1000;
    (size > 0).then(|| Trade { ms, price: c.ticks(price), size: size as i32, side: bought.cmp(&sold) as i8 })
}
