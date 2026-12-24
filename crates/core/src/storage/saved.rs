//! Files the page wants to save: pictures, tables and workspaces. Never over a file that is already there.

use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};

use super::Problem;

const KINDS: [&str; 3] = [".png", ".csv", ".json"];
/// Windows does not allow files with these names.
const RESERVED: [&str; 6] = ["con", "prn", "aux", "nul", "com", "lpt"];

fn is_reserved(stem: &str) -> bool {
    let name = stem.to_lowercase();
    RESERVED.iter().enumerate().any(|(i, r)| match name.strip_prefix(r) {
        Some("") => i < 4,
        Some(rest) => i >= 4 && rest.len() == 1 && rest.as_bytes()[0].is_ascii_digit(),
        None => false,
    })
}

fn clean(name: &str) -> String {
    let safe = |c: char| if c.is_control() || "<>:\"/\\|?*".contains(c) { '-' } else { c };
    let name: String = name.chars().map(safe).collect();
    let name = name.trim_matches(['.', ' ']);
    name.chars().skip(name.chars().count().saturating_sub(120)).collect()
}

pub fn save(folder: &Path, name: &str, data: &[u8]) -> Result<PathBuf, Problem> {
    let name = clean(name);
    let (stem, end) = name.split_once('.').unwrap_or_default();
    if stem.is_empty() || is_reserved(stem) || !KINDS.iter().any(|k| name.ends_with(k)) {
        return Err("This kind of file cannot be saved.".into());
    }
    fs::create_dir_all(folder)?;
    for i in 0..1000 {
        let path = folder.join(if i == 0 { name.clone() } else { format!("{stem} ({i}).{end}") });
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(mut f) => {
                f.write_all(data)?;
                return Ok(path);
            }
            Err(e) if e.kind() == ErrorKind::AlreadyExists => {}
            Err(e) => return Err(e.into()),
        }
    }
    Err("There are too many files with this name.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn never_overwrites_or_leaves_the_folder() {
        let home = tempfile::tempdir().unwrap();
        let home = home.path();
        assert_eq!(save(home, "a.b.csv", b"1").unwrap(), home.join("a.b.csv"));
        assert_eq!(save(home, "a.b.csv", b"2").unwrap(), home.join("a (1).b.csv"));
        assert_eq!(fs::read(home.join("a.b.csv")).unwrap(), b"1");
        assert_eq!(save(home, "..\\..\\/x.png", b"").unwrap().parent(), Some(home));
        for bad in ["x.exe", "x.png.bat", ".csv", "con.png", "com1.png", "x", ""] {
            assert!(save(home, bad, b"").is_err(), "{bad}");
        }
        assert!(save(home, "console.png", b"").is_ok());
    }
}
