//! Tidemark without its own window: it opens the simulated market and you look at it in a browser. For developing
//! and for tests.

use tidemark_server::{listen, serve, Kind, Options, Program};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    env_logger::Builder::from_env(env_logger::Env::default().default_filter_or("info")).init();
    let options = Options::read(std::env::args().skip(1))?;
    std::fs::create_dir_all(&options.folder)?;
    let listener = listen(options.port).await?;
    println!("Tidemark is running at http://localhost:{}  (Ctrl+C to stop)", listener.local_addr()?.port());
    let program = Program::new(options, None, false);
    program.open(Kind::Demo).await?;
    serve(listener, program, async {
        let _ = tokio::signal::ctrl_c().await;
    })
    .await?;
    Ok(())
}
