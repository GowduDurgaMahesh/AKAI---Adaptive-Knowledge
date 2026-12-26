//! Session-only chat. The transport never receives a Project or a file path.
use eframe::egui::*;
use serde_json::{json, Value};
use std::{io::Read, sync::mpsc, time::Duration};
const MODEL: &str = "nvidia/nemotron-3.5-lightning:free";
const CATALOG: &str = "https://openrouter.ai/api/v1/models";
const CHAT: &str = "https://openrouter.ai/api/v1/chat/completions";
type Reply = Result<String, &'static str>;

fn free(catalog: &Value) -> bool {
    let Some(list) = catalog["data"].as_array() else {
        return false;
    };
    let mut matching = list.iter().filter(|m| m["id"] == MODEL);
    let Some(m) = matching.next() else {
        return false;
    };
    matching.next().is_none()
        && m["pricing"].as_object().is_some_and(|p| {
            p.contains_key("prompt")
                && p.contains_key("completion")
                && p.values().all(|x| {
                    x.as_str().is_some_and(|s| {
                        s == "0"
                            || s.strip_prefix("0.")
                                .is_some_and(|f| !f.is_empty() && f.bytes().all(|b| b == b'0'))
                    }) || x.as_u64() == Some(0)
                })
        })
}
fn payload(input: &str, history: &[(String, String)], analyze: bool) -> Value {
    let prompt = if analyze {
        "Analyze the user's requirements for a tracker. Draft a brief under 1800 characters with goal, tables, fields, links, validation, acceptance tests and unresolved questions. Distinguish assumptions. Use plain text."
    } else {
        "You are AKAI's planning assistant. Help clarify project requirements. Be concise. You cannot see local files, modify records, run actions or approve anything."
    };
    let mut messages = vec![json!({"role":"system","content":prompt})];
    for (question, answer) in history.iter().rev().take(3).rev() {
        messages.push(json!({"role":"user","content":question}));
        messages.push(json!({"role":"assistant","content":answer}));
    }
    messages.push(json!({"role":"user","content":input}));
    json!({"model":MODEL,"messages":messages,"max_tokens":2048,"stream":false,
        "provider":{"allow_fallbacks":false,"max_price":{"prompt":0,"completion":0,"request":0,"image":0}}})
}
fn decode(
    response: Result<ureq::Response, ureq::Error>,
    limit: u64,
) -> Result<Value, &'static str> {
    let r = response.map_err(|e| match e {
        ureq::Error::Status(401 | 403, _) => {
            "Access denied. Check your OpenRouter key and permissions."
        }
        ureq::Error::Status(429, _) => "Free quota or rate limit reached. Try later.",
        ureq::Error::Status(402 | 404 | 503, _) => {
            "Free endpoint unavailable. No fallback requested."
        }
        _ => "Unable to reach OpenRouter. Check your connection and try again.",
    })?;
    if r.status() != 200 {
        return Err("Unexpected OpenRouter response.");
    }
    let mut buf = Vec::new();
    r.into_reader()
        .take(limit + 1)
        .read_to_end(&mut buf)
        .map_err(|_| "Reply interrupted.")?;
    if buf.len() as u64 > limit {
        return Err("Response too large.");
    }
    serde_json::from_slice(&buf).map_err(|_| "Invalid OpenRouter response.")
}
fn guarded(catalog: &Value, send: impl FnOnce() -> Result<Value, &'static str>) -> Reply {
    if !free(catalog) {
        return Err("Could not verify free Nemotron pricing. Message not sent.");
    }
    let answer = send()?;
    if answer.get("error").is_some() || answer["choices"][0]["finish_reason"] != "stop" {
        return Err("No complete answer. Try a shorter request.");
    }
    answer["choices"][0]["message"]["content"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 24000)
        .map(str::to_owned)
        .ok_or("No usable text returned.")
}
fn request(key: String, body: Value) -> Reply {
    let agent = ureq::AgentBuilder::new()
        .redirects(0)
        .timeout(Duration::from_secs(75))
        .build();
    let catalog = decode(
        agent.get(CATALOG).set("Cache-Control", "no-cache").call(),
        5_000_000,
    )?;
    guarded(&catalog, || {
        decode(
            agent
                .post(CHAT)
                .set("Authorization", &format!("Bearer {key}"))
                .send_json(body),
            512_000,
        )
    })
}
#[derive(Default)]
pub struct Chat {
    key: String,
    input: String,
    analyze: bool,
    history: Vec<(String, String)>,
    waiting: Option<mpsc::Receiver<Reply>>,
    error: Option<&'static str>,
}
impl Chat {
    fn start(&mut self, ctx: Context) {
        let key = self.key.trim().to_owned();
        let body = payload(self.input.trim(), &self.history, self.analyze);
        if key.len() < 12 || !key.bytes().all(|c| c.is_ascii_graphic()) {
            self.error = Some("Enter a valid OpenRouter key.");
            return;
        }
        if body.to_string().contains(&key) || body.to_string().contains("sk-or-") {
            self.error = Some("Remove API keys from chat or clear this session.");
            return;
        }
        let (tx, rx) = mpsc::channel();
        if std::thread::Builder::new()
            .spawn(move || {
                let _ = tx.send(request(key, body));
                ctx.request_repaint();
            })
            .is_err()
        {
            self.error = Some("Cannot start request.");
            return;
        }
        self.waiting = Some(rx);
        self.error = None;
    }
    pub fn panel(&mut self, ui: &mut Ui, can_import: bool) -> Option<String> {
        if let Some(rx) = &self.waiting {
            match rx.try_recv() {
                Ok(Ok(answer)) => {
                    self.history.push((std::mem::take(&mut self.input), answer));
                    if self.history.len() > 3 {
                        self.history.remove(0);
                    }
                    self.waiting = None;
                }
                Ok(Err(e)) => {
                    self.error = Some(e);
                    self.waiting = None;
                }
                Err(mpsc::TryRecvError::Disconnected) => {
                    self.error = Some("Request interrupted.");
                    self.waiting = None;
                }
                Err(mpsc::TryRecvError::Empty) => {
                    ui.ctx().request_repaint_after(Duration::from_millis(250));
                }
            }
        }
        let mut draft = None;
        ui.heading("Nemotron  /  Project chat");
        ScrollArea::vertical().id_salt("chat").show(ui,|ui|{
            ui.label(RichText::new("OpenRouter   •   Nemotron 3.5 Lightning   •   Free route only").color(crate::ACCENT));
            ui.label("Each send shares this message and the visible conversation with OpenRouter and its provider. Keep private data out. No tracker records are attached.");
            for (question,answer) in &self.history{
                ui.separator();ui.strong("You");ui.label(question);ui.colored_label(crate::ACCENT,"Nemotron");ui.label(answer);
            }
            ui.separator();
            if self.waiting.is_some(){ui.spinner();ui.label("Checking the free route and waiting for a reply…");return}
            if let Some((_,answer))=self.history.last(){
                if can_import && answer.chars().count()<=2000{
                    if ui.button("Use reply as coordinator draft").clicked(){draft=Some(answer.clone())}
                }else{ui.label("To use part of this reply, copy it into the coordinator. Existing work is protected.");}
            }
            ui.add(TextEdit::singleline(&mut self.key).password(true).hint_text("OpenRouter API key • session only").desired_width(330.));
            ui.add(TextEdit::multiline(&mut self.input).char_limit(4000).desired_rows(3).desired_width(f32::INFINITY).hint_text("Describe your idea or ask a follow-up…"));
            ui.checkbox(&mut self.analyze,"Analyze requirements and draft a brief");
            ui.horizontal_wrapped(|ui|{
                if ui.add_enabled(!self.input.trim().is_empty()&&!self.key.trim().is_empty(),Button::new("Send to OpenRouter")).clicked(){self.start(ui.ctx().clone())}
                if ui.button("Clear chat and key").clicked(){crate::clear_edit_history(ui.ctx());*self=Self::default()}
            });
            if let Some(e)=self.error{ui.colored_label(Color32::LIGHT_RED,e);}
        });
        draft
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn catalog() -> Value {
        json!({"data":[{"id":MODEL,"pricing":{"prompt":"0","completion":"0"}}]})
    }
    #[test]
    fn reject_uncertain_prices_before_post() {
        for pricing in [
            json!({}),
            json!({"prompt":"0"}),
            json!({"prompt":"0","completion":"0","request":"0.001"}),
            json!({"prompt":"0.000001","completion":"0"}),
            json!({"prompt":"0","completion":null}),
        ] {
            let mut c = catalog();
            c["data"][0]["pricing"] = pricing;
            assert!(guarded(&c, || panic!("unexpected post")).is_err());
        }
        let mut c = catalog();
        c["data"][0]["id"] = json!("other:free");
        assert!(!free(&c));
    }
    #[test]
    fn successful_and_incomplete_replies() {
        let reply =
            json!({"choices":[{"finish_reason":"stop","message":{"content":"Build a planner"}}]});
        assert_eq!(
            guarded(&catalog(), || Ok(reply)).unwrap(),
            "Build a planner"
        );
        assert!(guarded(&catalog(), || Ok(
            json!({"choices":[{"finish_reason":"length","message":{"content":"Bad"}}]})
        ))
        .is_err());
    }
    #[test]
    fn restricted_payload() {
        let history = (0..5)
            .map(|i| (format!("question{i}"), "answer".into()))
            .collect::<Vec<_>>();
        let b = payload("test", &history, true);
        assert_eq!(b["model"], MODEL);
        assert!(MODEL.ends_with(":free"));
        assert_eq!(b["provider"]["allow_fallbacks"], false);
        assert_eq!(
            b["provider"]["max_price"],
            json!({"prompt":0,"completion":0,"request":0,"image":0})
        );
        assert_eq!(b["messages"].as_array().unwrap().len(), 8);
        assert!(!b.to_string().contains("question1"));
        assert!(b.to_string().contains("acceptance tests"));
    }
    #[test]
    fn chat_to_draft_without_overwrite() {
        let mut app = crate::Studio::default();
        let ctx = Context::default();
        crate::tests::click(&ctx, &mut app, "Nemotron chat");
        assert!(app.show_chat);
        app.chat.key = "dummy-test-value".into();
        app.chat.input = "fictional request".into();
        let (tx, rx) = mpsc::channel();
        tx.send(Ok("A study plan".into())).unwrap();
        app.chat.waiting = Some(rx);
        crate::tests::click(&ctx, &mut app, "Use reply as coordinator draft");
        assert!(app.workspace == Some(crate::workflow::Workspace::Coordinator) && app.dirty);
        app.p.flow.import("replacement".into());
        let saved = serde_json::to_string(&app.p).unwrap();
        assert!(saved.contains("A study plan"));
        for s in ["dummy-test-value", "fictional request", "replacement"] {
            assert!(!saved.contains(s))
        }
        app.replace(crate::Project::sample(3));
        assert!(app.chat.history.is_empty() && app.chat.key.is_empty())
    }
    #[test]
    fn key_pasted_into_message_is_blocked() {
        let mut chat = Chat {
            key: "fake-test-key-123".into(),
            input: "Please use fake-test-key-123".into(),
            ..Default::default()
        };
        chat.start(Context::default());
        assert!(chat.error.is_some() && chat.waiting.is_none())
    }
}
