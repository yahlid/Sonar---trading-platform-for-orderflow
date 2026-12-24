//! Live data from Rithmic. Read-only: it logs in to market data and history, never to the order system.
//!
//! - `messages`  what is sent and received
//! - `session`   one connection
//! - `live`      trades and the order book as they happen, and reconnecting
//! - `history`   what happened before
//! - `check`     the connection check on the start page
//! - `fault`     errors in plain words

mod check;
#[cfg(feature = "conformance")]
pub mod conformance;
mod fault;
mod history;
mod live;
mod messages;
mod session;
#[cfg(test)]
mod tests;

use std::future::Future;
use std::pin::Pin;
use std::time::Duration;

use tokio::sync::mpsc::{unbounded_channel, UnboundedSender};
use tokio::task::JoinHandle;

pub use check::check;
pub use fault::{Fault, Plain};
pub use history::Reach;
use live::{Command, Live};

use super::Feed;
use crate::market::SharedMarket;
use crate::storage::Login;

pub struct RithmicFeed {
    commands: UnboundedSender<Command>,
    task: Option<JoinHandle<()>>,
}

impl RithmicFeed {
    pub fn new(login: Login, reach: Reach) -> Self {
        let (commands, received) = unbounded_channel();
        let task = tokio::spawn(Live::new(login, reach, received).run());
        Self { commands, task: Some(task) }
    }
}

impl Feed for RithmicFeed {
    // sending fails only after the task has ended, when nobody is interested anymore
    fn select(&mut self, m: SharedMarket) {
        let _ = self.commands.send(Command::Watch(m));
    }

    fn resync(&mut self) {
        let _ = self.commands.send(Command::Resync);
    }

    fn is_simulated(&self) -> bool {
        false
    }

    fn stop(&mut self) -> Pin<Box<dyn Future<Output = ()> + Send + '_>> {
        Box::pin(async {
            let _ = self.commands.send(Command::Stop);
            if let Some(mut task) = self.task.take() {
                if tokio::time::timeout(Duration::from_secs(5), &mut task).await.is_err() {
                    task.abort();
                }
            }
        })
    }
}
