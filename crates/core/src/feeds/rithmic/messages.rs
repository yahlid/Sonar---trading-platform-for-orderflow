//! The few messages of Rithmic's R | Protocol API that Tidemark uses. There are none for orders.
//!
//! The numbers are Rithmic's own. Fields that Tidemark does not look at are left out.

use prost::Message;

/// A message with the number that tells Rithmic, and us, what it is.
pub trait Template: Message + Default {
    const ID: i32;
}

macro_rules! template {
    ($($name:ident = $id:literal),* $(,)?) => { $(impl Template for $name { const ID: i32 = $id; })* };
}

template! {
    LoginRequest = 10, LoginReply = 11, LogoutRequest = 12, SystemsRequest = 16, SystemsReply = 17, Heartbeat = 18,
    MarketDataRequest = 100, FrontMonthRequest = 113, FrontMonthReply = 114, LastTrade = 150, OrderBook = 156,
    TimeBarsRequest = 202, TimeBar = 203, TicksRequest = 206, TickBar = 207,
}
pub const FORCED_LOGOUT: i32 = 77;

/// What every message has: its number.
#[derive(Clone, PartialEq, Message)]
pub struct Base {
    #[prost(int32, optional, tag = "154467")]
    pub template_id: Option<i32>,
}

/// What every answer has: whose question it answers, and whether that went well.
#[derive(Clone, PartialEq, Message)]
pub struct Answer {
    #[prost(string, repeated, tag = "132760")]
    pub user_msg: Vec<String>,
    #[prost(string, repeated, tag = "132766")]
    pub rp_code: Vec<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(i32)]
pub enum Service {
    MarketData = 1,
    History = 3,
    /// Only for Rithmic's own test before they let a new app in. See tools/rithmic-test.
    #[cfg(feature = "conformance")]
    OrdersOfTheTestSystem = 2,
}

#[derive(Clone, PartialEq, Message)]
pub struct LoginRequest {
    #[prost(int32, tag = "154467")]
    pub template_id: i32,
    #[prost(string, tag = "153634")]
    pub template_version: String,
    #[prost(string, repeated, tag = "132760")]
    pub user_msg: Vec<String>,
    #[prost(string, tag = "131003")]
    pub user: String,
    #[prost(string, tag = "130004")]
    pub password: String,
    #[prost(string, tag = "130002")]
    pub app_name: String,
    #[prost(string, tag = "131803")]
    pub app_version: String,
    #[prost(string, tag = "153628")]
    pub system_name: String,
    #[prost(int32, tag = "153621")]
    pub infra_type: i32,
}

#[derive(Clone, PartialEq, Message)]
pub struct LoginReply {
    #[prost(double, optional, tag = "153633")]
    pub heartbeat_interval: Option<f64>,
}

#[derive(Clone, PartialEq, Message)]
pub struct LogoutRequest {
    #[prost(int32, tag = "154467")]
    pub template_id: i32,
}

#[derive(Clone, PartialEq, Message)]
pub struct SystemsRequest {
    #[prost(int32, tag = "154467")]
    pub template_id: i32,
    #[prost(string, repeated, tag = "132760")]
    pub user_msg: Vec<String>,
}

#[derive(Clone, PartialEq, Message)]
pub struct SystemsReply {
    #[prost(string, repeated, tag = "153628")]
    pub system_name: Vec<String>,
}

#[derive(Clone, PartialEq, Message)]
pub struct Heartbeat {
    #[prost(int32, tag = "154467")]
    pub template_id: i32,
}

pub const TRADES_AND_BOOK: u32 = 1 | 4;

#[derive(Clone, PartialEq, Message)]
pub struct MarketDataRequest {
    #[prost(int32, tag = "154467")]
    pub template_id: i32,
    #[prost(string, tag = "110100")]
    pub symbol: String,
    #[prost(string, tag = "110101")]
    pub exchange: String,
    /// 1 begins, 2 ends.
    #[prost(int32, tag = "100000")]
    pub request: i32,
    #[prost(uint32, tag = "154211")]
    pub update_bits: u32,
}

#[derive(Clone, PartialEq, Message)]
pub struct FrontMonthRequest {
    #[prost(int32, tag = "154467")]
    pub template_id: i32,
    #[prost(string, repeated, tag = "132760")]
    pub user_msg: Vec<String>,
    #[prost(string, tag = "110100")]
    pub symbol: String,
    #[prost(string, tag = "110101")]
    pub exchange: String,
}

#[derive(Clone, PartialEq, Message)]
pub struct FrontMonthReply {
    #[prost(string, optional, tag = "157095")]
    pub trading_symbol: Option<String>,
}

#[derive(Clone, PartialEq, Message)]
pub struct LastTrade {
    #[prost(string, optional, tag = "110100")]
    pub symbol: Option<String>,
    #[prost(uint32, optional, tag = "149138")]
    pub presence_bits: Option<u32>,
    #[prost(bool, optional, tag = "110121")]
    pub is_snapshot: Option<bool>,
    #[prost(double, optional, tag = "100006")]
    pub trade_price: Option<f64>,
    #[prost(int32, optional, tag = "100178")]
    pub trade_size: Option<i32>,
    /// 1 a buyer, 2 a seller.
    #[prost(int32, optional, tag = "112003")]
    pub aggressor: Option<i32>,
    #[prost(int32, optional, tag = "150100")]
    pub ssboe: Option<i32>,
    #[prost(int32, optional, tag = "150101")]
    pub usecs: Option<i32>,
}

/// What an [`OrderBook`] message is about.
pub mod update {
    pub const CLEAR: i32 = 1;
    pub const NO_BOOK: i32 = 2;
    pub const WHOLE: i32 = 3;
    pub const BEGIN: i32 = 4;
    pub const MIDDLE: i32 = 5;
}

#[derive(Clone, PartialEq, Message)]
pub struct OrderBook {
    #[prost(string, optional, tag = "110100")]
    pub symbol: Option<String>,
    #[prost(int32, optional, tag = "157608")]
    pub update_type: Option<i32>,
    #[prost(double, repeated, packed = "false", tag = "154282")]
    pub bid_price: Vec<f64>,
    #[prost(int32, repeated, packed = "false", tag = "154283")]
    pub bid_size: Vec<i32>,
    #[prost(double, repeated, packed = "false", tag = "154284")]
    pub ask_price: Vec<f64>,
    #[prost(int32, repeated, packed = "false", tag = "154285")]
    pub ask_size: Vec<i32>,
    #[prost(int32, optional, tag = "150100")]
    pub ssboe: Option<i32>,
    #[prost(int32, optional, tag = "150101")]
    pub usecs: Option<i32>,
}

pub const MINUTE_BAR: i32 = 2;
pub const TICK_BAR: i32 = 1;
pub const REGULAR: i32 = 1;
pub const OLDEST_FIRST: i32 = 1;

#[derive(Clone, PartialEq, Message)]
pub struct TimeBarsRequest {
    #[prost(int32, tag = "154467")]
    pub template_id: i32,
    #[prost(string, repeated, tag = "132760")]
    pub user_msg: Vec<String>,
    #[prost(string, tag = "110100")]
    pub symbol: String,
    #[prost(string, tag = "110101")]
    pub exchange: String,
    #[prost(int32, tag = "119200")]
    pub bar_type: i32,
    #[prost(int32, tag = "119112")]
    pub bar_type_period: i32,
    #[prost(int32, tag = "153002")]
    pub start_index: i32,
    #[prost(int32, tag = "153003")]
    pub finish_index: i32,
    #[prost(int32, tag = "149307")]
    pub time_order: i32,
}

#[derive(Clone, PartialEq, Message)]
pub struct TimeBar {
    /// Empty in the last answer.
    #[prost(string, repeated, tag = "132764")]
    pub rq_handler_rp_code: Vec<String>,
    #[prost(int32, optional, tag = "119100")]
    pub marker: Option<i32>,
    #[prost(uint64, optional, tag = "119110")]
    pub volume: Option<u64>,
    #[prost(uint64, optional, tag = "119117")]
    pub bid_volume: Option<u64>,
    #[prost(uint64, optional, tag = "119118")]
    pub ask_volume: Option<u64>,
    #[prost(double, optional, tag = "100019")]
    pub open_price: Option<f64>,
    #[prost(double, optional, tag = "100021")]
    pub close_price: Option<f64>,
    #[prost(double, optional, tag = "100012")]
    pub high_price: Option<f64>,
    #[prost(double, optional, tag = "100013")]
    pub low_price: Option<f64>,
}

#[derive(Clone, PartialEq, Message)]
pub struct TicksRequest {
    #[prost(int32, tag = "154467")]
    pub template_id: i32,
    #[prost(string, repeated, tag = "132760")]
    pub user_msg: Vec<String>,
    #[prost(string, tag = "110100")]
    pub symbol: String,
    #[prost(string, tag = "110101")]
    pub exchange: String,
    #[prost(int32, tag = "119200")]
    pub bar_type: i32,
    #[prost(int32, tag = "119208")]
    pub bar_sub_type: i32,
    #[prost(string, tag = "148162")]
    pub bar_type_specifier: String,
    #[prost(int32, tag = "153002")]
    pub start_index: i32,
    #[prost(int32, tag = "153003")]
    pub finish_index: i32,
    #[prost(int32, tag = "154020")]
    pub user_max_count: i32,
    #[prost(int32, tag = "149307")]
    pub time_order: i32,
}

#[derive(Clone, PartialEq, Message)]
pub struct TickBar {
    /// Empty in the last answer.
    #[prost(string, repeated, tag = "132764")]
    pub rq_handler_rp_code: Vec<String>,
    #[prost(uint64, optional, tag = "119205")]
    pub volume: Option<u64>,
    #[prost(uint64, optional, tag = "119213")]
    pub bid_volume: Option<u64>,
    #[prost(uint64, optional, tag = "119214")]
    pub ask_volume: Option<u64>,
    #[prost(double, optional, tag = "100021")]
    pub close_price: Option<f64>,
    #[prost(int32, repeated, packed = "false", tag = "119202")]
    pub data_bar_ssboe: Vec<i32>,
    #[prost(int32, repeated, packed = "false", tag = "119203")]
    pub data_bar_usecs: Vec<i32>,
}
