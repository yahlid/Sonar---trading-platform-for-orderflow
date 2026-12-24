use std::f64::consts::TAU;

/// Random numbers (xoshiro256++), good enough for an invented market.
pub struct Dice([u64; 4]);

impl Dice {
    pub fn new(seed: u64) -> Self {
        let mut z = seed;
        Self(std::array::from_fn(|_| {
            z = z.wrapping_add(0x9E37_79B9_7F4A_7C15);
            let mut x = z;
            x = (x ^ (x >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
            x = (x ^ (x >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
            x ^ (x >> 31)
        }))
    }

    pub fn from_time() -> Self {
        let since = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH);
        Self::new(since.map_or(1, |d| d.as_nanos() as u64))
    }

    fn next(&mut self) -> u64 {
        let s = &mut self.0;
        let out = s[0].wrapping_add(s[3]).rotate_left(23).wrapping_add(s[0]);
        let t = s[1] << 17;
        s[2] ^= s[0];
        s[3] ^= s[1];
        s[1] ^= s[2];
        s[0] ^= s[3];
        s[2] ^= t;
        s[3] = s[3].rotate_left(45);
        out
    }

    /// From 0 up to but not including 1.
    pub fn part(&mut self) -> f64 {
        (self.next() >> 11) as f64 / (1u64 << 53) as f64
    }

    pub fn chance(&mut self, p: f64) -> bool {
        self.part() < p
    }

    pub fn between(&mut self, a: f64, b: f64) -> f64 {
        a + (b - a) * self.part()
    }

    /// A whole number from `a` up to but not including `b`.
    pub fn whole(&mut self, a: i32, b: i32) -> i32 {
        a + (self.part() * f64::from(b - a)) as i32
    }

    pub fn gauss(&mut self, mean: f64, spread: f64) -> f64 {
        let r = (-2. * (1. - self.part()).ln()).sqrt();
        mean + spread * r * (TAU * self.part()).cos()
    }

    pub fn log_normal(&mut self, mean: f64, spread: f64) -> f64 {
        self.gauss(mean, spread).exp()
    }

    pub fn exponential(&mut self, mean: f64) -> f64 {
        -mean * (1. - self.part()).ln()
    }

    /// Mostly small, now and then very large, like the sizes of real trades.
    pub fn pareto(&mut self, shape: f64) -> f64 {
        (1. - self.part()).powf(-1. / shape)
    }

    pub fn triangular(&mut self, low: f64, high: f64, mode: f64) -> f64 {
        let (u, c) = (self.part(), (mode - low) / (high - low));
        if u < c {
            low + (u * (high - low) * (mode - low)).sqrt()
        } else {
            high - ((1. - u) * (high - low) * (high - mode)).sqrt()
        }
    }
}
