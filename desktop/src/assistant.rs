//! Model text is always untrusted. Only the bounded tracker grammar is executable.
use crate::{project::Project, review, workflow::Workspace};
type Response = Result<String, &'static str>;
const SEP: &str = "\n--- DESIGN ---\n";
const DESIGN:&str="Design a tracker from the goal and plan. Emit only lines. Parent tables first. Each line begins TABLE followed by Table | Label:text | Field:type . Types: text, count, done, link(Parent). Label must be unique. Optional lines: RULE Table | Field | 1..100 or CALC Table | Total | multiply | Price | Quantity | - | true . For library loans emit just LENDING. Do not invent approvals or unsupported behavior. If impossible reply UNSUPPORTED.";
pub const RUST:&str="Write one self-contained Rust 2021 main.rs for the stated task with unit tests. Standard library only. No network, file access, shell commands, unsafe or build scripts. Return raw Rust, no markdown. If infeasible return UNSUPPORTED. This is a review draft.";
pub fn context(input: &str) -> String {
    let sections = include_str!("../README.md").split("\n## ");
    let terms = crate::knowledge::terms(input);
    let mut ranked = sections
        .skip(1)
        .filter_map(|s| {
            let (title, body) = s.split_once('\n')?;
            let line = body
                .lines()
                .map(str::trim)
                .filter(|l| l.len() > 24 && !l.starts_with('#'))
                .max_by_key(|l| crate::knowledge::terms(l).intersection(&terms).count())?;
            let score = crate::knowledge::terms(&format!("{title} {line}"))
                .intersection(&terms)
                .count();
            (score > 0).then(|| {
                (
                    score,
                    format!(
                        "AKAI guide / {} · {}",
                        title.split('·').next().unwrap().trim(),
                        line.chars().take(145).collect::<String>()
                    ),
                )
            })
        })
        .collect::<Vec<_>>();
    ranked.sort_by_key(|r| std::cmp::Reverse(r.0));
    ranked
        .into_iter()
        .take(2)
        .map(|r| r.1)
        .collect::<Vec<_>>()
        .join("\n")
}

fn assemble(input: &str, plan: &str, design: &str) -> Result<Project, String> {
    let parsed = crate::plan::Plan::parse(plan).ok_or("Expected six complete tasks")?;
    let mut p = Project::sample(3);
    let mut tables = Vec::new();
    let mut rules = Vec::new();
    let mut calculations = Vec::new();
    if design.trim() == "LENDING" {
        if !review::requests_lending(input) {
            return Err("Lending was not requested".into());
        }
        p.enable_lending()?;
    } else {
        for line in design.lines().map(str::trim).filter(|l| !l.is_empty()) {
            if let Some(t) = line.strip_prefix("TABLE ") {
                tables.push(t);
            } else if let Some(t) = line.strip_prefix("RULE ") {
                rules.push(t);
            } else if let Some(t) = line.strip_prefix("CALC ") {
                calculations.push(t);
            } else {
                return Err("Use only TABLE, RULE and CALC lines".into());
            }
        }
        if rules.len() + calculations.len() > 24 {
            return Err("Too many rules".into());
        }
        crate::schema::apply(&mut p, &tables.join("\n"))?;
        for r in rules {
            crate::rules::apply(&mut p, r)?;
        }
        for c in calculations {
            crate::calc::apply(&mut p, c)?;
        }
    }
    // Keep user intent even if a model omits or rewrites it.
    let goal = input
        .replace('|', "/")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let mut brief = format!("Goal | {goal}");
    for (label, w) in [
        ("Design", Workspace::Design),
        ("Coding", Workspace::Coding),
        ("Testing", Workspace::Testing),
        ("Security", Workspace::Privacy),
        ("Delivery", Workspace::Delivery),
    ] {
        brief.push_str(&format!("\n{label} | {}", parsed.task(w)));
    }
    crate::plan::Plan::parse(&brief).ok_or("Shorten the plan")?;
    review::check(&p, &brief, "")?;
    crate::diagnostics::probe(&p)?;
    p.flow.import(brief);
    p.save_bytes()?;
    Ok(p)
}
pub fn preview(input: &str, answer: &str) -> Result<Project, String> {
    let (plan, design) = answer.split_once(SEP).ok_or("Incomplete proposal")?;
    assemble(input, plan, design)
}
pub fn run(input: &str, mut ask: impl FnMut(&str, &str) -> Response) -> Response {
    if input.trim().is_empty() || input.chars().count() > 1000 || review::credential(input) {
        return Err("Use a brief of 1–1,000 characters without credentials.");
    }
    let guide = context(input);
    let plan = ask(
        crate::plan::PROMPT,
        &format!("{input}\nReference excerpts:\n{guide}"),
    )?;
    if review::credential(&plan) || crate::plan::Plan::parse(&plan).is_none() || plan.contains(SEP)
    {
        return Err("Incomplete or sensitive plan. No design requested.");
    }
    let task = format!("{input}\n{plan}");
    let mut design = ask(DESIGN, &task)?;
    for attempt in 0..2 {
        if design.len() > 8192 || review::credential(&design) || design.trim() == "UNSUPPORTED" {
            return Err("Unsupported or sensitive proposal. No changes applied.");
        }
        match assemble(input, &plan, &design) {
            Ok(_) => return Ok(format!("{plan}{SEP}{design}")),
            Err(reason) if attempt == 0 => {
                let feedback: String = reason.chars().take(180).collect();
                design = ask(
                    DESIGN,
                    &format!(
                        "{task}\nCorrect this rejected design: {}\nValidator: {feedback}",
                        design.chars().take(600).collect::<String>()
                    ),
                )?;
            }
            Err(_) => return Err("Repair failed validation. No project changes applied."),
        }
    }
    Err("No usable design.")
}

#[cfg(test)]
mod tests {
    use super::*;
    const PLAN:&str="Goal | Stock\nDesign | Products\nCoding | Calculate value\nTesting | Reject negative stock\nSecurity | Avoid secrets\nDelivery | Empty tracker";
    const GOOD:&str="TABLE Products | Item:text | Price:count | Units:count\nRULE Products | Units | 0..100\nCALC Products | Value | multiply | Price | Units | - | true";
    #[test]
    fn repair_retests_before_review() {
        let mut calls = 0;
        let response = run("Manage stock and calculate inventory value", |_, msg| {
            calls += 1;
            Ok(match calls {
                1 => PLAN,
                2 => "TABLE Products | Price:count",
                3 => {
                    assert!(msg.contains("Validator"));
                    GOOD
                }
                _ => panic!(),
            }
            .into())
        })
        .unwrap();
        let mut p = preview("Manage stock and calculate inventory value", &response).unwrap();
        assert!(p.flow.approved_source().is_none());
        assert_eq!(p.flow.current(), Workspace::Coordinator);
        assert!(p
            .put(0, None, ["Item", "4", "101"].map(String::from).to_vec())
            .is_err());
        p.put(0, None, ["Item", "4", "3"].map(String::from).to_vec())
            .unwrap();
        assert_eq!(
            p.tables[0].columns[0]
                .calc
                .value(&p.tables[0].rows[0].values),
            Some(12)
        );
        assert_eq!(calls, 3);
    }
    #[test]
    fn rejected_text_never_executes() {
        let mut calls = 0;
        assert!(run("stock", |_, _| {
            calls += 1;
            Ok(if calls == 1 { PLAN } else { "fn main() {}" }.into())
        })
        .is_err());
        assert_eq!(calls, 3);
        assert!(run("password=fiction", |_, _| panic!()).is_err());
        assert!(run("demo", |_, _| Ok("incomplete".into())).is_err());
        assert!(preview("Book loans", &format!("{PLAN}{SEP}{GOOD}")).is_err());
        assert!(context("linked records and calculations").contains("AKAI guide"));
    }
}
