use std::ffi::OsStr;
use std::ptr::null_mut;

use windows_sys::Win32::UI::Shell::ShellExecuteW;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    MessageBoxW, IDOK, MB_ICONINFORMATION, MB_ICONWARNING, MB_OKCANCEL, SW_SHOWNORMAL,
};

use super::wide;
use crate::NAME;

fn message(text: &str, style: u32) -> i32 {
    // SAFETY: both texts end with a zero and live longer than the call.
    unsafe { MessageBoxW(null_mut(), wide(text).as_ptr(), wide(NAME).as_ptr(), style) }
}

pub fn tell(text: &str) {
    message(text, MB_ICONWARNING);
}

/// A message that can open a page.
pub fn offer(text: &str, page: &str) {
    if message(text, MB_ICONINFORMATION | MB_OKCANCEL) == IDOK {
        open(page.as_ref());
    }
}

/// Opens a folder or a page like a double-click would.
pub fn open(what: &OsStr) {
    let (verb, what) = (wide("open"), wide(what));
    // SAFETY: the texts end with a zero and live longer than the call; the rest may be empty.
    unsafe {
        ShellExecuteW(null_mut(), verb.as_ptr(), what.as_ptr(), std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL)
    };
}
