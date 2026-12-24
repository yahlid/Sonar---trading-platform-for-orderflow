//! Tidemark as an installed program: its own window, no browser and no console.
//!
//! The window shows the pages of the local server. Pages get no access to Tauri: what they may ask for is in
//! `crates/server/src/routes/program.rs`, and nothing else.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod logs;
mod shell;
mod window;

#[cfg(windows)]
#[path = "windows/mod.rs"]
mod system;
#[cfg(not(windows))]
#[path = "other.rs"]
mod system;

use std::error::Error;
use std::process::ExitCode;
use std::sync::Arc;
use std::time::Duration;

use tauri::async_runtime::block_on;
use tidemark_server::{listen, serve, Options, Program};
use tokio::sync::oneshot;

use shell::Shell;

const NAME: &str = "Tidemark";
const NO_WEBVIEW: &str =
    "Tidemark needs Microsoft Edge WebView2, a free part of Windows that is missing on this PC.\n\n\
    Press OK to open its page at Microsoft. Install it, then start Tidemark again.";
const WEBVIEW_PAGE: &str = "https://go.microsoft.com/fwlink/p/?LinkId=2124703";

fn main() -> ExitCode {
    let options = match Options::read(std::env::args().skip(1)) {
        Ok(o) => o,
        Err(e) => {
            system::tell(&format!("Tidemark was started with something it does not know: {e}"));
            return ExitCode::FAILURE;
        }
    };
    let Some(only) = system::OnlyOne::claim() else { return ExitCode::SUCCESS };
    let log = options.folder.join("tidemark.log");
    if let Err(e) = std::fs::create_dir_all(&options.folder).and_then(|()| logs::start(&log)) {
        system::tell(&format!("Tidemark cannot write in its folder:\n{}\n\n{e}", options.folder.display()));
        return ExitCode::FAILURE;
    }
    if tauri::webview_version().is_err() {
        system::offer(NO_WEBVIEW, WEBVIEW_PAGE);
        return ExitCode::FAILURE;
    }
    let shell = match run(options) {
        Ok(shell) => shell,
        Err(e) => {
            log::error!("Tidemark stopped: {e}");
            system::tell(&format!("Tidemark could not start.\n\nThe reason is in this file:\n{}", log.display()));
            return ExitCode::FAILURE;
        }
    };
    if let Some(setup) = shell.to_install() {
        only.give_up(); // the setup refuses to start while Tidemark is open
        if let Err(e) = system::start_setup(&setup) {
            log::error!("the setup did not start: {e}");
            system::tell(
                "Windows did not let the update start. The version you have still works: open Tidemark again.",
            );
        }
    }
    ExitCode::SUCCESS
}

/// Shows the window until it is closed. Everything is saved when this returns.
fn run(options: Options) -> Result<Arc<Shell>, Box<dyn Error>> {
    let shell = Arc::new(Shell::default());
    let (folder, watch) = (options.folder.clone(), options.watch);
    let (listener, program, page) = block_on(async {
        let listener = listen(options.port).await?;
        let program = Program::new(options, Some(shell.clone()), cfg!(not(debug_assertions)));
        let page = program.first_page().await;
        std::io::Result::Ok((listener, program, page))
    })?;
    let port = listener.local_addr()?.port();
    let (close, closed) = oneshot::channel::<()>();
    let server = tauri::async_runtime::spawn(serve(listener, program, async {
        let _ = closed.await;
    }));

    window::show(&shell, port, page, &folder, watch)?;

    drop(close);
    let ended = block_on(async { tokio::time::timeout(Duration::from_secs(10), server).await });
    if !matches!(ended, Ok(Ok(Ok(())))) {
        log::warn!("the server did not end as it should");
    }
    Ok(shell)
}
