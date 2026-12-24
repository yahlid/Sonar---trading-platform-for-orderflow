//! What can go wrong, and how to say it in plain words. The password is never part of it.

use std::fmt;
use std::io::{self, ErrorKind};

use tokio_tungstenite::tungstenite::Error as SocketError;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Fault {
    /// The url in the login makes no sense.
    Url,
    NotFound,
    NoAnswer,
    NotAccepted,
    NotRithmic,
    /// It answered, but does not speak this language.
    NotOpened,
    Io(String),
    Lost,
    /// Rithmic ended the connection, usually because the login is used in another program.
    LoggedOut,
    /// The address has no system with that name. It has these.
    System(Vec<String>),
    LoginRefused(Vec<String>),
    /// The code and the words Rithmic answered with.
    Refused(Vec<String>),
    NoContract,
}

/// What happened, and what to do about it.
#[derive(Debug, PartialEq, Eq)]
pub struct Plain {
    pub what: String,
    pub todo: String,
}

impl Plain {
    fn new(what: impl Into<String>, todo: impl Into<String>) -> Self {
        Self { what: what.into(), todo: todo.into() }
    }
}

impl fmt::Display for Plain {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{}. {}", self.what, self.todo)
    }
}

/// Rithmic answers with a code and a few words, like 13, permission denied.
fn words(said: &[String]) -> String {
    if said.len() > 1 {
        said[1..].join(" ")
    } else {
        said.join(" ")
    }
}

impl Fault {
    /// Rithmic said no. Trying again right away changes nothing, and could lock the login.
    pub fn is_refusal(&self) -> bool {
        matches!(self, Self::Url | Self::System(_) | Self::LoginRefused(_))
    }

    /// Only what Rithmic itself said, if it said anything.
    pub fn quote(&self) -> Option<String> {
        match self {
            Self::LoginRefused(said) | Self::Refused(said) => Some(words(said)),
            _ => None,
        }
    }

    pub fn explain(&self, system_name: &str) -> Plain {
        match self {
            Self::Url => Plain::new("The url is not a complete address", "It looks like name.rithmic.com:443."),
            Self::NotFound => Plain::new(
                "The address in url was not found",
                "Check your internet connection, and the url of your login. It looks like name.rithmic.com:443.",
            ),
            Self::NoAnswer => Plain::new(
                "No answer in time",
                "Check the url and port of your login. A firewall or VPN can block it. If all is right, try again in a few minutes.",
            ),
            Self::NotAccepted => Plain::new(
                "The address does not accept connections",
                "Check the port at the end of the url of your login, usually 443.",
            ),
            Self::NotRithmic => Plain::new(
                "The address answered, but not as a Rithmic server",
                "Check the url of your login. A virus scanner or company network that opens secure connections can also cause this.",
            ),
            Self::NotOpened => Plain::new(
                "The connection was opened and then refused",
                "Check the url of your login. It has to be the address Rithmic gave you for R | Protocol API.",
            ),
            Self::Io(why) => Plain::new(format!("No connection: {why}"), "Check your internet connection."),
            Self::Lost => Plain::new("The connection was lost", "Check your internet connection."),
            Self::LoggedOut => Plain::new(
                "Rithmic ended the connection",
                "The login is probably in use in another program. Close that one first.",
            ),
            Self::System(names) => {
                let near = nearest(system_name, names).map_or(String::new(), |n| format!("Did you mean \"{n}\"? "));
                let all = if names.is_empty() { "none".to_string() } else { names.join(", ") };
                Plain::new(
                    "This address has no system with the name in your login",
                    format!("{near}It has: {all}. Copy the name exactly into System name."),
                )
            }
            Self::LoginRefused(said) => Plain::new(
                format!("Rithmic refused the login. It said: \"{}\"", words(said)),
                "Usually the user name or password is wrong, this login does not belong to that system name, the app name \
                 is not approved yet, or the login is already in use in another program.",
            ),
            Self::Refused(said) => Plain::new(
                format!("Rithmic refused a request. It said: \"{}\"", words(said)),
                "Your login may not include this data. Ask Lucid or Rithmic.",
            ),
            Self::NoContract => Plain::new(
                "Rithmic gave no current contract for this market",
                "This often happens during the daily break. Otherwise your login may not include this market.",
            ),
        }
    }
}

/// The name that shares the most words with what was typed.
fn nearest<'a>(typed: &str, names: &'a [String]) -> Option<&'a String> {
    let parts = |s: &str| s.to_lowercase().split_whitespace().map(str::to_string).collect::<Vec<_>>();
    let typed = parts(typed);
    let same = |n: &&String| parts(n).iter().filter(|w| typed.contains(w) && *w != "rithmic").count();
    names.iter().max_by_key(same).filter(|n| same(n) > 0)
}

impl From<io::Error> for Fault {
    fn from(e: io::Error) -> Self {
        match e.kind() {
            ErrorKind::TimedOut => Self::NoAnswer,
            ErrorKind::ConnectionRefused => Self::NotAccepted,
            ErrorKind::InvalidData => Self::NotRithmic, // rustls says it this way
            ErrorKind::ConnectionReset | ErrorKind::BrokenPipe | ErrorKind::UnexpectedEof => Self::Lost,
            // looking up a name has no kind of its own
            _ if e.to_string().contains("lookup address") => Self::NotFound,
            _ if matches!(e.raw_os_error(), Some(11001 | 11002 | 11004)) => Self::NotFound,
            kind => Self::Io(kind.to_string()),
        }
    }
}

impl From<SocketError> for Fault {
    fn from(e: SocketError) -> Self {
        match e {
            SocketError::Io(e) => e.into(),
            SocketError::Url(_) => Self::Url,
            SocketError::Tls(_) => Self::NotRithmic,
            SocketError::Http(_) | SocketError::HttpFormat(_) => Self::NotOpened,
            _ => Self::Lost,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn errors_in_plain_words() {
        let what = |kind: ErrorKind| Fault::from(io::Error::from(kind)).explain("").what;
        assert!(what(ErrorKind::TimedOut).contains("No answer"));
        assert!(what(ErrorKind::ConnectionRefused).contains("does not accept"));
        let lookup = io::Error::other("failed to lookup address information: Name or service not known");
        assert!(Fault::from(lookup).explain("").what.contains("was not found"));
    }

    #[test]
    fn a_close_name_is_suggested() {
        let names = ["Rithmic Test", "Rithmic Paper Trading", "LucidTrading"].map(String::from).to_vec();
        let todo = |typed| Fault::System(names.clone()).explain(typed).todo;
        assert!(todo("rithmic paper").starts_with("Did you mean \"Rithmic Paper Trading\"?"));
        assert!(todo("Rithmic 01").starts_with("It has: Rithmic Test, "));
    }
}
