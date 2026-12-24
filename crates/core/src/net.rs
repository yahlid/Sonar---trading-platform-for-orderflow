//! Secure connections, the same for Rithmic, the calendar and updates.

use std::time::Duration;

/// Has to run once before anything connects.
pub fn prepare() {
    #[allow(deprecated)] // the newer one needs a C compiler and an assembler on Windows
    // an error only means that it was done already
    let _ = rustls::crypto::ring::default_provider().install_default();
}

/// Asks websites for something. It says nothing about you: only the name of the program.
pub fn client(seconds: u64) -> reqwest::Result<reqwest::Client> {
    prepare();
    reqwest::Client::builder()
        .user_agent("Tidemark")
        .timeout(Duration::from_secs(seconds))
        .read_timeout(Duration::from_secs(30))
        .build()
}
