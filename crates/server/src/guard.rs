//! Who may ask. Other websites that are open in a browser can reach this server too, so they are turned away.

use axum::extract::Request;
use axum::http::header::{CACHE_CONTROL, CONTENT_SECURITY_POLICY, HOST, ORIGIN};
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode};
use axum::middleware::Next;
use axum::response::Response;

/// Indicators you write yourself run only in here, and it is given no network access at all.
const SANDBOX: &str = "/ui/indicators/worker.js";
const SANDBOX_RULES: &str = "default-src 'none'; script-src 'self' 'unsafe-eval'";

fn header<'a>(h: &'a HeaderMap, name: &axum::http::HeaderName) -> &'a str {
    h.get(name).and_then(|v| v.to_str().ok()).unwrap_or("")
}

/// Changes and live data only for our own page. Reading a page needs no origin: browsers send none.
fn may_ask(r: &Request) -> bool {
    let host = header(r.headers(), &HOST);
    if !matches!(host.split(':').next(), Some("localhost" | "127.0.0.1")) {
        return false;
    }
    let needs_origin = r.method() != Method::GET || r.uri().path() == "/ws";
    !needs_origin || header(r.headers(), &ORIGIN).strip_prefix("http://") == Some(host)
}

fn rules(host: &str) -> String {
    format!(
        "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src data:; worker-src 'self'; \
         connect-src 'self' ws://{host}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    )
}

pub async fn local_only(r: Request, next: Next) -> Result<Response, StatusCode> {
    if !may_ask(&r) {
        return Err(StatusCode::FORBIDDEN);
    }
    let rules = if r.uri().path() == SANDBOX { SANDBOX_RULES.to_string() } else { rules(header(r.headers(), &HOST)) };
    let mut answer = next.run(r).await;
    let headers = answer.headers_mut();
    if let Ok(rules) = HeaderValue::from_str(&rules) {
        headers.insert(CONTENT_SECURITY_POLICY, rules);
    }
    headers.insert(CACHE_CONTROL, HeaderValue::from_static("no-cache"));
    Ok(answer)
}
