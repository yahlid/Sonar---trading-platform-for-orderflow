//! Where the data comes from. Every feed writes whole-tick prices into a [`Market`](crate::market::Market).

mod demo;
pub mod rithmic;

use std::future::Future;
use std::pin::Pin;

#[cfg(test)]
pub(crate) use demo::sample;
pub use demo::{DemoFeed, Dice};
pub use rithmic::RithmicFeed;

use crate::market::SharedMarket;

/// None of these wait for anything: a feed works in the background and says in the market how it is going.
pub trait Feed: Send {
    /// Stops the market that was open and fills this one.
    fn select(&mut self, m: SharedMarket);

    /// Something was missed: get the whole order book again.
    fn resync(&mut self) {}

    /// Invented prices are always shown and recorded as such.
    fn is_simulated(&self) -> bool;

    fn stop(&mut self) -> Pin<Box<dyn Future<Output = ()> + Send + '_>>;
}
