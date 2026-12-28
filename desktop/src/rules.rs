//! Only bounded integers and resolved field indices enter generated Rust.
use crate::project::{Field, Kind, Project};
use eframe::egui::*;
pub const PROMPT:&str="Translate the requested tracker validation into exactly one line: Table | Field | min..max . Use exact names supplied by the user. Both bounds are inclusive unsigned integers. For text, bound the number of Unicode characters (1 to 2048). For whole numbers, bound the value. Example: Assignments | Minutes | 1..120 . Return no punctuation after the number, no Markdown, code or explanation. If information is missing ask a question instead.";
pub fn valid(kind: Kind, [lo, hi]: [u32; 2]) -> bool {
    lo <= hi
        && match kind {
            Kind::Text => lo >= 1 && hi <= 2048,
            Kind::Count => true,
            _ => false,
        }
}
pub fn accepts(f: &Field, v: &str) -> bool {
    let Some([lo, hi]) = f.bounds else {
        return true;
    };
    if !f.required && v.trim().is_empty() {
        return true;
    }
    let n = match f.kind {
        Kind::Text => v.chars().count() as u32,
        Kind::Count => match v.parse::<u32>() {
            Ok(n) => n,
            Err(_) => return false,
        },
        _ => return false,
    };
    (lo..=hi).contains(&n)
}
pub fn describe(f: &Field) -> String {
    match f.bounds {
        Some([lo, hi]) => format!(
            "{lo}–{hi} {}",
            if f.kind == Kind::Text {
                "characters"
            } else {
                "inclusive"
            }
        ),
        None => "No extra limit".into(),
    }
}
const CHECK: &str = r#"pub fn in_range(kind: Kind, value: &str, lo: u32, hi: u32) -> bool {
    let n = match kind {
        Kind::Text => value.chars().count() as u32,
        Kind::Count => match value.parse::<u32>() {
            Ok(n) => n,
            Err(_) => return false,
        },
        _ => return false,
    };
    (lo..=hi).contains(&n)
}
"#;
fn arm(i: usize, j: usize, limits: [u32; 2]) -> String {
    format!("    ({i}, {j}) => Some(({}, {})),\n", limits[0], limits[1])
}
pub fn source(p: &Project) -> String {
    let mut s=String::from("pub fn bounds(table: usize, field: usize) -> Option<(u32, u32)> {\n    match (table, field) {\n");
    for (i, t) in p.tables.iter().enumerate() {
        for (j, f) in t.fields.iter().enumerate() {
            if let Some(limits) = f.bounds {
                s.push_str("    ");
                s.push_str(&arm(i, j, limits));
            }
        }
    }
    s.push_str("        _ => None,\n    }\n}\n");
    s.push_str(CHECK);
    s
}
struct Proposal {
    i: usize,
    j: usize,
    limits: Option<[u32; 2]>,
    conflicts: usize,
}
fn parse(p: &Project, text: &str) -> Result<Proposal, String> {
    if p.flow.completed() {
        return Err("Start a new review before changing rules.".into());
    }
    if text.len() > 512 || text.trim().chars().any(char::is_control) {
        return Err("Use one line up to 512 bytes.".into());
    }
    let parts: Vec<_> = text.split('|').map(str::trim).collect();
    let [table, field, range] = parts.as_slice() else {
        return Err("Enter Table | Field | min..max".into());
    };
    let i = p
        .tables
        .iter()
        .position(|t| t.name.trim().to_lowercase() == table.to_lowercase())
        .ok_or("Unknown table. Check available fields.")?;
    let t = &p.tables[i];
    let j = t
        .fields
        .iter()
        .position(|f| f.name.trim().to_lowercase() == field.to_lowercase())
        .ok_or("Unknown field. Check available fields.")?;
    let mut f = t.fields[j].clone();
    let limits = if *range == "clear" {
        None
    } else {
        let (a, b) = range.split_once("..").ok_or("Use min..max or clear.")?;
        let number = |s: &str| {
            s.trim()
                .parse::<u32>()
                .map_err(|_| "Use nonnegative whole numbers.")
        };
        let pair = [number(a)?, number(b)?];
        if !valid(f.kind, pair) {
            return Err("Use ordered limits. Text needs 1–2048 characters. Links and checkboxes do not support ranges.".into());
        }
        Some(pair)
    };
    if limits == f.bounds {
        return Err("This field already has that setting.".into());
    }
    f.bounds = limits;
    let conflicts = t.rows.iter().filter(|r| !accepts(&f, &r.values[j])).count();
    Ok(Proposal {
        i,
        j,
        limits,
        conflicts,
    })
}
pub(crate) fn apply(p: &mut Project, text: &str) -> Result<(), String> {
    let change = parse(p, text)?;
    if change.conflicts != 0 {
        return Err("Resolve record conflicts first.".into());
    }
    let mut next = p.clone();
    next.tables[change.i].fields[change.j].bounds = change.limits;
    next.flow.invalidate();
    next.validate()?;
    if serde_json::to_vec_pretty(&next)
        .map_err(|_| "Cannot check project size.")?
        .len()
        > 8_000_000
    {
        return Err("Project exceeds the 8 MB save limit.".into());
    }
    *p = next;
    Ok(())
}
pub struct Editor {
    input: String,
    review: bool,
    error: String,
}
impl Editor {
    pub fn new(input: String) -> Self {
        Self {
            input,
            review: false,
            error: String::new(),
        }
    }
    pub fn panel(&mut self, ui: &mut Ui, p: &mut Project) -> bool {
        ui.set_min_height(330.);
        ui.heading("Rust validation rule");
        if !self.review {
            ui.label("Table | Field | min..max   •   Both endpoints included");
            ui.label("Use clear instead of a range to remove a limit. Text counts characters. Numbers use their value.");
            ui.collapsing("Available fields", |ui| {
                for t in &p.tables {
                    for f in &t.fields {
                        if matches!(f.kind, Kind::Count | Kind::Text) {
                            let label = format!("{} | {}", t.name, f.name);
                            if ui.button(format!("{label}  ·  {}", describe(f))).clicked() {
                                self.input = format!("{label} | ");
                                self.error.clear();
                            }
                        }
                    }
                }
            });
            if ui
                .add(
                    TextEdit::multiline(&mut self.input)
                        .desired_rows(2)
                        .desired_width(f32::INFINITY)
                        .id(Id::new("rule-source"))
                        .hint_text("Assignments | Minutes | 1..120"),
                )
                .changed()
            {
                self.error.clear()
            }
            if crate::primary(ui, "Preview Rust rule") {
                match parse(p, &self.input) {
                    Ok(_) => {
                        self.review = true;
                        self.error.clear()
                    }
                    Err(e) => self.error = e,
                }
            }
        } else if let Ok(c) = parse(p, &self.input) {
            let t = &p.tables[c.i];
            let mut f = t.fields[c.j].clone();
            let old = describe(&f);
            f.bounds = c.limits;
            ui.strong(format!("{}  /  {}", t.name, f.name));
            ui.label(format!("{old}  →  {}", describe(&f)));
            if !f.required {
                ui.label("Optional blanks stay valid.");
            }
            ui.label(format!(
                "{} records checked  ·  {} conflicts",
                t.rows.len(),
                c.conflicts
            ));
            ui.label("Generated Rust • table and field indices start at zero");
            if let Some(pair) = c.limits {
                ui.monospace(arm(c.i, c.j, pair));
            } else {
                ui.monospace(arm(c.i, c.j, t.fields[c.j].bounds.unwrap()));
                ui.label("Remove the arm above. Default returns None.");
            }
            ui.collapsing("Inspect validation code", |ui| {
                ui.monospace(CHECK);
            });
            ui.label(
                "Applying resets approvals, test results and table undo. No record values change.",
            );
            if ui.button("Edit rule").clicked() {
                self.review = false;
                self.error.clear();
                return false;
            }
            if c.conflicts > 0 {
                ui.colored_label(
                    ui.visuals().warn_fg_color,
                    "Blocked. Adjust limits or correct the affected records.",
                );
            } else if crate::primary(ui, "Approve Rust rule") {
                match apply(p, &self.input) {
                    Ok(()) => return true,
                    Err(e) => self.error = e,
                }
            }
        } else {
            self.review = false;
            self.error = "Project changed. Review again.".into()
        }
        if !self.error.is_empty() {
            ui.colored_label(ui.visuals().error_fg_color, &self.error);
        }
        false
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn preview_blocks_conflicts_and_invalid_syntax_without_mutation() {
        let mut p = Project::sample(0);
        let bytes = serde_json::to_vec(&p).unwrap();
        let rule = "Assignments | Minutes | 21..40";
        assert_eq!(parse(&p, rule).unwrap().conflicts, 2);
        for bad in [
            rule,
            "Assignments | Minutes | 90..2",
            "Assignments | Minutes | 1..4294967296",
            "Assignments | Subject | 1..2",
            "Assignments | Submitted | 1..2",
            "Subjects | Name | 0..2",
            "Subjects | Name | 1..2049",
            "Subjects | Name | 1..5; extra",
            "Subjects | Name | 1..5\nextra",
            "Unknown | Name | 1..2",
        ] {
            assert!(apply(&mut p, bad).is_err());
            assert_eq!(bytes, serde_json::to_vec(&p).unwrap());
        }
    }
    #[test]
    fn range_applies_to_future_edits_persists_and_can_be_removed() {
        let mut p = Project::sample(0);
        let old = serde_json::to_vec(&p).unwrap();
        assert!(!String::from_utf8_lossy(&old).contains("bounds"));
        apply(&mut p, "assignments | Minutes | 20..45").unwrap();
        let mut p: Project = serde_json::from_slice(&serde_json::to_vec(&p).unwrap()).unwrap();
        p.validate().unwrap();
        let mut input = p.tables[1].rows[0].values.clone();
        input[2] = "46".into();
        assert!(p.put(1, Some(1), input.clone()).is_err());
        assert!(source(&p).contains(&arm(1, 2, [20, 45])));
        assert!(!source(&p).contains("Train a classifier"));
        apply(&mut p, "Assignments | Minutes | clear").unwrap();
        assert_eq!(old, serde_json::to_vec(&p).unwrap());
        p.put(1, Some(1), input).unwrap();
    }
    #[test]
    fn unicode_optional_and_malformed_saved_rules() {
        let mut p = Project::sample(1);
        apply(&mut p, "Shelves | Name | 2..2").unwrap();
        p.put(0, None, vec!["雪山".into()]).unwrap();
        assert!(p.put(0, None, vec!["雪".into()]).is_err());
        p.tables[1].fields[2].required = false;
        apply(&mut p, "Books | Pages | 10..15").unwrap();
        crate::diagnostics::probe(&p).unwrap();
        p.tables[1].fields[1].bounds = Some([0, 1]);
        assert!(p.validate().is_err());
    }
}
