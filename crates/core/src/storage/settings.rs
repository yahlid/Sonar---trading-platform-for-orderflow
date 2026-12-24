//! The settings of the pages, one file for each kind in settings/. The pages know what is inside; here it is only JSON.

use std::fs;
use std::path::{Path, PathBuf};

use serde_json::{Map, Value};

use super::{replace, Problem};

const KINDS: [&str; 2] = ["state", "events"];

pub struct Settings {
    folder: PathBuf,
}

impl Settings {
    pub fn new(home: &Path) -> Self {
        Self { folder: home.join("settings") }
    }

    fn path(&self, kind: &str) -> PathBuf {
        self.folder.join(kind).with_extension("json")
    }

    /// Everything saved so far. What is missing or damaged is left out, and the page starts that part anew.
    pub fn read(&self) -> Map<String, Value> {
        let one = |kind: &str| Some((kind.to_string(), serde_json::from_slice(&fs::read(self.path(kind)).ok()?).ok()?));
        KINDS.iter().filter_map(|k| one(k)).collect()
    }

    pub fn write(&self, kind: &str, value: &Value) -> Result<(), Problem> {
        if !KINDS.contains(&kind) {
            return Err("There is no such kind of settings.".into());
        }
        replace(&self.path(kind), value.to_string().as_bytes())
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn come_back_as_they_were() {
        let home = tempfile::tempdir().unwrap();
        let settings = Settings::new(home.path());
        assert!(settings.read().is_empty());
        for n in [1, 2] {
            settings.write("state", &json!({ "tab": n })).unwrap();
        }
        assert_eq!(Value::from(settings.read()), json!({ "state": { "tab": 2 } }));
    }

    #[test]
    fn only_known_kinds_and_nothing_damaged() {
        let home = tempfile::tempdir().unwrap();
        let settings = Settings::new(home.path());
        assert!(settings.write("../login", &json!(1)).is_err());
        settings.write("events", &json!([])).unwrap();
        fs::write(settings.path("state"), "{\"tab\":").unwrap();
        assert_eq!(Value::from(settings.read()), json!({ "events": [] }));
    }
}
