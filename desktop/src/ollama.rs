//! Local transport has no OpenRouter credentials, remote URLs, pull or fallback path.
use serde_json::{json, Value};
use std::{io::Read, time::Duration};
type Result<T> = std::result::Result<T, &'static str>;
#[derive(Clone, Debug, PartialEq)]
pub struct Model {
    pub name: String,
    pub bytes: u64,
    digest: String,
}
impl Model {
    pub fn label(&self) -> String {
        format!(
            "{}   ·   {:.0} MiB",
            self.name,
            self.bytes as f64 / 1048576.
        )
    }
}
fn remote(v: &Value) -> bool {
    ["remote_host", "remote_model", "remoteHost", "remoteModel"]
        .iter()
        .any(|field| v.get(*field).is_some_and(|s| s != ""))
}
pub(crate) fn models(value: &Value) -> Result<Vec<Model>> {
    let items = value["models"]
        .as_array()
        .ok_or("Unexpected Ollama model list.")?;
    let mut list = vec![];
    for item in items {
        let Some(name) = item["name"].as_str() else {
            continue;
        };
        if name.is_empty()
            || name.len() > 256
            || !name
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"._-/:".contains(&b))
            || name.to_ascii_lowercase().contains("cloud")
            || remote(item)
            || item.get("model").is_some_and(|m| m != name)
        {
            continue;
        }
        if let Some(caps) = item["capabilities"].as_array() {
            if !caps.iter().any(|v| v == "completion") {
                continue;
            }
        }
        let Some(bytes) = item["size"].as_u64().filter(|n| *n > 0) else {
            continue;
        };
        let Some(digest) = item["digest"].as_str().filter(|s| !s.is_empty()) else {
            continue;
        };
        list.push(Model {
            name: name.to_owned(),
            bytes,
            digest: digest.into(),
        });
    }
    list.sort_by_key(|m| m.bytes);
    Ok(list)
}
fn confirm(info: &Value) -> Result<()> {
    if remote(info)
        || info.get("error").is_some()
        || !info["model_info"]
            .as_object()
            .is_some_and(|m| !m.is_empty())
        || !info["capabilities"]
            .as_array()
            .is_some_and(|a| a.iter().any(|v| v == "completion"))
    {
        return Err(
            "Could not verify a local text model. Select another installed model or update Ollama.",
        );
    }
    Ok(())
}
fn answer(v: &Value) -> Result<String> {
    if v["done_reason"] == "length" {
        return Err(
            "Reply reached the token limit. Try a shorter question or turn off low-memory mode.",
        );
    }
    if remote(v)
        || v.get("error").is_some()
        || v["done"] != true
        || v["message"]["role"] != "assistant"
    {
        return Err("Ollama returned an incomplete or unexpected response.");
    }
    v["message"]["content"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 24000)
        .map(str::to_owned)
        .ok_or("No usable text returned by Ollama.")
}
fn decode(r: std::result::Result<ureq::Response, ureq::Error>, limit: u64) -> Result<Value> {
    let response = r.map_err(|e| match e {
        ureq::Error::Status(404, _) => {
            "Model or local endpoint unavailable. Refresh the model list."
        }
        ureq::Error::Status(500 | 503, _) => {
            "Ollama could not load the model. Try a smaller model and close other apps."
        }
        _ => "Cannot reach local Ollama. Start it on 127.0.0.1:11434 and refresh.",
    })?;
    if response.status() != 200 {
        return Err("Local request refused. Redirects are disabled.");
    }
    let mut bytes = Vec::new();
    response
        .into_reader()
        .take(limit + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "Local response interrupted.")?;
    if bytes.len() as u64 > limit {
        return Err("Local response too large.");
    }
    serde_json::from_slice(&bytes).map_err(|_| "Invalid local response.")
}
struct Local {
    agent: ureq::Agent,
    base: String,
}
impl Local {
    fn new(port: u16) -> Self {
        Self {
            agent: ureq::AgentBuilder::new()
                .try_proxy_from_env(false)
                .redirects(0)
                .timeout_connect(Duration::from_secs(3))
                .build(),
            base: format!("http://127.0.0.1:{port}/api"),
        }
    }
    fn discover(&self) -> Result<Vec<Model>> {
        let response = self
            .agent
            .get(&format!("{}/tags", self.base))
            .timeout(Duration::from_secs(6))
            .call();
        models(&decode(response, 2_000_000)?)
    }
    fn send(
        &self,
        model: &Model,
        messages: Value,
        low: bool,
        probe: impl FnOnce() -> crate::hardware::Hardware,
    ) -> Result<String> {
        // Never include message content in discovery or metadata checks.
        if !self.discover()?.contains(model) {
            return Err("Model changed or was removed. Refresh before sending.");
        }
        let info = self
            .agent
            .post(&format!("{}/show", self.base))
            .timeout(Duration::from_secs(12))
            .send_json(json!({"model":model.name}));
        confirm(&decode(info, 4_000_000)?)?;
        let hardware = probe();
        hardware.check(model.bytes, low)?;
        let body = json!({"model":model.name,"messages":messages,"stream":false,
            "keep_alive":if low{json!(0)}else{json!("2m")},
            "options":if low{json!({"num_ctx":1024,"num_predict":192,"num_thread":hardware.low_threads()})}
                else{json!({"num_ctx":4096,"num_predict":768})}});
        let response = self
            .agent
            .post(&format!("{}/chat", self.base))
            .timeout(Duration::from_secs(180))
            .send_json(body);
        answer(&decode(response, 512_000)?)
    }
}
pub fn discover() -> Result<Vec<Model>> {
    Local::new(11434).discover()
}
pub fn send(model: &Model, messages: Value, low: bool) -> Result<String> {
    Local::new(11434).send(model, messages, low, crate::hardware::detect)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::{BufRead, BufReader, Write},
        net::TcpListener,
        thread,
        time::Instant,
    };
    fn tags() -> Value {
        json!({"models":[{"name":"sample:small","digest":"fixture","size":123456,"model":"sample:small"}]})
    }
    fn details() -> Value {
        json!({"capabilities":["completion"],"model_info":{"general.architecture":"test"}})
    }
    #[test]
    fn filter_remote_and_unsupported_models() {
        let list = json!({"models":[
            {"name":"big","size":1000,"digest":"one"},
            {"name":"mini","size":10,"digest":"two"},
            {"name":"alias","size":40,"digest":"three","remote_host":"upstream"},
            {"name":"test:cloud","size":30,"digest":"four"},
            {"name":"embedding","size":100,"digest":"five","capabilities":["embedding"]},
            {"name":"unknown","size":9},
            {"name":"redirect","model":"redirect:cloud","size":20,"digest":"six"}
        ]});
        let items = models(&list).unwrap();
        assert_eq!(items.len(), 2);
        assert_eq!(items[0].name, "mini");
        assert!(confirm(&json!({"capabilities":["completion"]})).is_err());
        assert!(
            confirm(&json!({"model_info":{"arch":"fake"},"capabilities":["embedding"]})).is_err()
        );
    }
    fn fixture(responses: Vec<Value>) -> (Local, thread::JoinHandle<Vec<(String, Value)>>) {
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        listener.set_nonblocking(true).unwrap();
        let api = Local::new(listener.local_addr().unwrap().port());
        let handle = thread::spawn(move || {
            let mut seen = Vec::new();
            for response in responses {
                let start = Instant::now();
                let mut socket = loop {
                    match listener.accept() {
                        Ok((socket, _)) => break socket,
                        Err(e)
                            if e.kind() == std::io::ErrorKind::WouldBlock
                                && start.elapsed() < Duration::from_secs(5) =>
                        {
                            thread::sleep(Duration::from_millis(5))
                        }
                        Err(e) => panic!("fixture connection failed: {e}"),
                    }
                };
                socket
                    .set_read_timeout(Some(Duration::from_secs(3)))
                    .unwrap();
                let mut r = BufReader::new(&socket);
                let mut line = String::new();
                r.read_line(&mut line).unwrap();
                let mut len = 0;
                loop {
                    let mut h = String::new();
                    r.read_line(&mut h).unwrap();
                    if h.trim().is_empty() {
                        break;
                    }
                    let lower = h.to_lowercase();
                    assert!(!lower.starts_with("authorization:"));
                    if let Some(v) = lower.strip_prefix("content-length:") {
                        len = v.trim().parse::<usize>().unwrap()
                    }
                }
                let mut body = vec![0; len];
                r.read_exact(&mut body).unwrap();
                seen.push((
                    line,
                    if len > 0 {
                        serde_json::from_slice(&body).unwrap()
                    } else {
                        Value::Null
                    },
                ));
                let content = response.to_string();
                write!(socket,"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",content.len(),content).unwrap();
            }
            seen
        });
        (api, handle)
    }
    #[test]
    fn local_request_stays_on_loopback() {
        for low in [true, false] {
            let (api, handle) = fixture(vec![
                tags(),
                details(),
                json!({"done":true,"message":{"role":"assistant","content":"ready"}}),
            ]);
            let model = models(&tags()).unwrap().remove(0);
            let input = json!([{"role":"user","content":"fictional"}]);
            assert_eq!(
                api.send(&model, input.clone(), low, || crate::hardware::fixture(
                    6000
                ))
                .unwrap(),
                "ready"
            );
            let seen = handle.join().unwrap();
            assert!(seen[0].0.starts_with("GET /api/tags "));
            assert!(seen[1].0.starts_with("POST /api/show "));
            assert_eq!(seen[1].1, json!({"model":"sample:small"}));
            assert!(seen[2].0.starts_with("POST /api/chat "));
            let body = &seen[2].1;
            assert_eq!(body["messages"], input);
            assert_eq!(body["stream"], false);
            assert!(body.get("provider").is_none());
            if low {
                assert_eq!(body["keep_alive"], 0);
                assert_eq!(
                    body["options"],
                    json!({"num_ctx":1024,"num_predict":192,"num_thread":2})
                );
            } else {
                assert_eq!(body["options"]["num_ctx"], 4096)
            }
        }
    }
    #[test]
    fn remote_alias_or_changed_digest_blocks_prompt() {
        let mut info = details();
        info["remote_model"] = json!("upstream");
        let (api, h) = fixture(vec![tags(), info]);
        let mut model = models(&tags()).unwrap().remove(0);
        assert!(api
            .send(&model, json!(["fictional"]), true, crate::hardware::detect)
            .unwrap_err()
            .contains("verify"));
        assert_eq!(h.join().unwrap().len(), 2);
        let (api, h) = fixture(vec![tags()]);
        model.digest = "stale".into();
        assert!(api
            .send(&model, json!([]), true, crate::hardware::detect)
            .unwrap_err()
            .contains("changed"));
        assert_eq!(h.join().unwrap().len(), 1);
    }
    #[test]
    fn memory_drop_after_metadata_stops_before_chat() {
        let (api, h) = fixture(vec![tags(), details()]);
        let m = models(&tags()).unwrap().remove(0);
        let err = api
            .send(&m, json!(["fictional"]), true, || {
                crate::hardware::fixture(100)
            })
            .unwrap_err();
        assert!(err.contains("RAM budget"));
        let seen = h.join().unwrap();
        assert_eq!(seen.len(), 2);
        assert!(seen
            .iter()
            .all(|(_, body)| !body.to_string().contains("fictional")));
    }
    #[test]
    fn partial_and_remote_replies_are_rejected() {
        for v in [
            json!({"done":false}),
            json!({"done":true,"message":{"role":"assistant","content":"partial"},"done_reason":"length"}),
            json!({"done":true,"message":{"role":"assistant","content":"remote"},"remote_host":"external"}),
        ] {
            assert!(answer(&v).is_err());
        }
    }
}
