//! What is kept on disk. All of it stays in the user's own folder.

mod ini;
mod journal;
mod login;
mod recorder;
mod recordings;
mod saved;
mod settings;

pub use journal::{Change, Journal};
pub use login::{Login, LoginFile, Options, Shown, Typed};
pub use recorder::{Job, Recorder};
pub use recordings::{list, load, load_marks, Marks, Recording, Session};
pub use saved::save;
pub use settings::Settings;

use std::fmt;
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::Path;

/// Writes a file so that it is never half written: there is always the old or the new one.
fn replace(path: &Path, data: &[u8]) -> Result<(), Problem> {
    if let Some(folder) = path.parent() {
        fs::create_dir_all(folder)?;
    }
    let new = path.with_extension("new");
    let mut file = File::create(&new)?;
    file.write_all(data)?;
    file.sync_all()?;
    drop(file);
    Ok(fs::rename(new, path)?)
}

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
