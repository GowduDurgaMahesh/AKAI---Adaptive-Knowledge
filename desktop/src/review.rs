//! Deterministic checks. Human observations are separate from executable test results.
use crate::project::Project;

pub fn requests_lending(brief: &str) -> bool {
    let words = brief.to_lowercase();
    let has = |choices: &[&str]| {
        words
            .split(|c: char| !c.is_alphanumeric())
            .any(|w| choices.contains(&w))
    };
    has(&["booknest", "books", "book", "library", "libraries"])
        && has(&[
            "borrow",
            "borrowing",
            "borrowed",
            "returns",
            "return",
            "lending",
            "loan",
            "loans",
            "overdue",
            "checkout",
            "checkouts",
        ])
}
pub fn requirements(brief: &str) -> Vec<&str> {
    brief
        .split(['\n', ';'])
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .collect()
}
pub fn credential(text: &str) -> bool {
    let lower = text.to_ascii_lowercase();
    [
        "sk-or-",
        "-----begin private key",
        "-----begin rsa private key",
        "authorization: bearer ",
        "ghp_",
        "github_pat_",
        "api_key=",
        "password=",
    ]
    .iter()
    .any(|marker| lower.contains(marker))
}
pub fn check(p: &Project, brief: &str, selected: &str) -> Result<(), String> {
    if credential(brief)
        || credential(selected)
        || credential(&p.name)
        || p.tables.iter().any(|t| {
            credential(&t.name)
                || t.fields.iter().any(|f| credential(&f.name))
                || t.columns.iter().any(|c| credential(&c.name))
        })
    {
        return Err("Possible credential in the brief, selected notes or schema. Remove it before generating or sharing source.".into());
    }
    if requests_lending(brief) && p.loans.is_none() {
        return Err("Missing lending support. Add linked students and loans in Design before continuing. A books table alone cannot verify borrowing, returns or overdue days.".into());
    }
    if requirements(brief).is_empty() {
        return Err("Enter a testable requirement in Coordinator.".into());
    }
    Ok(())
}
pub fn value_warnings(p: &Project) -> usize {
    p.tables
        .iter()
        .flat_map(|t| &t.rows)
        .flat_map(|r| &r.values)
        .filter(|v| {
            credential(v) || v.contains('@') || v.bytes().filter(u8::is_ascii_digit).count() >= 10
        })
        .count()
}
