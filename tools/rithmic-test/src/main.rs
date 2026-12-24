use std::io::{stdin, stdout, Write};
use std::process::ExitCode;
use std::time::Duration;

use tidemark_core::feeds::rithmic::conformance::{stay, SYSTEM};

const ABOUT: &str = "For Rithmic's conformance test only.  rithmic-test [hours]

Before Rithmic lets a new app onto a real system, they want to see it log in to their test system and stay logged in.
This does that and nothing else, so Tidemark itself never has to touch the order system:
  - it can only reach the system called \"Rithmic Test\", which has no real accounts and no real money
  - it logs in to the order service there, because that is where Rithmic looks, and sends no orders
Use the TEST login that Rithmic gives you, never your Lucid login. Ask Rithmic when to run it and for how long.
";

fn ask(what: &str) -> String {
    print!("{what}: ");
    let _ = stdout().flush();
    let mut line = String::new();
    let _ = stdin().read_line(&mut line);
    line.trim().to_string()
}

#[tokio::main]
async fn main() -> ExitCode {
    println!("{ABOUT}");
    let hours = std::env::args().nth(1).and_then(|h| h.parse().ok()).unwrap_or(8_u64);
    let user = ask("Test user name");
    let password = rpassword::prompt_password("Test password (stays invisible): ").unwrap_or_default();
    let name = ask("App name agreed with Rithmic");
    let version = Some(ask("App version [1.0]")).filter(|v| !v.is_empty()).unwrap_or("1.0".into());
    if [&user, &password, &name].iter().any(|s| s.is_empty()) {
        println!("All of these are needed. Rithmic gives them to you with your test access.");
        return ExitCode::FAILURE;
    }
    let logged_in = stay(user, password, (name, version), Duration::from_secs(hours * 3600), |line| println!("{line}"));
    tokio::select! {
        end = logged_in => if let Err(fault) = end {
            let e = fault.explain(SYSTEM);
            println!("\n{}\n{}", e.what, e.todo);
            return ExitCode::FAILURE;
        },
        _ = tokio::signal::ctrl_c() => println!("\nStopped."),
    }
    ExitCode::SUCCESS
}
