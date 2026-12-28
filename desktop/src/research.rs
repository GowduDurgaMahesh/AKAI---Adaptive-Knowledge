//! One opt-in read from an allowlisted chapter. Only the fixed chapter URL leaves the app.
use eframe::egui::*;
use std::{
    io::Read,
    sync::{Arc, OnceLock},
    time::Duration,
};
type Answer = Result<String, &'static str>;
#[derive(Clone, Default, Debug, PartialEq)]
pub struct Lookup {
    source: String,
    result: Option<Arc<OnceLock<Answer>>>,
}
fn chapter(brief: &str) -> &'static str {
    let input = brief
        .split_whitespace()
        .filter(|w| !w.contains("://"))
        .collect::<Vec<_>>()
        .join(" ");
    let words = crate::knowledge::terms(&input);
    let has = |options: &[&str]| options.iter().any(|word| words.contains(*word));
    if has(&[
        "errors",
        "error",
        "failure",
        "recover",
        "validation",
        "invalid",
        "repair",
    ]) {
        "ch09-02-recoverable-errors-with-result"
    } else if has(&["import", "files", "file", "csv", "read", "json"]) {
        "ch12-02-reading-a-file"
    } else if has(&[
        "list",
        "lists",
        "collection",
        "records",
        "inventory",
        "vector",
    ]) {
        "ch08-01-vectors"
    } else {
        "ch11-01-writing-tests"
    }
}
fn url(brief: &str) -> String {
    format!(
        "https://raw.githubusercontent.com/rust-lang/book/main/src/{}.md",
        chapter(brief)
    )
}
fn extract(text: &str, query: &str) -> Answer {
    let terms = crate::knowledge::terms(query);
    let mut paragraphs = text
        .split("\n\n")
        .map(|s| s.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|s| {
            s.len() >= 60
                && s.starts_with(char::is_alphabetic)
                && !s.contains("{{#")
                && !s.contains("](")
                && !s.contains('<')
                && !s.contains("~~~")
                && !s.contains("```")
                && !crate::review::credential(s)
        })
        .map(|s| (crate::knowledge::terms(&s).intersection(&terms).count(), s))
        .collect::<Vec<_>>();
    paragraphs.sort_by_key(|p| std::cmp::Reverse(p.0));
    let best = paragraphs.first().ok_or("No usable passage found.")?;
    Ok(best.1.chars().take(600).collect())
}
fn fetch(brief: &str) -> Answer {
    let response = ureq::AgentBuilder::new()
        .redirects(0)
        .timeout(Duration::from_secs(14))
        .build()
        .get(&url(brief))
        .call()
        .map_err(|_| "Public guide unavailable. Local guidance still works.")?;
    if response.status() != 200 {
        return Err("Unexpected guide response.");
    }
    let mut text = String::new();
    response
        .into_reader()
        .take(96001)
        .read_to_string(&mut text)
        .map_err(|_| "Unreadable guide.")?;
    if text.len() > 96000 {
        return Err("Guide exceeds the download limit.");
    }
    extract(&text, brief)
}
impl Lookup {
    pub fn panel(&mut self, ui: &mut Ui, brief: &str) -> Option<(String, String)> {
        let source = url(brief);
        let mut add = None;
        ui.collapsing("Public Rust reference",|ui|{
 ui.label("GitHub receives a request for this chapter only. Matching runs locally. Excerpts are reference text and stay out of model requests.");
 ui.small(&source);
 let busy=self.result.as_ref().is_some_and(|job|job.get().is_none());
 if ui.add_enabled(!busy,Button::new("Fetch selected chapter")).clicked(){
 let job=Arc::new(OnceLock::new());
 self.result=Some(job.clone());
 self.source=source;
 let text=brief.to_owned();
 let ctx=ui.ctx().clone();
 let worker=job.clone();
 if std::thread::Builder::new().spawn(move||{let _=worker.set(fetch(&text));ctx.request_repaint();}).is_err(){
 let _=job.set(Err("Could not start lookup."));
 }
 }
 if let Some(job)=&self.result{
 match job.get(){
 None=>{ui.spinner();},
 Some(Err(e))=>{ui.label(*e);},
 Some(Ok(text))=>{
 ui.small(&self.source);
 ui.label(text);
 if ui.button("Add excerpt as temporary note").clicked(){add=Some((self.source.clone(),text.clone()));}
 }
 }
 if ui.button("Clear reference").clicked(){*self=Self::default();}
 }
 });
        add
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn lookup_keeps_query_local() {
        assert!(url("private-id-456 import csv https://invalid.invalid")
            .ends_with("/ch12-02-reading-a-file.md"));
        assert!(!url("private-id-456").contains("private"));
        let paragraph =
            "Reading a file requires the application to handle errors in the file path.";
        assert_eq!(
            extract(
                &format!("<script>hello</script>\n\n{paragraph}"),
                "file errors"
            )
            .unwrap(),
            paragraph
        );
        assert!(extract("{{#include arbitrary}}", "file").is_err());
    }
}
