//! An invented market, so Flowdex can be used without an account. It is always labeled as simulated.

mod dice;
mod past;
mod simulator;

use std::future::Future;
use std::pin::Pin;
use std::time::Duration;

use tokio::task::JoinHandle;
use tokio::time::MissedTickBehavior;

pub use dice::Dice;
use simulator::Simulator;

use super::Feed;
use crate::market::{lock, Market, SharedMarket, Status};
use crate::time::{self, HOUR, SECOND};

const STEP: Duration = Duration::from_millis(100);

#[derive(Default)]
pub struct DemoFeed {
    running: Option<JoinHandle<()>>,
}

impl Feed for DemoFeed {
    fn select(&mut self, m: SharedMarket) {
        self.end();
        self.running = Some(tokio::spawn(run(m)));
    }

    fn is_simulated(&self) -> bool {
        true
    }

    fn stop(&mut self) -> Pin<Box<dyn Future<Output = ()> + Send + '_>> {
        self.end();
        Box::pin(std::future::ready(()))
    }
}

impl DemoFeed {
    fn end(&mut self) {
        if let Some(task) = self.running.take() {
            task.abort();
        }
    }
}

async fn run(m: SharedMarket) {
    let shared = m.clone();
    // hours of trading are made up at the start, so not on a thread that others wait for
    let Ok(mut simulator) = tokio::task::spawn_blocking(move || begin(&mut lock(&shared))).await else { return };
    let mut clock = tokio::time::interval(STEP);
    clock.set_missed_tick_behavior(MissedTickBehavior::Skip);
    loop {
        clock.tick().await;
        simulator.step(&mut lock(&m), time::now() - 100, 0.1);
    }
}

/// Four hours of trading, the last one with its order book, and twelve days of minutes before that.
fn begin(m: &mut Market) -> Simulator {
    let mut s = Simulator::new(m, Dice::from_time());
    let now = time::now() / SECOND * SECOND;
    m.minutes = past::minutes(&mut s, now - 4 * HOUR);
    for ms in (now - 4 * HOUR..now - HOUR).step_by(SECOND as usize) {
        s.trade(m, ms, 1.);
    }
    for ms in (now - HOUR..now).step_by(500) {
        s.step(m, ms, 0.5);
        m.snap(ms + 500);
    }
    m.take_unsent();
    m.run = format!("{now}-{}", m.id);
    m.status = Status::Demo;
    m.note = "Simulated prices, not a real market".to_string();
    m.reload();
    s
}

/// A short, always equal market for tests: the first minutes before a full hour and the ones after it.
#[cfg(test)]
pub(crate) fn sample(minutes: i64, begin: i64) -> Market {
    let mut m = Market::new(crate::market::symbol("NQ").unwrap());
    let mut s = Simulator::new(&m, Dice::new(1));
    m.contract = "NQH7".to_string();
    for ms in (begin..begin + minutes * crate::time::MINUTE).step_by(100) {
        s.step(&mut m, ms, 0.1);
        m.snap(ms + 100);
    }
    m
}
