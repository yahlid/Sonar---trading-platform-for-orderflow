//! The small local server the window of Tidemark talks to. It listens on this computer only.
//!
//! - [`program`]  what is open: the simulated market or live data, the login, updates
//! - [`options`]  what can be set when starting
//! - `routes`     one file for each group of addresses
//! - `guard`      who may ask
//! - `pages`      the files of `ui/`, packed into the program

mod guard;
mod options;
mod pages;
mod program;
mod routes;

use std::future::{Future, IntoFuture};
use std::io;
use std::sync::Arc;

use tokio::net::TcpListener;

pub use options::Options;
pub use program::{Desktop, Kind, Program};

/// Settings of versions before 2 were kept by the window for this address only, so always try it first.
pub const PORT: u16 = 8431;

/// Finds a free address. With another program on the first one, it takes one of the next.
pub async fn listen(first: u16) -> io::Result<TcpListener> {
    for port in first..first.saturating_add(20) {
        if let Ok(l) = TcpListener::bind(("127.0.0.1", port)).await {
            return Ok(l);
        }
    }
    Err(io::Error::other("Another program uses all the addresses Tidemark can use. Restart your PC and try again."))
}

/// Answers until `end`, then saves and logs out.
pub async fn serve(listener: TcpListener, program: Arc<Program>, end: impl Future<Output = ()>) -> io::Result<()> {
    let app = routes::all(program.clone());
    tokio::select! {
        r = axum::serve(listener, app).into_future() => r?,
        () = end => {}
    }
    program.close().await;
    Ok(())
}
