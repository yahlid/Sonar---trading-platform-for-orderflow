//! flowdex.log in your folder: what happened since the last start. It never contains the login.

use std::fs::File;
use std::io;
use std::path::Path;

use env_logger::{Builder, Target};

pub fn start(path: &Path) -> io::Result<()> {
    let file = File::create(path)?;
    let _ = Builder::new()
        .parse_filters("warn,flowdex=info,flowdex_core=info,flowdex_server=info")
        .target(Target::Pipe(Box::new(file)))
        .try_init();
    std::panic::set_hook(Box::new(|why| log::error!("{why}")));
    log::info!("Flowdex {}", env!("CARGO_PKG_VERSION"));
    Ok(())
}
