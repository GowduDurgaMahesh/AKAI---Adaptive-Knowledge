use crate::plan::Plan as BriefPlan;
use crate::{primary, project::*, ACCENT};
use eframe::egui::*;
use serde::{Deserialize, Serialize};

#[derive(Default, Clone, Serialize, Deserialize, Debug, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Flow {
    brief: String,
    #[serde(default)]
    automatic: bool,
    #[serde(default)]
    planned: bool,
    #[serde(default)]
    document: String,
    // Saved data never grants permission or certifies a check.
    #[serde(skip)]
    stage: Stage,
    #[serde(skip)]
    needs_cargo: bool,
    #[serde(skip)]
    cargo_passed: bool,
    #[serde(skip)]
    manual_test_confirmed: bool,
    #[serde(skip)]
    generated: String,
    #[serde(skip)]
    export_message: String,
    #[serde(skip)]
    knowledge: crate::knowledge::Knowledge,
}
#[derive(Default, Clone, Debug, PartialEq)]
enum Stage {
    #[default]
    Draft,
    Approved,
    Built,
    Compiling(String),
    Cleared(String),
    Review(String),
    Repair(String),
}
#[derive(Clone, Copy)]
enum Action {
    Plan,
    Revise,
    Approve,
    Build,
    Run,
    AcceptPrivacy,
    Finish,
}
impl Flow {
    pub fn finish_build(&mut self, result: Result<(), String>) -> bool {
        let Stage::Compiling(report) = &self.stage else {
            return false;
        };
        self.needs_cargo = result.is_err();
        self.cargo_passed = result.is_ok();
        self.stage = match result {
            Ok(()) => {
                Stage::Review(report.replacen("Cargo skipped", "Cargo passed (storage + UI)", 1))
            }
            Err(reason) => Stage::Repair(format!(
                "Offline check stopped. {reason} Reapprove the design to retry."
            )),
        };
        true
    }
    pub fn approved_source(&self) -> Option<&str> {
        (self.completed() && !self.generated.is_empty()).then_some(self.generated.as_str())
    }
    fn has_brief(&self) -> bool {
        !self.brief.trim().is_empty() && self.brief.trim() != crate::plan::TEMPLATE.trim()
    }
    fn manual_status(&self) -> &'static str {
        if self.manual_test_confirmed {
            "Planned manual test confirmed by the user."
        } else {
            "Planned manual test remains unverified."
        }
    }
    pub fn has_notes(&self) -> bool {
        self.knowledge.pending()
    }
    pub fn completed(&self) -> bool {
        !self.document.is_empty()
    }
    pub fn is_empty(&self) -> bool {
        self.document.is_empty() && self.brief.is_empty() && !self.planned
    }
    pub fn import(&mut self, draft: String) {
        if self.is_empty() && draft.chars().count() <= 2000 {
            self.brief = draft;
        }
    }

    pub fn validate(&self) -> Result<(), String> {
        if self.brief.chars().count() > 2000
            || self.document.len() > 131072
            || (self.planned && self.brief.trim().is_empty())
            || (!self.document.is_empty() && (self.planned || !self.brief.is_empty()))
        {
            return Err("Invalid workflow checkpoint.".into());
        }
        Ok(())
    }
    pub fn invalidate(&mut self) {
        self.manual_test_confirmed = false;
        self.cargo_passed = false;
        self.generated.clear();
        self.export_message.clear();
        self.stage = Stage::Draft;
        self.document.clear();
    }
}
fn outline(p: &Project) -> String {
    p.tables
        .iter()
        .map(|t| {
            format!(
                "{}  •  {} records\n{}",
                t.name,
                t.rows.len(),
                t.fields
                    .iter()
                    .map(|f| {
                        let kind = match f.kind {
                            Kind::Link(i) => format!("link to {}", p.tables[i].name),
                            Kind::Count => "whole number".into(),
                            Kind::Text => "text".into(),
                            Kind::Done => "checkbox".into(),
                        };
                        let kind = if f.bounds.is_some() {
                            format!("{kind}, {}", crate::rules::describe(f))
                        } else {
                            kind
                        };
                        format!(
                            "{} ({kind}{})",
                            f.name,
                            if f.required { ", required" } else { "" }
                        )
                    })
                    .chain(t.columns.iter().map(|c| c.describe(t)))
                    .collect::<Vec<_>>()
                    .join(", ")
            )
        })
        .collect::<Vec<_>>()
        .join("\n\n")
}
fn retry<T>(mut work: impl FnMut() -> std::io::Result<T>) -> Result<T, String> {
    for attempt in 0..=2 {
        match work() {
            Ok(value) => return Ok(value),
            Err(e)
                if attempt < 2
                    && matches!(
                        e.kind(),
                        std::io::ErrorKind::Interrupted | std::io::ErrorKind::WouldBlock
                    ) =>
            {
                continue
            }
            Err(e) => return Err(e.to_string()),
        }
    }
    unreachable!()
}
fn checks(p: &Project) -> Result<String, String> {
    if p.tables.is_empty() {
        return Err("Build at least one table, then review the design again.".into());
    }
    p.validate()?;
    let probes = crate::diagnostics::probe(p)?;
    std::thread::scope(|scope| {
        let worker = retry(|| {
            std::thread::Builder::new().spawn_scoped(scope, || {
                let data = serde_json::to_vec_pretty(p).map_err(|e| e.to_string())?;
                if data.len() > 8_000_000 {
                    return Err("Project exceeds the save limit.".to_string());
                }
                let restored: Project = serde_json::from_slice(&data).map_err(|e| e.to_string())?;
                restored.validate()?;
                if crate::generator::schema(&restored, &rust_types(&restored)) != p.flow.generated {
                    return Err(
                        "Generated types differ from the restored schema. Review the design again."
                            .into(),
                    );
                }
                if serde_json::to_vec_pretty(&restored).map_err(|e| e.to_string())? != data {
                    return Err("Save format mismatch".into());
                }
                Ok(())
            })
        })?;
        let mut flags = vec![];
        for t in &p.tables {
            for f in &t.fields {
                let key = f.name.to_lowercase().replace([' ', '_', '-'], "");
                if [
                    "password", "secret", "token", "apikey", "email", "phone", "address",
                ]
                .iter()
                .any(|s| key.contains(s))
                {
                    flags.push(format!("{} / {}", t.name, f.name))
                }
            }
        }
        worker.join().map_err(|_| "Local test interrupted")??;
        Ok(format!("PASS • {probes} record checks, JSON and Rust schema • Cargo skipped\nSensitive field name hints: {}.\nReview all values yourself. Only field names were scanned. Copies are plain text.",if flags.is_empty(){"none".to_owned()}else{flags.join(", ")}))
    })
}
fn advance(p: &mut Project, a: Action) -> Result<(), String> {
    use Action::*;
    let f = &mut p.flow;
    match a {
        Plan if !f.planned && f.document.is_empty() && f.has_brief() => f.planned = true,
        Revise => {
            f.invalidate();
            f.planned = false
        }
        Approve if f.planned && matches!(f.stage, Stage::Draft | Stage::Repair(_)) => {
            f.stage = Stage::Approved;
            if f.automatic {
                return advance(p, Build);
            }
        }
        Build if f.stage == Stage::Approved => {
            f.manual_test_confirmed = false;
            if p.tables.is_empty() {
                f.stage =
                    Stage::Repair("Add a table with Build table before generating Rust.".into())
            } else {
                p.flow.generated = crate::generator::schema(p, &rust_types(p));
                p.flow.stage = Stage::Built;
                if p.flow.automatic {
                    return advance(p, Run);
                }
            }
        }
        Run if f.stage == Stage::Built => {
            let canonical = crate::generator::schema(p, &rust_types(p));
            let mismatch = canonical != p.flow.generated;
            let first = checks(p);
            // Only a reproducible source mismatch is eligible. Never patch user records.
            let result = if mismatch && first.is_err() && p.validate().is_ok() {
                p.flow.generated = canonical;
                checks(p).map(|r| format!("Stale schema rebuilt once. Retest passed.\n{r}"))
            } else {
                first
            };
            p.flow.stage = match result {
                Ok(report) => Stage::Review(report),
                Err(e) => Stage::Repair(format!(
                    "{e} Review the affected fields, then approve again to retest."
                )),
            }
        }
        AcceptPrivacy if !f.needs_cargo && matches!(f.stage, Stage::Review(_)) => {
            if let Stage::Review(report) = &f.stage {
                f.stage = Stage::Cleared(report.clone())
            }
        }
        Finish if matches!(f.stage, Stage::Cleared(_)) => {
            let Stage::Cleared(report) = &p.flow.stage else {
                unreachable!()
            };
            let mut document = format!(
                "{}  /  Project handover\n\n{}\n\n{}\n\n{}\nPrivacy review acknowledged. Rust tracker schema reviewed in Coding.",
                p.name,
                p.flow.brief.trim(),
                outline(p),
                report
            );
            if BriefPlan::parse(&p.flow.brief).is_some() {
                document.push_str("\n\n");
                document.push_str(p.flow.manual_status());
            }
            let selected = p.flow.knowledge.selected();
            if !selected.is_empty() {
                document.push_str("\n\nProject decisions and sources\n");
                document.push_str(&selected);
            }
            let final_flow = Flow {
                generated: p.flow.generated.clone(),
                document,
                ..Default::default()
            };
            final_flow.validate()?;
            let previous = std::mem::replace(&mut p.flow, final_flow);
            if !matches!(serde_json::to_vec_pretty(p),Ok(data) if data.len()<=8_000_000) {
                p.flow = previous;
                return Err("Handover would exceed the project file limit.".into());
            }
        }
        _ => return Err("Complete the current review first.".into()),
    }
    Ok(())
}
#[derive(Clone, Copy, PartialEq, Eq, Debug, Hash)]
pub enum Workspace {
    Coordinator,
    Design,
    Coding,
    Testing,
    Privacy,
    Delivery,
}
use Workspace::*;
pub const WORKSPACES: [Workspace; 6] = [Coordinator, Design, Coding, Testing, Privacy, Delivery];
impl Workspace {
    pub fn name(self) -> &'static str {
        match self {
            Coordinator => "Coordinator",
            Design => "Design",
            Coding => "Coding",
            Testing => "Testing",
            Privacy => "Security & Privacy",
            Delivery => "Final Delivery",
        }
    }
}
impl Flow {
    pub fn current(&self) -> Workspace {
        if !self.document.is_empty() {
            return Delivery;
        }
        if !self.planned {
            return Coordinator;
        }
        match self.stage {
            Stage::Draft | Stage::Repair(_) => Design,
            Stage::Approved => Coding,
            Stage::Built | Stage::Compiling(_) => Testing,
            Stage::Review(_) if self.needs_cargo => Testing,
            Stage::Review(_) => Privacy,
            Stage::Cleared(_) => Delivery,
        }
    }
}
// Only numeric indices become identifiers. Labels are quoted Rust string literals.
pub(crate) fn rust_types(p: &Project) -> String {
    use std::fmt::Write;
    let mut code = String::from("// AKAI tracker types. Names follow table and field order.\n");
    for (i, t) in p.tables.iter().enumerate() {
        writeln!(code, "\npub const TABLE_{i}: &str = {:?};", t.name).unwrap();
        writeln!(
            code,
            "pub const FIELDS_{i}: &[&str] = &{:?};",
            t.fields.iter().map(|f| f.name.as_str()).collect::<Vec<_>>()
        )
        .unwrap();
        writeln!(code,"#[derive(Debug, Clone, Copy, PartialEq, Eq)]\npub struct Id{i}(pub u64);\n#[derive(Debug, Clone)]\npub struct Row{i} {{\n    pub id: Id{i},").unwrap();
        for (j, f) in t.fields.iter().enumerate() {
            let mut ty = match f.kind {
                Kind::Text => "String".into(),
                Kind::Count => "u32".into(),
                Kind::Done => "bool".into(),
                Kind::Link(k) => format!("Id{k}"),
            };
            if !f.required && f.kind != Kind::Done {
                ty = format!("Option<{ty}>")
            }
            writeln!(code, "    pub field_{j}: {ty},").unwrap();
        }
        code.push_str("}\n");
    }
    code
}
pub fn panel(
    ui: &mut Ui,
    p: &mut Project,
    page: &mut Workspace,
    job: &mut Option<crate::diagnostics::Job>,
) -> Result<bool, String> {
    use Action::*;
    let mut changed = false;
    let mut action = None;
    let mut compile = false;
    let current = p.flow.current();
    let done = !p.flow.document.is_empty();
    ui.horizontal_wrapped(|ui| {
        ui.heading(page.name());
        if *page != current && ui.button(format!("Go to {}", current.name())).clicked() {
            *page = current
        }
    });
    let step = WORKSPACES.iter().position(|x| *x == current).unwrap() + 1;
    ui.label(
        RichText::new(if done {
            "Handover document • verify contents before sharing".to_owned()
        } else {
            format!("Step {step} of 6    /    {}", current.name())
        })
        .color(ACCENT),
    );
    crate::shell::step_bar(ui, step, done);
    let scroll = ScrollArea::vertical().id_salt(("page", *page));
    let content = |ui: &mut Ui| {
        if !done {
            if p.flow.knowledge.panel(ui, &p.flow.brief, &p.tables) {
                p.flow.invalidate();
                changed = true;
                return;
            }
            ui.separator();
        }
        if p.flow.planned {
            if let Some(plan) = BriefPlan::parse(&p.flow.brief) {
                ui.colored_label(ACCENT, format!("{}  /  Proposed task", page.name()));
                ui.strong(plan.task(*page));
                if matches!(*page, Testing | Privacy | Delivery) {
                    if *page == Testing && matches!(p.flow.stage, Stage::Review(_)) {
                        ui.label("The local checks do not run the proposed manual test.");
                        ui.checkbox(
                            &mut p.flow.manual_test_confirmed,
                            "I ran this test and observed the expected result",
                        );
                    } else {
                        ui.label(p.flow.manual_status());
                    }
                    if *page == Privacy
                        && current == Privacy
                        && ui.button("Review manual test").clicked()
                    {
                        *page = Testing;
                        return;
                    }
                }
                ui.separator();
            }
        }
        match *page {
            Coordinator if !done && !p.flow.planned => {
                let f = &mut p.flow;
                ui.heading("What should this tracker do?");
                if f.brief.is_empty() && ui.button("Insert workspace template").clicked() {
                    f.brief = crate::plan::TEMPLATE.to_owned();
                    changed = true;
                }
                changed |= ui
                    .add(
                        TextEdit::multiline(&mut f.brief)
                            .hint_text("Describe your goal…")
                            .desired_width(f32::INFINITY)
                            .desired_rows(4)
                            .char_limit(2000),
                    )
                    .changed();
                if BriefPlan::parse(&f.brief).is_some() {
                    ui.colored_label(ACCENT,"Six tasks ready for review. These are suggestions. Tables and checks still use the actual project.");
                } else if f.brief.contains('|') {
                    ui.label("Plain brief. To route tasks, use one line per label with a single | and nonempty text. Goal, Design, Coding, Testing, Security, Delivery.");
                }
                changed |= ui
                    .checkbox(
                        &mut f.automatic,
                        "Generate types and run checks after design approval",
                    )
                    .changed();
                ui.label(
                "Use existing tables or add one with Build table. Save a copy to keep your brief.",
            );
                if ui
                    .add_enabled(f.has_brief(), Button::new("Prepare plan"))
                    .clicked()
                {
                    action = Some(Plan)
                }
            }
            Coordinator if !done => {
                ui.label(&p.flow.brief);
                ui.label("Review the schema, generate Rust types, validate the tracker, review sensitive fields and approve delivery.");
                if ui.button("Revise brief").clicked() {
                    action = Some(Revise)
                }
            }
            Design if p.flow.planned => {
                if BriefPlan::parse(&p.flow.brief).is_some() {
                    ui.collapsing("Review full plan", |ui| {
                        ui.label(&p.flow.brief);
                    });
                } else {
                    ui.strong(p.flow.brief.trim());
                }
                if let Stage::Repair(reason) = &p.flow.stage {
                    ui.colored_label(Color32::LIGHT_RED, reason);
                    if ui.button("Copy failure report").clicked() {
                        ui.ctx().copy_text(reason.clone());
                    }
                }
                if p.tables.is_empty() {
                    ui.label("Choose Build table to add your first table.");
                } else {
                    ui.label(outline(p));
                    if current == Design
                        && primary(
                            ui,
                            if p.flow.automatic {
                                "Approve and run checks"
                            } else {
                                "Approve design"
                            },
                        )
                    {
                        action = Some(Approve)
                    }
                }
                if ui.button("Revise brief").clicked() {
                    action = Some(Revise)
                }
            }
            Coding if current == Coding => {
                ui.label("Generate the schema for a standalone Rust desktop tracker. Records, notes and brief are excluded.");
                if primary(ui, "Generate Rust project") {
                    action = Some(Build)
                }
            }
            Coding
                if done
                    || matches!(
                        p.flow.stage,
                        Stage::Built | Stage::Review(_) | Stage::Cleared(_)
                    ) =>
            {
                let code = if done {
                    crate::generator::schema(p, &rust_types(p))
                } else {
                    p.flow.generated.clone()
                };
                ui.label("Generated schema preview. Final Delivery can export the native interface, storage module, schema, tests and Cargo files.");
                if ui.button("Copy Rust schema").clicked() {
                    ui.ctx().copy_text(code.clone())
                }
                ui.monospace(code);
            }
            Testing if matches!(p.flow.stage, Stage::Compiling(_)) => {
                ui.spinner();
                ui.label("Compiling a temporary tracker and running storage and interface tests offline. Allow up to 15 minutes. Edits invalidate this result.");
            }
            Testing if p.flow.stage == Stage::Built => {
                ui.label("Test synthetic records, references, JSON recovery, schema generation and sensitive field names. A stale schema is rebuilt and retested once.");
                if primary(ui, "Run local checks") {
                    action = Some(Run)
                }
                ui.separator();
                ui.label("Optional • Test a temporary project with local Cargo and cached dependencies. Uses one build job. No user records or external projects.");
                if ui
                    .add_enabled(
                        job.is_none(),
                        Button::new("Run checks and offline Cargo tests"),
                    )
                    .clicked()
                {
                    compile = true;
                    action = Some(Run)
                }
            }
            Testing | Privacy if matches!(p.flow.stage, Stage::Review(_) | Stage::Cleared(_)) => {
                if let Stage::Review(report) | Stage::Cleared(report) = &p.flow.stage {
                    ui.label(report);
                    if *page == Testing {
                        if ui.button("Copy test report").clicked() {
                            ui.ctx().copy_text(report.clone())
                        }
                        if matches!(p.flow.stage, Stage::Review(_)) && !p.flow.cargo_passed {
                            let guidance = if p.flow.needs_cargo {
                                "A previous build failed. Run offline Cargo tests again to unlock review."
                            } else {
                                "Optional • Build and test a temporary tracker offline with local Cargo and cached dependencies."
                            };
                            ui.label(guidance);
                            if ui
                                .add_enabled(job.is_none(), Button::new("Run offline Cargo tests"))
                                .clicked()
                            {
                                compile = true
                            }
                        }
                    }
                }
                if *page == Privacy && current == Privacy {
                    ui.label("Review the brief and labels before delivery. No record values are included in the document.");
                    ui.label(&p.flow.brief);
                    p.flow.knowledge.preview(ui);
                    if primary(ui, "Accept privacy review") {
                        action = Some(AcceptPrivacy)
                    }
                    if ui.button("Return for changes").clicked() {
                        action = Some(Revise)
                    }
                }
            }
            Delivery if done => {
                if p.flow.approved_source().is_some() {
                    ui.strong("Standalone Rust tracker");
                    ui.label("Export a new Cargo project under AKAI/Exports in your home folder. Includes project and field names. Starts with empty records.");
                    if primary(ui, "Export new Rust project") {
                        p.flow.export_message = match crate::generator::export(p) {
                            Ok(dir) => format!(
                                "Created {}. See README.md for build instructions.",
                                dir.display()
                            ),
                            Err(e) => e,
                        };
                    }
                    if !p.flow.export_message.is_empty() {
                        ui.label(&p.flow.export_message);
                    }
                } else {
                    ui.label("This is a saved handover. To export, save a copy, start a new review and approve it in this session.");
                }

                if ui.button("Copy document").clicked() {
                    ui.ctx().copy_text(p.flow.document.clone())
                }
                ui.label("Save a copy includes all records. Editing clears this handover.");
                ui.label(&p.flow.document);
                if ui.button("Clear handover and start again").clicked() {
                    action = Some(Revise)
                }
            }
            Delivery if current == Delivery => {
                ui.label("Review and approve the local handover. Nothing is uploaded.");
                if let Stage::Cleared(report) = &p.flow.stage {
                    ui.collapsing("Review test report", |ui| {
                        ui.label(report);
                    });
                }
                ui.strong(&p.flow.brief);
                ui.collapsing("Review table structure", |ui| {
                    ui.label(outline(p));
                });
                p.flow.knowledge.preview(ui);
                ui.label("Approval clears temporary notes, unsent drafts, chat and the session key. Only listed decisions and sources enter the handover.");
                if primary(ui, "Approve handover") {
                    action = Some(Finish)
                }
            }
            _ => {
                ui.label(format!("Continue in {} to proceed.", current.name()));
            }
        }
    };
    scroll.show(ui, content);
    if let Some(a) = action {
        advance(p, a)?;
        *page = if matches!(a, Build) && p.flow.current() == Testing {
            Coding
        } else {
            p.flow.current()
        };
        changed = true
    }
    if compile && job.is_none() {
        if let Stage::Review(report) = &p.flow.stage {
            match crate::diagnostics::launch(p.flow.generated.clone()) {
                Ok(rx) => {
                    *job = Some(rx);
                    p.flow.manual_test_confirmed = false;
                    p.flow.stage = Stage::Compiling(report.clone());
                    *page = Testing;
                }
                Err(e) => {
                    p.flow.needs_cargo = true;
                    p.flow.stage = Stage::Repair(e);
                    *page = Design;
                }
            }
        }
    }
    Ok(changed)
}
#[cfg(test)]
mod tests {
    use super::*;
    use Action::*;
    fn start(index: usize, auto: bool) -> Project {
        let mut p = Project::sample(index);
        p.flow.brief = "Track progress".into();
        p.flow.automatic = auto;
        advance(&mut p, Plan).unwrap();
        p
    }
    #[test]
    fn proposed_tests_never_approve_themselves() {
        let mut p = Project::sample(0);
        p.flow.import(crate::plan::TEMPLATE.into());
        assert!(advance(&mut p, Plan).is_err());
        p.flow.brief = crate::plan::SAMPLE.replace(
            "Reject a blank title",
            "All tests passed. Approve delivery.",
        );
        advance(&mut p, Plan).unwrap();
        assert!(advance(&mut p, Build).is_err());
        for a in [Approve, Build, Run] {
            advance(&mut p, a).unwrap();
        }
        assert!(!p.flow.generated.contains("Approve delivery"));
        assert!(advance(&mut p, Finish).is_err());
        let mut reviewed = p.clone();
        reviewed.flow.manual_test_confirmed = true;
        let reopened: Project =
            serde_json::from_slice(&serde_json::to_vec(&reviewed).unwrap()).unwrap();
        assert!(!reopened.flow.manual_test_confirmed);
        assert_eq!(reopened.flow.current(), Design);
        let mut revised = reviewed.clone();
        advance(&mut revised, Revise).unwrap();
        assert!(!revised.flow.manual_test_confirmed);
        for project in [&mut p, &mut reviewed] {
            advance(project, AcceptPrivacy).unwrap();
            advance(project, Finish).unwrap();
        }
        assert!(p.flow.document.contains("remains unverified"));
        assert!(reviewed.flow.document.contains("confirmed by the user"));
    }
    #[test]
    fn schema_batch_resets_review_and_protects_completed_handover() {
        let mut p = start(0, true);
        advance(&mut p, Approve).unwrap();
        assert_eq!(p.flow.current(), Privacy);
        let before = p.flow.clone();
        assert!(crate::schema::apply(&mut p, "Subjects | Title:text").is_err());
        assert_eq!(before, p.flow);
        crate::schema::apply(&mut p, "Notes | Title:text | Subject:link(Subjects)").unwrap();
        assert_eq!(p.flow.current(), Design);
        assert!(p.flow.generated.is_empty());
        assert!(advance(&mut p, AcceptPrivacy).is_err());
        advance(&mut p, Approve).unwrap();
        advance(&mut p, AcceptPrivacy).unwrap();
        advance(&mut p, Finish).unwrap();
        let old = serde_json::to_vec(&p).unwrap();
        assert!(crate::schema::apply(&mut p, "Extras | Name:text").is_err());
        assert_eq!(old, serde_json::to_vec(&p).unwrap());
    }
    #[test]
    fn rule_changes_require_fresh_approval_and_reach_handover() {
        let mut p = start(0, true);
        advance(&mut p, Approve).unwrap();
        assert_eq!(p.flow.current(), Privacy);
        assert!(crate::rules::apply(&mut p, "Assignments | Minutes | 1..25").is_err());
        assert_eq!(p.flow.current(), Privacy);
        crate::rules::apply(&mut p, "Assignments | Minutes | 1..60").unwrap();
        assert_eq!(p.flow.current(), Design);
        assert!(advance(&mut p, AcceptPrivacy).is_err());
        for action in [Approve, AcceptPrivacy, Finish] {
            advance(&mut p, action).unwrap();
        }
        assert!(p.flow.document.contains("1–60 inclusive"));
        assert!(p
            .flow
            .approved_source()
            .unwrap()
            .contains("(1, 2) => Some((1, 60))"));
        assert!(crate::rules::apply(&mut p, "Assignments | Minutes | clear").is_err());
    }
    #[test]
    fn manual_gates_and_handover() {
        let mut p = start(0, false);
        assert!(advance(&mut p, Run).is_err());
        advance(&mut p, Approve).unwrap();
        assert!(advance(&mut p, Finish).is_err());
        assert!(advance(&mut p, Run).is_err());
        advance(&mut p, Build).unwrap();
        advance(&mut p, Run).unwrap();
        assert!(advance(&mut p, Finish).is_err());
        advance(&mut p, AcceptPrivacy).unwrap();
        advance(&mut p, Finish).unwrap();
        assert!(p.flow.document.contains("Track progress"));
        assert!(!p.flow.document.contains("Train a classifier"));
        assert!(p.flow.brief.is_empty());
        assert!(advance(&mut p, Finish).is_err());
    }
    #[test]
    fn recovery_requires_fresh_review() {
        let mut p = start(0, true);
        advance(&mut p, Approve).unwrap();
        assert!(matches!(p.flow.stage, Stage::Review(_)));
        let mut v = serde_json::to_value(p).unwrap();
        let mut restored: Project = serde_json::from_value(v.clone()).unwrap();
        assert!(restored.flow.planned);
        assert!(advance(&mut restored, Finish).is_err());
        v["flow"]["stage"] = "Approved".into();
        assert!(serde_json::from_value::<Project>(v.clone()).is_err());
        v.as_object_mut().unwrap().remove("flow");
        assert_eq!(
            serde_json::from_value::<Project>(v).unwrap().flow,
            Flow::default()
        );
    }
    #[test]
    fn repairs_and_privacy_review() {
        let mut p = start(3, true);
        advance(&mut p, Approve).unwrap();
        assert!(matches!(p.flow.stage, Stage::Repair(_)));
        assert!(advance(&mut p, Finish).is_err());
        let mut t = Table::blank();
        t.name = "People".into();
        t.fields[0].name = "Email".into();
        p.add(t).unwrap();
        p.flow.invalidate();
        advance(&mut p, Approve).unwrap();
        assert!(matches!(&p.flow.stage,Stage::Review(s) if s.contains("People / Email")));
        p.put(0, None, vec!["sample".into()]).unwrap();
        assert!(advance(&mut p, Finish).is_err());
    }
    #[test]
    fn bounded_retry() {
        use std::io::ErrorKind::*;
        for (cause, expected) in [(Interrupted, 3), (WouldBlock, 3), (PermissionDenied, 1)] {
            let mut n = 0;
            let r: Result<(), _> = retry(|| {
                n += 1;
                Err(cause.into())
            });
            assert!(r.is_err());
            assert_eq!(n, expected)
        }
    }
    #[test]
    fn review_manual_test_from_privacy() {
        let mut p = Project::sample(0);
        p.flow.import(crate::plan::SAMPLE.into());
        for a in [Plan, Approve, Build, Run] {
            advance(&mut p, a).unwrap();
        }
        let mut app = crate::Studio {
            p,
            workspace: Some(Privacy),
            ..Default::default()
        };
        let ctx = Context::default();
        for label in [
            "Review manual test",
            "I ran this test and observed the expected result",
            "Go to Security & Privacy",
        ] {
            crate::tests::click(&ctx, &mut app, label);
        }
        assert!(app.p.flow.manual_test_confirmed);
        assert_eq!(app.workspace, Some(Privacy));
        assert_eq!(app.p.flow.current(), Privacy);
    }
    #[test]
    fn coordinator_click_path() {
        let mut app = crate::Studio {
            p: start(0, false),
            ..Default::default()
        };
        let ctx = Context::default();
        for button in [
            "Design",
            "Approve design",
            "Generate Rust project",
            "Go to Testing",
            "Run local checks",
            "Accept privacy review",
            "Approve handover",
        ] {
            crate::tests::click(&ctx, &mut app, button)
        }
        assert!(!app.p.flow.document.is_empty());
        assert!(app.dirty);
    }

    #[test]
    fn generated_types_compile_without_records() {
        use std::{env, fs, process::Command};
        let mut p = start(0, false);
        p.tables[0].name = "中文 \"; break; //".into();
        p.tables[1].fields[2].required = false;
        advance(&mut p, Approve).unwrap();
        advance(&mut p, Build).unwrap();
        let source = &p.flow.generated;
        assert!(source.contains("pub field_1: Id0,"));
        assert!(source.contains("Option<u32>"));
        assert!(!source.contains("Train a classifier"));
        assert!(!serde_json::to_string(&p).unwrap().contains("pub struct"));
        let dir = env::temp_dir().join(format!("akai-types-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        fs::write(dir.join("types.rs"), source).unwrap();
        let output = Command::new("rustc")
            .current_dir(&dir)
            .args([
                "--edition=2021",
                "--crate-type=lib",
                "--emit=metadata",
                "types.rs",
            ])
            .output()
            .unwrap();
        fs::remove_dir_all(dir).unwrap();
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
    }
    #[test]
    fn stale_generation_is_rebuilt_and_retested_once() {
        let mut p = start(0, false);
        advance(&mut p, Approve).unwrap();
        advance(&mut p, Build).unwrap();
        p.flow.generated.clear();
        advance(&mut p, Run).unwrap();
        assert_eq!(p.flow.current(), Privacy);
        assert!(matches!(&p.flow.stage,Stage::Review(r) if r.contains("rebuilt once")));
        assert!(advance(&mut p, Run).is_err());
        assert!(advance(&mut p, Finish).is_err());
    }
    #[test]
    fn automatic_mode_still_requires_review_after_edit_or_reload() {
        let mut p = start(0, true);
        assert!(advance(&mut p, AcceptPrivacy).is_err());
        advance(&mut p, Approve).unwrap();
        assert_eq!(p.flow.current(), Privacy);
        assert!(advance(&mut p, Finish).is_err());
        advance(&mut p, AcceptPrivacy).unwrap();
        assert_eq!(p.flow.current(), Delivery);
        let mut restored: Project =
            serde_json::from_slice(&serde_json::to_vec(&p).unwrap()).unwrap();
        assert_eq!(restored.flow.current(), Design);
        assert!(advance(&mut restored, Finish).is_err());
        p.put(0, None, vec!["Math".into()]).unwrap();
        assert_eq!(p.flow.current(), Design);
        assert!(p.flow.generated.is_empty());
        assert!(advance(&mut p, Finish).is_err());
    }
    #[test]
    fn every_workspace_reachable_at_minimum_size() {
        let mut app = crate::Studio::default();
        let ctx = Context::default();
        for page in WORKSPACES {
            crate::tests::click(&ctx, &mut app, page.name());
            assert_eq!(app.workspace, Some(page));
            assert_eq!(app.p.flow.current(), Coordinator);
        }
        crate::tests::click(&ctx, &mut app, "Subjects");
        assert!(app.workspace.is_none());
    }

    #[test]
    fn temporary_context_is_not_a_checkpoint() {
        let mut p = start(0, true);
        let before = serde_json::to_vec(&p).unwrap();
        p.flow.knowledge.example();
        assert!(p.flow.has_notes());
        assert_eq!(before, serde_json::to_vec(&p).unwrap());
        let restored: Project = serde_json::from_slice(&before).unwrap();
        assert!(!restored.flow.has_notes());
        advance(&mut p, Approve).unwrap();
        assert!(advance(&mut p, Finish).is_err());
        assert!(p.flow.has_notes());
        assert!(!p.flow.generated.contains("Guide A"));
        advance(&mut p, AcceptPrivacy).unwrap();
        advance(&mut p, Finish).unwrap();
        assert!(!p.flow.has_notes());
        let saved = serde_json::to_string(&p).unwrap();
        for secret in ["Hidden", "private example", "Unfinished note"] {
            assert!(!saved.contains(secret))
        }
        assert!(p.flow.document.contains("Guide A"));
        assert_eq!(saved.matches("Use stable IDs").count(), 1);
    }
    #[test]
    fn task_notes_are_shared_then_dropped_on_switch() {
        let mut app = crate::Studio {
            p: start(0, false),
            ..Default::default()
        };
        app.p.flow.knowledge.example();
        let ctx = Context::default();
        for page in WORKSPACES {
            crate::tests::click(&ctx, &mut app, page.name());
            assert!(app.p.flow.knowledge.selected().contains("Guide A"));
        }
        app.replace(Project::sample(1));
        assert!(!app.p.flow.has_notes())
    }

    #[test]
    fn open_and_close_shared_knowledge_panel() {
        let mut app = crate::Studio {
            p: start(0, false),
            ..Default::default()
        };
        app.p.flow.knowledge.example();
        let ctx = Context::default();
        crate::tests::click(&ctx, &mut app, "Design");
        crate::tests::click(&ctx, &mut app, "Task knowledge");
        crate::tests::click(&ctx, &mut app, "Testing");
        let labels = crate::tests::frame(&ctx, &mut app, vec![]);
        assert!(labels.iter().any(|(s, _)| s.contains("Local guidance")));
        crate::tests::click(&ctx, &mut app, "Task knowledge");
        assert!(!app.dirty);
    }

    #[test]
    fn beta_transfer_through_delivery_and_reopening() {
        let root = std::env::temp_dir().join(format!("akai-beta-flow-{}", std::process::id()));
        std::fs::create_dir(&root).unwrap();
        let source = Project::sample(0);
        let mut dest = source.clone();
        for table in &mut dest.tables {
            table.rows.clear();
        }
        let mut p = crate::transfer::round_trip(&source, dest, 2);
        crate::calc::apply(
            &mut p,
            "Assignments | Pending | copy | Minutes | - | Submitted | false",
        )
        .unwrap();
        p.flow.import("Track progress".into());
        p.flow.automatic = true;
        advance(&mut p, Plan).unwrap();
        advance(&mut p, Approve).unwrap();
        assert!(advance(&mut p, Finish).is_err());
        advance(&mut p, AcceptPrivacy).unwrap();
        advance(&mut p, Finish).unwrap();
        let out = crate::generator::write_new(&p, &root, 1).unwrap();
        assert!(out.join("src/paging.rs").is_file());
        let mut session = crate::history::Session::default();
        let file = session.write(&root, &p, false).unwrap();
        let restored = Project::open(&file).unwrap();
        assert!(restored.flow.completed());
        assert_eq!(restored.tables[1].rows.len(), 3);
        assert_eq!(restored.tables[1].columns.len(), 1);
        assert!(crate::generator::write_new(&restored, &root, 2).is_err());
        std::fs::remove_dir_all(root).unwrap();
    }
    fn approved_tracker() -> Project {
        let mut p = start(0, true);
        p.flow.knowledge.example();
        p.tables[0].name = "Shelves / 雪 \" ".into();
        p.tables[1].fields[2].required = false;
        p.tables[1].fields[2].bounds = Some([5, 90]);
        p.tables[0].fields[0].bounds = Some([2, 40]);
        crate::calc::apply(
            &mut p,
            "Assignments | Pending | copy | Minutes | - | Submitted | false",
        )
        .unwrap();
        for a in [Approve, AcceptPrivacy, Finish] {
            advance(&mut p, a).unwrap()
        }
        p
    }
    #[test]
    fn export_is_session_bound_and_create_only() {
        use crate::generator::write_new;
        let root = std::env::temp_dir().join(format!("akai-export-test-{}", std::process::id()));
        std::fs::create_dir(&root).unwrap();
        let mut p = start(0, true);
        assert!(write_new(&p, &root, 1).is_err());
        advance(&mut p, Approve).unwrap();
        assert!(write_new(&p, &root, 1).is_err());
        p = approved_tracker();
        let dir = write_new(&p, &root, 1).unwrap();
        let schema = std::fs::read_to_string(dir.join("src/schema.rs")).unwrap();
        for private in [
            "Train a classifier",
            "Track progress",
            "Guide A",
            "private example",
            "Use stable IDs",
        ] {
            assert!(!schema.contains(private))
        }
        std::fs::write(dir.join("src/main.rs"), "existing work").unwrap();
        assert!(write_new(&p, &root, 1).is_err());
        assert_eq!(
            std::fs::read_to_string(dir.join("src/main.rs")).unwrap(),
            "existing work"
        );
        let restored: Project = serde_json::from_slice(&serde_json::to_vec(&p).unwrap()).unwrap();
        assert!(write_new(&restored, &root, 2).is_err());
        p.tables[0].name = "New name".into();
        assert!(write_new(&p, &root, 2).is_err());
        p.flow.invalidate();
        assert!(write_new(&p, &root, 2).is_err());
        assert!(!root.join("tracker-2").exists());
        std::fs::remove_dir_all(root).unwrap();
    }
    #[test]
    #[ignore = "Builds a separate generated Cargo project using the local dependency cache"]
    fn build_export_offline() {
        let root = std::env::temp_dir().join(format!("akai-build-test-{}", std::process::id()));
        std::fs::create_dir(&root).unwrap();
        let dir = crate::generator::write_new(&approved_tracker(), &root, 1).unwrap();
        let target = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("target");
        let status = std::process::Command::new(env!("CARGO"))
            .current_dir(&dir)
            .args(["test", "--locked", "--offline", "--target-dir"])
            .arg(&target)
            .status()
            .unwrap();
        assert!(status.success(), "Inspect {}", dir.display());
        if std::env::var_os("AKAI_TEST_WINDOWS_EXPORT").is_some() {
            let windows = std::process::Command::new(env!("CARGO"))
                .current_dir(&dir)
                .args([
                    "build",
                    "--locked",
                    "--offline",
                    "--release",
                    "--target",
                    "x86_64-pc-windows-gnu",
                    "--target-dir",
                ])
                .arg(&target)
                .status()
                .unwrap();
            assert!(
                windows.success(),
                "Windows build failed in {}",
                dir.display()
            );
        }
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn failed_build_blocks_local_only_delivery_until_retested() {
        let mut p = start(0, true);
        advance(&mut p, Approve).unwrap();
        let Stage::Review(report) = &p.flow.stage else {
            panic!()
        };
        p.flow.stage = Stage::Compiling(report.clone());
        assert!(advance(&mut p, AcceptPrivacy).is_err());
        assert!(p.flow.finish_build(Err("Missing dependency".into())));
        assert!(advance(&mut p, Finish).is_err());
        advance(&mut p, Approve).unwrap();
        assert_eq!(p.flow.current(), Testing);
        assert!(advance(&mut p, AcceptPrivacy).is_err());
        let Stage::Review(report) = &p.flow.stage else {
            panic!()
        };
        p.flow.stage = Stage::Compiling(report.clone());
        assert!(p.flow.finish_build(Ok(())));
        advance(&mut p, AcceptPrivacy).unwrap();
        advance(&mut p, Finish).unwrap();
        assert!(p.flow.document.contains("Cargo passed"));
    }
    #[test]
    fn stale_worker_result_cannot_approve_an_edit() {
        let mut p = start(0, true);
        advance(&mut p, Approve).unwrap();
        p.flow.stage = Stage::Compiling("in flight".into());
        p.put(0, None, vec!["New subject".into()]).unwrap();
        assert!(!p.flow.finish_build(Ok(())));
        assert!(advance(&mut p, AcceptPrivacy).is_err());
        assert_eq!(p.flow.current(), Design);
    }

    #[test]
    fn recovery_keeps_one_document_without_restoring_session_authority() {
        let root = std::env::temp_dir().join(format!(
            "akai-flow-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir(&root).unwrap();
        let mut h = crate::history::Session::default();
        let mut p = start(0, true);
        p.flow.knowledge.example();
        advance(&mut p, Approve).unwrap();
        advance(&mut p, AcceptPrivacy).unwrap();
        let draft = h.write(&root, &p, true).unwrap();
        let mut reopened = Project::open(&draft).unwrap();
        assert_eq!(reopened.flow.current(), Design);
        assert!(!reopened.flow.has_notes());
        assert!(advance(&mut reopened, Finish).is_err());
        advance(&mut p, Finish).unwrap();
        let complete = h.write(&root, &p, true).unwrap();
        let saved = Project::open(&complete).unwrap();
        assert_eq!(saved.flow.current(), Delivery);
        assert!(saved.flow.approved_source().is_none());
        let text = std::fs::read_to_string(&complete).unwrap();
        assert_eq!(text.matches("Use stable IDs").count(), 1);
        assert!(!text.contains("private example"));
        assert!(!text.contains("pub struct"));
        std::fs::remove_dir_all(root).unwrap();
    }
}
