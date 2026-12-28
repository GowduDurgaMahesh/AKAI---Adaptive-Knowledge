//! Declarative input only. No SQL, commands, records or model-generated code.
use crate::project::{Field, Kind::*, Project, Table};
use eframe::egui::*;
pub const PROMPT:&str="Convert the request into a compact tracker schema. Return only plain lines, one per table, parents first. No Markdown or records. Format: Table | Field:text | Field:count? | Field:done | Field:link(Parent). First field is always required unique text. Use text, count (nonnegative integer), done (checkbox), link(earlier table). Append ? for optional except first and done. Use letters, digits, spaces, hyphens and underscores for names. Max 16 fields per table. Example:\nShelves | Name:text\nBooks | Title:text | Shelf:link(Shelves) | Pages:count? | Read:done";
const EXAMPLE: &str =
    "Shelves | Name:text\nBooks | Title:text | Shelf:link(Shelves) | Pages:count? | Read:done";
const LIMIT: usize = 8192;
fn label(s: &str) -> Result<&str, String> {
    let s = s.trim();
    if s.is_empty()
        || s.len() > 96
        || !s.chars().all(|c| c.is_alphanumeric() || " _-".contains(c))
        || !s.chars().any(char::is_alphanumeric)
    {
        return Err(
            "Use letters, digits, spaces, hyphens or underscores in names (up to 96 bytes).".into(),
        );
    }
    Ok(s)
}
fn line(input: &str, previous: &[Table]) -> Result<Table, String> {
    let mut parts = input.split('|');
    let name = label(parts.next().unwrap_or_default())?;
    let mut table = Table {
        name: name.into(),
        fields: vec![],
        columns: vec![],
        rows: vec![],
    };
    for spec in parts {
        let (field, ty) = spec
            .split_once(':')
            .ok_or("Each field needs a name and type, such as Title:text.")?;
        let field = label(field)?;
        let ty = ty.trim();
        let required = !ty.ends_with('?');
        let kind = match ty.strip_suffix('?').unwrap_or(ty) {
            "text" => Text,
            "count" => Count,
            "done" if required => Done,
            "done" => return Err("Checkboxes always have a value. Remove ? from done.".into()),
            other => {
                let target = other
                    .strip_prefix("link(")
                    .and_then(|s| s.strip_suffix(')'))
                    .ok_or("Use text, count, done or link(Table).")?;
                let key = label(target)?.to_lowercase();
                Link(
                    previous
                        .iter()
                        .position(|t| t.name.trim().to_lowercase() == key)
                        .ok_or("Link to an existing table or put the parent table first.")?,
                )
            }
        };
        table.fields.push(Field {
            bounds: None,
            name: field.into(),
            kind,
            required,
        });
    }
    Ok(table)
}
fn preview(p: &Project, text: &str) -> Result<Vec<Table>, String> {
    if p.flow.completed() {
        return Err("Save the completed handover and start a new review first.".into());
    }
    if text.len() > LIMIT || text.to_ascii_lowercase().contains("sk-or-") {
        return Err("Remove possible credentials and limit schema text to 8,192 bytes.".into());
    }
    // Validate names and references without copying any rows into the preview.
    let mut shape = Project::sample(3);
    shape.tables = p
        .tables
        .iter()
        .map(|t| Table {
            name: t.name.clone(),
            fields: t.fields.clone(),
            columns: vec![],
            rows: vec![],
        })
        .collect();
    for (i, input) in text.lines().enumerate() {
        if input.trim().is_empty() {
            continue;
        }
        line(input, &shape.tables)
            .and_then(|t| shape.add(t))
            .map_err(|e| format!("Line {} • {e}", i + 1))?;
    }
    if shape.tables.len() == p.tables.len() {
        return Err("Enter at least one table.".into());
    }
    Ok(shape.tables.split_off(p.tables.len()))
}
pub(crate) fn apply(p: &mut Project, text: &str) -> Result<(), String> {
    let batch = preview(p, text)?;
    let start = p.tables.len();
    p.tables.extend(batch);
    if let Err(e) = p.validate() {
        p.tables.truncate(start);
        return Err(e);
    }
    p.flow.invalidate();
    Ok(())
}
#[derive(Default)]
pub struct Editor {
    text: String,
    reviewing: bool,
    error: String,
}
impl Editor {
    pub fn new(text: String) -> Self {
        Self {
            text,
            ..Default::default()
        }
    }
    pub fn panel(&mut self, ui: &mut Ui, p: &mut Project) -> bool {
        ui.set_min_height(340.);
        ui.heading("Schema preview");
        if !self.reviewing {
            ui.label("One table per line. Put parents first. Use ? for optional fields. The first field must be required text.");
            ui.label("Types • text, count, done, link(Parent)");
            if self.text.is_empty() && ui.button("Insert BookNest example").clicked() {
                self.text = EXAMPLE.into();
            }
            if !p.tables.is_empty() {
                ui.collapsing("Existing link targets", |ui| {
                    for t in &p.tables {
                        ui.label(&t.name);
                    }
                });
            }
            if ui
                .add(
                    TextEdit::multiline(&mut self.text)
                        .id(Id::new("schema-source"))
                        .desired_rows(5)
                        .desired_width(f32::INFINITY)
                        .code_editor(),
                )
                .changed()
            {
                self.error.clear()
            }
            if crate::primary(ui, "Validate and preview") {
                match preview(p, &self.text) {
                    Ok(_) => {
                        self.reviewing = true;
                        self.error.clear()
                    }
                    Err(e) => self.error = e,
                }
            }
        } else {
            if ui.button("Edit proposal").clicked() {
                self.reviewing = false;
                self.error.clear();
                return false;
            }
            match preview(p, &self.text) {
                Err(e) => self.error = e,
                Ok(batch) => {
                    ui.label(format!("{} new empty tables in {}. Existing tables and records stay unchanged. Applying resets prior approvals and test results.",batch.len(),p.name));
                    for t in &batch {
                        ui.colored_label(ui.visuals().hyperlink_color, &t.name);
                        for (i, f) in t.fields.iter().enumerate() {
                            let kind = match f.kind {
                                Text => "Text".into(),
                                Count => "Nonnegative whole number".into(),
                                Done => "Checkbox".into(),
                                Link(n) => {
                                    let parent = if n < p.tables.len() {
                                        &p.tables[n]
                                    } else {
                                        &batch[n - p.tables.len()]
                                    };
                                    format!("Link to {}", parent.name)
                                }
                            };
                            let rule = if i == 0 {
                                "required, unique"
                            } else if f.required {
                                "required"
                            } else {
                                "optional"
                            };
                            ui.label(format!("{}  ·  {kind}  ·  {rule}", f.name));
                        }
                    }
                    if crate::primary(ui, "Apply new tables") {
                        match apply(p, &self.text) {
                            Ok(()) => return true,
                            Err(e) => self.error = e,
                        }
                    }
                }
            }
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
    fn existing_records_survive_and_links_use_real_indices() {
        let mut p = Project::sample(0);
        let original = serde_json::to_vec(&p.tables).unwrap();
        let input = format!("{EXAMPLE} | Course:link(subjects)?");
        let batch = preview(&p, &input).unwrap();
        assert_eq!(p.tables.len(), 2);
        assert_eq!(batch[1].fields[1].kind, Link(2));
        assert_eq!(batch[1].fields[4].kind, Link(0));
        assert!(!batch[1].fields[4].required);
        apply(&mut p, &input).unwrap();
        assert_eq!(original, serde_json::to_vec(&p.tables[..2]).unwrap());
        p.put(2, None, vec!["Fiction".into()]).unwrap();
        let values = |title: &str, parent: &str, n: &str| {
            [title, parent, n, "false", ""].map(String::from).to_vec()
        };
        assert!(p.put(3, None, values("Novel", "2", "")).is_err());
        assert!(p.put(3, None, values("Novel", "1", "-4")).is_err());
        p.put(3, None, values("Novel", "1", "")).unwrap();
        assert!(p.put(3, None, values("novel", "1", "20")).is_err());
        let again: Project = serde_json::from_slice(&serde_json::to_vec(&p).unwrap()).unwrap();
        again.validate().unwrap();
    }
    #[test]
    fn invalid_later_table_never_commits_partial_batch() {
        let mut p = Project::sample(0);
        let before = serde_json::to_vec(&p).unwrap();
        for bad in [
            "Subjects | Name:text",
            "shelves | Name:text",
            "Books | Title:text?",
            "Books | Title:text | title:count",
            "Books | Title:text | ok:done?",
            "Books | Title:text | Year:float",
            "Books | Title:text | Me:link(Books)",
            "Books | Title:text | X:link(Missing)",
            "DROP TABLE Books;",
            "Books | Title:text | sk-or-fake:text",
            "Books | Title:text\n```",
        ] {
            assert!(
                apply(&mut p, &format!("Shelves | Name:text\n{bad}")).is_err(),
                "{bad}"
            );
            assert_eq!(before, serde_json::to_vec(&p).unwrap());
        }
        p.name.clear();
        assert!(apply(&mut p, EXAMPLE).is_err());
        assert_eq!(p.tables.len(), 2);
    }
    #[test]
    fn limits_and_optional_links() {
        let p = Project::sample(3);
        let fields = (0..17)
            .map(|i| format!(" | Field{i}:text"))
            .collect::<String>();
        let tables = (0..33)
            .map(|i| format!("Table{i} | Name:text\n"))
            .collect::<String>();
        for input in ["".into(), " ".repeat(8193), format!("A{fields}"), tables] {
            assert!(preview(&p, &input).is_err());
        }
        assert!(preview(&p, "A | Label:text\nB | Title:text | X:link(A)?").is_ok());
    }
}
