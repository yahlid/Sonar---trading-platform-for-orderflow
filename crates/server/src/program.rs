//! What is open: the simulated market or live data. Also the login, updates, and what only a window can do.

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, PoisonError};

use flowdex_core::engine::{Engine, Running, Setup};
use flowdex_core::feeds::{DemoFeed, Feed, RithmicFeed};
use flowdex_core::news::{self, Calendar};
use flowdex_core::storage::{LoginFile, Problem};
use flowdex_core::updates::{About, Updates};
use serde::{Deserialize, Serialize};
use tokio::sync::{watch, Mutex as AsyncMutex};

use crate::Options;

/// What only the window can do. Without one, in a browser, nothing of this happens.
pub trait Desktop: Send + Sync {
    fn notify(&self, title: &str, text: &str);
    fn show_folder(&self, folder: &Path);
    /// The title bar goes with the theme of the pages.
    fn title(&self, light: bool);
    /// Close the program and let this file install the new version.
    fn install(&self, setup: PathBuf);
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Demo,
    Live,
}

pub struct Program {
    pub options: Options,
    pub login: LoginFile,
    /// None when run from the source code: there is nothing to install over.
    pub updates: Option<Arc<Updates>>,
    pub desktop: Option<Arc<dyn Desktop>>,
    calendar: watch::Receiver<Arc<Calendar>>,
    /// Only one market is opened or closed at a time.
    opening: AsyncMutex<()>,
    open: Mutex<Option<Running>>,
}

impl Program {
    pub fn new(options: Options, desktop: Option<Arc<dyn Desktop>>, installed: bool) -> Arc<Self> {
        let updates = (installed || options.updates.is_some()).then(|| {
            let updates = Updates::new(About::this(), options.folder.join("update"), options.updates.clone());
            Arc::new(updates)
        });
        if let Some(u) = updates.clone() {
            tokio::spawn(async move { u.run().await });
        }
        Arc::new(Self {
            login: LoginFile::new(options.folder.join("config.ini")),
            updates,
            desktop,
            calendar: news::start(options.folder.join("calendar-cache.json"), options.news),
            opening: AsyncMutex::default(),
            open: Mutex::default(),
            options,
        })
    }

    fn running<T>(&self, f: impl FnOnce(&mut Option<Running>) -> T) -> T {
        f(&mut self.open.lock().unwrap_or_else(PoisonError::into_inner))
    }

    pub fn engine(&self) -> Option<Arc<Engine>> {
        self.running(|r| r.as_ref().map(|r| r.engine.clone()))
    }

    pub fn now(&self) -> Option<Kind> {
        self.engine().map(|e| if e.is_simulated() { Kind::Demo } else { Kind::Live })
    }

    /// The folder where everything of yours is kept.
    pub fn home(&self) -> &Path {
        &self.options.folder
    }

    pub fn recordings(&self) -> PathBuf {
        self.options.folder.join("recordings")
    }

    /// Where the window begins: with a login you choose what to open, without one there is only the simulated market.
    pub async fn first_page(&self) -> &'static str {
        if self.login.shown().filled {
            return "/start";
        }
        match self.open(Kind::Demo).await {
            Ok(()) => "/",
            Err(_) => "/start",
        }
    }

    /// Opens the simulated market or live data, and closes the other one.
    pub async fn open(&self, kind: Kind) -> Result<(), Problem> {
        let _one_at_a_time = self.opening.lock().await;
        if self.now() == Some(kind) {
            return Ok(());
        }
        let (feed, record): (Box<dyn Feed>, bool) = match kind {
            Kind::Demo => (Box::new(DemoFeed::default()), self.options.record_simulated),
            Kind::Live => {
                let (login, options) = self.login.read()?;
                (Box::new(RithmicFeed::new(login, options.reach)), options.record)
            }
        };
        self.end().await;
        let recordings = self.recordings();
        let setup = Setup { feed, symbol: self.options.symbol, recordings, record, calendar: self.calendar.clone() };
        let started = setup.start();
        self.running(|r| *r = Some(started));
        log::info!("opened {kind:?}");
        Ok(())
    }

    async fn end(&self) {
        if let Some(r) = self.running(Option::take) {
            r.close().await;
        }
    }

    pub async fn close(&self) {
        let _one_at_a_time = self.opening.lock().await;
        self.end().await;
    }

    /// Downloads the new version, then the window closes and installs it.
    pub fn update(self: &Arc<Self>) {
        let (Some(updates), Some(desktop)) = (self.updates.clone(), self.desktop.clone()) else { return };
        tokio::spawn(async move {
            if let Some(setup) = updates.fetch().await {
                tokio::time::sleep(std::time::Duration::from_secs(1)).await; // so the page can say what happens
                desktop.install(setup);
            }
        });
    }
}
