//! Keeps one market running, records it, and tells every open page what is new, ten times a second.

mod wire;

use std::path::PathBuf;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use tokio::sync::{mpsc, watch, Mutex as AsyncMutex};
use tokio::task::{spawn_blocking, JoinHandle};
use tokio::time::MissedTickBehavior;

use crate::feeds::Feed;
use crate::market::{lock, symbol, Market, SharedMarket, Status, Symbol};
use crate::news::Calendar;
use crate::storage::{Job, Problem, Recorder};
use crate::time::{self, Ms, MINUTE, SECOND};

const STEP: Duration = Duration::from_millis(100);
/// Without any message for this long the data is called old.
const STALE: Ms = 15 * SECOND;
/// A book that does not add up for this long is loaded again, but not more than once a minute.
const WRONG: Ms = 5 * SECOND;
/// Messages a page may fall behind before it is let go. It then connects again and gets everything.
const BEHIND: usize = 100;

pub type Text = Arc<str>;

struct Client {
    to: mpsc::Sender<Text>,
    /// Which market and which load of it this page has, and whether it has the newest calendar.
    seen: Option<(u64, u64)>,
    told: bool,
}

struct State {
    market: SharedMarket,
    recorder: Recorder,
    clients: Vec<Client>,
}

pub struct Engine {
    state: Mutex<State>,
    feed: AsyncMutex<Box<dyn Feed>>,
    /// The piece of the recording being written now. The next one waits for it, so nothing gets out of order.
    writing: AsyncMutex<()>,
    simulated: bool,
}

/// A running engine. Dropping it stops the updates, but only [`Running::close`] saves the last minute.
pub struct Running {
    pub engine: Arc<Engine>,
    updates: JoinHandle<()>,
}

pub struct Setup {
    pub feed: Box<dyn Feed>,
    pub symbol: &'static Symbol,
    pub recordings: PathBuf,
    pub record: bool,
    pub calendar: watch::Receiver<Arc<Calendar>>,
}

impl Setup {
    /// Opens the market and begins to tell pages about it.
    pub fn start(mut self) -> Running {
        let market = Market::new(self.symbol).shared();
        self.feed.select(market.clone());
        let simulated = self.feed.is_simulated();
        let recorder = Recorder::new(self.recordings, self.record, simulated);
        let engine = Arc::new(Engine {
            state: Mutex::new(State { market, recorder, clients: Vec::new() }),
            feed: AsyncMutex::new(self.feed),
            writing: AsyncMutex::new(()),
            simulated,
        });
        let updates = tokio::spawn(run(engine.clone(), self.calendar));
        Running { engine, updates }
    }
}

impl Running {
    /// Saves what is not on disk yet, including the running minute, and logs out.
    pub async fn close(self) {
        self.updates.abort();
        self.engine.save(true).await;
        self.engine.feed.lock().await.stop().await;
        self.engine.state().clients.clear();
    }
}

impl Drop for Running {
    fn drop(&mut self) {
        self.updates.abort();
    }
}

async fn run(engine: Arc<Engine>, mut calendar: watch::Receiver<Arc<Calendar>>) {
    let mut clock = tokio::time::interval(STEP);
    clock.set_missed_tick_behavior(MissedTickBehavior::Skip);
    let mut reloaded = 0;
    loop {
        clock.tick().await;
        let news_changed = calendar.has_changed().unwrap_or(false);
        let news = calendar.borrow_and_update().clone();
        let now = time::now();
        let wrong = engine.state().update(&news, news_changed, now);
        if wrong && now - reloaded > MINUTE {
            reloaded = now;
            log::warn!("the order book did not add up, loading it again");
            engine.feed.lock().await.resync();
        }
        if engine.writing.try_lock().is_ok() {
            let saving = engine.clone();
            tokio::spawn(async move { saving.save(false).await });
        }
    }
}

impl State {
    /// One step: record what changed in the book, and tell every page. True if the book has been wrong for a while.
    fn update(&mut self, news: &Calendar, news_changed: bool, now: Ms) -> bool {
        let State { market, recorder, clients } = self;
        let mut m = lock(market);
        let is_stale = stale(&m, now).is_some();
        let ms = m.clock.at(now);
        // old orders are never recorded as if they were still there
        let row = if is_stale { None } else { m.snap(ms) };
        let update = wire::update(&mut m, now, &recorder.note, row.as_ref());
        let key = (m.id, m.epoch);
        let mut whole: Option<Text> = None;
        let mut calendar: Option<Text> = None;
        clients.retain_mut(|c| {
            let text = if c.seen == Some(key) {
                update.clone()
            } else {
                whole.get_or_insert_with(|| wire::everything(&mut m, now, &recorder.note)).clone()
            };
            c.seen = Some(key);
            let mut fine = c.to.try_send(text).is_ok();
            if !c.told || news_changed {
                c.told = true;
                fine &= c.to.try_send(calendar.get_or_insert_with(|| wire::news(news)).clone()).is_ok();
            }
            fine
        });
        m.book.wrong_for() > WRONG
    }
}

/// How long nothing has arrived, if that is too long.
fn stale(m: &Market, now: Ms) -> Option<Ms> {
    Some(now - m.fresh).filter(|silent| m.status == Status::Live && *silent > STALE)
}

impl Engine {
    fn state(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn is_simulated(&self) -> bool {
        self.simulated
    }

    pub fn recordings(&self) -> PathBuf {
        self.state().recorder.folder.clone()
    }

    /// A page that wants to follow the market. It gets everything first, then only what is new.
    pub fn join(&self) -> mpsc::Receiver<Text> {
        let (to, from) = mpsc::channel(BEHIND);
        self.state().clients.push(Client { to, seen: None, told: false });
        from
    }

    /// Opens another market. Names this version does not know are ignored.
    pub async fn select(&self, root: &str) {
        let Some(symbol) = symbol(root) else { return };
        let mut feed = self.feed.lock().await;
        if lock(&self.market()).symbol.root == symbol.root {
            return;
        }
        self.save(true).await;
        let market = Market::new(symbol).shared();
        self.state().market = market.clone();
        feed.select(market);
    }

    fn market(&self) -> SharedMarket {
        self.state().market.clone()
    }

    fn due(&self, everything: bool) -> Option<Job> {
        let mut state = self.state();
        let State { market, recorder, .. } = &mut *state;
        let m = lock(market);
        recorder.due(&m, m.clock.at(time::now()), everything)
    }

    /// Hands finished minutes to the disk, on another thread so that it never holds up live data.
    async fn save(&self, everything: bool) {
        let _one_at_a_time = self.writing.lock().await;
        let Some(job) = self.due(everything) else { return };
        let written = spawn_blocking(|| job.write()).await;
        if let Err(e) = written.unwrap_or_else(|_| Err(Problem::from("it failed unexpectedly"))) {
            self.state().recorder.stop(&e);
        }
    }
}

#[cfg(test)]
mod tests;
