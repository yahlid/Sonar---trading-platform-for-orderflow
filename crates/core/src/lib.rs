//! Everything Tidemark does without a window.
//!
//! - [`market`]   one market: trades, waiting orders and their history
//! - [`orders`]   what happens to the large waiting orders: placed, filled, pulled, refilled
//! - [`feeds`]    where the data comes from: the simulated market or Rithmic
//! - [`storage`]  what is kept on disk: recordings, journal, login, saved files
//! - [`engine`]   puts these together and tells the pages what is new, ten times a second
//! - [`news`]     the economic calendar
//! - [`updates`]  new versions of the program
//!
//! Tidemark only looks at data. Nothing in here can place, change or cancel an order.

pub mod engine;
pub mod feeds;
pub mod market;
pub mod net;
pub mod news;
pub mod orders;
pub mod storage;
pub mod time;
pub mod updates;
