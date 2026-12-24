use std::future::Future;
use std::pin::Pin;
use std::sync::atomic::{AtomicUsize, Ordering};

use serde_json::Value;

use super::*;
use crate::market::Side;

/// A feed that does nothing but count how often the book was asked for again.
#[derive(Default)]
struct Quiet(Arc<AtomicUsize>);

impl Feed for Quiet {
    fn select(&mut self, m: SharedMarket) {
        lock(&m).status = Status::Live;
    }

    fn resync(&mut self) {
        self.0.fetch_add(1, Ordering::Relaxed);
    }

    fn is_simulated(&self) -> bool {
        false
    }

    fn stop(&mut self) -> Pin<Box<dyn Future<Output = ()> + Send + '_>> {
        Box::pin(std::future::ready(()))
    }
}

fn start(feed: Quiet) -> Running {
    let (_, calendar) = watch::channel(Arc::new(Calendar::default()));
    Setup {
        feed: Box::new(feed),
        symbol: symbol("NQ").unwrap(),
        recordings: "/nowhere".into(),
        record: false,
        calendar,
    }
    .start()
}

async fn next(page: &mut mpsc::Receiver<Text>, kind: &str) -> Value {
    loop {
        let v: Value = serde_json::from_str(&page.recv().await.unwrap()).unwrap();
        if v["type"] == kind {
            return v;
        }
    }
}

#[tokio::test]
async fn a_page_gets_everything_first_and_then_what_is_new() {
    let r = start(Quiet::default());
    let mut page = r.engine.join();
    let first = next(&mut page, "init").await;
    assert_eq!(
        (first["root"].as_str(), first["tick"].as_f64(), first["big"].as_i64()),
        (Some("NQ"), Some(0.25), Some(30))
    );
    assert_eq!(first["symbols"].as_array().unwrap().len(), 6);
    assert_eq!(next(&mut page, "news").await["events"], Value::Array(vec![]));
    let m = r.engine.market();
    lock(&m).trade(crate::market::Trade { ms: 5, price: 401, size: 3, side: 1 });
    loop {
        let v = next(&mut page, "update").await;
        if v["trades"] != Value::Array(vec![]) {
            assert_eq!(v["trades"].to_string(), "[[5,401,3,1]]");
            break;
        }
    }
    r.engine.select("ES").await;
    r.engine.select("nonsense").await;
    assert_eq!(next(&mut page, "init").await["root"], "ES");
}

#[tokio::test]
async fn silence_is_shown_and_old_orders_are_not_recorded_as_current() {
    let r = start(Quiet::default());
    let m = r.engine.market();
    {
        let mut m = lock(&m);
        m.book.report(Side::Buy, 400, 5, 1.);
        m.book.report(Side::Sell, 401, 5, 1.);
        m.fresh = time::now() - 20 * SECOND;
    }
    let mut page = r.engine.join();
    let head = next(&mut page, "update").await;
    assert_eq!(head["status"], "stale");
    assert!(head["note"].as_str().unwrap().contains("20 s"));
    assert!(lock(&m).history.minutes().is_empty());
    lock(&m).fresh = time::now();
    while next(&mut page, "update").await["status"] != "live" {}
    assert_eq!(lock(&m).history.minutes().len(), 1);
}

#[tokio::test]
async fn a_book_that_stays_wrong_is_loaded_again_once() {
    let asked = Arc::new(AtomicUsize::new(0));
    let r = start(Quiet(asked.clone()));
    {
        let m = r.engine.market();
        let mut m = lock(&m);
        m.book.report(Side::Buy, 402, 5, 1.);
        m.book.report(Side::Sell, 401, 5, 1.);
        m.book.set_wrong_since(time::now() - 6 * SECOND);
    }
    tokio::time::sleep(Duration::from_millis(500)).await;
    assert_eq!(asked.load(Ordering::Relaxed), 1); // once, not every step
}

#[tokio::test]
async fn a_page_that_does_not_listen_is_let_go() {
    let r = start(Quiet::default());
    let _page = r.engine.join();
    let state = &r.engine;
    for _ in 0..BEHIND + 5 {
        state.state().update(&Calendar::default(), false, time::now());
    }
    assert!(state.state().clients.is_empty());
}
