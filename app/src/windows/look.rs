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
pub fn color_title(window: &WebviewWindow, light: bool) {
    let Ok(handle) = window.hwnd() else { return };
    // blue, green, red: the frame and the text of the two themes in ui/theme/palettes.js
    let (back, text) = if light { (0xed_ecec, 0x26_211d) } else { (0x20_1f1f, 0xea_e8e8) };
    for (what, value) in
        [(DWMWA_USE_IMMERSIVE_DARK_MODE, u32::from(!light)), (DWMWA_CAPTION_COLOR, back), (DWMWA_TEXT_COLOR, text)]
    {
        let value: *const u32 = &raw const value;
        // SAFETY: the window is open, and the value is a u32 that lives longer than the call.
        unsafe { DwmSetWindowAttribute(handle.0, what as u32, value.cast::<c_void>(), 4) };
    }
}
