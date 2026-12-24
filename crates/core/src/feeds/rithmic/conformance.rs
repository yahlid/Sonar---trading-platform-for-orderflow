//! Before Rithmic lets a new app onto a real system, they want to see it log in to their test system and stay there.
//! This does that and nothing else, and it can only reach the system called "Rithmic Test".

use std::time::Duration;

use tokio::time::{timeout_at, Instant};

use super::messages::Service;
use super::session::Session;
use super::Fault;
use crate::storage::Login;

pub const SYSTEM: &str = "Rithmic Test";
pub const GATEWAY: &str = "rituz00100.rithmic.com:443";

/// Stays logged in to the order service of the test system, where Rithmic looks. It sends no orders.
pub async fn stay(
    user: String,
    password: String,
    app: (String, String),
    time: Duration,
    mut say: impl FnMut(&str),
) -> Result<(), Fault> {
    let (app_name, app_version) = app;
    let login = Login { user, password, app_name, app_version, system_name: SYSTEM.into(), url: GATEWAY.into() };
    let mut session = Session::open(&login, Service::OrdersOfTheTestSystem).await?;
    say("Logged in. Tell Rithmic it is running, and keep this window open until they say they are done.");
    let end = Instant::now() + time;
    while let Ok(packet) = timeout_at(end, session.next()).await {
        if let Err(e) = packet {
            say(&format!("{}. Logging in again.", e.explain(SYSTEM).what));
            tokio::time::sleep(Duration::from_secs(10)).await;
            session = Session::open(&login, Service::OrdersOfTheTestSystem).await?;
            say("Logged in again.");
        }
    }
    session.close().await;
    Ok(())
}
