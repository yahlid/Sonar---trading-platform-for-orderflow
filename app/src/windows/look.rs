use std::ffi::c_void;

use tauri::{Manager, Runtime, WebviewWindow, WebviewWindowBuilder};
use windows_sys::Win32::Graphics::Dwm::{
    DwmSetWindowAttribute, DWMWA_CAPTION_COLOR, DWMWA_TEXT_COLOR, DWMWA_USE_IMMERSIVE_DARK_MODE,
};

use super::WINDOW_CLASS;

/// Tauri turns these off by itself, but only when it is given nothing else to pass on.
const USUAL: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection";

pub fn prepare<'a, R: Runtime, M: Manager<R>>(
    window: WebviewWindowBuilder<'a, R, M>,
    watch: Option<u16>,
) -> WebviewWindowBuilder<'a, R, M> {
    let window = window.window_classname(WINDOW_CLASS);
    match watch {
        Some(port) => window.additional_browser_args(&format!("{USUAL} --remote-debugging-port={port}")),
        None => window,
    }
}

/// The title bar in the color of the app. Older Windows versions ignore this.
pub fn dark_title(window: &WebviewWindow) {
    let Ok(handle) = window.hwnd() else { return };
    // blue, green, red
    for (what, value) in
        [(DWMWA_USE_IMMERSIVE_DARK_MODE, 1_u32), (DWMWA_CAPTION_COLOR, 0x1f_1d1d), (DWMWA_TEXT_COLOR, 0xe6_e3e3)]
    {
        let value: *const u32 = &raw const value;
        // SAFETY: the window is open, and the value is a u32 that lives longer than the call.
        unsafe { DwmSetWindowAttribute(handle.0, what as u32, value.cast::<c_void>(), 4) };
    }
}
