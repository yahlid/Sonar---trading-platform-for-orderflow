//! The translation is compared with messages made from Rithmic's own definitions. The conversation is held with a
//! pretend server. A real account has never been used for these.

use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use futures_util::{SinkExt, StreamExt};
use prost::Message as _;
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::broadcast;
use tokio_tungstenite::accept_async;
use tokio_tungstenite::tungstenite::Message;

use super::live::{on_book, on_trade};
use super::messages::*;
use super::*;
use crate::market::{lock, symbol, Bar, Market, PriceSize, Status, Trade};
use crate::time::{self, Ms, MINUTE, SECOND};

const T: i32 = 1_767_625_200;

fn nq() -> Market {
    let mut m = Market::new(symbol("NQ").unwrap());
    m.contract = "NQH7".into();
    m
}

// ---- the translation ----

fn samples() -> HashMap<String, Vec<u8>> {
    let hex: HashMap<String, String> =
        serde_json::from_str(include_str!("../../../tests/rithmic-messages.json")).unwrap();
    let byte = |h: &str, i| u8::from_str_radix(&h[i..i + 2], 16).unwrap();
    hex.into_iter().map(|(k, h)| (k, (0..h.len()).step_by(2).map(|i| byte(&h, i)).collect())).collect()
}

#[test]
fn what_we_send_is_what_rithmic_expects() {
    let s = samples();
    let (a, nq, nqh7, cme) = (vec!["a".to_string()], "NQ".to_string(), "NQH7".to_string(), "CME".to_string());
    let login = LoginRequest {
        template_id: 10,
        template_version: "3.9".into(),
        user_msg: a.clone(),
        user: "me".into(),
        password: "pw".into(),
        app_name: "abcd:Tidemark".into(),
        app_version: "1.0".into(),
        system_name: "Rithmic Test".into(),
        infra_type: Service::MarketData as i32,
    };
    let subscribe = MarketDataRequest {
        template_id: 100,
        symbol: nqh7.clone(),
        exchange: cme.clone(),
        request: 1,
        update_bits: TRADES_AND_BOOK,
    };
    let bars = TimeBarsRequest {
        template_id: 202,
        user_msg: a.clone(),
        symbol: nqh7.clone(),
        exchange: cme.clone(),
        bar_type: MINUTE_BAR,
        bar_type_period: 1,
        start_index: 100,
        finish_index: 200,
        time_order: OLDEST_FIRST,
    };
    let ticks = TicksRequest {
        template_id: 206,
        user_msg: a.clone(),
        symbol: nqh7,
        exchange: cme.clone(),
        bar_type: TICK_BAR,
        bar_sub_type: REGULAR,
        bar_type_specifier: "1".into(),
        start_index: 100,
        finish_index: 200,
        user_max_count: 10_000,
        time_order: OLDEST_FIRST,
    };
    assert_eq!(login.encode_to_vec(), s["login"]);
    assert_eq!(LogoutRequest { template_id: 12 }.encode_to_vec(), s["logout"]);
    assert_eq!(SystemsRequest { template_id: 16, user_msg: a.clone() }.encode_to_vec(), s["systems"]);
    assert_eq!(Heartbeat { template_id: 18 }.encode_to_vec(), s["heartbeat"]);
    assert_eq!(subscribe.encode_to_vec(), s["subscribe"]);
    let month = FrontMonthRequest { template_id: 113, user_msg: a, symbol: nq, exchange: cme };
    assert_eq!(month.encode_to_vec(), s["front_month"]);
    assert_eq!(bars.encode_to_vec(), s["time_bars"]);
    assert_eq!(ticks.encode_to_vec(), s["ticks"]);
}

#[test]
fn what_rithmic_sends_is_understood() {
    let s = samples();
    assert_eq!(Base::decode(&s["trade"][..]).unwrap().template_id, Some(LastTrade::ID));
    assert_eq!(LoginReply::decode(&s["login_reply"][..]).unwrap().heartbeat_interval, Some(60.));
    assert_eq!(Answer::decode(&s["login_refused"][..]).unwrap().rp_code, ["13", "permission denied"]);
    assert_eq!(SystemsReply::decode(&s["systems_reply"][..]).unwrap().system_name, ["Rithmic Test", "LucidTrading"]);
    let month = FrontMonthReply::decode(&s["front_month_reply"][..]).unwrap();
    assert_eq!(month.trading_symbol.as_deref(), Some("NQH7"));

    let mut m = nq();
    on_trade(&mut m, &LastTrade::decode(&s["trade"][..]).unwrap());
    assert_eq!(m.trades, [Trade { ms: Ms::from(T) * SECOND + 250, price: 401, size: 3, side: -1 }]);
    on_book(&mut m, &OrderBook::decode(&s["book"][..]).unwrap());
    assert_eq!(m.book.top(5), (vec![PriceSize(400, 5), PriceSize(399, 7)], vec![PriceSize(401, 4)]));

    let b = TimeBar::decode(&s["time_bar"][..]).unwrap();
    assert_eq!((b.marker, b.high_price, b.ask_volume, b.bid_volume), (Some(T), Some(101.), Some(5), Some(4)));
    let t = TickBar::decode(&s["tick_bar"][..]).unwrap();
    assert_eq!(
        (t.close_price, t.volume, t.data_bar_ssboe, t.data_bar_usecs),
        (Some(100.), Some(2), vec![T - 5; 2], vec![1000; 2])
    );
}

fn trade(aggressor: i32) -> LastTrade {
    LastTrade {
        symbol: Some("NQH7".into()),
        presence_bits: Some(1),
        trade_price: Some(100.25),
        trade_size: Some(3),
        aggressor: Some(aggressor),
        ssboe: Some(T),
        ..LastTrade::default()
    }
}

fn book(update_type: i32, bids: &[(f64, i32)], asks: &[(f64, i32)]) -> OrderBook {
    OrderBook {
        symbol: Some("NQH7".into()),
        update_type: Some(update_type),
        bid_price: bids.iter().map(|b| b.0).collect(),
        bid_size: bids.iter().map(|b| b.1).collect(),
        ask_price: asks.iter().map(|a| a.0).collect(),
        ask_size: asks.iter().map(|a| a.1).collect(),
        ..OrderBook::default()
    }
}

#[test]
fn only_new_trades_count() {
    let mut m = nq();
    let no_price = LastTrade { presence_bits: Some(8), ..trade(1) };
    for t in [trade(2), trade(1), trade(0), LastTrade { is_snapshot: Some(true), ..trade(1) }, no_price] {
        on_trade(&mut m, &t);
    }
    assert_eq!(m.trades.iter().map(|t| t.side).collect::<Vec<_>>(), [-1, 1, 0]);
}

#[test]
fn the_book_is_changed_replaced_and_cleared() {
    let mut m = nq();
    on_book(&mut m, &book(update::WHOLE, &[(100., 5), (99.75, 7)], &[(100.25, 4)]));
    on_book(&mut m, &book(7, &[(100., 0)], &[(100.5, 9)]));
    assert_eq!(m.book.top(5), (vec![PriceSize(399, 7)], vec![PriceSize(401, 4), PriceSize(402, 9)]));
    on_book(&mut m, &book(update::CLEAR, &[], &[]));
    assert_eq!(m.book.top(5), (vec![], vec![]));
}

#[test]
fn a_half_received_book_is_not_recorded() {
    let mut m = nq();
    on_book(&mut m, &book(update::BEGIN, &[(100., 5)], &[]));
    assert!(m.snap(1000).is_none());
    on_book(&mut m, &book(6, &[], &[(100.25, 4)]));
    assert_eq!(m.snap(1100).unwrap().change, [400, -5, 401, 4]);
}

// ---- the conversation ----

#[derive(Clone)]
struct Answers {
    refuse_login: Arc<Mutex<Option<[&'static str; 2]>>>,
    ticks: Arc<Vec<(i32, i32)>>,
    /// Everything that was asked, by number. A subscription is 100, its end is -100.
    asked: Arc<Mutex<Vec<i32>>>,
    drop_everybody: broadcast::Sender<()>,
}

struct Server {
    answers: Answers,
    login: Login,
}

impl Server {
    async fn start(ticks: Vec<(i32, i32)>) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("ws://{}", listener.local_addr().unwrap());
        let answers = Answers {
            refuse_login: Arc::default(),
            ticks: Arc::new(ticks),
            asked: Arc::default(),
            drop_everybody: broadcast::channel(4).0,
        };
        let shared = answers.clone();
        tokio::spawn(async move {
            while let Ok((socket, _)) = listener.accept().await {
                tokio::spawn(shared.clone().serve(socket));
            }
        });
        let text = |s: &str| s.to_string();
        let login = Login {
            user: text("me"),
            password: text("hunter2"),
            system_name: text("Rithmic Test"),
            url,
            app_name: text("abcd"),
            app_version: text("1.0"),
        };
        Self { answers, login }
    }

    fn count(&self, what: i32) -> usize {
        self.answers.asked.lock().unwrap().iter().filter(|n| **n == what).count()
    }

    fn feed(&self) -> (RithmicFeed, SharedMarket) {
        let mut feed = RithmicFeed::new(self.login.clone(), Reach { hours: 1., days: 1. });
        let m = Market::new(symbol("NQ").unwrap()).shared();
        feed.select(m.clone());
        (feed, m)
    }
}

/// An answer: its number, whose question it answers, how it went, and what else is in it.
fn packet(id: i32, mark: &[String], code: &[&str], rest: &impl prost::Message) -> Vec<u8> {
    let mut body = Base { template_id: Some(id) }.encode_to_vec();
    let code = code.iter().map(|c| (*c).to_string()).collect();
    body.extend(Answer { user_msg: mark.to_vec(), rp_code: code }.encode_to_vec());
    body.extend(rest.encode_to_vec());
    body
}

impl Answers {
    async fn serve(self, socket: TcpStream) {
        let Ok(mut socket) = accept_async(socket).await else { return };
        let mut dropped = self.drop_everybody.subscribe();
        loop {
            let raw = tokio::select! {
                m = socket.next() => match m { Some(Ok(Message::Binary(raw))) => raw, _ => return },
                _ = dropped.recv() => return,
            };
            for body in self.answer(&raw[4..]) {
                let framed = [&(body.len() as i32).to_be_bytes()[..], &body].concat();
                if socket.send(Message::binary(framed)).await.is_err() {
                    return;
                }
            }
        }
    }

    fn answer(&self, body: &[u8]) -> Vec<Vec<u8>> {
        let id = Base::decode(body).unwrap().template_id.unwrap();
        let mark = Answer::decode(body).unwrap().user_msg;
        let ends = id == 100 && MarketDataRequest::decode(body).unwrap().request == 2;
        self.asked.lock().unwrap().push(if ends { -id } else { id });
        match id {
            10 => match *self.refuse_login.lock().unwrap() {
                Some(code) => vec![packet(11, &mark, &code, &LoginReply::default())],
                None => vec![packet(11, &mark, &["0"], &LoginReply { heartbeat_interval: Some(30.) })],
            },
            16 => {
                let names = ["Rithmic Test", "LucidTrading"].map(String::from).to_vec();
                vec![packet(17, &mark, &["0"], &SystemsReply { system_name: names })]
            }
            113 => {
                let root = FrontMonthRequest::decode(body).unwrap().symbol;
                if root == "GC" {
                    return vec![packet(114, &mark, &["7", "no data"], &FrontMonthReply::default())];
                }
                vec![packet(114, &mark, &["0"], &FrontMonthReply { trading_symbol: Some(format!("{root}H7")) })]
            }
            100 if !ends => {
                let symbol = Some(MarketDataRequest::decode(body).unwrap().symbol);
                let (bids, asks) = (
                    [(100., 5), (99.75, 7), (99.5, 1), (99.25, 1), (99., 1)],
                    [100.25, 100.5, 100.75, 101., 101.25].map(|p| (p, 4)),
                );
                let whole = OrderBook { symbol: symbol.clone(), ..book(update::WHOLE, &bids, &asks) };
                let now = LastTrade { ssboe: Some((time::now() / SECOND) as i32), symbol, ..trade(1) };
                let other = LastTrade { symbol: Some("ESH6".into()), ..now.clone() };
                vec![
                    packet(101, &mark, &["0"], &Base::default()),
                    packet(156, &[], &[], &whole),
                    packet(150, &[], &[], &now),
                    packet(150, &[], &[], &other),
                    packet(999, &[], &[], &Base::default()), // something newer than this program
                ]
            }
            202 => self.minutes(&TimeBarsRequest::decode(body).unwrap(), &mark),
            206 => self.trades(&TicksRequest::decode(body).unwrap(), &mark),
            _ => vec![],
        }
    }

    /// Five minutes, of which one answer holds only three.
    fn minutes(&self, q: &TimeBarsRequest, mark: &[String]) -> Vec<Vec<u8>> {
        let last = q.finish_index / 60 * 60;
        let bar = |marker| TimeBar {
            rq_handler_rp_code: vec!["0".into()],
            marker: Some(marker),
            close_price: Some(100.),
            volume: Some(1),
            ..TimeBar::default()
        };
        let there = (0..5).rev().map(|k| last - k * 60).filter(|t| *t >= q.start_index).take(3);
        let mut out: Vec<_> = there.map(|t| packet(203, mark, &[], &bar(t))).collect();
        out.push(packet(203, mark, &["0"], &TimeBar::default()));
        out
    }

    fn trades(&self, q: &TicksRequest, mark: &[String]) -> Vec<Vec<u8>> {
        let tick = |&(second, size): &(i32, i32)| TickBar {
            rq_handler_rp_code: vec!["0".into()],
            volume: Some(size as u64),
            ask_volume: Some(size as u64),
            close_price: Some(100.),
            data_bar_ssboe: vec![second; 2],
            data_bar_usecs: vec![0; 2],
            ..TickBar::default()
        };
        let there = self.ticks.iter().filter(|t| t.0 >= q.start_index).take(q.user_max_count as usize);
        let mut out: Vec<_> = there.map(|t| packet(207, mark, &[], &tick(t))).collect();
        out.push(packet(207, mark, &["0"], &TickBar::default()));
        out
    }
}

fn is(m: &SharedMarket, what: impl Fn(&Market) -> bool) -> bool {
    what(&lock(m))
}

async fn until(what: &str, mut is: impl FnMut() -> bool) {
    for _ in 0..1500 {
        if is() {
            return;
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    panic!("waited too long for: {what}");
}

#[tokio::test]
async fn opens_a_market_with_its_past() {
    // two pages and a bit, with the page ending in the middle of a second
    let begin = (time::now() / SECOND) as i32 - 3000;
    let ticks: Vec<_> = (0..25_000).map(|k| (begin + k / 12, 1 + k % 3)).collect();
    let server = Server::start(ticks.clone()).await;
    let (mut feed, m) = server.feed();
    until("the past", || is(&m, |m| m.note.is_empty() && m.status == Status::Live)).await;
    {
        let mut m = lock(&m);
        assert_eq!(m.contract, "NQH7");
        assert_eq!(m.trades.len(), ticks.len() + 1); // nothing twice, nothing missing, and one live trade
        let past: i64 = m.trades.iter().take(ticks.len()).map(|t| i64::from(t.size)).sum();
        assert_eq!(past, ticks.iter().map(|t| i64::from(t.1)).sum::<i64>());
        assert!(m.trades.iter().zip(m.trades.iter().skip(1)).all(|(a, b)| a.ms <= b.ms));
        assert_eq!(m.minutes.len(), 5);
        assert!(m.minutes.windows(2).all(|w| w[1].ms - w[0].ms == MINUTE));
        assert_eq!(m.book.top(1), (vec![PriceSize(400, 5)], vec![PriceSize(401, 4)]));
    }
    feed.stop().await;
    until("both goodbyes", || server.count(12) == 2).await;
    assert_eq!(server.count(206), 3); // pages
}

#[tokio::test]
async fn another_market_and_a_book_that_is_loaded_again() {
    let server = Server::start(vec![]).await;
    let (mut feed, m) = server.feed();
    until("NQ", || !lock(&m).trades.is_empty()).await;
    feed.resync();
    until("the book again", || server.count(100) == 2).await;
    let gold = Market::new(symbol("GC").unwrap()).shared();
    feed.select(gold.clone());
    until("no gold", || lock(&gold).status == Status::Offline).await;
    assert!(lock(&gold).note.contains("no current contract"));
    let es = Market::new(symbol("ES").unwrap()).shared();
    feed.select(es.clone());
    until("ES", || !lock(&es).trades.is_empty()).await;
    assert_eq!((server.count(100), server.count(-100)), (3, 2));
    assert_eq!(server.count(16), 1); // still the same connection
    feed.stop().await;
}

#[tokio::test]
async fn connects_again_after_a_loss() {
    let server = Server::start(vec![]).await;
    let (_feed, m) = server.feed();
    until("live", || lock(&m).trades.len() == 1).await;
    let _ = server.answers.drop_everybody.send(());
    until("offline", || lock(&m).status == Status::Offline).await;
    assert!(lock(&m).note.contains("reconnecting"));
    assert!(lock(&m).book.top(1).0.is_empty()); // nothing old stays on the screen
    until("live again", || is(&m, |m| m.status == Status::Live && m.trades.len() == 2)).await;
    assert!(lock(&m).note.contains("Reconnected"));
}

#[tokio::test]
async fn a_refused_login_is_not_tried_again_and_again() {
    let server = Server::start(vec![]).await;
    *server.answers.refuse_login.lock().unwrap() = Some(["13", "permission denied"]);
    let (_feed, m) = server.feed();
    until("refused", || lock(&m).status == Status::Offline).await;
    assert!(is(&m, |m| m.note.contains("permission denied") && !m.note.contains("hunter2")));
    tokio::time::sleep(Duration::from_millis(800)).await;
    assert_eq!(server.count(10), 1);
}

#[tokio::test]
async fn a_wrong_system_name_is_noticed_before_the_login() {
    let server = Server::start(vec![]).await;
    let login = Login { system_name: "Lucid Trading".into(), ..server.login.clone() };
    let e = session::Session::open(&login, Service::MarketData).await.err().unwrap();
    assert_eq!(e, Fault::System(vec!["Rithmic Test".into(), "LucidTrading".into()]));
    assert_eq!(server.count(10), 0);
}

#[tokio::test]
async fn the_connection_check() {
    let run = |login: Login| async move {
        let (out, mut lines) = unbounded_channel();
        check(&login, symbol("NQ").unwrap(), out).await;
        let mut text = String::new();
        while let Some(line) = lines.recv().await {
            text += &line;
        }
        assert!(!text.contains("hunter2"));
        text
    };
    let server = Server::start(vec![]).await;
    let good = run(server.login.clone()).await;
    for want in [
        "The address answers",
        "Logged in to Rithmic Test",
        "contract is NQH7",
        "Trades and the order book arrive, 5 prices",
        "Past prices arrive, 5 minutes",
        "Nothing is wrong",
    ] {
        assert!(good.contains(want), "{want} is not in:\n{good}");
    }
    *server.answers.refuse_login.lock().unwrap() = Some(["13", "permission denied"]);
    assert!(run(server.login.clone())
        .await
        .contains("PROBLEM  Rithmic refused the login. It said: \"permission denied\""));
    let nobody = Login { url: "ws://127.0.0.1:1".into(), ..server.login.clone() };
    assert!(run(nobody).await.contains("does not accept connections"));
}

#[test]
fn live_trades_own_everything_from_the_first_one() {
    let m = nq().shared();
    let t = |ms, price| Trade { ms, price, size: 1, side: 1 };
    lock(&m).trade(t(5000, 401));
    let bar = Bar { ms: 2 * MINUTE, open: 1, high: 2, low: 1, close: 1, volume: 1, bought: 0, sold: 0 };
    history::join(&m, vec![t(0, 400), t(5000, 401)], &[bar]);
    assert_eq!(lock(&m).trades, VecDeque::from([t(0, 400), t(5000, 401)]));
    assert!(is(&m, |m| m.minutes[0].ms == MINUTE && m.epoch == 1));
}
