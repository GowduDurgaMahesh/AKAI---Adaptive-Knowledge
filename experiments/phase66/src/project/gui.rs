// Local graphical interface. No remote assets or client-side scripts.
use std::{
    fs,
    io::Read,
    net::{TcpListener, TcpStream},
    path::{Path, PathBuf},
    time::Duration,
};
type Fallible<T> = Result<T, &'static str>;
const THEMES: [&str; 3] = ["plum", "paper", "ocean"];
const STORE: &str = "records.akai-data";
fn escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}
fn decode(text: &str) -> Fallible<String> {
    let mut bytes = text.bytes();
    let mut out = Vec::new();
    while let Some(b) = bytes.next() {
        out.push(match b {
            b'+' => b' ',
            b'%' => {
                let mut hex = || {
                    bytes
                        .next()
                        .and_then(|c| (c as char).to_digit(16))
                        .ok_or("Invalid form")
                };
                (hex()? * 16 + hex()?) as u8
            }
            other => other,
        })
    }
    let value = String::from_utf8(out).map_err(|_| "Invalid text")?;
    if value.chars().any(char::is_control) {
        return Err("Use plain text.");
    }
    Ok(value)
}
fn param(body: &str, key: &str) -> Fallible<String> {
    let mut values = body
        .split('&')
        .filter_map(|pair| pair.split_once('='))
        .filter(|(k, _)| *k == key);
    let (_, raw) = values.next().ok_or("Missing form field")?;
    if values.next().is_some() {
        return Err("Duplicate form field");
    }
    decode(raw)
}
struct Ui {
    app: App,
    theme: usize,
    revision: u64,
    dirty: bool,
    message: String,
    file: PathBuf,
    prior: Option<String>,
}
impl Ui {
    fn new(file: PathBuf) -> Self {
        Self {
            app: App::default(),
            theme: 0,
            revision: 0,
            dirty: false,
            message: String::new(),
            file,
            prior: None,
        }
    }
    fn signature() -> String {
        format!("AKAI-1 {STOCK} {DONE} {REOPEN} {RECEIVE} {ISSUE} {FIND} {TITLE}")
    }
    fn snapshot(&self) -> String {
        let mut text = format!("{}\n{}\n", Self::signature(), self.theme);
        for (name, n) in &self.app.rows {
            text.push_str(&format!("{n}\t{name}\n"))
        }
        text.push_str("END\n");
        text
    }
    fn read(path: &Path) -> Fallible<String> {
        if !path.is_file() {
            return Err("No local save found.");
        }
        let mut s = String::new();
        fs::File::open(path)
            .and_then(|f| f.take(80001).read_to_string(&mut s))
            .map_err(|_| "Could not read local save.")?;
        if s.len() > 80000 {
            return Err("Save exceeds size limit.");
        }
        Ok(s)
    }
    fn restore(&mut self) -> Fallible<()> {
        let text = Self::read(&self.file)?;
        let err = "Incompatible or incomplete save. Current records unchanged.";
        let mut lines = text.strip_suffix("END\n").ok_or(err)?.lines();
        if lines.next() != Some(Self::signature().as_str()) {
            return Err(err);
        }
        let theme = lines
            .next()
            .and_then(|x| x.parse::<usize>().ok())
            .filter(|i| *i < THEMES.len())
            .ok_or(err)?;
        let mut app = App::default();
        for row in lines {
            let (count, name) = row.split_once('\t').ok_or(err)?;
            let n = count.parse::<u32>().map_err(|_| err)?;
            if (!STOCK && (n > 1 || (!DONE && n != 0)))
                || (STOCK && !RECEIVE && n != 0)
                || name.trim() != name
            {
                return Err(err);
            }
            app.command(&format!("add {name}")).map_err(|_| err)?;
            app.rows.last_mut().ok_or(err)?.1 = n;
        }
        self.app = app;
        self.theme = theme;
        self.prior = Some(text);
        self.dirty = false;
        Ok(())
    }
    fn save(&mut self) -> Fallible<()> {
        let fail = "Could not save. Your on-screen records are unchanged.";
        let mut options = fs::OpenOptions::new();
        options.create_new(true).write(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        let tmp = self.file.with_extension("akai-data.tmp");
        let mut handle = options.open(&tmp).map_err(|_| fail)?;
        let text = self.snapshot();
        let result = (|| {
            match &self.prior {
                Some(old) if Self::read(&self.file)? != *old => {
                    return Err("Save changed elsewhere. Reopen it before saving.")
                }
                None if self.file.try_exists().map_err(|_| fail)? => {
                    return Err("A save already exists. Open it first.")
                }
                _ => {}
            }
            handle
                .write_all(text.as_bytes())
                .and_then(|_| handle.sync_all())
                .map_err(|_| fail)?;
            drop(handle);
            fs::rename(&tmp, &self.file).map_err(|_| fail)
        })();
        if result.is_err() {
            let _ = fs::remove_file(&tmp);
        }
        result?;
        self.prior = Some(text);
        self.dirty = false;
        Ok(())
    }
    fn change(&mut self, body: &str) -> Fallible<String> {
        if param(body, "rev")? != self.revision.to_string() {
            return Err("Page changed. Review the latest records before trying again.");
        }
        let op = param(body, "op")?;
        let dest = match op.as_str() {
            "save" => {
                self.save()?;
                self.message = "Saved records and theme on this computer.".into();
                "/settings".into()
            }
            "restore" => {
                self.restore()?;
                self.message = "Local copy opened.".into();
                "/".into()
            }
            "theme" => {
                self.theme = THEMES
                    .iter()
                    .position(|x| *x == param(body, "theme").unwrap_or_default())
                    .ok_or("Invalid theme")?;
                self.dirty = true;
                "/settings".into()
            }
            "add" => {
                self.app.command(&format!("add {}", param(body, "name")?))?;
                self.dirty = true;
                format!("/item/{}", self.app.rows.len())
            }
            "done" | "reopen" | "receive" | "issue" => {
                let id = param(body, "id")?
                    .parse::<usize>()
                    .map_err(|_| "Invalid record")?;
                let arg = if STOCK {
                    param(body, "quantity")?
                } else {
                    String::new()
                };
                self.app.command(&format!("{op} {id} {arg}"))?;
                self.dirty = true;
                format!("/item/{id}")
            }
            _ => return Err("Unknown action"),
        };
        self.revision += 1;
        Ok(dest)
    }
    fn form(&self, fields: &str) -> String {
        format!(
            r#"<form method="post" action="/change" autocomplete="off"><input type="hidden" name="rev" value="{}">{fields}</form>"#,
            self.revision
        )
    }
    fn state(n: u32) -> String {
        if STOCK {
            format!("{n} units")
        } else if n == 0 {
            "Pending".into()
        } else {
            "Completed".into()
        }
    }
    fn render(&self, url: &str) -> String {
        let (path, query) = url.split_once('?').unwrap_or((url, ""));
        let title = escape(TITLE);
        let theme = THEMES[self.theme];
        let noun = if STOCK { "item" } else { "task" };
        let total = self.app.rows.len();
        let count = if STOCK {
            self.app.rows.iter().map(|r| u64::from(r.1)).sum()
        } else {
            self.app.rows.iter().filter(|r| r.1 == 0).count() as u64
        };
        let metric = if STOCK { "Units in stock" } else { "Pending" };
        let mut h = format!(
            r#"<!doctype html><html lang="en" data-theme="{theme}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{title}</title><style>{CSS}</style><body><header><div class="bar"><strong class="brand">{title}</strong><nav>"#
        );
        for (link, label) in [
            ("/", "Overview"),
            ("/records", "Records"),
            ("/settings", "Settings"),
        ] {
            let active = if path == link
                || link == "/records" && (path.starts_with("/item/") || path == "/new")
            {
                " aria-current=\"page\""
            } else {
                ""
            };
            h.push_str(&format!(r#"<a href="{link}"{active}>{label}</a>"#));
        }
        h.push_str("</nav></div></header><main>");
        if !self.message.is_empty() {
            h.push_str(&format!(
                "<div role=\"status\" class=\"notice\">{}</div>",
                escape(&self.message)
            ))
        }
        let add = format!(r#"<a class="primary" href="/new">+ Add {noun}</a>"#);
        match path {
            "/" | "/records" => {
                let home = path == "/";
                let label = if home { "Overview" } else { "Records" };
                h.push_str(&format!(r#"<div class="row"><h1>{label}</h1>{add}</div>"#));
                if home {
                    h.push_str(&format!(r#"<div class="metrics"><div class="metric"><small>Total {noun}s</small><strong>{total}</strong></div><div class="metric"><small>{metric}</small><strong>{count}</strong></div></div>"#))
                }
                h.push_str("<section>");
                if home {
                    h.push_str(r#"<div class="row"><h2>Recently added</h2><a href="/records">View all</a></div>"#)
                }
                let filter = if FIND && !home {
                    let q = param(query, "q").unwrap_or_default();
                    h.push_str(&format!(r#"<form action="/records"><label>Search records<input name="q" value="{}" maxlength="120"></label><div class="actions"><button>Find</button><a href="/records">Clear</a></div></form>"#,escape(&q)));
                    q.to_lowercase()
                } else {
                    String::new()
                };
                h.push_str("<div class=\"list\">");
                let mut found = 0;
                for (idx, (name, n)) in self.app.rows.iter().enumerate().rev() {
                    if !name.to_lowercase().contains(&filter) {
                        continue;
                    }
                    h.push_str(&format!(
                        r#"<a class="entry" href="/item/{}"><span>{}</span><span>{}</span></a>"#,
                        idx + 1,
                        escape(name),
                        Self::state(*n)
                    ));
                    found += 1;
                    if home && found == 5 {
                        break;
                    }
                }
                if found == 0 {
                    h.push_str(if total == 0 {
                        "<p>Add your first record to get started.</p>"
                    } else {
                        "<p>No matching records.</p>"
                    })
                }
                h.push_str("</div></section>");
            }
            "/new" => {
                h.push_str(&format!("<h1>Add {noun}</h1><section>"));
                h.push_str(&self.form(&format!(r#"<label>Name<input name="name" required maxlength="120" autofocus></label><p>Use a unique name, up to 120 UTF-8 bytes.</p><div class="actions"><button class="primary" name="op" value="add">Add {noun}</button><a href="/records">Cancel</a></div>"#)));
                h.push_str("</section>");
            }
            "/settings" => {
                h.push_str("<h1>Settings</h1><section><h2>Theme</h2><div class=\"actions\">");
                for (i, label) in ["Plum", "Paper", "Ocean"].iter().enumerate() {
                    let class = if i == self.theme { "primary" } else { "" };
                    h.push_str(&self.form(&format!(r#"<input type="hidden" name="op" value="theme"><button class="{class}" aria-pressed="{}" name="theme" value="{}">{label}</button>"#,i==self.theme,THEMES[i])))
                }
                h.push_str("</div></section><section><h2>Local copy</h2><p>Save records and theme in the app folder as unencrypted text. Opening a copy replaces this session. No automatic saves.</p>");
                h.push_str(r#"<div class="actions"><a class="primary" href="/save">Save locally</a><a href="/restore">Open local copy</a></div></section>"#);
            }
            "/save" | "/restore" => {
                let (op, label, warning) = if path == "/save" {
                    ("save","Confirm save","Save the current records and theme? This replaces the previously opened copy.")
                } else {
                    ("restore","Confirm open","Replace your current records and theme with the saved copy? Unsaved changes will be lost.")
                };
                h.push_str(&format!("<h1>Local copy</h1><section><p>{warning}</p>"));
                h.push_str(&self.form(&format!(r#"<div class="actions"><button class="primary" name="op" value="{op}">{label}</button><a href="/settings">Cancel</a></div>"#)));
                h.push_str("</section>");
            }
            _ => {
                if let Some((idx, (name, n))) = path
                    .strip_prefix("/item/")
                    .and_then(|x| x.parse::<usize>().ok())
                    .and_then(|n| n.checked_sub(1))
                    .and_then(|i| self.app.rows.get(i).map(|r| (i, r)))
                {
                    h.push_str(&format!(
                        r#"<p class="kicker">{} · {}</p><h1>{}</h1><section><h2>{}</h2>"#,
                        noun,
                        idx + 1,
                        escape(name),
                        Self::state(*n)
                    ));
                    let mut action = String::new();
                    if STOCK && (RECEIVE || ISSUE) {
                        action.push_str(r#"<label>Quantity<input name="quantity" type="number" min="1" max="4294967295" required></label>"#)
                    }
                    action.push_str("<div class=\"actions\">");
                    for (show, op, label) in [
                        (DONE && *n == 0, "done", "Mark complete"),
                        (REOPEN && *n == 1, "reopen", "Reopen"),
                        (RECEIVE, "receive", "Receive"),
                        (ISSUE, "issue", "Issue"),
                    ] {
                        if show {
                            action.push_str(&format!(
                                r#"<button class="primary" name="op" value="{op}">{label}</button>"#
                            ))
                        }
                    }
                    action.push_str(r#"<a href="/records">Back to records</a></div>"#);
                    h.push_str(&self.form(&format!(
                        r#"<input type="hidden" name="id" value="{}">{action}"#,
                        idx + 1
                    )));
                    h.push_str("</section>");
                } else {
                    h.push_str("<h1>Record unavailable</h1>")
                }
            }
        }
        let status = if self.dirty {
            "Unsaved changes"
        } else if self.prior.is_some() {
            "Saved locally"
        } else {
            "Temporary session"
        };
        h.push_str(&format!(r#"<footer><small>{status} · <a href="/settings">Manage local copy</a></small></footer></main></body></html>"#));
        h
    }
}

fn request(stream: &TcpStream, host: &str, ui: &mut Ui) -> io::Result<String> {
    let mut reader = io::BufReader::new(stream.take(16384));
    let mut first = String::new();
    reader.read_line(&mut first)?;
    let mut parts = first.split_whitespace();
    let method = parts.next().unwrap_or("");
    let path = parts.next().unwrap_or("");
    let mut fields = std::collections::HashMap::new();
    let reject = || io::Error::from(io::ErrorKind::InvalidData);
    loop {
        let mut line = String::new();
        if reader.read_line(&mut line)? == 0 {
            return Err(reject());
        }
        if line == "\r\n" {
            break;
        }
        let (name, value) = line.split_once(':').ok_or_else(reject)?;
        if fields
            .insert(name.to_ascii_lowercase(), value.trim().to_owned())
            .is_some()
        {
            return Err(reject());
        }
    }
    let get = |key: &str| fields.get(key).map(String::as_str).unwrap_or("");
    if get("host") != host || !path.starts_with('/') || fields.contains_key("transfer-encoding") {
        return Err(reject());
    }
    if method == "GET" {
        if path == "/favicon.ico" {
            return Ok("204 No Content\r\n\r\n".into());
        }
        let page = ui.render(path);
        ui.message.clear();
        return Ok(format!(
            "200 OK\r\nContent-Type: text/html; charset=utf-8\r\n\r\n{page}"
        ));
    }
    if method != "POST"
        || path != "/change"
        || get("origin") != format!("http://{host}")
        || get("content-type") != "application/x-www-form-urlencoded"
    {
        return Err(reject());
    }
    let n = get("content-length")
        .parse::<usize>()
        .ok()
        .filter(|v| *v <= 2048)
        .ok_or_else(reject)?;
    let mut data = vec![0; n];
    reader.read_exact(&mut data)?;
    let body = std::str::from_utf8(&data).map_err(|_| reject())?;
    let dest = ui.change(body).unwrap_or_else(|error| {
        ui.message = error.into();
        match param(body, "op").as_deref() {
            Ok("add") => "/new".into(),
            Ok("save" | "restore" | "theme") => "/settings".into(),
            _ => "/records".into(),
        }
    });
    Ok(format!("303 See Other\r\nLocation: {dest}\r\n\r\n"))
}
fn main() -> io::Result<()> {
    let server = TcpListener::bind("127.0.0.1:0")?;
    let host = server.local_addr()?.to_string();
    let dir = option_env!("CARGO_MANIFEST_DIR")
        .map(PathBuf::from)
        .unwrap_or(std::env::current_dir()?);
    let mut ui = Ui::new(dir.join(STORE));
    println!("Open http://{host}/");
    println!(
        "Local computer only. Save in Settings before stopping with Ctrl+C. File: {:?}",
        ui.file
    );
    for connection in server.incoming() {
        let Ok(mut stream) = connection else { continue };
        stream.set_read_timeout(Some(Duration::from_secs(2)))?;
        stream.set_write_timeout(Some(Duration::from_secs(3)))?;
        let raw =
            request(&stream, &host, &mut ui).unwrap_or_else(|_| "400 Bad Request\r\n\r\n".into());
        if let Some((status, rest)) = raw.split_once("\r\n") {
            let _=write!(stream,"HTTP/1.1 {status}\r\nConnection: close\r\nCache-Control: no-store\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'\r\nReferrer-Policy: same-origin\r\nX-Content-Type-Options: nosniff\r\n{rest}");
        }
    }
    Ok(())
}

#[cfg(test)]
mod ui_tests {
    use super::*;
    #[test]
    fn navigation_and_stale_form() {
        let mut ui = Ui::new(STORE.into());
        assert!(ui.render("/").contains("href=\"/new\""));
        assert!(ui.render("/new").contains("name=\"name\""));
        let cmd = "rev=0&op=add&name=%3Cb%3E+Test";
        assert_eq!(ui.change(cmd).unwrap(), "/item/1");
        assert!(ui.change(cmd).is_err());
        let page = ui.render("/item/1");
        assert!(page.contains("&lt;b&gt; Test") && !page.contains("<b> Test"));
        assert!(ui.render("/records").contains("href=\"/item/1\""));
        assert!(ui.change("rev=1&op=add&name=%ZZ").is_err());
        assert!(ui.change("rev=1&op=add&name=X&name=Y").is_err());
        assert_eq!(ui.app.rows.len(), 1);
    }
    #[test]
    fn themes_and_controls() {
        let mut ui = Ui::new(STORE.into());
        ui.change("rev=0&op=theme&theme=ocean").unwrap();
        assert!(ui.render("/").contains("data-theme=\"ocean\""));
        ui.change("rev=1&op=add&name=Book").unwrap();
        let detail = ui.render("/item/1");
        assert_eq!(detail.contains("Mark complete"), DONE);
        assert_eq!(detail.contains(">Receive<"), RECEIVE);
        assert_eq!(detail.contains(">Issue<"), ISSUE);
        assert_eq!(ui.render("/records").contains("Search records"), FIND);
        if DONE {
            ui.change("rev=2&op=done&id=1").unwrap();
            assert_eq!(ui.render("/item/1").contains(">Reopen<"), REOPEN)
        }
    }
    #[test]
    fn explicit_restore_and_conflict() {
        let dir = std::env::temp_dir().join(format!(
            "akai-gui-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&dir).unwrap();
        let path = dir.join(STORE);
        let mut a = Ui::new(path.clone());
        a.change("rev=0&op=add&name=First").unwrap();
        a.change("rev=1&op=theme&theme=paper").unwrap();
        assert!(!path.exists());
        a.save().unwrap();
        let mut b = Ui::new(path.clone());
        assert!(b.save().is_err());
        b.restore().unwrap();
        assert_eq!(b.theme, 1);
        assert_eq!(b.app.rows, a.app.rows);
        a.change("rev=2&op=add&name=Second").unwrap();
        a.save().unwrap();
        assert!(b.save().is_err());
        fs::write(&path, "truncated").unwrap();
        assert!(b.restore().is_err());
        assert_eq!(b.app.rows.len(), 1);
        fs::remove_dir_all(dir).unwrap()
    }
}
