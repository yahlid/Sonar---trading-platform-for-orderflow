//! What is kept on disk. All of it stays in the user's own folder.

mod ini;
mod journal;
mod login;
mod recorder;
mod recordings;
mod saved;

pub use journal::{Change, Journal};
pub use login::{Login, LoginFile, Options, Shown, Typed};
pub use recorder::{Job, Recorder};
pub use recordings::{list, load, load_marks, Marks, Recording, Session};
pub use saved::save;

use std::fmt;
use std::io;

/// Why something could not be read or saved, in words for the page.
#[derive(Debug)]
pub enum Problem {
    Disk(io::Error),
    Wrong(String),
}

impl fmt::Display for Problem {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            Self::Disk(e) => write!(f, "{e}"),
            Self::Wrong(s) => f.write_str(s),
        }
    }
}

impl std::error::Error for Problem {}

impl From<io::Error> for Problem {
    fn from(e: io::Error) -> Self {
        Self::Disk(e)
    }
}

impl From<&str> for Problem {
    fn from(s: &str) -> Self {
        Self::Wrong(s.to_string())
    }
}
