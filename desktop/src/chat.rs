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
#[derive(Clone, Copy, Default, PartialEq)]
enum Mode {
    #[default]
    Chat,
    Workflow,
    Rust,
    Plan,
    Schema,
    Rule,
    Calc,
}
pub enum Draft {
    Workflow(Box<crate::Project>),
    Brief(String),
    Schema(String),
    Rule(String),
    Calc(String),
}
fn messages(input: &str, history: &[(String, String)], mode: Mode) -> Value {
    let prompt = if mode == Mode::Rust {
        crate::assistant::RUST
    } else if mode == Mode::Calc {
        crate::calc::PROMPT
    } else if mode == Mode::Rule {
        crate::rules::PROMPT
    } else if mode == Mode::Schema {
        crate::schema::PROMPT
    } else if mode == Mode::Plan {
        crate::plan::PROMPT
    } else {
        "You are AKAI's planning assistant. Help clarify project requirements. Be concise. You cannot see local files, modify records, run actions or approve anything."
    };
    let mut messages = vec![json!({"role":"system","content":prompt})];
    for (question, answer) in history.iter().rev().take(3).rev() {
        messages.push(json!({"role":"user","content":question}));
        messages.push(json!({"role":"assistant","content":answer}));
    }
    messages.push(json!({"role":"user","content":input}));
    Value::Array(messages)
}
fn payload(input: &str, history: &[(String, String)], mode: Mode) -> Value {
    json!({"model":MODEL,"messages":messages(input,history,mode),"max_tokens":2048,"stream":false,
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
struct Session {
    proposal: Option<(Mode, String, String)>,
    lifetime: std::sync::Arc<()>,
    input: String,
    mode: Mode,
    history: Vec<(String, String)>,
    waiting: Option<mpsc::Receiver<Reply>>,
    error: Option<&'static str>,
}
impl Session {
    fn launch(&mut self, ctx: Context, work: impl FnOnce() -> Reply + Send + 'static) {
        let (tx, rx) = mpsc::channel();
        if std::thread::Builder::new()
            .spawn(move || {
                let _ = tx.send(work());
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
    fn poll(&mut self, ctx: &Context) {
        let Some(rx) = &self.waiting else { return };
        match rx.try_recv() {
            Ok(Ok(answer)) => {
                if matches!(self.mode, Mode::Workflow | Mode::Rust) {
                    self.proposal = Some((self.mode, std::mem::take(&mut self.input), answer));
                    self.waiting = None;
                    return;
                }
                self.history.push((std::mem::take(&mut self.input), answer));
                if self.history.len() > 3 {
                    self.history.remove(0);
                }
            }
            Ok(Err(e)) => self.error = Some(e),
            Err(mpsc::TryRecvError::Disconnected) => self.error = Some("Request interrupted."),
            Err(mpsc::TryRecvError::Empty) => {
                ctx.request_repaint_after(Duration::from_millis(250));
                return;
            }
        }
        self.waiting = None
    }
}
type Discovery = Result<Vec<crate::ollama::Model>, &'static str>;
#[derive(Default)]
pub struct Chat {
    confirm_new: bool,
    focus_input: bool,
    online: bool,
    cloud: Session,
    local: Session,
    key: String,
    models: Vec<crate::ollama::Model>,
    selected: usize,
    standard: bool,
    scanned: bool,
    scan: Option<mpsc::Receiver<Discovery>>,
    scan_error: Option<&'static str>,
}
fn sensitive(messages: &Value, key: &str) -> bool {
    messages.as_array().is_none_or(|items| {
        items.iter().any(|m| {
            m["content"].as_str().is_none_or(|s| {
                crate::review::credential(s) || (!key.is_empty() && s.contains(key))
            })
        })
    })
}
impl Chat {
    pub fn new_chat(&mut self, ctx: &Context) {
        let s = if self.online {
            &mut self.cloud
        } else {
            &mut self.local
        };
        if s.waiting.is_some() {
            return;
        }
        if !s.input.is_empty() || !s.history.is_empty() || s.proposal.is_some() {
            self.confirm_new = true;
            return;
        }
        self.reset_conversation(ctx)
    }
    fn reset_conversation(&mut self, ctx: &Context) {
        let s = if self.online {
            &mut self.cloud
        } else {
            &mut self.local
        };
        *s = Session::default();
        self.confirm_new = false;
        self.focus_input = true;
        crate::clear_edit_history(ctx);
    }
    fn refresh(&mut self, ctx: Context) {
        if self.scan.is_some() || self.local.waiting.is_some() {
            return;
        }
        self.scanned = true;
        let (tx, rx) = mpsc::channel();
        if std::thread::Builder::new()
            .spawn(move || {
                let _ = tx.send(crate::ollama::discover());
                ctx.request_repaint()
            })
            .is_err()
        {
            self.scan_error = Some("Cannot start model discovery.");
            return;
        }
        self.scan_error = None;
        self.scan = Some(rx);
    }
    fn poll_models(&mut self, ctx: &Context, hardware: crate::hardware::Hardware) {
        let Some(rx) = &self.scan else { return };
        let result = match rx.try_recv() {
            Ok(r) => r,
            Err(mpsc::TryRecvError::Empty) => {
                ctx.request_repaint_after(Duration::from_millis(250));
                return;
            }
            Err(_) => Err("Discovery interrupted."),
        };
        let before = self.models.get(self.selected).cloned();
        self.scan = None;
        self.models = result.unwrap_or_else(|e| {
            self.scan_error = Some(e);
            vec![]
        });
        self.selected = self
            .models
            .iter()
            .position(|m| Some(m) == before.as_ref())
            .unwrap_or_else(|| {
                let (index, low) = hardware
                    .recommend(self.models.iter().map(|m| m.bytes))
                    .unwrap_or((0, true));
                self.standard = !low;
                index
            });
        if before.as_ref() != self.models.get(self.selected) {
            self.local.history.clear();
            self.local.error = None;
        }
    }
    fn local_messages(&self) -> Value {
        let s = &self.local;
        let prior = if self.standard {
            &s.history[s.history.len().saturating_sub(1)..]
        } else {
            &[]
        };
        messages(s.input.trim(), prior, s.mode)
    }
    fn start(&mut self, ctx: Context) {
        let s = if self.online {
            &mut self.cloud
        } else {
            &mut self.local
        };
        if matches!(s.mode, Mode::Workflow | Mode::Rust) {
            let online = self.online;
            let key = self.key.trim().to_owned();
            let input = s.input.trim().to_owned();
            if online && (key.len() < 12 || !key.bytes().all(|c| c.is_ascii_graphic())) {
                s.error = Some("Enter a valid OpenRouter key.");
                return;
            }
            if input.is_empty()
                || input.chars().count() > 1000
                || crate::review::credential(&input)
                || (!key.is_empty() && input.contains(&key))
            {
                s.error = Some("Use 1–1,000 characters without credentials.");
                return;
            }
            let model = self.models.get(self.selected).cloned();
            if !online && model.is_none() {
                s.error = Some("Choose an installed local model.");
                return;
            }
            let low = !self.standard;
            let workflow = s.mode == Mode::Workflow;
            let alive = std::sync::Arc::downgrade(&s.lifetime);
            s.proposal = None;
            s.launch(ctx, move || {
                let ask = |prompt: &str, user: &str| -> Reply {
                    if alive.upgrade().is_none() {
                        return Err("Session cleared.");
                    }
                    let messages =
                        json!([{"role":"system","content":prompt},{"role":"user","content":user}]);
                    if sensitive(&messages, &key) {
                        return Err("Sensitive input blocked.");
                    }
                    let reply = if online {
                        let mut body = payload("", &[], Mode::Chat);
                        body["messages"] = messages;
                        request(key.clone(), body)?
                    } else {
                        crate::ollama::send(
                            model.as_ref().ok_or("No local model.")?,
                            messages,
                            low,
                        )?
                    };
                    if crate::review::credential(&reply)
                        || (!key.is_empty() && reply.contains(&key))
                    {
                        return Err("Sensitive response blocked.");
                    }
                    Ok(reply)
                };
                if workflow {
                    crate::assistant::run(&input, ask)
                } else {
                    let text = ask(crate::assistant::RUST, &input)?;
                    if !text.contains("fn main") || !text.contains("#[test]") {
                        return Err("Incomplete Rust draft. Request a smaller task with tests.");
                    }
                    Ok(text)
                }
            });
            return;
        }
        if self.online {
            let key = self.key.trim().to_owned();
            let s = &mut self.cloud;
            let body = payload(s.input.trim(), &s.history, s.mode);
            if key.len() < 12 || !key.bytes().all(|c| c.is_ascii_graphic()) {
                s.error = Some("Enter a valid OpenRouter key.");
                return;
            }
            if sensitive(&body["messages"], &key) {
                s.error = Some("Remove possible credentials from chat or clear this session.");
                return;
            }
            s.launch(ctx, move || request(key, body))
        } else {
            let Some(model) = self.models.get(self.selected).cloned() else {
                return;
            };
            let body = self.local_messages();
            let s = &mut self.local;
            let low = !self.standard;
            if sensitive(&body, self.key.trim()) {
                s.error = Some("Remove possible credentials before sending.");
                return;
            }
            if low && s.input.chars().count() > 1200 {
                s.error = Some("Use up to 1,200 characters in low-memory mode.");
                return;
            }
            s.launch(ctx, move || crate::ollama::send(&model, body, low))
        }
    }
    fn controls(&mut self, ui: &mut Ui) {
        if !self.scanned {
            self.refresh(ui.ctx().clone())
        }
        let hardware = crate::hardware::detect();
        self.poll_models(ui.ctx(), hardware);
        ui.ctx().request_repaint_after(Duration::from_secs(3));
        ui.label(hardware.summary());
        ui.horizontal_wrapped(|ui| {
            ui.label(RichText::new("Ollama  •  This computer").color(ui.visuals().hyperlink_color));
            if ui
                .add_enabled(
                    self.scan.is_none() && self.local.waiting.is_none(),
                    Button::new("Refresh models"),
                )
                .clicked()
            {
                self.refresh(ui.ctx().clone())
            }
            if self.scan.is_some() {
                ui.spinner();
            }
        });
        if let Some(e) = self.scan_error {
            ui.colored_label(ui.visuals().error_fg_color, e);
        }
        if self.models.is_empty() {
            if self.scan.is_none() {
                ui.label("Start Ollama with an installed local text model, then refresh. AKAI does not install models or switch to cloud chat.");
            }
            return;
        }
        let before = self.selected;
        ui.add_enabled_ui(self.local.waiting.is_none() && self.scan.is_none(), |ui| {
            if let Some((index, low)) = hardware.recommend(self.models.iter().map(|m| m.bytes)) {
                let profile = if low { "Low memory" } else { "Standard" };
                if ui
                    .button(format!(
                        "Use recommended  ·  {}  ·  {profile}",
                        self.models[index].name
                    ))
                    .clicked()
                {
                    self.selected = index;
                    self.standard = !low;
                }
            }
            ComboBox::from_id_salt("local-model")
                .selected_text(self.models[self.selected].label())
                .show_ui(ui, |ui| {
                    for (i, m) in self.models.iter().enumerate() {
                        ui.selectable_value(&mut self.selected, i, m.label());
                    }
                });
            ui.horizontal_wrapped(|ui| {
                ui.selectable_value(&mut self.standard, false, "Low memory");
                ui.selectable_value(&mut self.standard, true, "Standard");
            });
        });
        if before != self.selected {
            self.local.history.clear();
            self.local.error = None;
        }
        if self.standard {
            ui.label("Includes one prior exchange. Uses a larger context and keeps the model loaded for two minutes.");
        } else {
            ui.label("Current message only. Short replies, up to two CPU threads and unload after each request.");
        }
        let bytes = self.models[self.selected].bytes;
        ui.weak(format!(
            "Estimated RAM needed · {} MiB including reserve. Actual usage may vary.",
            crate::hardware::Hardware::estimate(bytes, !self.standard)
        ));
        if let Err(reason) = hardware.check(bytes, !self.standard) {
            ui.colored_label(ui.visuals().warn_fg_color, reason);
        }
    }
    pub fn panel(&mut self, ui: &mut Ui, can_import: bool, blank: bool) -> Option<Draft> {
        self.cloud.poll(ui.ctx());
        self.local.poll(ui.ctx());
        ui.horizontal_wrapped(|ui| {
            ui.heading("Project chat");
            if ui.button("New chat").clicked() {
                self.new_chat(ui.ctx())
            }
            let previous = self.online;
            ui.selectable_value(&mut self.online, false, "Local Ollama");
            ui.selectable_value(&mut self.online, true, "Cloud Nemotron");
            if previous != self.online {
                self.confirm_new = false;
            }
        });
        if self.confirm_new {
            ui.horizontal_wrapped(|ui| {
                ui.label("Clear this conversation and unsent text? Your project stays open.");
                if ui.button("Clear conversation").clicked() {
                    self.reset_conversation(ui.ctx())
                }
                if ui.button("Keep conversation").clicked() {
                    self.confirm_new = false
                }
            });
        }
        let online = self.online;
        let mut draft = None;
        ui.collapsing("Project editors", |ui| {
            ui.horizontal_wrapped(|ui| {
                if ui.button("Open schema editor").clicked() {
                    draft = Some(Draft::Schema(String::new()))
                }
                if ui.button("Calculations").clicked() {
                    draft = Some(Draft::Calc(String::new()))
                }
                if ui.button("Open rule editor").clicked() {
                    draft = Some(Draft::Rule(String::new()))
                }
            });
        });
        let mut send = false;
        let mut clear = false;
        let scroll = ScrollArea::vertical().id_salt(("chat", online));
        let content = |ui: &mut Ui| {
            if online {
                ui.label(
                    RichText::new("OpenRouter  •  Nemotron 3.5 Lightning  •  Free route only")
                        .color(ui.visuals().hyperlink_color),
                );
                ui.label("Standard cloud chat shares your message and up to three cloud exchanges with OpenRouter and its provider. No local chat or tracker records are attached.");
            } else {
                self.controls(ui)
            }
            let s = if online {
                &mut self.cloud
            } else {
                &mut self.local
            };
            if s.waiting.is_none() {
                if matches!(s.mode, Mode::Workflow | Mode::Rust) {
                    if let Some((mode, input, answer)) = &s.proposal {
                        if *mode == s.mode {
                            ui.strong("Review draft");
                            ui.label(input);
                            ui.label(answer);
                            if *mode == Mode::Workflow {
                                if can_import && blank {
                                    if ui.button("Apply proposal to empty project").clicked() {
                                        match crate::assistant::preview(input, answer) {
                                            Ok(p) => draft = Some(Draft::Workflow(Box::new(p))),
                                            Err(e) => {
                                                ui.colored_label(ui.visuals().error_fg_color, e);
                                            }
                                        }
                                    }
                                } else {
                                    ui.label("Start with an empty project before sending. Changing projects clears this chat.");
                                }
                            } else {
                                ui.label("Untrusted source. Review it before use. AKAI has not compiled or run it.");
                                if ui.button("Copy Rust draft").clicked() {
                                    ui.ctx().copy_text(answer.clone());
                                }
                            }
                        }
                    }
                } else if let Some((_, answer)) = s.history.last() {
                    let structured = crate::plan::Plan::parse(answer).is_some();
                    if structured {
                        ui.colored_label(ui.visuals().hyperlink_color,"Six workspace tasks detected. Review before using them. Import adds this text to the project.");
                    } else if s.mode == Mode::Plan {
                        ui.label("No complete plan detected. Edit the text in Coordinator or keep it as a plain brief.");
                    }
                    if sensitive(&json!([{"content":answer}]), &self.key) {
                        ui.colored_label(
                            ui.visuals().warn_fg_color,
                            "Possible key in reply. Import blocked.",
                        );
                    } else if s.mode == Mode::Calc {
                        if ui.button("Review calculation").clicked() {
                            draft = Some(Draft::Calc(answer.clone()))
                        }
                    } else if s.mode == Mode::Rule {
                        if ui.button("Review proposed rule").clicked() {
                            draft = Some(Draft::Rule(answer.clone()))
                        }
                    } else if s.mode == Mode::Schema
                        || answer
                            .lines()
                            .any(|line| line.contains('|') && line.contains(":text"))
                            && !structured
                    {
                        if ui.button("Review proposed tables").clicked() {
                            draft = Some(Draft::Schema(answer.clone()))
                        }
                    } else if can_import
                        && !answer.trim().is_empty()
                        && answer.chars().count() <= 2000
                    {
                        if ui
                            .button(if structured {
                                "Review plan in Coordinator"
                            } else {
                                "Use reply as coordinator draft"
                            })
                            .clicked()
                        {
                            draft = Some(Draft::Brief(answer.clone()))
                        }
                    } else {
                        ui.label("To use part of this reply, copy it into the coordinator. Existing work is protected.");
                    }
                }
            }
            for (q, a) in &s.history {
                ui.separator();
                for (author, body, fill) in [
                    (
                        "You",
                        q,
                        if ui.visuals().dark_mode {
                            Color32::from_gray(51)
                        } else {
                            Color32::from_rgb(241, 249, 189)
                        },
                    ),
                    (
                        if online { "Nemotron" } else { "Ollama" },
                        a,
                        ui.visuals().faint_bg_color,
                    ),
                ] {
                    Frame::NONE
                        .fill(fill)
                        .corner_radius(12)
                        .inner_margin(12)
                        .show(ui, |ui| {
                            ui.set_width(ui.available_width());
                            ui.colored_label(ui.visuals().hyperlink_color, author);
                            ui.add(Label::new(body.as_str()).wrap().selectable(true));
                        });
                }
            }
            ui.separator();
            if s.waiting.is_some() {
                ui.spinner();
                ui.label(if online {
                    "Checking the free route and waiting for a reply…"
                } else {
                    "Waiting for Ollama on this computer…"
                });
                return;
            }
            if online {
                ui.add(
                    TextEdit::singleline(&mut self.key)
                        .id_salt("cloud-key")
                        .password(true)
                        .hint_text("OpenRouter API key • session only")
                        .desired_width(330.),
                );
            }
            let composer = ui.add(
                TextEdit::multiline(&mut s.input)
                    .id_salt(("chat-input", online))
                    .char_limit(4000)
                    .desired_rows(3)
                    .desired_width(f32::INFINITY)
                    .hint_text("Describe your idea or ask a question…"),
            );
            if self.focus_input {
                composer.request_focus();
                self.focus_input = false;
            }
            ui.horizontal_wrapped(|ui| {
                ui.selectable_value(&mut s.mode, Mode::Chat, "Chat");
                ui.selectable_value(&mut s.mode, Mode::Workflow, "Build from brief");
                ui.selectable_value(&mut s.mode, Mode::Rust, "Draft Rust program");
                ui.selectable_value(&mut s.mode, Mode::Plan, "Draft a six-workspace plan");
                ui.selectable_value(&mut s.mode, Mode::Schema, "Propose tables");
                ui.selectable_value(&mut s.mode, Mode::Rule, "Propose rule");
                ui.selectable_value(&mut s.mode, Mode::Calc, "Propose calculation");
            });
            if s.mode == Mode::Workflow {
                ui.label("Up to three requests to the selected provider for a plan, design and one repair. Sends only this brief, bundled guide excerpts, model drafts and validation feedback. No previous chat. Review before applying.");
                if !can_import || !blank {
                    ui.label("Choose New project → Blank project before starting.");
                }
            }
            if s.mode == Mode::Rust {
                ui.label("One request for a standalone Rust source draft with tests. Only your current message is sent. Review only.");
            }
            if s.mode == Mode::Schema {
                ui.label("Describe the tables you need. Only chat text is sent. Review the proposal before applying it.");
            }
            if s.mode == Mode::Rule {
                ui.label("Include the table, field and desired limits in your request. No project data is attached.");
            }
            if s.mode == Mode::Calc {
                ui.label(
                    "Name the table, numbers and optional checkbox. No project data is attached.",
                );
            }
            let ready = if online {
                !self.key.trim().is_empty()
            } else {
                self.scan.is_none()
                    && self.models.get(self.selected).is_some_and(|m| {
                        crate::hardware::detect()
                            .check(m.bytes, !self.standard)
                            .is_ok()
                    })
            };
            ui.horizontal_wrapped(|ui| {
                send = ui
                    .add_enabled(
                        ready
                            && !s.input.trim().is_empty()
                            && (s.mode != Mode::Workflow || (can_import && blank)),
                        Button::new(if s.mode == Mode::Workflow && online {
                            "Plan with OpenRouter (up to 3 calls)"
                        } else if s.mode == Mode::Workflow {
                            "Plan with Ollama (up to 3 calls)"
                        } else if online {
                            "Send to OpenRouter"
                        } else {
                            "Send to local Ollama"
                        }),
                    )
                    .clicked();
                clear = ui
                    .button(if online {
                        "Clear cloud chat and key"
                    } else {
                        "Clear local chat"
                    })
                    .clicked();
            });
            if let Some(e) = s.error {
                ui.colored_label(ui.visuals().error_fg_color, e);
            }
        };
        scroll.show(ui, content);
        if send {
            self.confirm_new = false;
            self.start(ui.ctx().clone())
        }
        if clear {
            self.confirm_new = false;
            crate::clear_edit_history(ui.ctx());
            if online {
                self.cloud = Session::default();
                self.key.clear()
            } else {
                self.local = Session::default()
            }
        }
        draft
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn workflow_reply_stays_out_of_chat_and_requires_apply() {
        let mut app = crate::Studio::default();
        app.replace(crate::Project::sample(3));
        app.show_chat = true;
        app.chat.scanned = true;
        let s = &mut app.chat.local;
        s.mode = Mode::Workflow;
        s.input = "Manage items".into();
        let (tx, rx) = mpsc::channel();
        s.waiting = Some(rx);
        let response = crate::assistant::run("Manage items", |_, text| {
            Ok(if text.contains("Reference excerpts:") {
                crate::plan::SAMPLE
                    .replace("Manage BookNest loans", "Manage items")
                    .replace("Link books to shelves", "Use items")
            } else {
                "TABLE Items | Name:text | Stock:count".into()
            })
        })
        .unwrap();
        tx.send(Ok(response)).unwrap();
        let ctx = Context::default();
        s.poll(&ctx);
        assert!(s.history.is_empty());
        assert!(app.p.tables.is_empty());
        crate::tests::click(&ctx, &mut app, "Apply proposal to empty project");
        assert_eq!(app.p.tables.len(), 1);
        assert!(app.dirty && !app.show_chat && app.p.flow.approved_source().is_none());
        assert!(app.p.tables[0].rows.is_empty());
    }
    #[test]
    fn initial_pick_and_refresh_preserve_manual_selection() {
        let mut chat = Chat::default();
        let ctx = Context::default();
        let scan = |c: &mut Chat, free| {
            let (tx, rx) = mpsc::channel();
            c.scan = Some(rx);
            tx.send(crate::ollama::models(&json!({"models":[
                {"name":"tiny","size":104857600,"digest":"x"},
                {"name":"medium","size":1073741824,"digest":"y"}
            ]})))
            .unwrap();
            c.poll_models(&ctx, crate::hardware::fixture(free));
        };
        scan(&mut chat, 6000);
        assert_eq!(chat.selected, 1);
        assert!(chat.standard);
        chat.selected = 0;
        chat.standard = false;
        chat.local.input = "fictional".into();
        scan(&mut chat, 6000);
        assert_eq!(chat.selected, 0);
        assert!(!chat.standard);
        assert_eq!(chat.local.input, "fictional");
    }
    #[test]
    fn detect_credentials_in_prior_turns_before_transport() {
        for text in [
            "password=example",
            "Authorization: Bearer example",
            "github_pat_example",
            "-----BEGIN PRIVATE KEY-----",
        ] {
            assert!(sensitive(
                &json!([{"content":text},{"content":"continue"}]),
                ""
            ));
        }
        assert!(!sensitive(
            &json!([{"content":"Create a password field"}]),
            ""
        ));
    }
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
        let b = payload("test", &history, Mode::Plan);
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
    fn preview_calculation_before_applying() {
        let mut app = crate::Studio::default();
        app.chat.scanned = true;
        app.chat.local.mode = Mode::Calc;
        app.chat.local.input = "fictional".into();
        let msg = app.chat.local_messages();
        assert_eq!(msg[0]["content"], crate::calc::PROMPT);
        assert!(!msg.to_string().contains("Train a classifier"));
        assert_eq!(payload("fictional", &[], Mode::Calc)["messages"], msg);
        app.chat.local.history.push((
            "fictional".into(),
            "Assignments | Pending | copy | Minutes | - | Submitted | false".into(),
        ));
        let ctx = Context::default();
        crate::tests::click(&ctx, &mut app, "Project chat");
        for confirm in [false, true] {
            crate::tests::click(&ctx, &mut app, "Review calculation");
            crate::tests::click(&ctx, &mut app, "Preview calculation");
            assert!(app.p.tables[1].columns.is_empty());
            assert!(crate::tests::frame(&ctx, &mut app, vec![])
                .iter()
                .any(|(s, _)| s.contains("Total 65")));
            crate::tests::click(
                &ctx,
                &mut app,
                if confirm {
                    "Approve calculation"
                } else {
                    "Cancel"
                },
            );
            assert_eq!(app.dirty, confirm);
        }
        assert_eq!(app.p.tables[1].columns.len(), 1);
    }
    #[test]
    fn rule_review_cancel_and_approve() {
        let mut app = crate::Studio::default();
        app.chat.scanned = true;
        app.chat.local.mode = Mode::Rule;
        app.chat.local.input = "fictional".into();
        let msg = app.chat.local_messages();
        assert_eq!(msg[0]["content"], crate::rules::PROMPT);
        assert!(!msg.to_string().contains("Train a classifier"));
        assert_eq!(payload("fictional", &[], Mode::Rule)["messages"], msg);
        app.chat
            .local
            .history
            .push(("fictional".into(), "Assignments | Minutes | 1..60".into()));
        let ctx = Context::default();
        crate::tests::click(&ctx, &mut app, "Project chat");
        for confirm in [false, true] {
            crate::tests::click(&ctx, &mut app, "Review proposed rule");
            crate::tests::click(&ctx, &mut app, "Preview Rust rule");
            assert!(app.p.tables[1].fields[2].bounds.is_none());
            crate::tests::click(
                &ctx,
                &mut app,
                if confirm {
                    "Approve Rust rule"
                } else {
                    "Cancel"
                },
            );
            assert_eq!(app.dirty, confirm);
        }
        assert_eq!(app.p.tables[1].fields[2].bounds, Some([1, 60]));
    }
    #[test]
    fn schema_preview_requires_explicit_apply() {
        let mut app = crate::Studio::default();
        app.chat.scanned = true;
        app.chat.local.mode = Mode::Schema;
        app.chat.local.input = "fictional".into();
        let body = app.chat.local_messages();
        assert_eq!(body[0]["content"], crate::schema::PROMPT);
        assert!(!body.to_string().contains("Train a classifier"));
        let cloud = payload("fictional", &[], Mode::Schema);
        assert_eq!(cloud["messages"], body);
        assert_eq!(cloud["provider"]["allow_fallbacks"], false);
        app.chat.local.history.push((
            "fictional".into(),
            "Loans | Name:text | Topic:link(Subjects)".into(),
        ));
        let ctx = Context::default();
        let before = serde_json::to_vec(&app.p).unwrap();
        for label in [
            "Project chat",
            "Review proposed tables",
            "Validate and preview",
            "Cancel",
        ] {
            crate::tests::click(&ctx, &mut app, label);
        }
        assert_eq!(before, serde_json::to_vec(&app.p).unwrap());
        assert!(!app.dirty);
        for label in [
            "Review proposed tables",
            "Validate and preview",
            "Edit proposal",
            "Validate and preview",
            "Apply new tables",
        ] {
            crate::tests::click(&ctx, &mut app, label);
        }
        assert_eq!(app.p.tables.len(), 3);
        assert!(app.dirty && !app.show_chat && app.dialog.is_none());
        assert_eq!(app.active, 2);
    }
    #[test]
    fn fictional_plan_reaches_design_only_after_review() {
        let mut app = crate::Studio::default();
        let ctx = Context::default();
        app.chat.scanned = true;
        app.chat.local.mode = Mode::Plan;
        assert_eq!(app.chat.local_messages()[0]["content"], crate::plan::PROMPT);
        app.chat.local.history.push((
            "fictional private question".into(),
            crate::plan::SAMPLE.into(),
        ));
        crate::tests::click(&ctx, &mut app, "Project chat");
        assert!(app.p.flow.is_empty());
        crate::tests::click(&ctx, &mut app, "Review plan in Coordinator");
        assert_eq!(app.workspace, Some(crate::workflow::Workspace::Coordinator));
        assert!(!serde_json::to_string(&app.p)
            .unwrap()
            .contains("fictional private question"));
        crate::tests::click(&ctx, &mut app, "Prepare plan");
        assert_eq!(app.workspace, Some(crate::workflow::Workspace::Design));
        assert!(crate::tests::frame(&ctx, &mut app, vec![])
            .iter()
            .any(|(t, _)| t == "Link books to shelves"));
    }
    #[test]
    fn chat_to_draft_without_overwrite() {
        let mut app = crate::Studio::default();
        let ctx = Context::default();
        app.chat.online = true;
        crate::tests::click(&ctx, &mut app, "Project chat");
        assert!(app.show_chat);
        app.chat.key = "dummy-test-value".into();
        app.chat.cloud.input = "fictional request".into();
        let (tx, rx) = mpsc::channel();
        tx.send(Ok("A study plan".into())).unwrap();
        app.chat.cloud.waiting = Some(rx);
        crate::tests::click(&ctx, &mut app, "Use reply as coordinator draft");
        assert!(app.workspace == Some(crate::workflow::Workspace::Coordinator) && app.dirty);
        app.p.flow.import("replacement".into());
        let saved = serde_json::to_string(&app.p).unwrap();
        assert!(saved.contains("A study plan"));
        for s in ["dummy-test-value", "fictional request", "replacement"] {
            assert!(!saved.contains(s))
        }
        app.replace(crate::Project::sample(3));
        assert!(app.chat.cloud.history.is_empty() && app.chat.key.is_empty())
    }
    #[test]
    fn key_pasted_into_message_is_blocked() {
        let mut chat = Chat {
            key: "fake-test-key-123".into(),
            online: true,
            cloud: Session {
                input: "Please use fake-test-key-123".into(),
                ..Default::default()
            },
            ..Default::default()
        };
        chat.start(Context::default());
        assert!(chat.cloud.error.is_some() && chat.cloud.waiting.is_none())
    }

    #[test]
    fn default_is_local_and_switches_preserve_separate_sessions() {
        let mut app = crate::Studio::default();
        let ctx = Context::default();
        app.chat.scanned = true;
        assert!(!app.chat.online && !app.chat.standard);
        app.chat.local.input = "private text".into();
        app.chat
            .local
            .history
            .push(("private question".into(), "private answer".into()));
        app.chat.cloud.input = "cloud draft".into();
        crate::tests::click(&ctx, &mut app, "Project chat");
        crate::tests::click(&ctx, &mut app, "Cloud Nemotron");
        assert!(app.chat.online);
        let b = payload(&app.chat.cloud.input, &app.chat.cloud.history, Mode::Chat);
        assert!(!b.to_string().contains("private"));
        crate::tests::click(&ctx, &mut app, "Local Ollama");
        assert!(!app.chat.online);
        assert_eq!(app.chat.local.input, "private text");
        assert!(!serde_json::to_string(&app.p)
            .unwrap()
            .contains("private text"));
        app.replace(crate::Project::sample(1));
        assert!(app.chat.local.input.is_empty() && app.chat.cloud.input.is_empty());
    }
    #[test]
    fn local_failure_does_not_queue_cloud_request() {
        let mut chat = Chat {
            key: "fictional-cloud-key".into(),
            ..Default::default()
        };
        chat.local.input = "sample".into();
        let (tx, rx) = mpsc::channel();
        tx.send(Err("offline")).unwrap();
        chat.local.waiting = Some(rx);
        chat.local.poll(&Context::default());
        assert_eq!(chat.local.error, Some("offline"));
        assert_eq!(chat.local.input, "sample");
        assert!(chat.cloud.waiting.is_none() && chat.cloud.history.is_empty());
    }

    #[test]
    fn local_context_is_limited_by_profile() {
        let mut chat = Chat::default();
        chat.cloud.history.push(("cloud".into(), "online".into()));
        chat.local.history = vec![
            ("older".into(), "one".into()),
            ("recent".into(), "two".into()),
        ];
        chat.local.input = "now".into();
        let first = chat.local_messages();
        assert_eq!(first.as_array().unwrap().len(), 2);
        assert_eq!(first[1]["content"], "now");
        chat.standard = true;
        let next = chat.local_messages();
        assert_eq!(next.as_array().unwrap().len(), 4);
        assert_eq!(next[1]["content"], "recent");
        assert!(!next.to_string().contains("cloud"));
    }
}

#[test]
fn fresh_chat_keeps_project_and_separates_providers() {
    let ctx = Context::default();
    let mut app = crate::Studio::chat_home();
    app.chat.scanned = true;
    app.p.name = "Fictional project".into();
    app.dirty = true;
    app.chat.local.input = "unsent".into();
    app.chat
        .local
        .history
        .push(("first".into(), "reply".into()));
    app.chat.cloud.input = "separate".into();
    crate::tests::click(&ctx, &mut app, "New chat");
    assert!(app.chat.confirm_new && app.dialog.is_none() && app.show_chat);
    crate::tests::click(&ctx, &mut app, "Keep conversation");
    assert_eq!(app.chat.local.input, "unsent");
    crate::tests::click(&ctx, &mut app, "New chat");
    crate::tests::click(&ctx, &mut app, "Clear conversation");
    assert!(
        app.show_chat
            && app.dirty
            && app.chat.local.input.is_empty()
            && app.chat.local.history.is_empty()
    );
    assert_eq!(app.chat.cloud.input, "separate");
    assert_eq!(app.p.name, "Fictional project");
}
