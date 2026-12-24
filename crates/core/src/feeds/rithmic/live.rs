//! Live trades and the order book. One task owns the connection, and opens it again when it is lost.

use std::time::Duration;

use tokio::sync::mpsc::UnboundedReceiver;
use tokio::task::JoinHandle;

use super::fault::Fault;
use super::history::{self, Contract, Reach};
use super::messages::{self as api, update, LastTrade, OrderBook, Service, Template};
use super::session::{Packet, Session};
use crate::feeds::Dice;
use crate::market::{lock, Market, SharedMarket, Side, Status, Trade};
use crate::storage::Login;
use crate::time::{self, Ms, SECOND};

/// Seconds before the first try to connect again. Each further one waits that much longer.
const PAUSE: f64 = if cfg!(test) { 0.05 } else { 10. };
const LONGEST: f64 = 120.;

pub enum Command {
    Watch(SharedMarket),
    Resync,
    Stop,
}

/// What is on the screen. The contract is known once Rithmic has said which month trades now.
struct Watching {
    market: SharedMarket,
    contract: Option<Contract>,
    history: Option<JoinHandle<()>>,
}

impl Drop for Watching {
    fn drop(&mut self) {
        if let Some(h) = self.history.take() {
            h.abort();
        }
    }
}

pub struct Live {
    login: Login,
    reach: Reach,
    commands: UnboundedReceiver<Command>,
    watching: Option<Watching>,
    was_connected: bool,
}

enum End {
    Stopped,
    Failed(Fault),
}

impl From<Fault> for End {
    fn from(e: Fault) -> Self {
        Self::Failed(e)
    }
}

impl Live {
    pub fn new(login: Login, reach: Reach, commands: UnboundedReceiver<Command>) -> Self {
        Self { login, reach, commands, watching: None, was_connected: false }
    }

    pub async fn run(mut self) {
        let mut dice = Dice::from_time();
        let mut tries = 0;
        while let Err(End::Failed(e)) = self.connected(&mut tries).await {
            tries += 1;
            let again = self.was_connected || !e.is_refusal();
            self.offline(&e, again);
            let wait = Duration::from_secs_f64((PAUSE * f64::from(tries) * dice.between(1., 1.25)).min(LONGEST));
            if !self.pause(again.then_some(wait)).await {
                return;
            }
        }
    }

    /// Waits before the next try, or until another market is chosen. False to end.
    async fn pause(&mut self, wait: Option<Duration>) -> bool {
        let time_is_up = async {
            match wait {
                Some(d) => tokio::time::sleep(d).await,
                None => std::future::pending().await,
            }
        };
        tokio::pin!(time_is_up);
        loop {
            tokio::select! {
                () = &mut time_is_up => return true,
                command = self.commands.recv() => match command {
                    Some(Command::Watch(m)) => {
                        self.watch(m);
                        return true;
                    }
                    Some(Command::Resync) => {}
                    Some(Command::Stop) | None => return false,
                }
            }
        }
    }

    fn watch(&mut self, market: SharedMarket) {
        self.watching = Some(Watching { market, contract: None, history: None });
    }

    fn offline(&mut self, e: &Fault, again: bool) {
        log::warn!("Rithmic: {e:?}");
        let Some(w) = &self.watching else { return };
        let mut m = lock(&w.market);
        m.book.clear();
        m.status = Status::Offline;
        m.note = match e {
            Fault::Lost | Fault::NoAnswer if self.was_connected => "Connection lost, reconnecting…".to_string(),
            _ if again => format!("{} Trying again…", e.explain(&self.login.system_name)),
            _ => e.explain(&self.login.system_name).to_string(),
        };
        if w.contract.is_none() {
            m.reload();
        }
    }

    /// Opens the connection and stays on it until it is lost.
    async fn connected(&mut self, tries: &mut u32) -> Result<(), End> {
        if self.watching.is_none() {
            // nothing to look at yet, so no reason to log in
            match self.commands.recv().await {
                Some(Command::Watch(m)) => self.watch(m),
                Some(Command::Resync) => return Err(Fault::Lost.into()),
                Some(Command::Stop) | None => return Err(End::Stopped),
            }
        }
        let mut session = Session::open(&self.login, Service::MarketData).await?;
        self.was_connected = true;
        *tries = 0;
        self.begin(&mut session).await?;
        loop {
            tokio::select! {
                packet = session.next() => self.receive(&packet?),
                command = self.commands.recv() => match command {
                    Some(Command::Watch(m)) => {
                        self.subscribe(&mut session, false).await?;
                        self.watch(m);
                        self.begin(&mut session).await?;
                    }
                    Some(Command::Resync) => {
                        self.subscribe(&mut session, false).await?;
                        if let Some(w) = &self.watching {
                            lock(&w.market).book.clear();
                        }
                        self.subscribe(&mut session, true).await?;
                    }
                    Some(Command::Stop) | None => {
                        session.close().await;
                        return Err(End::Stopped);
                    }
                }
            }
        }
    }

    /// Begins or ends the live data of the contract on the screen.
    async fn subscribe(&self, session: &mut Session, on: bool) -> Result<(), Fault> {
        let Some(c) = self.watching.as_ref().and_then(|w| w.contract.as_ref()) else { return Ok(()) };
        let request = api::MarketDataRequest {
            template_id: api::MarketDataRequest::ID,
            symbol: c.name.clone(),
            exchange: c.exchange.to_string(),
            request: if on { 1 } else { 2 },
            update_bits: api::TRADES_AND_BOOK,
        };
        session.send(&request).await
    }

    /// After choosing a market, and again after the connection was lost.
    async fn begin(&mut self, session: &mut Session) -> Result<(), Fault> {
        let Some(w) = &mut self.watching else { return Ok(()) };
        if w.contract.is_some() {
            {
                let mut m = lock(&w.market);
                m.status = Status::Live;
                m.fresh = time::now();
                m.note = "Reconnected. Trades during the outage are missing; restart to refill them".to_string();
            }
            return self.subscribe(session, true).await;
        }
        let symbol = lock(&w.market).symbol;
        let contract = match current_contract(session, symbol.root, symbol.exchange).await {
            Ok(name) => Contract { name, exchange: symbol.exchange, tick: symbol.tick },
            Err(e @ (Fault::Refused(_) | Fault::NoContract)) => {
                // this market does not work, but the connection does: another one may
                let mut m = lock(&w.market);
                m.status = Status::Offline;
                m.note = e.explain(&self.login.system_name).to_string();
                m.reload();
                return Ok(());
            }
            Err(e) => return Err(e),
        };
        w.contract = Some(contract.clone());
        let started = time::now();
        {
            let mut m = lock(&w.market);
            m.contract.clone_from(&contract.name);
            m.status = Status::Live;
            m.fresh = started;
            m.note = "Loading past trades…".to_string();
            m.reload();
        }
        let load = history::load(self.login.clone(), w.market.clone(), contract, self.reach, started);
        w.history = Some(tokio::spawn(load));
        self.subscribe(session, true).await
    }

    fn receive(&self, packet: &Packet) {
        let Some(Watching { market, contract: Some(c), .. }) = &self.watching else { return };
        match packet.template {
            LastTrade::ID => {
                if let Some(t) = packet.open::<LastTrade>().filter(|t| t.symbol.as_ref() == Some(&c.name)) {
                    on_trade(&mut lock(market), &t);
                }
            }
            OrderBook::ID => {
                if let Some(b) = packet.open::<OrderBook>().filter(|b| b.symbol.as_ref() == Some(&c.name)) {
                    on_book(&mut lock(market), &b);
                }
            }
            _ => {}
        }
    }
}

/// Which contract trades now, for example NQH7 for NQ.
pub async fn current_contract(session: &mut Session, root: &str, exchange: &str) -> Result<String, Fault> {
    let request = |user_msg| api::FrontMonthRequest {
        template_id: api::FrontMonthRequest::ID,
        user_msg,
        symbol: root.to_string(),
        exchange: exchange.to_string(),
    };
    let reply: Option<api::FrontMonthReply> = session.ask(request).await?;
    reply.and_then(|r| r.trading_symbol).filter(|s| !s.is_empty()).ok_or(Fault::NoContract)
}

pub fn on_trade(m: &mut Market, t: &LastTrade) {
    let is_new = t.presence_bits.unwrap_or(0) & 1 == 1 && !t.is_snapshot.unwrap_or(false);
    let (Some(price), Some(size)) = (t.trade_price, t.trade_size.filter(|s| *s > 0)) else { return };
    if !is_new {
        return;
    }
    let now = time::now();
    let ms = Ms::from(t.ssboe.unwrap_or(0)) * SECOND + Ms::from(t.usecs.unwrap_or(0)) / 1000;
    let side = match t.aggressor {
        Some(1) => 1,
        Some(2) => -1,
        _ => 0,
    };
    m.fresh = now;
    m.clock.heard(ms, now);
    m.trade(Trade { ms, price: m.to_ticks(price), size, side });
}

pub fn on_book(m: &mut Market, b: &OrderBook) {
    let kind = b.update_type.unwrap_or(0);
    m.fresh = time::now();
    m.hold(matches!(kind, update::BEGIN | update::MIDDLE));
    if matches!(kind, update::CLEAR | update::NO_BOOK | update::WHOLE) {
        m.book.clear();
    }
    let reported = match b.ssboe {
        Some(s) if s > 0 => f64::from(s) * 1000. + f64::from(b.usecs.unwrap_or(0)) / 1000.,
        _ => m.clock.at(m.fresh) as f64,
    };
    for (side, prices, sizes) in [(Side::Buy, &b.bid_price, &b.bid_size), (Side::Sell, &b.ask_price, &b.ask_size)] {
        for (&price, &size) in prices.iter().zip(sizes) {
            let price = m.to_ticks(price);
            m.book.report(side, price, size, reported);
        }
    }
}
