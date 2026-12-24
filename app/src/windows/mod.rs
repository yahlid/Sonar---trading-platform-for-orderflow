//! What only Windows knows: one Tidemark at a time, the dark title bar, notifications, messages and the setup.

mod look;
mod messages;
mod notify;
mod only_one;
mod setup;

pub use look::{dark_title, prepare};
pub use messages::{offer, open, tell};
pub use notify::notify;
pub use only_one::OnlyOne;
pub use setup::start_setup;

/// How Windows tells our window apart from others with the same title.
const WINDOW_CLASS: &str = "Tidemark Window";

/// Text as Windows wants it.
fn wide(s: impl AsRef<std::ffi::OsStr>) -> Vec<u16> {
    use std::os::windows::ffi::OsStrExt;
    s.as_ref().encode_wide().chain([0]).collect()
}
