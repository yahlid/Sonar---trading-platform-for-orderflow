//! config.ini: the Rithmic login and how much to load. The password never leaves this file except to Rithmic.

use std::fs;
use std::io::{self, ErrorKind};
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use super::ini::Ini;
use super::Problem;
use crate::feeds::rithmic::Reach;

const EXAMPLE: &str = include_str!("../../../../config.example.ini");
const NOTE: &str = "; Your Rithmic login. Never share this file.\n";

/// Has no Debug on purpose, so the password cannot end up in a log.
#[derive(Clone, Default)]
pub struct Login {
    pub user: String,
    pub password: String,
    pub system_name: String,
    pub url: String,
    pub app_name: String,
    pub app_version: String,
}

impl Login {
    /// For opening the connection. Always secure, unless a test says otherwise.
    pub fn address(&self) -> String {
        if self.url.contains("://") {
            self.url.clone()
        } else {
            format!("wss://{}", self.url)
        }
    }

    pub fn host(&self) -> Option<(&str, u16)> {
        let place = self.url.rsplit("://").next()?.trim_end_matches('/');
        let (host, port) = place.split_once(':').unwrap_or((place, "443"));
        Some((host, port.parse().ok()?)).filter(|(host, _)| !host.is_empty())
    }

    fn missing(&self) -> Vec<&'static str> {
        self.fields().into_iter().filter(|(_, v)| v.is_empty()).map(|(k, _)| k).collect()
    }

    fn fields(&self) -> [(&'static str, &str); 6] {
        [
            ("user", &self.user),
            ("password", &self.password),
            ("system_name", &self.system_name),
            ("url", &self.url),
            ("app_name", &self.app_name),
            ("app_version", &self.app_version),
        ]
    }
}

/// The other settings in the file.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Options {
    pub reach: Reach,
    pub record: bool,
}

/// What the start page may know: everything but the password.
#[derive(Debug, Serialize)]
pub struct Shown {
    pub filled: bool,
    pub password: bool,
    pub login: ShownLogin,
}

#[derive(Debug, Serialize)]
pub struct ShownLogin {
    user: String,
    system_name: String,
    url: String,
    app_name: String,
    app_version: String,
}

/// What the start page sends when the login is saved.
#[derive(Default, Deserialize)]
#[serde(default)]
pub struct Typed {
    pub user: String,
    pub password: String,
    pub system_name: String,
    pub url: String,
    pub app_name: String,
    pub app_version: String,
}

pub struct LoginFile {
    path: PathBuf,
}

impl LoginFile {
    pub fn new(path: PathBuf) -> Self {
        Self { path }
    }

    fn open(&self) -> io::Result<Ini> {
        match fs::read(&self.path) {
            Ok(raw) => Ok(Ini::parse(&String::from_utf8_lossy(&raw))),
            Err(e) if e.kind() == ErrorKind::NotFound => Ok(Ini::parse(EXAMPLE)),
            Err(e) => Err(e),
        }
    }

    fn login(ini: &Ini) -> Login {
        let get = |k| ini.get("rithmic", k).to_string();
        Login {
            user: get("user"),
            password: get("password"),
            system_name: get("system_name"),
            url: get("url"),
            app_name: get("app_name"),
            app_version: get("app_version"),
        }
    }

    /// The login and the other settings, or what is missing.
    pub fn read(&self) -> Result<(Login, Options), Problem> {
        let ini = self.open()?;
        let login = Self::login(&ini);
        let missing = login.missing();
        if !missing.is_empty() {
            return Err(Problem::Wrong(format!("Still empty in your login: {}", missing.join(", "))));
        }
        let number =
            |k, usual: f64| ini.get("data", k).parse().ok().filter(|n| (0. ..=60.).contains(n)).unwrap_or(usual);
        let record = !matches!(ini.get("data", "record").to_lowercase().as_str(), "no" | "false" | "off" | "0");
        Ok((
            login,
            Options { reach: Reach { hours: number("history_hours", 6.), days: number("history_days", 10.) }, record },
        ))
    }

    pub fn shown(&self) -> Shown {
        let login = self.open().map(|ini| Self::login(&ini)).unwrap_or_default();
        let app_version = if login.app_version.is_empty() { "1.0".to_string() } else { login.app_version.clone() };
        Shown {
            filled: login.missing().iter().all(|k| *k == "app_version"),
            password: !login.password.is_empty(),
            login: ShownLogin {
                user: login.user,
                system_name: login.system_name,
                url: login.url,
                app_name: login.app_name,
                app_version,
            },
        }
    }

    pub fn write(&self, typed: &Typed) -> Result<(), Problem> {
        let mut ini = self.open()?;
        let one_line =
            |s: &str| s.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(300).collect::<String>();
        for (key, value) in [
            ("user", &typed.user),
            ("system_name", &typed.system_name),
            ("url", &typed.url),
            ("app_name", &typed.app_name),
            ("app_version", &typed.app_version),
        ] {
            ini.set("rithmic", key, &one_line(value));
        }
        let password = typed.password.trim_matches(['\r', '\n']);
        if password.contains(['\r', '\n']) {
            return Err("The password has more than one line.".into());
        }
        if !password.is_empty() {
            // an empty field keeps the saved one
            ini.set("rithmic", "password", password);
        }
        let text = ini.text();
        let note = if text.starts_with(NOTE) { "" } else { NOTE };
        Ok(fs::write(&self.path, format!("{note}{text}"))?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn typed(user: &str, password: &str) -> Typed {
        Typed {
            user: user.into(),
            password: password.into(),
            system_name: "Rithmic Paper Trading".into(),
            url: "a.example:443".into(),
            app_name: "abcd".into(),
            app_version: "1.0".into(),
        }
    }

    #[test]
    fn the_page_never_gets_the_password() {
        let home = tempfile::tempdir().unwrap();
        let file = LoginFile::new(home.path().join("config.ini"));
        assert!(!file.shown().filled);
        file.write(&typed("me", "hun%ter2 ;x")).unwrap();
        assert!(file.shown().filled && file.shown().password);
        assert!(!serde_json::to_string(&file.shown()).unwrap().contains("hun%ter2"));
        file.write(&typed("you\n[data]", "")).unwrap(); // an empty field keeps the saved password
        let (login, options) = file.read().unwrap();
        assert_eq!((login.password.as_str(), login.user.as_str(), options.record), ("hun%ter2 ;x", "you [data]", true));
    }

    #[test]
    fn older_files_still_work() {
        let home = tempfile::tempdir().unwrap();
        let path = home.path().join("config.ini");
        let file = LoginFile::new(path.clone());
        let login = "[rithmic]\nuser = x\npassword = x\nsystem_name = x\nurl = x\napp_name = x\napp_version = 1.0\n";
        fs::write(&path, login).unwrap();
        assert_eq!(file.read().unwrap().1, Options { reach: Reach { hours: 6., days: 10. }, record: true });
        fs::write(&path, format!("{login}[data]\nhistory_hours = 2.5\nrecord = no\n")).unwrap();
        assert_eq!(file.read().unwrap().1, Options { reach: Reach { hours: 2.5, days: 10. }, record: false });
        fs::write(&path, login.replace("user = x", "user =")).unwrap();
        assert!(file.read().err().unwrap().to_string().ends_with(": user"));
    }

    #[test]
    fn the_address() {
        let host = |url: &str| Login { url: url.into(), ..Login::default() }.host().map(|(h, p)| (h.to_string(), p));
        assert_eq!(host("a.example:443"), Some(("a.example".into(), 443)));
        assert_eq!(host("wss://a.example/"), Some(("a.example".into(), 443)));
        assert_eq!([host("a.example:x"), host("")], [None, None]);
    }
}
