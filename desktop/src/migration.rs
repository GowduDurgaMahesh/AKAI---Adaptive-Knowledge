//! Session-only inverse schema changes. Never restore a stale copy of the records.
use crate::project::{Field, Kind::*, Project, Table};
use eframe::egui::*;

#[derive(Clone, PartialEq)]
struct Shape {
    name: String,
    fields: Vec<Field>,
}
impl From<&Table> for Shape {
    fn from(t: &Table) -> Self {
        Self {
            name: t.name.clone(),
            fields: t.fields.clone(),
        }
    }
}
pub struct Change {
    pub index: usize,
    old: Shape,
    new: Shape,
    fill: String,
    ids: Vec<u64>,
}
impl Change {
    fn added(&self) -> bool {
        self.new.fields.len() > self.old.fields.len()
    }
    fn candidate(&self, p: &Project, undo: bool) -> Result<Project, String> {
        if p.flow.completed() {
            return Err("Start a new review before changing a completed project.".into());
        }
        let t = p.tables.get(self.index).ok_or("Table no longer exists.")?;
        let (from, to) = if undo {
            (&self.new, &self.old)
        } else {
            (&self.old, &self.new)
        };
        if &Shape::from(t) != from {
            return Err("Table changed. Reopen the editor.".into());
        }
        if from == to {
            return Err("Rename the table or a field, change a requirement or add a field.".into());
        }
        if self.added() {
            if !t.rows.iter().map(|r| r.id).eq(self.ids.iter().copied()) {
                return Err("Record IDs changed. Undo would remove a field from a different set of records.".into());
            }
            if undo && t.rows.iter().any(|r| r.values.last() != Some(&self.fill)) {
                return Err(
                    "The added field contains later edits. Undo blocked to protect them.".into(),
                );
            }
            if !undo
                && (self.fill.len() > 2048
                    || self.fill.len().saturating_mul(t.rows.len()) > 8_000_000)
            {
                return Err("The starting value is too large.".into());
            }
        }
        let mut next = p.clone();
        let table = &mut next.tables[self.index];
        table.name.clone_from(&to.name);
        table.fields.clone_from(&to.fields);
        if self.added() {
            for row in &mut table.rows {
                if undo {
                    row.values.pop();
                } else {
                    row.values.push(self.fill.clone());
                }
            }
        }
        next.flow.invalidate();
        next.validate()?;
        if serde_json::to_vec_pretty(&next)
            .map_err(|_| "Cannot check project size.")?
            .len()
            > 8_000_000
        {
            return Err("Migration would exceed the 8 MB save limit.".into());
        }
        Ok(next)
    }
    fn summary(&self, ui: &mut Ui, p: &Project, undo: bool) {
        let (a, b) = if undo {
            (&self.new, &self.old)
        } else {
            (&self.old, &self.new)
        };
        ui.heading(if undo {
            "Undo table change"
        } else {
            "Review table change"
        });
        let t = &p.tables[self.index];
        ui.label(format!(
            "{}  ·  {} records  ·  {} → {} fields",
            t.name,
            t.rows.len(),
            a.fields.len(),
            b.fields.len()
        ));
        if a.name != b.name {
            ui.label(format!("Table  ·  {} → {}", a.name, b.name));
        }
        for (f, g) in a.fields.iter().zip(&b.fields) {
            if f.name != g.name {
                ui.label(format!("Field  ·  {} → {}", f.name, g.name));
            }
            if f.required != g.required {
                ui.label(format!(
                    "{} becomes {}",
                    g.name,
                    if g.required { "required" } else { "optional" }
                ));
            }
        }
        if self.added() {
            let field = self.new.fields.last().unwrap();
            if undo {
                ui.label(format!(
                    "Remove {} and its original starting values.",
                    field.name
                ));
            } else {
                ui.label(format!(
                    "Add {}  ·  {}  ·  {}",
                    field.name,
                    kind_name(field, p),
                    if field.required {
                        "required"
                    } else {
                        "optional"
                    }
                ));
                if !t.rows.is_empty() {
                    let value = if self.fill.is_empty() {
                        "(blank)"
                    } else {
                        p.display(field.kind, &self.fill)
                    };
                    ui.label(format!(
                        "Set all {} existing records to {value}",
                        t.rows.len()
                    ));
                }
            }
        }
        ui.label("Existing field values, record IDs and links stay intact. Approvals and check results reset.");
    }
}
fn kind_name(f: &Field, p: &Project) -> String {
    match f.kind {
        Text => "Text".into(),
        Count => "Whole number".into(),
        Done => "Checkbox".into(),
        Link(i) => format!("Link to {}", p.tables[i].name),
    }
}
pub struct Editor {
    index: usize,
    draft: Shape,
    extra: Option<Field>,
    fill: String,
    review: Option<Change>,
    error: String,
}
impl Editor {
    pub fn open(index: usize, t: &Table) -> Self {
        Self {
            index,
            draft: t.into(),
            extra: None,
            fill: String::new(),
            review: None,
            error: String::new(),
        }
    }
    fn prepare(&self, p: &Project) -> Result<Change, String> {
        let t = &p.tables[self.index];
        let mut new = self.draft.clone();
        if new.name != t.name {
            new.name = new.name.trim().into();
        }
        let mut ids = vec![];
        if let Some(f) = &self.extra {
            new.fields.push(f.clone());
            ids = t.rows.iter().map(|r| r.id).collect();
        }
        for (i, f) in new.fields.iter_mut().enumerate() {
            if t.fields.get(i).is_none_or(|old| old.name != f.name) {
                f.name = f.name.trim().into()
            }
        }
        let change = Change {
            index: self.index,
            old: t.into(),
            new,
            ids,
            fill: self.fill.clone(),
        };
        change.candidate(p, false)?;
        Ok(change)
    }
    pub fn clear_inputs(ctx: &Context) {
        ctx.data_mut(|data| {
            for i in 0usize..19 {
                data.remove::<eframe::egui::text_edit::TextEditState>(Id::new(("migration", i)));
            }
        });
    }
    fn edit(&mut self, ui: &mut Ui, p: &Project) {
        ui.heading("Edit table");
        ui.label("Table name");
        ui.add(TextEdit::singleline(&mut self.draft.name).id(Id::new(("migration", 16usize))));
        ui.label("Field names and requirements");
        for (i, f) in self.draft.fields.iter_mut().enumerate() {
            ui.horizontal_wrapped(|ui| {
                ui.add(
                    TextEdit::singleline(&mut f.name)
                        .id(Id::new(("migration", i)))
                        .desired_width(165.),
                );
                ui.label(kind_name(f, p));
                if i == 0 {
                    ui.label("Required • unique");
                } else if f.kind != Done {
                    ui.checkbox(&mut f.required, "Required");
                }
            });
        }
        if let Some(f) = &mut self.extra {
            ui.separator();
            ui.strong("New field");
            ui.horizontal_wrapped(|ui| {
                ui.add(
                    TextEdit::singleline(&mut f.name)
                        .id(Id::new(("migration", 17usize)))
                        .hint_text("Field name")
                        .desired_width(165.),
                );
                let before = f.kind;
                ComboBox::from_id_salt("add-type")
                    .selected_text(kind_name(f, p))
                    .show_ui(ui, |ui| {
                        for (kind, name) in
                            [(Text, "Text"), (Count, "Whole number"), (Done, "Checkbox")]
                        {
                            ui.selectable_value(&mut f.kind, kind, name);
                        }
                        for (i, t) in p.tables[..self.index].iter().enumerate() {
                            ui.selectable_value(
                                &mut f.kind,
                                Link(i),
                                format!("Link to {}", t.name),
                            );
                        }
                    });
                if before != f.kind {
                    f.required = f.kind == Done;
                    self.fill = if f.required {
                        "false".into()
                    } else {
                        String::new()
                    };
                }
                if f.kind != Done {
                    ui.checkbox(&mut f.required, "Required");
                }
            });
            if !p.tables[self.index].rows.is_empty() {
                ui.label("Starting value for all existing records");
                match f.kind {
                    Done => {
                        let mut v = self.fill == "true";
                        if ui.checkbox(&mut v, "Checked").changed() {
                            self.fill = v.to_string()
                        }
                    }
                    Link(i) => {
                        ComboBox::from_id_salt("fill-link")
                            .selected_text(p.display(f.kind, &self.fill))
                            .show_ui(ui, |ui| {
                                ui.selectable_value(&mut self.fill, String::new(), "No link");
                                for r in &p.tables[i].rows {
                                    ui.selectable_value(
                                        &mut self.fill,
                                        r.id.to_string(),
                                        &r.values[0],
                                    );
                                }
                            });
                    }
                    _ => {
                        ui.add(
                            TextEdit::singleline(&mut self.fill)
                                .id(Id::new(("migration", 18usize)))
                                .char_limit(2048),
                        );
                    }
                }
            }
            if ui.button("Discard new field").clicked() {
                self.extra = None;
                self.fill.clear()
            }
        } else if self.draft.fields.len() < 16 && ui.button("Add field").clicked() {
            self.extra = Some(Field {
                bounds: None,
                name: String::new(),
                kind: Text,
                required: false,
            });
        }
        if crate::primary(ui, "Preview changes") {
            match self.prepare(p) {
                Ok(change) => {
                    self.review = Some(change);
                    self.error.clear()
                }
                Err(e) => self.error = e,
            }
        }
    }
    pub fn panel(&mut self, ui: &mut Ui, p: &mut Project, undo: &mut Option<Change>) -> bool {
        ui.set_min_height(340.);
        if let Some(c) = &self.review {
            c.summary(ui, p, false);
            if undo.is_some() {
                ui.colored_label(
                    ui.visuals().warn_fg_color,
                    "Applying replaces your previous undo option.",
                );
            }
            if ui.button("Back to editor").clicked() {
                self.review = None;
                self.error.clear();
            } else if crate::primary(ui, "Apply table change") {
                match c.candidate(p, false) {
                    Ok(next) => {
                        *p = next;
                        *undo = self.review.take();
                        return true;
                    }
                    Err(e) => self.error = e,
                }
            }
        } else {
            self.edit(ui, p)
        }
        if !self.error.is_empty() {
            ui.colored_label(ui.visuals().error_fg_color, &self.error);
        }
        false
    }
}
pub fn undo_panel(ui: &mut Ui, p: &mut Project, c: &Change) -> Result<bool, String> {
    c.summary(ui, p, true);
    if crate::primary(ui, "Confirm undo") {
        *p = c.candidate(p, true)?;
        return Ok(true);
    }
    Ok(false)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn edit(p: &Project) -> Editor {
        let mut e = Editor::open(1, &p.tables[1]);
        e.draft.name = "Exercises".into();
        e.draft.fields[2].name = "Duration".into();
        e.extra = Some(Field::new("Priority", Count));
        e.fill = "2".into();
        e
    }
    #[test]
    fn preview_and_inverse_preserve_links_and_later_edits() {
        let p = Project::sample(0);
        let before = serde_json::to_vec(&p).unwrap();
        let c = edit(&p).prepare(&p).unwrap();
        assert_eq!(before, serde_json::to_vec(&p).unwrap());
        let mut next = c.candidate(&p, false).unwrap();
        assert!(next.tables[1].rows.iter().all(|r| r.values[4] == "2"));
        let mut values = next.tables[1].rows[0].values.clone();
        values[0] = "Updated title".into();
        next.put(1, Some(1), values).unwrap();
        let reverted = c.candidate(&next, true).unwrap();
        assert_eq!(reverted.tables[1].name, "Assignments");
        assert_eq!(reverted.tables[1].fields[2].name, "Minutes");
        assert_eq!(reverted.tables[1].rows[0].values[0], "Updated title");
        assert_eq!(reverted.tables[1].rows[0].values.len(), 4);
        assert_eq!(reverted.display(Link(0), "1"), "Machine learning");
        reverted.validate().unwrap();
    }
    #[test]
    fn undo_refuses_new_values_changed_rows_or_stale_schema() {
        let p = Project::sample(0);
        let c = edit(&p).prepare(&p).unwrap();
        let mut next = c.candidate(&p, false).unwrap();
        next.tables[1].rows[0].values[4] = "99".into();
        assert!(c.candidate(&next, true).is_err());
        next.tables[1].rows[0].values[4] = "2".into();
        next.remove(1, 1).unwrap();
        assert!(c.candidate(&next, true).is_err());
        assert!(c.candidate(&next, false).is_err());
    }
    #[test]
    fn names_defaults_and_requirements_are_checked() {
        let p = Project::sample(0);
        let mut e = edit(&p);
        for bad in ["", "-2", "4294967296"] {
            e.fill = bad.into();
            assert!(e.prepare(&p).is_err());
        }
        e.extra = Some(Field::new("Other subject", Link(0)));
        e.fill = "99".into();
        assert!(e.prepare(&p).is_err());
        e.fill = "1".into();
        assert!(e.prepare(&p).is_ok());
        e.draft.name = "SUBJECTS".into();
        assert!(e.prepare(&p).is_err());
        let mut p = p;
        p.tables[1].fields[2].required = false;
        p.tables[1].rows[0].values[2].clear();
        let mut e = edit(&p);
        e.draft.fields[2].required = true;
        assert!(e.prepare(&p).is_err());
    }
    #[test]
    fn parent_rename_preserves_children_and_new_link_values() {
        let p = Project::sample(0);
        let mut edit = Editor::open(0, &p.tables[0]);
        edit.draft.name = "Courses".into();
        let c = edit.prepare(&p).unwrap();
        let mut next = c.candidate(&p, false).unwrap();
        assert!(next.remove(0, 1).is_err());
        next.tables[1].rows[0].values[1] = "2".into();
        let restored = c.candidate(&next, true).unwrap();
        assert_eq!(restored.tables[1].rows[0].values[1], "2");
        assert_eq!(restored.tables[0].name, "Subjects");
    }
    #[test]
    fn undo_does_not_reintroduce_invalid_required_values() {
        let p = Project::sample(0);
        let mut e = Editor::open(1, &p.tables[1]);
        e.draft.fields[2].required = false;
        let c = e.prepare(&p).unwrap();
        let mut next = c.candidate(&p, false).unwrap();
        next.tables[1].rows[0].values[2].clear();
        next.validate().unwrap();
        assert!(c.candidate(&next, true).is_err());
        let mut app = crate::Studio {
            p: next,
            undo: Some(c),
            ..Default::default()
        };
        app.replace(Project::sample(0));
        assert!(app.undo.is_none());
    }
    #[test]
    fn desktop_preview_cancel_apply_and_undo() {
        let mut app = crate::Studio::default();
        let ctx = Context::default();
        let before = serde_json::to_vec(&app.p).unwrap();
        for confirm in [false, true] {
            crate::tests::click(&ctx, &mut app, "Edit table");
            let Some(crate::Dialog::Migrate(editor)) = &mut app.dialog else {
                panic!()
            };
            editor.draft.name = "Exercises".into();
            crate::tests::click(&ctx, &mut app, "Preview changes");
            assert_eq!(before, serde_json::to_vec(&app.p).unwrap());
            crate::tests::click(
                &ctx,
                &mut app,
                if confirm {
                    "Apply table change"
                } else {
                    "Cancel"
                },
            );
            assert!(app.dialog.is_none());
            assert_eq!(app.dirty, confirm);
        }
        assert_eq!(app.p.tables[1].name, "Exercises");
        crate::tests::click(&ctx, &mut app, "Undo table change");
        crate::tests::click(&ctx, &mut app, "Confirm undo");
        assert_eq!(before, serde_json::to_vec(&app.p).unwrap());
        assert!(app.undo.is_none());
    }
}
