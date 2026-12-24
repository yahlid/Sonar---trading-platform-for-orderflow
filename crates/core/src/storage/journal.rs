//! The trades you wrote down, in recordings/journal.json. The version before the last change is kept next to it.

use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use serde::Deserialize;
use serde_json::Value;

use super::Problem;

pub struct Journal {
    path: PathBuf,
}

/// One change: a trade to add or replace, the id of one to remove, or both.
#[derive(Default, Deserialize)]
#[serde(default)]
pub struct Change {
    pub put: Option<Value>,
    pub remove: Option<String>,
}

fn id(row: &Value) -> Option<&str> {
    row.as_object()?.get("id")?.as_str()
}

fn is_trade(row: &Value) -> bool {
    id(row).is_some_and(|i| (1..=40).contains(&i.chars().count())) && row.to_string().len() <= 20_000
}

impl Journal {
    pub fn new(folder: &Path) -> Self {
        Self { path: folder.join("journal.json") }
    }

    pub fn read(&self) -> Result<Vec<Value>, Problem> {
        let raw = match fs::read(&self.path) {
            Ok(raw) => raw,
            Err(e) if e.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
            Err(e) => return Err(e.into()),
        };
        match serde_json::from_slice(&raw) {
            Ok(Value::Array(rows)) => Ok(rows.into_iter().filter(|r| id(r).is_some()).collect()),
            Ok(_) => Ok(Vec::new()),
            Err(e) => Err(Problem::Wrong(format!("journal.json could not be read or changed: {e}"))),
        }
    }

    /// A journal that cannot be read is left alone.
    pub fn change(&self, change: Change) -> Result<Vec<Value>, Problem> {
        let mut rows = self.read()?;
        if let Some(new) = change.put {
            if !is_trade(&new) {
                return Err("This is not a trade.".into());
            }
            match rows.iter_mut().find(|r| id(r) == id(&new)) {
                Some(old) => *old = new,
                None => rows.push(new),
            }
        }
        if let Some(gone) = change.remove {
            rows.retain(|r| id(r) != Some(&gone));
        }
        self.write(&rows)?;
        Ok(rows)
    }

    fn write(&self, rows: &[Value]) -> Result<(), Problem> {
        if let Some(folder) = self.path.parent() {
            fs::create_dir_all(folder)?;
        }
        let new = self.path.with_extension("new");
        fs::write(&new, serde_json::to_vec_pretty(rows).map_err(|e| Problem::Wrong(e.to_string()))?)?;
        if self.path.exists() {
            fs::copy(&self.path, self.path.with_extension("before"))?;
        }
        Ok(fs::rename(new, &self.path)?)
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn put(row: Value) -> Change {
        Change { put: Some(row), remove: None }
    }

    #[test]
    fn adds_changes_and_removes() {
        let home = tempfile::tempdir().unwrap();
        let book = Journal::new(&home.path().join("recordings"));
        assert!(book.read().unwrap().is_empty());
        for row in [json!({"id": "a", "n": 1}), json!({"id": "b", "n": 1}), json!({"id": "a", "n": 2})] {
            book.change(put(row)).unwrap();
        }
        assert_eq!(book.read().unwrap(), [json!({"id": "a", "n": 2}), json!({"id": "b", "n": 1})]);
        book.change(Change { put: None, remove: Some("a".into()) }).unwrap();
        assert_eq!(book.read().unwrap(), [json!({"id": "b", "n": 1})]);
        let before: Vec<Value> =
            serde_json::from_slice(&fs::read(book.path.with_extension("before")).unwrap()).unwrap();
        assert_eq!(before.len(), 2);
    }

    #[test]
    fn a_damaged_journal_is_left_alone() {
        let home = tempfile::tempdir().unwrap();
        let book = Journal::new(home.path());
        fs::write(&book.path, "[{").unwrap();
        assert!(book.change(put(json!({"id": "a"}))).is_err());
        assert_eq!(fs::read(&book.path).unwrap(), b"[{");
    }

    #[test]
    fn not_a_trade() {
        let home = tempfile::tempdir().unwrap();
        let long = "x".repeat(30_000);
        for bad in [json!({}), json!({"id": ""}), json!({"id": 5}), json!({"id": "a", "note": long}), json!([1])] {
            assert!(Journal::new(home.path()).change(put(bad)).is_err());
        }
    }
}
