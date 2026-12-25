//! Flowdex is made for Windows. This is just enough to open its window elsewhere while developing.

use std::ffi::OsStr;
use std::io;
use std::path::Path;

use tauri::{Manager, Runtime, WebviewWindow, WebviewWindowBuilder};

pub struct OnlyOne;

impl OnlyOne {
    #[allow(clippy::unnecessary_wraps)] // on Windows it can be None
    pub fn claim() -> Option<Self> {
        Some(Self)
    }

    pub fn give_up(self) {}
}

pub fn prepare<'a, R: Runtime, M: Manager<R>>(
    window: WebviewWindowBuilder<'a, R, M>,
    _watch: Option<u16>,
) -> WebviewWindowBuilder<'a, R, M> {
    window
}

pub fn color_title(_: &WebviewWindow, _light: bool) {}

pub fn notify(title: &str, text: &str, _clicked: impl Fn() + Send + Sync + 'static) -> Result<(), String> {
    println!("{title}: {text}");
    Ok(())
}

pub fn open(what: &OsStr) {
    println!("open {}", what.display());
}

pub fn tell(text: &str) {
    eprintln!("{text}");
}

pub fn offer(text: &str, page: &str) {
    eprintln!("{text}\n{page}");
}

pub fn start_setup(_: &Path) -> io::Result<()> {
    Err(io::ErrorKind::Unsupported.into())
}
