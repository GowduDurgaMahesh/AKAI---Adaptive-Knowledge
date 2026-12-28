use crate::project::{Kind, Project, Table};
use eframe::egui::*;
use std::fmt::Write as _;
include!("../templates/calc.rs");

pub const PROMPT:&str="Translate the requested calculated tracker column into exactly one line. Syntax: Table | Result name | operation | numeric field | second numeric field or - | checkbox or - | true or false. Operations: copy, add, multiply. Use - as second field for copy. A checkbox mismatch returns 0. Use exact field names the user supplied. No code or Markdown. Example: Assignments | Pending minutes | copy | Minutes | - | Submitted | false";
const EXAMPLE: &str = "Assignments | Pending minutes | copy | Minutes | - | Submitted | false";
#[derive(Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Column {
    pub name: String,
    pub calc: Calc,
}
impl Column {
    pub fn validate(&self, t: &Table) -> Result<(), String> {
        let c = self.calc;
        let kind = |i| t.fields.get(i).map(|f: &crate::project::Field| f.kind);
        if kind(c.left) != Some(Kind::Count)
            || c.right.is_some_and(|i| kind(i) != Some(Kind::Count))
            || (c.multiply && c.right.is_none())
            || c.when.is_some_and(|(i, _)| kind(i) != Some(Kind::Done))
        {
            return Err(
                "Use stored whole numbers and an optional checkbox from the same table.".into(),
            );
        }
        Ok(())
    }
    pub fn describe(&self, t: &Table) -> String {
        let c = self.calc;
        let mut s = format!("{} = {}", self.name, t.fields[c.left].name);
        if let Some(i) = c.right {
            write!(
                s,
                " {} {}",
                if c.multiply { "×" } else { "+" },
                t.fields[i].name
            )
            .unwrap()
        }
        if let Some((i, b)) = c.when {
            write!(
                s,
                " when {} is {}, otherwise 0",
                t.fields[i].name,
                if b { "checked" } else { "unchecked" }
            )
            .unwrap()
        }
        s
    }
}
pub fn source(p: &Project) -> String {
    // Standalone schema consumers need only the evaluation logic, without serde.
    let (_, body) = include_str!("../templates/calc.rs")
        .split_once("pub struct Calc")
        .expect("embedded calculation definition");
    let mut s = format!("#[derive(Clone,Copy)]\npub struct Calc{body}");
    s.push_str("pub const CALCS: &[&[(&str, Calc)]] = &[\n");
    for t in &p.tables {
        s.push_str("    &[\n");
        for col in &t.columns {
            let c = col.calc;
            writeln!(
                s,
                "        ({:?}, Calc {{ left: {}, right: {:?}, multiply: {}, when: {:?} }}),",
                col.name, c.left, c.right, c.multiply, c.when
            )
            .unwrap();
        }
        s.push_str("    ],\n");
    }
    s.push_str("];\n");
    s
}
struct Preview {
    index: usize,
    name: String,
    old: Option<Column>,
    new: Option<Column>,
}
fn propose(p: &Project, input: &str) -> Result<Preview, String> {
    if p.flow.completed() {
        return Err("Start a fresh review before changing a completed handover.".into());
    }
    if input.len() > 768
        || input.trim().chars().any(char::is_control)
        || input.to_ascii_lowercase().contains("sk-or-")
    {
        return Err("Use one line under 768 bytes without credentials.".into());
    }
    let parts: Vec<_> = input.trim().split('|').map(str::trim).collect();
    let [table, name, op, args @ ..] = parts.as_slice() else {
        return Err("Enter a table, result name and operation.".into());
    };
    let index = p
        .tables
        .iter()
        .position(|t| t.name.trim().to_lowercase() == table.to_lowercase())
        .ok_or("Unknown table.")?;
    let t = &p.tables[index];
    let old = t
        .columns
        .iter()
        .find(|c| c.name.trim().to_lowercase() == name.to_lowercase())
        .cloned();
    let field = |s: &str| {
        t.fields
            .iter()
            .position(|f| f.name.trim().to_lowercase() == s.to_lowercase())
            .ok_or("Unknown stored field. Calculated columns cannot depend on one another.")
    };
    let new = if *op == "remove" && args.is_empty() {
        if old.is_none() {
            return Err("No calculated column with that name.".into());
        }
        None
    } else {
        let [a, b, flag, expected] = args else {
            return Err("Use seven parts separated by |. See the example.".into());
        };
        let right = match *op {
            "copy" if *b == "-" => None,
            "add" | "multiply" if *b != "-" => Some(field(b)?),
            _ => return Err("Use copy with a dash, or add or multiply with two fields.".into()),
        };
        let expected = expected.parse::<bool>().map_err(|_| "Use true or false.")?;
        let when = if *flag == "-" {
            None
        } else {
            Some((field(flag)?, expected))
        };
        Some(Column {
            name: name.to_string(),
            calc: Calc {
                left: field(a)?,
                right,
                multiply: *op == "multiply",
                when,
            },
        })
    };
    if new == old {
        return Err("No change to this calculation.".into());
    }
    let change = Preview {
        index,
        name: name.to_string(),
        old,
        new,
    };
    let mut shape = Project::sample(3);
    shape.tables = p
        .tables
        .iter()
        .take(index + 1)
        .map(|t| Table {
            name: t.name.clone(),
            fields: t.fields.clone(),
            columns: t.columns.clone(),
            rows: vec![],
        })
        .collect();
    change.update(&mut shape);
    shape.validate()?;
    Ok(change)
}
impl Preview {
    fn update(&self, p: &mut Project) {
        let cols = &mut p.tables[self.index].columns;
        let pos = cols.iter().position(|c| Some(c) == self.old.as_ref());
        match (pos, &self.new) {
            (Some(i), Some(c)) => cols[i] = c.clone(),
            (None, Some(c)) => cols.push(c.clone()),
            (Some(i), None) => {
                cols.remove(i);
            }
            _ => {}
        }
    }
}
pub(crate) fn apply(p: &mut Project, input: &str) -> Result<(), String> {
    let change = propose(p, input)?;
    let mut next = p.clone();
    change.update(&mut next);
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
        ui.set_min_height(335.);
        ui.heading("Calculated column");
        if !self.review {
            ui.label("Table | Result | copy, add or multiply | Number | Second number or - | Checkbox or - | true or false");
            ui.label("Use Table | Result | remove to delete a calculation.");
            ui.collapsing("Available fields", |ui| {
                for t in &p.tables {
                    ui.strong(&t.name);
                    for f in &t.fields {
                        if matches!(f.kind, Kind::Done | Kind::Count) {
                            ui.label(format!(
                                "{}  ·  {}",
                                f.name,
                                if f.kind == Kind::Done {
                                    "Checkbox"
                                } else {
                                    "Number"
                                }
                            ));
                        }
                    }
                    for c in &t.columns {
                        ui.label(c.describe(t));
                    }
                }
            });
            if self.input.is_empty() && ui.button("Insert study example").clicked() {
                self.input = EXAMPLE.into()
            }
            if ui
                .add(
                    TextEdit::multiline(&mut self.input)
                        .id(Id::new("calc-source"))
                        .desired_rows(2)
                        .desired_width(f32::INFINITY),
                )
                .changed()
            {
                self.error.clear()
            }
            if crate::primary(ui, "Preview calculation") {
                match propose(p, &self.input) {
                    Ok(_) => {
                        self.review = true;
                        self.error.clear()
                    }
                    Err(e) => self.error = e,
                }
            }
        } else if let Ok(c) = propose(p, &self.input) {
            let t = &p.tables[c.index];
            ui.strong(format!("{}  /  {}", t.name, c.name));
            if let Some(old) = c.old {
                ui.label(format!("Current  ·  {}", old.describe(t)));
            }
            if let Some(col) = c.new {
                ui.label(format!("Proposed  ·  {}", col.describe(t)));
                let (sum, missing) = col.calc.total(t.rows.iter().map(|r| r.values.as_slice()));
                ui.colored_label(
                    ui.visuals().hyperlink_color,
                    format!(
                        "All {} rows  ·  Total {sum}  ·  {missing} missing",
                        t.rows.len()
                    ),
                );
                for r in t.rows.iter().take(3) {
                    ui.label(format!(
                        "Record {}  →  {}",
                        r.id,
                        col.calc
                            .value(&r.values)
                            .map_or("—".into(), |n| n.to_string())
                    ));
                }
            } else {
                ui.label("Remove this calculated column and its total.");
            }
            ui.label("Stored values stay unchanged. Approval resets tests, design approval and table undo.");
            if ui.button("Edit calculation").clicked() {
                self.review = false;
                return false;
            }
            if crate::primary(ui, "Approve calculation") {
                match apply(p, &self.input) {
                    Ok(()) => return true,
                    Err(e) => self.error = e,
                }
            }
        } else {
            self.review = false;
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
    fn total(p: &Project) -> (u128, usize) {
        let t = &p.tables[1];
        t.columns[0]
            .calc
            .total(t.rows.iter().map(|r| r.values.as_slice()))
    }
    #[test]
    fn pending_minutes_are_live_and_reversible() {
        let mut p = Project::sample(0);
        let old = serde_json::to_vec(&p).unwrap();
        propose(&p, EXAMPLE).unwrap();
        assert_eq!(old, serde_json::to_vec(&p).unwrap());
        apply(&mut p, EXAMPLE).unwrap();
        assert_eq!(total(&p), (65, 0));
        let mut edited = p.tables[1].rows[0].values.clone();
        edited[3] = "true".into();
        p.put(1, Some(1), edited).unwrap();
        assert_eq!(total(&p), (20, 0));
        p.tables[1].fields[2].name = "Duration".into();
        let mut saved: Project = serde_json::from_slice(&serde_json::to_vec(&p).unwrap()).unwrap();
        saved.validate().unwrap();
        assert_eq!(total(&saved), (20, 0));
        apply(
            &mut saved,
            "Assignments | Pending minutes | add | Duration | Duration | - | true",
        )
        .unwrap();
        assert_eq!(total(&saved), (190, 0));
        apply(&mut saved, "Assignments | Pending minutes | remove").unwrap();
        assert!(saved.tables[1].columns.is_empty());
        assert_eq!(saved.tables[1].rows.len(), 3);
    }
    #[test]
    fn large_products_and_optional_values() {
        let mut p = Project::sample(1);
        p.tables[1].fields[2].required = false;
        p.put(0, None, vec!["Shelf".into()]).unwrap();
        apply(
            &mut p,
            "Books | Square | multiply | Pages | Pages | - | true",
        )
        .unwrap();
        for (title, n) in [("A", "4294967295"), ("B", "4294967295"), ("C", "")] {
            p.put(
                1,
                None,
                [title, "1", n, "false"].map(str::to_string).to_vec(),
            )
            .unwrap();
        }
        assert_eq!(total(&p), (2 * u128::from(u32::MAX).pow(2), 1));
    }
    #[test]
    fn invalid_dependencies_never_change_records() {
        let mut p = Project::sample(0);
        apply(&mut p, EXAMPLE).unwrap();
        let before = serde_json::to_vec(&p).unwrap();
        for input in [
            "Assignments | X | copy | Pending minutes | - | - | true",
            "Assignments | X | copy | Name | - | - | true",
            "Assignments | X | copy | Minutes | - | Minutes | true",
            "Assignments | Minutes | copy | Minutes | - | - | true",
            "Assignments | X | eval | Minutes | - | - | true",
            "Assignments | X | copy | X | - | - | true",
        ] {
            assert!(apply(&mut p, input).is_err());
            assert_eq!(before, serde_json::to_vec(&p).unwrap());
        }
        p.tables[1].columns[0].calc.left = usize::MAX;
        assert!(p.validate().is_err());
    }
}
