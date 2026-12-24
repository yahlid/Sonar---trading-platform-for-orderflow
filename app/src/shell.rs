use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock, PoisonError};

use tauri::{AppHandle, Manager, WebviewWindow};
use tidemark_server::Desktop;

use crate::system;

/// What the pages can ask of the window.
#[derive(Default)]
pub struct Shell {
    window: OnceLock<WebviewWindow>,
    install: Mutex<Option<PathBuf>>,
}

impl Shell {
    pub fn opened(&self, window: WebviewWindow) {
        let _ = self.window.set(window);
    }

    /// The setup file to start once everything is closed.
    pub fn to_install(&self) -> Option<PathBuf> {
        self.install.lock().unwrap_or_else(PoisonError::into_inner).take()
    }

    fn app(&self) -> Option<&AppHandle> {
        self.window.get().map(Manager::app_handle)
    }
}

pub fn to_front(window: &WebviewWindow) {
    let _ = window.unminimize();
    let _ = window.set_focus();
}

impl Desktop for Shell {
    fn notify(&self, title: &str, text: &str) {
        let Some(window) = self.window.get().cloned() else { return };
        match system::notify(title, text, move || to_front(&window)) {
            Ok(()) => log::info!("notification sent"),
            Err(e) => log::warn!("the notification failed: {e}"), // this must never stop the chart
        }
    }

    fn show_folder(&self, folder: &Path) {
        system::open(folder.as_os_str());
    }

    fn install(&self, setup: PathBuf) {
        *self.install.lock().unwrap_or_else(PoisonError::into_inner) = Some(setup);
        if let Some(app) = self.app() {
            app.exit(0);
        }
    }
}
