use serde::{Deserialize, Serialize};

use crate::market::Price;
use crate::time::Ms;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    /// Placed, or already there when the book came into view.
    Add,
    There,
    /// There for five minutes.
    Stay,
    Fill,
    Pull,
    /// Refilled again and again: possibly an iceberg order.
    Ice,
    /// Out of view, or slowly an ordinary size again.
    Out,
}

/// The names are short because recordings hold thousands of these. An event can be told again with the same id
/// when more is known.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Event {
    #[serde(rename = "i")]
    pub id: u64,
    #[serde(rename = "k")]
    pub kind: Kind,
    /// When the order appeared, when this was said, and when it ended (0 = still there).
    #[serde(rename = "t")]
    pub since: Ms,
    #[serde(rename = "s")]
    pub said: Ms,
    #[serde(rename = "e")]
    pub ended: Ms,
    #[serde(rename = "p")]
    pub price: Price,
    /// -1 to buy, 1 to sell.
    #[serde(rename = "d")]
    pub side: i32,
    #[serde(rename = "n")]
    pub size: i32,
    #[serde(rename = "f")]
    pub filled: i32,
    #[serde(rename = "g")]
    pub pulled: i32,
    /// How many times larger than the prices around it.
    #[serde(rename = "x", default, skip_serializing_if = "Option::is_none")]
    pub times: Option<f64>,
    /// How much of it was filled, in percent.
    #[serde(rename = "q", default, skip_serializing_if = "Option::is_none")]
    pub share: Option<i32>,
    /// How close the price had come when it was pulled, in ticks.
    #[serde(rename = "b", default, skip_serializing_if = "Option::is_none")]
    pub gap: Option<i32>,
    /// An order of the same size appeared here at the same moment. Only a hint.
    #[serde(rename = "to", default, skip_serializing_if = "Option::is_none")]
    pub moved_to: Option<Price>,
    #[serde(rename = "r", default, skip_serializing_if = "Option::is_none")]
    pub refills: Option<usize>,
    /// How sure, from 1 to 3.
    #[serde(rename = "c", default, skip_serializing_if = "Option::is_none")]
    pub sure: Option<u8>,
}
