use std::path::Path;

use super::*;
use crate::feeds::sample;
use crate::market::{pairs, BookMinute, SignedBook};
use crate::storage::{list, load, load_marks};

/// 57 minutes past a full hour, so a few minutes of trading cross into the next one.
const BEGIN: Ms = 1_798_000_000_000 / HOUR * HOUR + 57 * MINUTE;

fn save(r: &mut Recorder, m: &Market) {
    r.due(m, BEGIN, true).expect("something to save").write().unwrap();
}

fn hours(home: &Path) -> (String, Vec<i64>) {
    let mut all = list(home);
    assert_eq!(all.len(), 1);
    let one = all.remove(0);
    (one.id, one.hours)
}

fn final_book(minutes: &[BookMinute]) -> SignedBook {
    let mut state: SignedBook = pairs(&minutes[0].base).collect();
    for m in minutes {
        assert_eq!(pairs(&m.base).collect::<SignedBook>(), state, "a minute does not begin where the last one ended");
        state.extend(m.rows.iter().flat_map(|r| pairs(&r.change)));
        state.retain(|_, s| *s != 0);
    }
    state
}

#[test]
fn what_is_saved_is_what_was_seen() {
    let home = tempfile::tempdir().unwrap();
    let mut m = sample(5, BEGIN);
    let earlier = Bar { ms: BEGIN - HOUR, open: 5, high: 9, low: 4, close: 6, volume: 1, bought: 1, sold: 0 };
    m.minutes = vec![earlier];
    let mut r = Recorder::new(home.path().into(), true, true);
    save(&mut r, &m);
    assert!(r.due(&m, BEGIN, true).is_none()); // nothing twice
    let (id, hours) = hours(home.path());
    assert!(id.starts_with("simulated-NQH7-") && hours.len() == 2);
    let x = load(home.path(), &id, hours[0], 2).unwrap();
    let sorted = |b: &BookMinute| (b.ms, pairs(&b.base).collect::<SignedBook>(), b.rows.clone());
    assert_eq!(
        x.book.iter().map(sorted).collect::<Vec<_>>(),
        m.history.minutes().iter().map(sorted).collect::<Vec<_>>()
    );
    let first = m.history.minutes()[0].rows[0].ms;
    let seen: Vec<_> = m.trades.iter().copied().filter(|t| t.ms >= first).collect();
    assert_eq!(x.trades, seen);
    assert!(!x.events.is_empty());
    assert_eq!(x.events, m.orders.events().iter().cloned().collect::<Vec<_>>());
    assert_eq!(final_book(&x.book), *m.history.shown());
    assert_eq!(x.minutes[0], earlier);
    assert_eq!(
        x.minutes[1..].iter().map(|b| b.volume).sum::<i64>(),
        seen.iter().map(|t| i64::from(t.size)).sum::<i64>()
    );
    let marks = load_marks(home.path(), &id, hours[0], 2).unwrap();
    assert_eq!((marks.trades, marks.events), (x.trades, x.events));
}

#[test]
fn only_finished_minutes_while_running() {
    let m = sample(3, BEGIN);
    let mut r = Recorder::new("/nowhere".into(), true, false);
    let minutes = |job: Option<Job>| job.unwrap().pieces.iter().map(|p| (p.t - BEGIN) / MINUTE).collect::<Vec<_>>();
    assert_eq!(minutes(r.due(&m, BEGIN + 3 * MINUTE, false)), [0, 1]);
    assert_eq!(minutes(r.due(&m, BEGIN + 3 * MINUTE, true)), [2, 3]);
    assert!(Recorder::new("/nowhere".into(), false, false).due(&m, BEGIN, true).is_none());
}

#[test]
fn a_cut_off_file_keeps_the_rest() {
    let home = tempfile::tempdir().unwrap();
    save(&mut Recorder::new(home.path().into(), true, false), &sample(2, BEGIN));
    let hour = BEGIN / HOUR;
    let path = home.path().join(format!("NQH7/{hour}.gz"));
    let whole = load(home.path(), "NQH7", hour, 1).unwrap();
    let raw = fs::read(&path).unwrap();
    fs::write(&path, &raw[..raw.len() - 50]).unwrap();
    let rest = load(home.path(), "NQH7", hour, 1).unwrap();
    assert_eq!(rest.book, whole.book[..whole.book.len() - 1]);
}

#[test]
fn opening_again_in_the_same_minute_saves_no_trade_twice() {
    let home = tempfile::tempdir().unwrap();
    let whole = sample(1, BEGIN);
    let rows = &whole.history.minutes()[0].rows;
    let (closed, opened) = (BEGIN + 25 * SECOND, BEGIN + 30 * SECOND);
    let kept = |ms: Ms| ms < closed || ms > opened;
    for part in [(0, closed), (opened, Ms::MAX)] {
        let mut m = Market::new(whole.symbol);
        m.contract = "NQH7".into();
        let rows: Vec<_> = rows.iter().filter(|r| (part.0..part.1).contains(&r.ms)).cloned().collect();
        let end = rows.last().unwrap().ms;
        m.trades = whole.trades.iter().copied().filter(|t| t.ms <= end).collect();
        m.history.set_minutes(vec![BookMinute { ms: BEGIN, base: vec![], rows }]);
        save(&mut Recorder::new(home.path().into(), true, false), &m);
    }
    let x = load(home.path(), "NQH7", BEGIN / HOUR, 1).unwrap();
    let away_from_the_gap = |ms: &Ms| !(closed - 200..opened + 200).contains(ms);
    let times = |t: &[crate::market::Trade]| t.iter().map(|t| t.ms).filter(away_from_the_gap).collect::<Vec<_>>();
    let want: Vec<_> = whole.trades.iter().copied().filter(|t| kept(t.ms) && t.ms >= rows[0].ms).collect();
    assert_eq!(times(&x.trades), times(&want));
    assert_eq!(x.book.len(), 1);
}

#[test]
fn names_from_outside_cannot_leave_the_folder() {
    let home = tempfile::tempdir().unwrap();
    let folder = home.path().join("recordings");
    save(&mut Recorder::new(folder.clone(), true, false), &sample(1, BEGIN));
    for name in ["../recordings/NQH7", "/etc", "..", "", "NQH7/"] {
        assert!(load(&folder, name, BEGIN / HOUR, 1).is_none());
        assert!(load_marks(&folder, name, BEGIN / HOUR, 1).is_none());
    }
    assert!(load(&folder, "NQH7", BEGIN / HOUR, 1).is_some());
}

#[test]
fn a_full_disk_stops_recording_and_says_so() {
    let home = tempfile::tempdir().unwrap();
    let mut r = Recorder::new(home.path().into(), true, false);
    r.spare = u64::MAX;
    let m = sample(1, BEGIN);
    let failed = r.due(&m, BEGIN, true).unwrap().write().unwrap_err();
    r.stop(&failed);
    assert!(r.note.contains("almost full") && r.due(&m, BEGIN, true).is_none());
}

/// Written by the Python version of Tidemark: people keep their recordings.
#[test]
fn recordings_of_version_1_still_open() {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/version-1");
    let (id, hours) = hours(&folder);
    let x = load(&folder, &id, hours[0], 2).unwrap();
    let count = (x.book.len(), x.trades.len(), x.events.len(), x.minutes.len());
    let wanted: (usize, usize, usize, usize) =
        serde_json::from_slice(&fs::read(folder.join("expected.json")).unwrap()).unwrap();
    assert_eq!(count, wanted);
    final_book(&x.book);
}
