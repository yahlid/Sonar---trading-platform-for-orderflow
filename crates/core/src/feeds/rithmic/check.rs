//! Tries the connection step by step and says in plain words what is wrong. Neither the user name nor the password
//! is ever shown.

use std::collections::HashSet;
use std::time::Duration;

use chrono::Utc;
use tokio::net::TcpStream;
use tokio::sync::mpsc::UnboundedSender;
use tokio::time::{timeout, timeout_at, Instant};

use super::fault::{Fault, Plain};
use super::history::Contract;
use super::live::current_contract;
use super::messages::{self as api, LastTrade, OrderBook, Service, Template};
use super::session::Session;
use crate::market::Symbol;
use crate::storage::Login;
use crate::time::{self, market_open, DAY};

const WAIT: Duration = Duration::from_secs(20);
/// Prices on each side that make an order book.
const A_BOOK: usize = 5;
const NEEDS_DEPTH: &str =
    "The heatmap and the DOM need market depth (Level 2). Ask Lucid or Rithmic whether CME depth of \
                           market is part of your data.";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Mark {
    Ok,
    Wait,
    Problem,
}

struct Report {
    out: UnboundedSender<String>,
    problem: bool,
}

impl Report {
    fn line(&mut self, mark: Mark, what: &str, todo: &str) {
        let name = match mark {
            Mark::Ok => "OK     ",
            Mark::Wait => "WAIT   ",
            Mark::Problem => "PROBLEM",
        };
        self.say(&format!("  {name}  {what}"));
        if !todo.is_empty() {
            self.say(&format!("           {todo}"));
        }
        self.problem |= mark == Mark::Problem;
    }

    fn say(&self, line: &str) {
        let _ = self.out.send(format!("{line}\n")); // fails when the page was closed
    }

    fn ok(&mut self, what: &str) {
        self.line(Mark::Ok, what, "");
    }
}

/// Writes what it finds, line by line.
pub async fn check(login: &Login, symbol: &'static Symbol, out: UnboundedSender<String>) {
    let mut r = Report { out, problem: false };
    r.ok("The login is filled in");
    if let Err(e) = steps(&mut r, login, symbol).await {
        let Plain { what, todo } = e.explain(&login.system_name);
        r.line(Mark::Problem, &what, &todo);
    }
    r.say(if r.problem {
        "\nThere is a problem. You can send these lines to whoever helps you: they do not contain your login."
    } else {
        "\nNothing is wrong. You can open live data."
    });
}

async fn steps(r: &mut Report, login: &Login, symbol: &'static Symbol) -> Result<(), Fault> {
    let (host, port) = login.host().ok_or(Fault::Url)?;
    timeout(Duration::from_secs(10), TcpStream::connect((host, port))).await.map_err(|_| Fault::NoAnswer)??;
    r.ok("The address answers");
    let mut live = Session::open(login, Service::MarketData).await?;
    r.ok(&format!("Logged in to {}", login.system_name));
    let mut past = Session::open(login, Service::History).await?;
    r.ok("Logged in to the history service");
    match current_contract(&mut live, symbol.root, symbol.exchange).await {
        Ok(name) => {
            r.ok(&format!("The current {} contract is {name}", symbol.root));
            let contract = Contract { name, exchange: symbol.exchange, tick: symbol.tick };
            live_data(r, &mut live, &contract).await?;
            past_prices(r, &mut past, &contract).await;
        }
        Err(e @ (Fault::Refused(_) | Fault::NoContract)) => {
            let said = e.quote().map_or(String::new(), |q| format!(": \"{q}\""));
            let todo = format!("Your login may have no data for {}. Ask Lucid or Rithmic.", symbol.exchange);
            r.line(Mark::Problem, &format!("No current {} contract was given{said}", symbol.root), &todo);
        }
        Err(e) => return Err(e),
    }
    past.close().await;
    live.close().await;
    Ok(())
}

async fn live_data(r: &mut Report, session: &mut Session, c: &Contract) -> Result<(), Fault> {
    let subscribe = |request| api::MarketDataRequest {
        template_id: api::MarketDataRequest::ID,
        symbol: c.name.clone(),
        exchange: c.exchange.to_string(),
        request,
        update_bits: api::TRADES_AND_BOOK,
    };
    session.send(&subscribe(1)).await?;
    r.say(&format!("           Waiting up to {} seconds for trades and orders…", WAIT.as_secs()));
    let (mut traded, mut bids, mut asks) = (false, HashSet::new(), HashSet::new());
    let end = Instant::now() + WAIT;
    while !(traded && bids.len().min(asks.len()) >= A_BOOK) {
        let Ok(packet) = timeout_at(end, session.next()).await else { break };
        let packet = packet?;
        if let Some(b) = packet.open::<OrderBook>().filter(|_| packet.template == OrderBook::ID) {
            let filled = |prices: &[f64], sizes: &[i32]| -> Vec<u64> {
                prices.iter().zip(sizes).filter(|(_, s)| **s > 0).map(|(p, _)| p.to_bits()).collect()
            };
            bids.extend(filled(&b.bid_price, &b.bid_size));
            asks.extend(filled(&b.ask_price, &b.ask_size));
        } else if let Some(t) = packet.open::<LastTrade>().filter(|_| packet.template == LastTrade::ID) {
            traded |= t.trade_size.is_some_and(|s| s > 0) && !t.is_snapshot.unwrap_or(false);
        }
    }
    let (mark, what, todo) = verdict(traded, bids.len().min(asks.len()), market_open(Utc::now()));
    r.line(mark, &what, todo);
    session.send(&subscribe(2)).await
}

async fn past_prices(r: &mut Report, session: &mut Session, c: &Contract) {
    let now = time::now();
    match session.minutes(c, now - 4 * DAY, now).await {
        Ok(bars) if bars.is_empty() => r.line(
            Mark::Problem,
            "No past prices were given",
            "Charts will start empty each time you open the app. Ask Rithmic whether history is part of your API access.",
        ),
        Ok(bars) => r.ok(&format!("Past prices arrive, {} minutes", bars.len())),
        Err(e) => {
            let why = e.quote().unwrap_or_else(|| e.explain("").what);
            let todo = "Live data still works. Charts will start empty each time you open the app.";
            r.line(Mark::Problem, &format!("Past prices could not be loaded: {why}"), todo);
        }
    }
}

/// What arriving, or missing, data means.
fn verdict(trades: bool, levels: usize, is_open: bool) -> (Mark, String, &'static str) {
    match (trades, levels) {
        (true, A_BOOK..) => (Mark::Ok, format!("Trades and the order book arrive, {levels} prices on each side"), ""),
        (false, A_BOOK..) => (
            Mark::Ok,
            format!("The order book arrives, {levels} prices on each side. No trade yet"),
            "Normal in a quiet or closed market.",
        ),
        (_, 1) => (Mark::Problem, "Only the best price on each side arrives, not the whole order book".into(), NEEDS_DEPTH),
        (_, 2..) => (
            Mark::Problem,
            format!("Only the best {levels} prices on each side arrive, not the whole order book"),
            NEEDS_DEPTH,
        ),
        (true, 0) => (
            Mark::Problem,
            "Trades arrive, but no order book. Charts, footprint, CVD and TPO will work".into(),
            NEEDS_DEPTH,
        ),
        (false, 0) if !is_open => (
            Mark::Wait,
            "No data right now".into(),
            "The market is closed now (it trades Sunday 18:00 to Friday 17:00 New York time, with an hour off at 17:00). \
             Check again when it is open.",
        ),
        (false, 0) => (
            Mark::Problem,
            "Logged in, but no market data arrives".into(),
            "On a holiday this is normal. Otherwise your login has no CME data for the API. Ask Lucid or Rithmic to turn it \
             on. CME also wants its data agreement signed first, usually in R | Trader Pro.",
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_missing_data_means() {
        let marks = [
            (true, 10, true),
            (false, 10, true),
            (true, 1, true),
            (true, 0, true),
            (false, 0, true),
            (false, 0, false),
        ]
        .map(|(t, l, o)| verdict(t, l, o).0);
        assert_eq!(marks, [Mark::Ok, Mark::Ok, Mark::Problem, Mark::Problem, Mark::Problem, Mark::Wait]);
    }
}
