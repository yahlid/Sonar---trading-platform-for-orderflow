//! Reads and changes config.ini. Comments, and lines this version does not know, stay as they are.

pub struct Ini(Vec<String>);

enum Line<'a> {
    Section(&'a str),
    Entry(&'a str, &'a str),
    Other,
}

fn read(line: &str) -> Line<'_> {
    let s = line.trim();
    if s.is_empty() || s.starts_with(['#', ';']) {
        return Line::Other;
    }
    if let Some(name) = s.strip_prefix('[').and_then(|s| s.strip_suffix(']')) {
        return Line::Section(name);
    }
    s.split_once(['=', ':']).map_or(Line::Other, |(k, v)| Line::Entry(k.trim(), v.trim()))
}

impl Ini {
    pub fn parse(text: &str) -> Self {
        Self(text.trim_start_matches('\u{feff}').lines().map(str::to_string).collect())
    }

    pub fn text(&self) -> String {
        self.0.join("\n") + "\n"
    }

    /// Every entry of a section, with its line.
    fn entries<'a>(&'a self, section: &'a str) -> impl Iterator<Item = (usize, &'a str, &'a str)> {
        let mut inside = false;
        self.0.iter().enumerate().filter_map(move |(i, line)| match read(line) {
            Line::Section(name) => {
                inside = name == section;
                None
            }
            Line::Entry(k, v) if inside => Some((i, k, v)),
            _ => None,
        })
    }

    pub fn get<'a>(&'a self, section: &'a str, key: &str) -> &'a str {
        self.entries(section).find(|(_, k, _)| k.eq_ignore_ascii_case(key)).map_or("", |(_, _, v)| v)
    }

    pub fn set(&mut self, section: &str, key: &str, value: &str) {
        let line = format!("{key} = {value}");
        let known = self.entries(section).find(|(_, k, _)| k.eq_ignore_ascii_case(key)).map(|e| e.0);
        if let Some(i) = known {
            self.0[i] = line;
            return;
        }
        match self.0.iter().position(|l| matches!(read(l), Line::Section(name) if name == section)) {
            Some(i) => self.0.insert(i + 1, line),
            None => self.0.extend([format!("[{section}]"), line]),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn changes_only_what_is_asked() {
        let mut c = Ini::parse("\u{feff}# mine\n[a]\nx = 1 ; 2\ny=\n\n[b]\nx: 3\n");
        assert_eq!((c.get("a", "X"), c.get("a", "y"), c.get("b", "x"), c.get("b", "y")), ("1 ; 2", "", "3", ""));
        c.set("a", "y", "5");
        c.set("b", "z", "6");
        c.set("c", "w", "7");
        assert_eq!(c.text(), "# mine\n[a]\nx = 1 ; 2\ny = 5\n\n[b]\nz = 6\nx: 3\n[c]\nw = 7\n");
    }
}
