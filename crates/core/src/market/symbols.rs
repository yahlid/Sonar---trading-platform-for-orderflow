//! The markets Tidemark knows.

pub struct Symbol {
    pub root: &'static str,
    pub exchange: &'static str,
    pub tick: f64,
    /// Day session in minutes of the New York day.
    pub day: [i32; 2],
    /// From how many contracts a trade counts as big.
    pub big: i32,
    /// Only for the simulated market: where it starts, and how many contracts wait at a price (1 = normal).
    /// A thin market moves faster.
    pub demo_price: f64,
    pub demo_thick: f64,
}

const fn cme(root: &'static str, demo_price: f64, big: i32, demo_thick: f64) -> Symbol {
    Symbol { root, exchange: "CME", tick: 0.25, day: [570, 960], big, demo_price, demo_thick }
}

pub static SYMBOLS: [Symbol; 6] = [
    cme("NQ", 30_000., 30, 0.25),
    cme("MNQ", 30_000., 50, 0.3),
    cme("ES", 6_000., 100, 1.),
    cme("MES", 6_000., 100, 1.),
    Symbol { root: "CL", exchange: "NYMEX", tick: 0.01, day: [540, 870], big: 30, demo_price: 70., demo_thick: 0.7 },
    Symbol { root: "GC", exchange: "COMEX", tick: 0.10, day: [500, 810], big: 30, demo_price: 2_600., demo_thick: 0.5 },
];

pub fn symbol(root: &str) -> Option<&'static Symbol> {
    SYMBOLS.iter().find(|s| s.root == root)
}
