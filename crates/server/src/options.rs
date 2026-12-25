use std::path::PathBuf;

use flowdex_core::market::{symbol, Symbol, SYMBOLS};

/// What can be set when starting. All of it has a good default.
pub struct Options {
    /// The folder with the login, recordings and journal.
    pub folder: PathBuf,
    pub port: u16,
    pub symbol: &'static Symbol,
    /// Download the economic calendar.
    pub news: bool,
    /// Also record the simulated market, marked as simulated.
    pub record_simulated: bool,
    /// For tests: look for updates here instead of at GitHub.
    pub updates: Option<String>,
    /// For tests: lets one look inside the window at this port.
    pub watch: Option<u16>,
}

impl Default for Options {
    fn default() -> Self {
        Self {
            folder: own_folder(),
            port: crate::PORT,
            symbol: &SYMBOLS[0],
            news: true,
            record_simulated: false,
            updates: None,
            watch: None,
        }
    }
}

/// It has the first name of the program, so everything saved before the new name is still found.
fn own_folder() -> PathBuf {
    if cfg!(windows) {
        dirs::data_local_dir().unwrap_or_default().join("Tidemark")
    } else {
        dirs::home_dir().unwrap_or_default().join(".tidemark")
    }
}

impl Options {
    pub const HELP: &str =
        "--folder <path>  --port <number>  --symbol <NQ>  --no-news  --record  --updates <url>  --watch <port>";

    pub fn read(mut args: impl Iterator<Item = String>) -> Result<Self, String> {
        let mut o = Self::default();
        while let Some(name) = args.next() {
            let mut value = || args.next().ok_or(format!("{name} needs a value"));
            match name.as_str() {
                "--folder" => o.folder = value()?.into(),
                "--port" => o.port = number(&value()?)?,
                "--symbol" => o.symbol = symbol(&value()?).ok_or("this market is not known")?,
                "--no-news" => o.news = false,
                "--record" => o.record_simulated = true,
                "--updates" => o.updates = Some(value()?),
                "--watch" => o.watch = Some(number(&value()?)?),
                _ => return Err(format!("{name} is not known. There are: {}", Self::HELP)),
            }
        }
        Ok(o)
    }
}

fn number(s: &str) -> Result<u16, String> {
    s.parse().map_err(|_| format!("{s} is not a port"))
}
