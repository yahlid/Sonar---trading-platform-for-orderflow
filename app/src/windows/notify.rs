use tauri_winrt_notification::Toast;

/// The same name is on the Start menu entry that the setup makes. Windows shows nothing without it.
const APP_ID: &str = "Tidemark.Tidemark";

pub fn notify(title: &str, text: &str, clicked: impl Fn() + Send + Sync + 'static) -> Result<(), String> {
    Toast::new(APP_ID)
        .title(title)
        .text1(text)
        .on_activated(move |_| {
            clicked();
            Ok(())
        })
        .show()
        .map_err(|e| e.to_string())
}
