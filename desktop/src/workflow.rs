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
}
#[derive(Default, Clone, Debug, PartialEq)]
enum Stage {
    #[default]
    Draft,
    Approved,
    Review(String),
    Repair(String),
}
#[derive(Clone, Copy)]
enum Action {
    Plan,
    Revise,
    Approve,
    Run,
    Finish,
}
impl Flow {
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
                        format!(
                            "{} ({kind}{})",
                            f.name,
                            if f.required { ", required" } else { "" }
                        )
                    })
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
    std::thread::scope(|scope| {
        let worker = retry(|| {
            std::thread::Builder::new().spawn_scoped(scope, || {
                let data = serde_json::to_vec_pretty(p).map_err(|e| e.to_string())?;
                if data.len() > 8_000_000 {
                    return Err("Project exceeds the save limit.".to_string());
                }
                let restored: Project = serde_json::from_slice(&data).map_err(|e| e.to_string())?;
                restored.validate()?;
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
        Ok(format!("Schema, links and JSON round trip passed.\nSensitive field name hints: {}.\nReview all values yourself. Only field names were scanned. Copies are plain text.",if flags.is_empty(){"none".to_owned()}else{flags.join(", ")}))
    })
}
fn advance(p: &mut Project, a: Action) -> Result<(), String> {
    use Action::*;
    let f = &mut p.flow;
    match a {
        Plan if !f.planned && f.document.is_empty() && !f.brief.trim().is_empty() => {
            f.planned = true
        }
        Revise => {
            f.invalidate();
            f.planned = false
        }
        Approve if f.planned && matches!(f.stage, Stage::Draft | Stage::Repair(_)) => {
            f.stage = Stage::Approved;
            if f.automatic {
                return advance(p, Run);
            }
        }
        Run if f.stage == Stage::Approved => {
            p.flow.stage = match checks(p) {
                Ok(report) => Stage::Review(report),
                Err(err) => Stage::Repair(err),
            }
        }
        Finish if matches!(f.stage, Stage::Review(_)) => {
            let Stage::Review(report) = &p.flow.stage else {
                unreachable!()
            };
            let document = format!(
                "{}  /  Project handover\n\n{}\n\n{}\n\n{}",
                p.name,
                p.flow.brief.trim(),
                outline(p),
                report
            );
            let final_flow = Flow {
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
pub fn panel(ui: &mut Ui, p: &mut Project) -> Result<bool, String> {
    let mut changed = false;
    let mut action = None;
    ui.heading("Coordinator");
    ui.label(
        RichText::new("Design    /    Local tests    /    Privacy review    /    Delivery")
            .color(ACCENT),
    );
    ui.separator();
    ScrollArea::vertical().id_salt("flow").show(ui,|ui|{
        let f=&mut p.flow;
        if !f.document.is_empty(){
            ui.label("Handover document  •  Record of the last review");
            if ui.button("Copy document").clicked(){ui.ctx().copy_text(f.document.clone())}
            ui.label(&f.document);
            ui.label("Editing this project clears its handover. Save a copy first.");
            if ui.button("Clear handover and start again").clicked(){action=Some(Action::Revise)}
        }else if !f.planned{
            ui.heading("What should this tracker do?");
            changed|=ui.add(TextEdit::multiline(&mut f.brief).hint_text("Describe your goal…").desired_width(f32::INFINITY).desired_rows(4).char_limit(2000)).changed();
            changed|=ui.checkbox(&mut f.automatic,"Run local checks automatically after design approval").changed();
            ui.label("The plan uses your current tables. No model or network access. Save a copy to checkpoint your brief.");
            if ui.add_enabled(!f.brief.trim().is_empty(),Button::new("Prepare plan")).clicked(){action=Some(Action::Plan)}
        }else{
            ui.label(RichText::new(&f.brief).strong());
            if ui.button("Revise brief").clicked(){action=Some(Action::Revise)}
            match &f.stage{
                Stage::Draft|Stage::Repair(_)=>{
                    if let Stage::Repair(message)=&f.stage{ui.colored_label(Color32::LIGHT_RED,message);}
                    ui.label("1. Review these tables and links. Use Build table or select a table to make changes.");
                    ui.label(outline(p));
                    ui.label("2. Validate records and test saving in memory. Check field names for privacy risks.");
                    ui.label("3. Review findings and approve the handover.");
                    if primary(ui,if p.flow.automatic{"Approve and run checks"}else{"Approve design"}){action=Some(Action::Approve)}
                },
                Stage::Approved=>{if primary(ui,"Run local checks"){action=Some(Action::Run)}},
                Stage::Review(report)=>{
                    ui.label(report);
                    ui.label("Confirm you reviewed the data. The handover contains the brief, schema and findings. Use Save a copy to keep it.");
                    if primary(ui,"Approve handover"){action=Some(Action::Finish)}
                }
            }
        }
    });
    if let Some(a) = action {
        advance(p, a)?;
        changed = true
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
    fn manual_gates_and_handover() {
        let mut p = start(0, false);
        assert!(advance(&mut p, Run).is_err());
        advance(&mut p, Approve).unwrap();
        assert!(advance(&mut p, Finish).is_err());
        advance(&mut p, Run).unwrap();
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
    fn coordinator_click_path() {
        let mut app = crate::Studio {
            p: start(0, false),
            ..Default::default()
        };
        let ctx = Context::default();
        for button in [
            "Coordinator",
            "Approve design",
            "Run local checks",
            "Approve handover",
        ] {
            crate::tests::click(&ctx, &mut app, button)
        }
        assert!(!app.p.flow.document.is_empty());
        assert!(app.dirty);
    }
}
