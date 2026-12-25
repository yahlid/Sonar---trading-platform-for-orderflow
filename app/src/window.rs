use std::path::Path;
use std::sync::Arc;

use tauri::webview::Color;
use tauri::{Theme, WebviewUrl, WebviewWindowBuilder};

use crate::shell::Shell;
use crate::{system, NAME};

const BACKGROUND: Color = Color(0x0c, 0x0c, 0x0d, 0xff);

/// Opens the window and waits until it is closed.
pub fn show(shell: &Arc<Shell>, port: u16, page: &str, folder: &Path, watch: Option<u16>) -> tauri::Result<()> {
    let address = format!("http://localhost:{port}");
    let first = format!("{address}{page}").parse().map_err(tauri::Error::InvalidUrl)?;
    let app = tauri::Builder::default().build(tauri::generate_context!())?;
    let window = WebviewWindowBuilder::new(&app, "main", WebviewUrl::External(first))
        .title(NAME)
        .inner_size(1500., 900.)
        .min_inner_size(900., 600.)
        .maximized(true)
        .theme(Some(Theme::Dark))
        .background_color(BACKGROUND)
        .data_directory(folder.join("window"))
        .on_navigation(move |to| to.origin().ascii_serialization() == address);
    let window = system::prepare(window, watch).build()?;
    system::color_title(&window, false);
    shell.opened(window);
    app.run_return(|_, _| {});
    Ok(())
}
