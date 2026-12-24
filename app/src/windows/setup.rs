use std::io;
use std::path::Path;
use std::process::{id, Command};

/// Installs the new version over this one. The setup waits until this program has ended, then opens the new one.
pub fn start_setup(file: &Path) -> io::Result<()> {
    let mut setup = Command::new(file);
    setup.args(["/SILENT", "/NORESTART", &format!("/waitfor={}", id())]);
    if let Some(folder) = file.parent() {
        setup.current_dir(folder);
    }
    setup.spawn()?;
    log::info!("started {}", file.display());
    Ok(())
}
