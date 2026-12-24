//! One connection to one of Rithmic's services: open it, log in, keep it awake, ask and listen.

use std::future::Future;
use std::time::Duration;

use futures_util::{SinkExt, StreamExt};
use prost::Message as _;
use tokio::net::TcpStream;
use tokio::time::{interval_at, timeout, Instant, Interval, MissedTickBehavior};
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::{connect_async_with_config, MaybeTlsStream, WebSocketStream};

use super::fault::Fault;
use super::messages::{self as api, Answer, Base, Service, Template};
use crate::storage::Login;

type Socket = WebSocketStream<MaybeTlsStream<TcpStream>>;

const PATIENCE: Duration = Duration::from_secs(30);
/// Rithmic's word for "there is nothing", which is not an error.
const NO_DATA: &str = "7";

/// A message as it arrived. What is in it is only read when somebody wants to know.
pub struct Packet {
    pub template: i32,
    body: Vec<u8>,
}

impl Packet {
    fn read(raw: &[u8]) -> Option<Self> {
        let body = raw.get(4..)?.to_vec(); // the first four say how long it is
        let template = Base::decode(&body[..]).ok()?.template_id?;
        Some(Self { template, body })
    }

    pub fn open<T: Template>(&self) -> Option<T> {
        T::decode(&self.body[..]).ok()
    }

    pub fn answer(&self) -> Answer {
        Answer::decode(&self.body[..]).unwrap_or_default()
    }
}

/// What an answer says about how it went: more to come, that was all, or an error.
pub fn went(code: &[String]) -> Result<Option<Done>, Fault> {
    match code.first().map(String::as_str) {
        None => Ok(None),
        Some("0") => Ok(Some(Done::Fine)),
        Some(NO_DATA) => Ok(Some(Done::NoData)),
        Some(_) => Err(Fault::Refused(code.to_vec())),
    }
}

#[derive(PartialEq, Eq)]
pub enum Done {
    Fine,
    NoData,
}

pub struct Session {
    socket: Socket,
    heartbeat: Interval,
    heard: Instant,
    asked: u64,
}

async fn in_time<T>(work: impl Future<Output = Result<T, Fault>>) -> Result<T, Fault> {
    timeout(PATIENCE, work).await.unwrap_or(Err(Fault::NoAnswer))
}

fn heartbeat(seconds: f64) -> Interval {
    let every = Duration::from_secs_f64((seconds - 1.).clamp(5., 60.));
    let mut i = interval_at(Instant::now() + every, every);
    i.set_missed_tick_behavior(MissedTickBehavior::Delay);
    i
}

impl Session {
    /// Connects and logs in.
    pub async fn open(login: &Login, service: Service) -> Result<Self, Fault> {
        in_time(async {
            if service == Service::MarketData {
                Self::check_system(login).await?;
            }
            let mut session = Self::connect(login).await?;
            session.log_in(login, service).await?;
            Ok(session)
        })
        .await
    }

    async fn connect(login: &Login) -> Result<Self, Fault> {
        crate::net::prepare();
        let (socket, _) = connect_async_with_config(login.address(), None, true).await?;
        Ok(Self { socket, heartbeat: heartbeat(30.), heard: Instant::now(), asked: 0 })
    }

    /// Rithmic wants every program to ask first which systems there are, on a connection of its own.
    async fn check_system(login: &Login) -> Result<(), Fault> {
        let mut session = Self::connect(login).await?;
        let ask = |user_msg| api::SystemsRequest { template_id: api::SystemsRequest::ID, user_msg };
        let there: api::SystemsReply = session.ask(ask).await?.unwrap_or_default();
        let _ = session.socket.close(None).await;
        if there.system_name.contains(&login.system_name) {
            Ok(())
        } else {
            Err(Fault::System(there.system_name))
        }
    }

    async fn log_in(&mut self, login: &Login, service: Service) -> Result<(), Fault> {
        let request = |user_msg| api::LoginRequest {
            template_id: api::LoginRequest::ID,
            template_version: "3.9".to_string(),
            user_msg,
            user: login.user.clone(),
            password: login.password.clone(),
            app_name: login.app_name.clone(),
            app_version: login.app_version.clone(),
            system_name: login.system_name.clone(),
            infra_type: service as i32,
        };
        let reply = self.ask::<_, api::LoginReply>(request).await.map_err(|e| match e {
            Fault::Refused(said) => Fault::LoginRefused(said),
            other => other,
        })?;
        self.heartbeat = heartbeat(reply.and_then(|r| r.heartbeat_interval).unwrap_or(30.));
        self.send(&api::Heartbeat { template_id: api::Heartbeat::ID }).await
    }

    pub async fn send(&mut self, message: &impl Template) -> Result<(), Fault> {
        let body = message.encode_to_vec();
        let mut raw = Vec::with_capacity(body.len() + 4);
        raw.extend((body.len() as i32).to_be_bytes());
        raw.extend(body);
        Ok(self.socket.send(Message::binary(raw)).await?)
    }

    /// A mark for a question, to recognize its answers.
    pub fn mark(&mut self) -> String {
        self.asked += 1;
        format!("tidemark-{}", self.asked)
    }

    /// Asks one question. The answer is None when Rithmic has no data.
    pub async fn ask<Q: Template, A: Template>(
        &mut self,
        q: impl FnOnce(Vec<String>) -> Q,
    ) -> Result<Option<A>, Fault> {
        let mark = self.mark();
        let question = q(vec![mark.clone()]);
        in_time(async {
            self.send(&question).await?;
            let mut found = None;
            loop {
                let packet = self.next().await?;
                if packet.template != A::ID {
                    continue;
                }
                let answer = packet.answer();
                if answer.user_msg.first().is_some_and(|m| *m != mark) {
                    continue;
                }
                match went(&answer.rp_code)? {
                    Some(Done::NoData) => return Ok(None),
                    Some(Done::Fine) => return Ok(found.or_else(|| packet.open())),
                    None => found = found.or_else(|| packet.open()),
                }
            }
        })
        .await
    }

    /// The next message. Keeps the connection awake meanwhile, and notices when nobody is there anymore.
    pub async fn next(&mut self) -> Result<Packet, Fault> {
        loop {
            tokio::select! {
                arrived = self.socket.next() => {
                    self.heard = Instant::now();
                    match arrived.ok_or(Fault::Lost)?? {
                        Message::Binary(raw) => match Packet::read(&raw) {
                            Some(p) if p.template == api::FORCED_LOGOUT => return Err(Fault::LoggedOut),
                            Some(p) => return Ok(p),
                            None => log::warn!("a message from Rithmic could not be read"),
                        },
                        Message::Close(_) => return Err(Fault::Lost),
                        _ => {}
                    }
                }
                _ = self.heartbeat.tick() => {
                    // every heartbeat is answered, so silence means the connection is dead
                    if self.heard.elapsed() > self.heartbeat.period() * 5 / 2 {
                        return Err(Fault::Lost);
                    }
                    self.send(&api::Heartbeat { template_id: api::Heartbeat::ID }).await?;
                }
            }
        }
    }

    /// Says goodbye, so the login is free again at once.
    pub async fn close(mut self) {
        let goodbye = async {
            let _ = self.send(&api::LogoutRequest { template_id: api::LogoutRequest::ID }).await;
            let _ = self.socket.close(None).await;
        };
        let _ = timeout(Duration::from_secs(3), goodbye).await;
    }
}
