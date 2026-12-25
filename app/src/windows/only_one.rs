use std::ptr::null;

use windows_sys::Win32::Foundation::{CloseHandle, GetLastError, ERROR_ALREADY_EXISTS, HANDLE};
use windows_sys::Win32::System::Threading::CreateMutexW;
use windows_sys::Win32::UI::WindowsAndMessaging::{FindWindowW, IsIconic, SetForegroundWindow, ShowWindow, SW_RESTORE};

use super::{wide, WINDOW_CLASS};

/// Windows' mark that Flowdex is open. The setup looks for it too. Versions with the first name, Tidemark, have the same one.
pub struct OnlyOne(HANDLE);

impl OnlyOne {
    /// None if Flowdex is open already. Its window then comes to the front.
    pub fn claim() -> Option<Self> {
        // SAFETY: the name ends with a zero and lives longer than the call.
        let (mark, open) = unsafe {
            let mark = CreateMutexW(null(), 0, wide("TidemarkProgram").as_ptr());
            (Self(mark), GetLastError() == ERROR_ALREADY_EXISTS)
        };
        if open {
            show_the_other();
            return None;
        }
        Some(mark)
    }

    /// Another Flowdex, or its setup, may start from now on.
    pub fn give_up(self) {}
}

impl Drop for OnlyOne {
    fn drop(&mut self) {
        // SAFETY: the mark is ours and is closed only here.
        unsafe { CloseHandle(self.0) };
    }
}

fn show_the_other() {
    // SAFETY: the name ends with a zero; a window that is gone by now is only ignored.
    unsafe {
        let window = FindWindowW(wide(WINDOW_CLASS).as_ptr(), null());
        if !window.is_null() {
            if IsIconic(window) != 0 {
                ShowWindow(window, SW_RESTORE);
            }
            SetForegroundWindow(window);
        }
    }
}
